// 텍스트 편집기에서 글을 쓰는 중에 답이 왔을 때, 어떤 방법으로 들려주면 정말 들리는지 견준다. 깃허브의 맥에서만 돈다(먼저 ready.sh).
// 사용: node tests/voiceover/compare/compare.mjs [--ways now,front0,...] [--times 3] [--when still,typing,reading,called] [--out 폴더] [--models 소리 알아듣기 모델 폴더]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { Hands, Sound, Ear, Book, startVO, stopVO, memo, writer, match, sh, wait, flat } from '../mac.mjs';
if (process.env.GITHUB_ACTIONS !== 'true') { console.error('깃허브의 맥에서만 돌립니다. 쓰시는 맥의 보이스오버를 켜지 않으려고 막았습니다.'); process.exit(1); }
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; };
const out = path.resolve(arg('out') || 'vo-out'); fs.mkdirSync(out, { recursive: true }); const EDIT = 'com.apple.TextEdit', ME = 'com.github.Electron';
export const WAYS = {
  now: '0.6.1 그대로: 뒤에 있는 창 안에서 초점만 옮김', front0: '가. 창을 앞으로, 바로 초점', front150: '가. 창을 앞으로, 0.15초 뒤 초점', front400: '가. 창을 앞으로, 0.4초 뒤 초점', front700: '가. 창을 앞으로, 0.7초 뒤 초점', front1200: '가. 창을 앞으로, 1.2초 뒤 초점',
  before: '가. 뒤에서 초점을 먼저 두고 창을 앞으로', beforeAgain: '가. 초점을 먼저 두고 앞으로, 0.7초 뒤 다시 초점', noTitle: '가. 창 이름을 비우고 앞으로, 바로 초점', titleIs: '가. 답을 창 이름으로 넣고 앞으로', small: '가. 작은 새 창을 앞으로, 바로 초점', panel: '가. 앱은 그대로 두고 글쇠만 받는 판(NSPanel), 바로 초점', panelBefore: '가. 판(NSPanel), 초점을 먼저',
  polite: '나. 뒤 창의 aria-live polite', assertive: '나. 뒤 창의 aria-live assertive', notify: '다. 뒤 창의 ariaNotify()', notifyHigh: '다. 뒤 창의 ariaNotify(priority high)',
  announce: '라. 뒤에 있는 도우미(창 없음)의 announcementRequested, high', announceApp: '라. 뒤에 있는 도우미(accessory)의 announcementRequested, high', announceWindow: '라. 뒤에 있는 도우미의 떠 있는 판에서 announcementRequested, high', output: '마. 애플스크립트 output', toast: '바. macOS 알림', voice: '견줄 것: 보이스오버 말고 말로 목소리로',
};
const TEXTS = ['내일 서울은 맑고 조금 따뜻해요. 우산은 챙기지 않으셔도 돼요.', '부산 가는 기차는 아침과 저녁에 있어요. 저녁 기차가 더 한가해요.', '어머니께서 잘 도착했다고 하셨어요. 저녁은 같이 먹자고 하세요.', '오늘 도서관은 밤늦게까지 열어요. 점자 자료실은 조금 일찍 닫아요.', '택배가 문 앞에 도착했어요. 작은 상자라서 가볍게 드실 수 있어요.'];
const hands = new Hands(); await hands.ready; const app = new Hands(['--accessory']); await app.ready;
const sound = new Sound(path.join(out, 'sound.wav')), ear = new Ear(hands, sound), book = new Book(out, 'compare', ear, hands), rows = [];
const tell = async (o) => (await fetch('http://127.0.0.1:9444', { method: 'POST', body: JSON.stringify(o) })).json(), calm = (o) => ear.settle(Date.now(), { least: 200, quiet: 900, ...o });
const edit = () => hands.do('look', { bundle: EDIT });
const server = http.createServer(async (q, s) => { s.end(); const t = Date.now(), ok = await hands.do('raise', { bundle: EDIT }); hands.all.push({ k: '돌아감', t, ok, ms: Date.now() - t }); }).listen(9445, '127.0.0.1');
const say = (r) => r.heard.map((h) => h.text).join(' / ');
/** 텍스트 편집기를 앞에 두고, 첫 줄 가운데에 커서를 두고, 두 글자를 쓴다 */
async function ready() {
  await tell({ reset: true }); for (let i = 0; i < 4 && (await hands.front()).bundle !== EDIT; i++) { await hands.do('raise', { bundle: EDIT }); await wait(400); }
  if ((await hands.front()).bundle !== EDIT) throw new Error('텍스트 편집기를 앞으로 가져오지 못함');
  await hands.key('cmd+up'); await hands.key('right', { times: 3 }); await hands.text('가나'); await wait(500); await calm({ quiet: 1200 });
}
let turn = 0;
/** 한 가지를 한 번 해 본다. when: 답이 올 때 하고 있던 일 */
async function go(way, when) {
  await ready(); const text = TEXTS[turn++ % TEXTS.length], was = await edit(); let st, more = {};
  const send = async () => {
    if (way === 'output') { const t = Date.now(), r = await new Promise((ok) => execFile('/usr/bin/osascript', ['-e', `tell application "VoiceOver" to output "${text}"`], (e, o, x) => ok(e ? flat(x) : `됨 ${Date.now() - t}밀리초`))); return { r }; }
    if (/^announce/.test(way)) { await (way === 'announce' ? hands : app).do('announce', { text, ...(way === 'announceWindow' ? { from: 'window' } : {}) }); return {}; }
    return tell({ way, text });
  };
  if (when === 'called') { await tell({ key: 'up' }); await book.step(`단축키를 누름 (앱은 그때 바로 앞으로 나와 "듣고 있어요."에 초점)`, () => hands.key('ctrl+shift+space'), { least: 2500, quiet: 700, soft: true }); await tell({}); }
  if (when === 'reading') { await hands.key('ctrl+alt+a'); await wait(1500); }
  const r = await book.step(`${WAYS[way]} · ${{ still: '글을 쓰고 잠깐 쉬는 때', typing: '글자를 계속 치는 때', reading: '보이스오버가 다른 글을 읽는 때', called: '단축키로 이미 앞에 나온 때' }[when]}`, async () => {
    if (when !== 'typing') st = await send(); else { const p = send(); for (const c of '다라마바사아자차') { await hands.text(c, { gap: 0 }); await wait(230); } st = await p; }
  }, { least: 2600, quiet: 1700, most: 30000, soft: true });
  book.say(`    앱이 본 것: ${JSON.stringify(st)}`); const mid = await edit(); if (when === 'typing') more.글자 = `치는 동안 메모에 들어간 글자: ${mid.value.slice(3, 15)}`;
  if (rows.filter((x) => x.way === way).length === 0) book.shot(`${way}-${when}`);
  let back = null, after = null; const moved = r.front.bundle !== EDIT || /^panel/.test(way);
  if (moved) { back = await book.step('  Esc로 돌아가기', () => hands.key('esc'), { least: 1800, quiet: 1500, soft: true }); const s = await tell({}).catch((e) => String(e)); book.say(`    앱이 받은 것: ${JSON.stringify(s.events ?? s)}`); }
  const v = await edit(); await hands.text('끝'); await wait(350); after = await edit(); const f = await hands.front();
  rows.push({ way, when, text, at: r.t0, i: book.data.indexOf(r), front: r.front.app, moved, caret: `${was.caret} -> ${v.caret}`, typed: after.value !== v.value ? '이어서 써짐' : '안 써짐', end: f.app, back: back && { text: say(back), i: book.data.indexOf(back) }, ...more }); fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
  await hands.key('back', { times: 1 }); await wait(200); await calm();
}
let bad = 0;
try {
  book.say(`# 텍스트 편집기를 쓰는 중에 온 답을 들려주는 방법 견주기 (${new Date().toISOString()})\n${sh('sw_vers').replace(/\s+/g, ' ')}\n${JSON.stringify(await hands.do('env'))}`);
  sh(`open -n -a "${path.resolve('node_modules/electron/dist/Electron.app')}" --args "${path.join(path.dirname(fileURLToPath(import.meta.url)), 'main.cjs')}"`);
  for (let i = 0; i < 80; i++) { try { await tell({}); break; } catch { await wait(300); } }
  await memo(hands, out); await book.step('보이스오버 켜기', () => startVO(hands, (t) => book.say(t)), { least: 6000, quiet: 3000 });
  await book.step('시험용 앱을 한 번 앞에 두기', () => hands.do('raise', { bundle: ME }), { least: 4000, soft: true }); await book.step('텍스트 편집기로 돌아가기', () => hands.do('raise', { bundle: EDIT }), { least: 2500, soft: true }); book.shot('ready');
  const ways = (arg('ways') || Object.keys(WAYS).join(',')).split(','), whens = (arg('when') || 'still').split(','), times = +(arg('times') || 3);
  for (const when of whens) for (let n = 0; n < times; n++) for (const way of ways) { try { await go(way, when); } catch (e) { bad++; book.say(`✖ ${way} ${when}: ${e.stack}`); book.shot(`error-${way}-${when}`); await hands.key('esc').catch(() => {}); if (bad > 6) throw e; } }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot('error'); } finally {
  await stopVO(hands); await sound.stop(); let w = null; try { w = arg('models') ? writer(arg('models')) : null; } catch (e) { book.say(`    소리를 글로 옮기지 못함: ${e.message}`); }
  try { book.finish(w); } catch (e) { console.log('공책을 마저 채우지 못함', e); }
  for (const r of rows) { const d = book.data[r.i], m = match(r.text, d.ears ?? []); Object.assign(r, { verdict: m.verdict, sec: m.at, cover: m.cover, lost: m.lost, twice: m.twice, before: m.before, after: m.after, ears: (d.ears ?? []).map((x) => x.text).join(' | '), phrases: say(d), back: r.back && { ...r.back, ears: (book.data[r.back.i].ears ?? []).map((x) => x.text).join(' | ') } }); }
  fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
  console.log(`\n${'═'.repeat(20)} 한눈에 ${'═'.repeat(20)}`); const t = []; for (const r of rows) t.push(`${WAYS[r.way]} | ${r.when} | ${r.verdict}${r.sec == null ? '' : ` ${r.sec}초 뒤`} (${Math.round(r.cover * 100)}%)${r.twice ? ' 두 번' : ''}${r.lost ? ` 빠진 곳: ${r.lost}` : ''} | 앞말: ${r.before || '없음'} | 뒷말: ${r.after || '없음'} | 돌아가면: ${r.back ? r.back.ears || r.back.text : '그대로'} | 커서 ${r.caret} ${r.typed} | 끝에 앞: ${r.end}${r.글자 ? ` | ${r.글자}` : ''}`);
  fs.writeFileSync(path.join(out, 'compare-table.txt'), t.join('\n')); console.log(t.join('\n')); server.close(); sh('pkill -x Electron'); hands.close(); app.close();
}
process.exit(process.exitCode ?? 0);
