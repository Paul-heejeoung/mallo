// 텍스트 편집기에서 글을 쓰다가 단축키로 부르고 답이 왔을 때, 어떤 방법으로 들려주면 정말 끝까지 들리는지 견준다. 깃허브의 맥에서만 돈다(먼저 ready.sh).
// 사용: node tests/voiceover/compare/compare.mjs [--ways now,front0,...] [--times 3] [--when key,still,typing,reading,called] [--sec 430] [--deny yes: 애플스크립트를 허용하지 않은 맥에서는 어떤지도] [--out 폴더] [--models 소리 알아듣기 모델 폴더]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Hands, Sound, Ear, Book, startVO, stopVO, memo, writer, match, osa, sh, wait } from '../mac.mjs';
if (process.env.GITHUB_ACTIONS !== 'true') { console.error('깃허브의 맥에서만 돌립니다. 쓰시는 맥의 보이스오버를 켜지 않으려고 막았습니다.'); process.exit(1); }
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; };
const out = path.resolve(arg('out') || 'vo-out'); fs.mkdirSync(out, { recursive: true }); const EDIT = 'com.apple.TextEdit', ME = 'com.github.Electron', until = Date.now() + (+arg('sec') || 430) * 1000;
const WAYS = {
  now: '0.6.1 그대로: 뒤에 있는 창 안에서 초점만 옮김', front0: '가. 창을 앞으로, 바로 초점', front150: '가. 창을 앞으로, 0.15초 뒤 초점', front250: '가. 창을 앞으로, 0.25초 뒤 초점', front400: '가. 창을 앞으로, 0.4초 뒤 초점', front700: '가. 창을 앞으로, 0.7초 뒤 초점', front1200: '가. 창을 앞으로, 1.2초 뒤 초점',
  before: '가. 0.7의 방법: 뒤에서 초점을 먼저 두고 창을 앞으로', beforeAgain: '가. 초점을 먼저 두고 앞으로, 0.7초 뒤 다시 초점', beforeNotify: '가+다. 초점을 먼저 두고 앞으로, 0.15초 뒤 ariaNotify(high)', beforeLive: '가+나. 초점을 먼저 두고 앞으로, 0.15초 뒤 aria-live assertive', noTitle: '가. 창 이름을 비우고 앞으로, 바로 초점', titleIs: '가. 답을 창 이름으로 넣고 앞으로', small: '가. 작은 새 창을 앞으로, 바로 초점', panel: '가. 앱은 그대로 두고 글쇠만 받는 판(NSPanel), 바로 초점', panelBefore: '가. 판(NSPanel), 초점을 먼저',
  frontLive: '가+나. 창을 앞으로, 초점 대신 aria-live assertive', frontNotify: '가+다. 창을 앞으로, 초점 대신 ariaNotify(high)',
  polite: '나. 뒤 창의 aria-live polite', assertive: '나. 뒤 창의 aria-live assertive', notify: '다. 뒤 창의 ariaNotify()', notifyHigh: '다. 뒤 창의 ariaNotify(priority high)',
  announce: '라. 창 없는 도우미의 announcementRequested(high)', announceApp: '라. 창 없는 도우미(accessory)의 announcementRequested(high)', announceWindow: '라. 떠 있는 판에서 announcementRequested(high)', output: '마. 애플스크립트 output', toast: '바. macOS 알림(일렉트론)', toastScript: '바. macOS 알림(애플스크립트 display notification)', voice: '견줄 것: 말로 목소리로',
};
const WHEN = { key: '단축키로 부르고 2.5초 뒤', still: '글을 쓰고 쉬는 때', typing: '글자를 계속 치는 때', reading: '보이스오버가 다른 글을 읽는 때', called: '단축키를 누른 그때 앞으로 나와 있음' };
// 방법 뒤에 쌍점을 찍고 답의 모양을 적을 수 있다 (front0:h2). 모양은 main.cjs의 KINDS
const KIND = { p: '', h2: '제목 h2', label: 'p에 aria-label', labelled: 'role=group과 aria-labelledby', article: 'article에 aria-label', img: 'role=img와 aria-label', button: '버튼', field: '읽기 전용 글상자', dialog: 'alertdialog', wrap: 'div 안의 p', div: 'div', span: 'p 안의 span', tail: 'p 끝에 빈 span', named: 'p에 aria-roledescription "답"', namedSpan: 'aria-roledescription "답"과 span', note: 'role=note', noteNamed: 'role=note, 이름은 "답"', noteMore: 'role=note, 이름은 "답", 이어진다는 말까지' }, called = (way) => { const [w, k = 'p'] = way.split(':'); return WAYS[w] + (KIND[k] ? ` [답 모양: ${KIND[k]}]` : ''); };
const TEXTS = ['내일 서울은 맑고 조금 따뜻해요. 우산은 챙기지 않으셔도 돼요.', '부산 가는 기차는 아침과 저녁에 있어요. 저녁 기차가 더 한가해요.', '어머니께서 잘 도착했다고 하셨어요. 저녁은 같이 먹자고 하세요.', '오늘 도서관은 밤늦게까지 열어요. 점자 자료실은 조금 일찍 닫아요.', '택배가 문 앞에 도착했어요. 작은 상자라서 가볍게 드실 수 있어요.'];
const hands = new Hands(); await hands.ready; const app = new Hands(['--accessory']); await app.ready;
const sound = new Sound(path.join(out, 'sound.wav')), ear = new Ear(hands, sound), book = new Book(out, 'compare', ear, hands), rows = [];
const tell = async (o) => (await fetch('http://127.0.0.1:9444', { method: 'POST', body: JSON.stringify(o) })).json(), calm = (o) => ear.settle(Date.now(), { least: 150, quiet: 700, ...o });
const edit = () => hands.do('look', { bundle: EDIT }).catch((e) => ({ caret: `(못 봄 ${e.message})`, value: '' }));
const server = http.createServer(async (q, s) => { s.end(); const t = Date.now(), ok = await hands.do('raise', { bundle: EDIT }).catch(() => false); hands.all.push({ k: '돌아감', t, ok, ms: Date.now() - t }); }).listen(9445, '127.0.0.1');
const say = (r) => r.heard.map((h) => h.text).join(' / ');
/** 텍스트 편집기를 앞에 두고, 첫 줄 셋째 글자 뒤에 커서를 두고, 한 글자를 쓴다 */
async function ready() {
  await tell({ reset: true }); await app.do('hide'); await hands.key('ctrl'); for (let i = 0; i < 4 && (await hands.front()).bundle !== EDIT; i++) { await hands.do('raise', { bundle: EDIT }); await wait(400); }
  if ((await hands.front()).bundle !== EDIT) throw new Error('텍스트 편집기를 앞으로 가져오지 못함');
  await hands.key('cmd+up'); await hands.key('right', { times: 3 }); await hands.text('가'); await wait(400); await hands.key('ctrl'); await calm();
}
let turn = 0;
/** 한 가지를 한 번 해 본다. when: 답이 올 때 하고 있던 일 */
async function go(way, when) {
  await ready(); const text = TEXTS[turn++ % TEXTS.length], was = await edit(); let st, key = null; const more = {};
  const send = async () => {
    if (way === 'output') { const t = Date.now(); return { r: await osa(`tell application "VoiceOver" to output "${text}"`, 12).then((r) => `됨 ${Date.now() - t}밀리초 ${r}`, (e) => e.message) }; }
    if (way === 'toastScript') return { r: await osa(`display notification "${text}" with title "말로"`, 8).then((r) => `됨 ${r}`, (e) => e.message) };
    if (/^announce/.test(way)) { await (way === 'announce' ? hands : app).do('announce', { text, ...(way === 'announceWindow' ? { from: 'window' } : {}) }); return {}; }
    const [w, kind] = way.split(':'); return tell({ way: w, kind, text });
  };
  if (when === 'key' || when === 'called') {
    if (when === 'called') await tell({ key: 'up' }); const k = await book.step(`컨트롤, 시프트, 스페이스${when === 'called' ? ' (앱은 그때 바로 앞으로 나와 "듣고 있어요."에 초점)' : ''}`, () => hands.key('ctrl+shift+space'), { least: 2300, quiet: 500, soft: true });
    const e = (await tell({})).events; key = e.some((x) => x[1] === '단축키' && x[2] === '눌림'); more.단축키 = `${key ? '닿음' : '안 닿음'}${k.heard.length ? `, 들린 말: ${say(k)}` : ''}`; book.say(`    단축키: ${more.단축키}`);
  }
  if (when === 'reading') { await hands.key('ctrl+alt+a'); await wait(1500); }
  const r = await book.step(`${called(way)} · ${WHEN[when]}`, async () => {
    if (when !== 'typing') st = await send(); else { const p = send(); for (const c of '다라마바사아자차') { await hands.text(c, { gap: 0 }); await wait(230); } st = await p; }
  }, { least: 4200, quiet: 1500, most: 25000, soft: true });
  book.say(`    보낸 답: "${text}" · 앱이 본 것: ${JSON.stringify(st)}`); if (when === 'typing') more.글자 = `치는 동안 메모에 들어간 글자: ${(await edit()).value.slice(3, 15)}`;
  if (!rows.some((x) => x.way === way)) book.shot(`${way.replace(':', '-')}-${when}`);
  let back = null; const moved = r.front.bundle !== EDIT || /^panel/.test(way);
  if (moved) { back = await book.step('  Esc로 돌아가기', () => hands.key('esc'), { least: 1600, quiet: 1200, most: rows.some((x) => x.back) ? 5000 : 25000, soft: true }); const s = await tell({}).catch((e) => String(e)); book.say(`    앱이 받은 것: ${JSON.stringify(s.events ?? s)}`); }
  const v = await edit(); await hands.text('끝'); await wait(300); const after = await edit(), f = await hands.front();
  rows.push({ way, when, text, i: book.data.indexOf(r), front: r.front.app, moved, caret: `${was.caret} -> ${v.caret}`, typed: after.value !== v.value ? '이어서 써짐' : '안 써짐', end: f.app, back: back && { text: say(back), i: book.data.indexOf(back) }, ...more }); fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
  await hands.key('back', { times: 2 }); await wait(150);
}
let bad = 0;
/** 여러 방법을 번갈아 여러 번. 시간이 모자라면 멈춘다 */
async function round(ways, when, times) {
  for (let n = 0; n < times; n++) for (const way of ways) {
    if (Date.now() > until - 25000) return book.say(`\n(시간이 모자라 여기까지: ${when} ${n + 1}번째 ${way})`);
    try { await go(way, when); } catch (e) { book.say(`✖ ${way} ${when}: ${e.stack}`); book.shot(`error-${way.replace(':', '-')}-${when}`); await hands.key('esc').catch(() => {}); if (++bad > 6) throw e; }
  }
}
try {
  book.say(`# 텍스트 편집기를 쓰는 중에 온 답을 들려주는 방법 견주기 (${new Date().toISOString()})\n${sh('sw_vers').replace(/\s+/g, ' ')}\n${JSON.stringify(await hands.do('env'))}`); await sound.start((t) => book.say(t));
  sh(`open -n -a "${path.resolve('node_modules/electron/dist/Electron.app')}" --args "${path.join(path.dirname(fileURLToPath(import.meta.url)), 'main.cjs')}"`);
  for (let i = 0; ; i++) { try { await tell({}); break; } catch (e) { if (i > 80) throw e; await wait(300); } }
  await memo(hands, out); await book.step('보이스오버 켜기', () => startVO(hands, (t) => book.say(t)), { least: 3000, quiet: 2500 }); book.shot('voiceover');
  await book.step('시험용 앱을 한 번 앞에 두기', () => hands.do('raise', { bundle: ME }), { least: 3000, soft: true }); await book.step('텍스트 편집기로 돌아가기', () => hands.do('raise', { bundle: EDIT }), { least: 2000, soft: true });
  const ways = (arg('ways') || Object.keys(WAYS).join(',')).split(','), times = +(arg('times') || 3);
  for (const when of (arg('when') || 'key').split(',')) await round(ways.filter((w) => !/^toast/.test(w)), when, times);
  if (ways.some((w) => /^toast/.test(w))) { // 깃허브가 꺼 둔 알림 센터를 이때만 켠다. 다른 알림이 끼어들지 않게
    sh('launchctl load -w /System/Library/LaunchAgents/com.apple.notificationcenterui.plist'); await book.step('알림 센터 켜기 (밀려 있던 알림이 함께 뜬다)', null, { least: 5000, quiet: 2500, soft: true }); book.shot('center'); await round(ways.filter((w) => /^toast/.test(w)), 'key', Math.min(times, 2)); book.shot('toast-after');
  }
  if (arg('deny') && Date.now() < until - 30000) { // 보이스오버 유틸리티의 "애플스크립트로 제어 허용"을 켜지 않은 보통 사용자라면
    book.head('애플스크립트로 제어하는 것을 허용하지 않은 맥에서 output'); await stopVO(hands); hands.pup = null; const p = '$HOME/Library/Group Containers/group.com.apple.VoiceOver/Library/Preferences';
    book.say(`    ${sh(`sudo rm -f /private/var/db/Accessibility/.VoiceOverAppleScriptEnabled; for d in "${p}/com.apple.VoiceOver4/default" "${p}/com.apple.VoiceOver4.local" com.apple.VoiceOver4/default; do defaults write "$d" SCREnableAppleScript -bool false; done; killall cfprefsd; echo 허용을 끔`)}`);
    await hands.key('cmd+f5'); await wait(12000); let r; await book.step('허용을 끈 채 output', async () => { r = await osa(`tell application "VoiceOver" to output "${TEXTS[0]}"`, 6).then((x) => `됨 ${x}`, (e) => e.message); }, { least: 3000, soft: true }); book.say(`    돌려받은 것: ${r}`);
  }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot('error'); } finally {
  await stopVO(hands).catch(() => {}); await sound.stop(); let w = null; try { w = arg('models') ? writer(arg('models')) : null; } catch (e) { book.say(`    소리를 글로 옮기지 못함: ${e.message}`); }
  try { book.finish(w); } catch (e) { console.log('공책을 마저 채우지 못함', e); }
  const deaf = !sound.parts.length, given = (d) => (deaf ? d.heard.map((h) => ({ from: h.at, to: h.at + h.text.length * 110, text: h.text })) : d.ears ?? []);
  for (const r of rows) { const d = book.data[r.i], m = match(r.text, given(d)); Object.assign(r, { verdict: m.verdict, sec: m.at, cover: m.cover, lost: m.lost, twice: m.twice, before: m.before, after: m.after, ears: (d.ears ?? []).map((x) => x.text).join(' | '), phrases: say(d), back: r.back && { ...r.back, ears: given(book.data[r.back.i]).map((x) => x.text).join(' | ') } }); }
  fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
  const t = rows.map((r) => `${called(r.way)} | ${WHEN[r.when]} | ${deaf ? '(소리는 못 받음, 내놓은 글로만) ' : ''}${r.verdict}${r.sec == null ? '' : ` ${r.sec}초 뒤`} (${Math.round(r.cover * 100)}%)${r.twice ? ' 두 번' : ''}${r.lost ? ` 빠진 곳: ${r.lost}` : ''} | 앞말: ${r.before || '없음'} | 뒷말: ${r.after || '없음'} | 돌아가면: ${r.back ? r.back.ears || r.back.text || '(말 없음)' : '그대로'} | 커서 ${r.caret} ${r.typed} | 끝에 앞: ${r.end}${r.단축키 ? ` | 단축키 ${r.단축키}` : ''}${r.글자 ? ` | ${r.글자}` : ''}`);
  fs.writeFileSync(path.join(out, 'compare-table.txt'), t.join('\n')); console.log(`\n${'═'.repeat(20)} 한눈에 ${'═'.repeat(20)}\n${t.join('\n')}`); server.close(); sh('pkill -x Electron'); hands.close(); app.close();
}
process.exit(process.exitCode ?? 0);
