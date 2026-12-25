// 말로 컴퓨터판을 진짜 NVDA로, 키보드만으로 써 보고 들리는 말을 그대로 적는다. 윈도우에서만 돈다.
// 사용: node tests/nvda/app.mjs --nvda <NVDA 폴더> (--installer <설치 파일> | --electron <electron.exe>) [--out 폴더] [--only first,short,...]
//  결과: nvda-app.txt(단계마다 들린 말), ear.jsonl(NVDA가 겪은 일), fronts.jsonl(앞 창이 바뀐 때), nvda.log, 화면 사진
//  --installer 공개된 설치 파일을 깔아서 쓴다
//  --electron 저장소 소스를 그대로 켠다. 먼저 npm run bundle, 다른 프로그램을 읽고 누르는 손은 build/hands, 말 알아듣기 모델은 models에 둔다
//  --wav 음성 파일을 마이크 자리에 넣어 진짜로 말해 본다(mic). 한글 입력기로도 써 본다(ime). 먼저 korean.ps1
//  --probe 1 갈래를 마칠 때마다, 말로 창 안의 짧은 알림("네, 해 볼게요.")을 낭독기가 읽는지 재 본다. 무엇을 한 뒤부터 안 들리는지 찾을 때 쓴다. 화면의 글이 바뀌었다는 알림은 events.jsonl에
//  --plain <hands-app.exe> 낭독기와 말로, 메모장, 엣지를 모두 보통 권한으로 켠다(tools/build-hands.ps1 -Test가 만든다). 이것이 없으면 시험하는 곳에서는 모두 관리자 권한으로 돈다
// 시험하는 곳에는 마이크가 없어서, 나머지 갈래에서는 받아쓰기가 돌려줄 말을 미리 넣어 둔다. 단축키와 그 앞뒤의 일은 모두 진짜다.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Hands, Book, startNvda, inside, run, notepad, link, ps, wait } from './win.mjs';
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; }, here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(arg('out') ?? 'nvda-out'); fs.mkdirSync(out, { recursive: true }); const only = arg('only')?.split(','), ASKED = ['web', 'mic', 'ime', 'live'], want = (k) => (only ? only.includes(k) : !ASKED.includes(k)); // 이것들은 시킬 때만
const hands = new Hands(); hands.plain = arg('plain') && path.resolve(arg('plain')); await hands.ready;
const env = await hands.do('env'); await hands.do('lock', { ms: 200000 }); // 보통 윈도우의 값. 시험하는 곳은 이 값이 다르다
await hands.watch(path.join(out, 'fronts.jsonl')).catch((e) => console.log('앞 창을 지켜보지 못함', e.message));
const ear = await startNvda(path.resolve(arg('nvda')), out, { plain: hands.plain }), book = new Book(out, ear, hands), step = (...a) => book.step(...a);
const PORT = 9333, MALLO = '^(mallo|electron)$', APP = new RegExp(MALLO, 'i'); let cmd, page;
const key = (k) => () => hands.key(k), CALL = key('ctrl+shift+space'), ESC = key('esc');
const calm = (o) => ear.settle(Date.now(), { least: 200, quiet: 900, ...o });
const where = () => { const f = ear.focus(); return `${(f?.name ?? '').trim()} ${f?.role}`; };
/** 탭을 눌러 그 자리까지 간다. 몇 번 눌렀는지 돌려준다 */
async function tabTo(re, k = 'tab', max = 30) { for (let i = 0; i <= max; i++) { if (re.test(where())) return i; await hands.key(k); await wait(400); } throw new Error(`탭으로 가지 못함: ${re}. 지금은 ${where()}`); }
const browsing = () => ear.read().findLast((e) => e.k === '효과음' && /^(focus|browse)Mode/.test(e.name))?.name === 'browseMode.wav';
const input = async () => { const n = await tabTo(/^메시지 입력 입력란/); await calm(); if (n) book.say(`    (입력란까지 탭 ${n}번)`); if (browsing()) { await hands.key('enter'); await calm(); } };
const see = async () => { if (!page) return; const a = await page.eval(`({ reader: mallo.speaker.reader, state: document.documentElement.dataset.state, active: document.activeElement?.textContent?.trim().slice(0, 60) || document.activeElement?.id, hasFocus: document.hasFocus(), last: [...document.querySelectorAll('#log .turn')].at(-1)?.innerText.slice(0, 300) })`), f = await hands.front().catch(() => ({})); book.say(`    말로 안: ${JSON.stringify(a)}`); if (a.hasFocus !== APP.test(f.app)) book.say(`    ✖ 어긋남: 말로는 제 창이 앞에 ${a.hasFocus ? '있는' : '없는'} 줄 아는데, 앞 창은 ${f.title} [${f.app}]`); };
/** 그 창을 앞으로 가져오고, NVDA도 거기 와 있는지까지 본다. 그러지 않으면 뒤에 들리는 말이 어느 창의 것인지 알 수 없다. 앞에 왔는데 NVDA만 모르고 있으면 한 번 더 알린다 */
async function front(app, title) {
  const re = new RegExp(app, 'i'), there = async () => re.test((await hands.front()).app), knows = () => re.test(ear.focus()?.app ?? '');
  for (let i = 0; i < 6; i++) {
    if (i || hands.plain) await hands.key('ctrl'); // 보통 권한으로 켠 NVDA는 관리자 권한인 실행 창의 말이 줄에 남아 있으면 새 창을 알아채지 못한다. 말을 끊으면 풀린다
    await hands.do('raise', { app, title }); await wait(900); if (await there() && !knows()) { await hands.do('echo').catch(() => {}); await wait(900); }
    if (await there() && knows()) { if (hands.plain) await hands.do('release'); return calm(); } if (i && !hands.plain) { await hands.do('raise', { app: 'explorer', title: 'Program Manager' }).catch(() => {}); await wait(500); }
  }
  throw new Error(`${app}을 앞으로 가져오지 못함. 앞 창 ${(await hands.front()).app}, NVDA 초점 ${ear.focus()?.app}`);
}
/** 말로 창의 입력란에 쓰고 엔터 */
async function write(text, o = {}) { await input(); await hands.text(text); await wait(500); const r = await step(`"${text}" 쓰고 엔터${o.more ?? ''}`, async () => { await hands.key('enter'); await o.then?.(); }, { least: 5000, quiet: 2500, ...o }); await see(); return r; }
/** 받아쓰기 자리에 하실 말씀을 넣어 둘 수 있게 한다. 넣어 둔 말이 없으면 9초 뒤에 "아무 말씀이 없음"을 돌려준다 */
const mouth = () => page.eval(`(() => { const s = mallo.platform.stt; s.available = true; window.__say = []; let t, off = null; s.stop = () => { clearTimeout(t); off?.({ error: 'cancelled' }); off = null; }; s.listen = () => new Promise((r) => { s.stop(); off = r; const say = __say.shift(); t = setTimeout(() => { off = null; r(say ? { text: say } : { error: 'silence' }); }, say ? 2600 : 9000); }); return 1; })()`);
/** 지금 앞에 있는 창에서 단축키로 부르고 말한다. text가 여럿이면 되물을 때 차례로 대답한다 */
async function call(text, { then, more = '', ...o } = {}) {
  const l = [].concat(text), at = (await hands.front()).title; if (page) await page.eval(`window.__say?.splice(0, 99, ...${JSON.stringify(l)}), 1`);
  const r = await step(`[${at}] 단축키로 부르고 "${l[0]}"${l.slice(1).map((x) => `, 되물으면 "${x}"`).join('')}${more}`, async () => { await CALL(); await then?.(); }, { least: 8000, quiet: l.length > 1 ? 6500 : 3500, ...o }); await see(); return r;
}
/** AI 자리에 시험용 대답을 넣는다. [이름, 넣을 것]을 하나씩, ms만큼 걸려서 돌려준다. 비우면 AI가 없는 것으로 */
const brain = (ms, ...l) => page.eval(l.length ? `(() => { const l = ${JSON.stringify(l)}; let i = 0; mallo.ai = { chat: () => new Promise((r) => setTimeout(() => { const [name, a] = l[Math.min(i++, l.length - 1)]; r({ tool_calls: [{ id: String(i), function: { name, arguments: JSON.stringify(a) } }] }); }, ${ms})) }; return 1; })()` : 'mallo.ai = null, 1');
/** 쓰던 글을 이어서 써 본다. 메모장의 커서가 있던 자리에 들어가야 한다 */
async function goOn(s = 'bc') {
  const a = await hands.written(); await step(`이어서 ${s} 치기`, () => hands.type(s), { least: 1000, quiet: 900 }); const b = await hands.written(), show = (x) => x.error ?? `${JSON.stringify(x.text.slice(-50))} 커서 ${x.to}`;
  book.say(`    메모장: ${show(a)} → ${show(b)}${a.error || b.error ? '' : b.text === a.text.slice(0, a.from) + s + a.text.slice(a.to) ? '  (쓰던 자리에 들어감)' : '  ✖ 쓰던 자리에 들어가지 않음'}`);
}
const back = () => step('ESC로 돌아가기', ESC, { least: 2500 });
/** 메모장에 저장 창이 남아 있으면 닫는다 */
const shut = async () => { for (let i = 0; i < 3 && (await hands.do('windows')).some((w) => w.class === '#32770' && /notepad/i.test(w.app)); i++) { await hands.do('raise', { app: 'notepad', title: 'Save|저장' }); await wait(500); await hands.key('esc'); await wait(1000); } };
/** 막 깔린 윈도우 11은 한동안 방해 금지가 켜져 있어 알림이 뜨지 않는다. 알림 창을 열어 끈다 */
const loud = async () => {
  if (+(env.os.match(/10\.0\.(\d+)/)?.[1] ?? 0) < 22000) return;
  await step('알림 창(윈도우와 N)에서 방해 금지 끄기', async () => {
    const at = () => { const f = ear.focus(); return `${f?.name} [${f?.role}, ${f?.states}]`; }, on = () => /disturb|방해/i.test(at());
    await hands.key('win+n'); await wait(3000); for (let i = 0; i < 12 && !on(); i++) { await hands.key('tab'); await wait(600); } book.say(`    찾은 단추: ${at()}`);
    if (on() && /PRESSED|CHECKED|turn off|끄기/i.test(at())) { await hands.key('space'); await wait(1200); book.say(`    누른 뒤: ${at()}`); } await book.shot('loud'); await hands.key('esc');
  }, { least: 1500, soft: true });
};
/** 실행 창에서 켠다. 이미 켜 있으면 그 창이 앞으로 나온다 */
async function open(name, more = '') {
  await step(name, async () => { const t = Date.now(); await run(hands, `${cmd} --remote-debugging-port=${PORT} ${more}`.trim()); for (let i = 0; i < 120 && !ear.since(t).some((e) => e.k === '초점' && APP.test(e.app)); i++) await wait(500); }, { least: 5000, quiet: 4000, most: 120000 });
  if (!page) { page = await inside(PORT); await mouth(); } await see();
}
/** 창을 닫아도 말로는 남는다. 아주 끌 때는 말로 시킨다 */
async function quit() {
  await front(MALLO); await write('말로 끝내 줘'); await tabTo(/^네 버튼/); await calm(); page?.close(); page = null; await step('네에서 엔터', key('enter'), { least: 6000 });
  for (let i = 0; i < 20 && ps(`(Get-Process mallo, electron -ErrorAction SilentlyContinue).Count`) !== '0'; i++) await wait(1000);
}
// 오래 걸리는 일로 시키실 말과, AI 자리에 넣을 답
const JOB = '내일 부산 가는 기차 찾아 줘', SHORT = ['finish', { summary: '내일 부산 가는 기차는 오전에 세 대 있어요.', private: false }];
const LONG = ['finish', { summary: '내일 부산 가는 기차는 오전에 세 대 있어요. 첫 번째는 여섯 시에 떠나요.', details: ['두 번째는 여덟 시, 세 번째는 열 시에 떠나요.', '어른 요금은 오만 구천 원이에요.'], private: false }];
/** 한 갈래. 막히면 적고 화면을 찍은 뒤 다음 갈래로 간다 */
async function part(k, title, fn) {
  if (!want(k)) return; book.head(title);
  try { await fn(); } catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; await book.shot(`error-${k}`); await page?.eval('mallo.stop(true), mallo.ai = null, 1').catch(() => {}); await calm({ most: 15000 }); }
  if (arg('probe')) await probe(`${title} 뒤`);
}
/** 말로 창 안에서 짧게 알리는 말을 낭독기가 읽는지 재 본다. 알림만, 그리고 진짜로 시켜서 */
async function probe(when) {
  if (!page) return; try {
    await shut(); await front(MALLO); await input(); await step(`[재 보기: ${when}] 입력란에 있을 때 알림만`, () => page.eval(`mallo.emit({ type: 'announce', text: '따로 알리는 말이에요.' }), 1`), { least: 4600 });
    await brain(4000, SHORT); await write(JOB, { more: ` [재 보기: ${when}]`, least: 7000 }); await brain();
  } catch (e) { book.say(`    (재 보지 못함: ${e.message})`); await page?.eval('mallo.stop(true), mallo.ai = null, 1').catch(() => {}); }
}
const walk = async (k, n, name = '아래 화살표') => { for (let i = 1; i <= n; i++) await step(`${name} ${i}`, key(k), { least: 700, quiet: 900 }); };

const logs = [], site = http.createServer((q, s) => { const u = new URL(q.url, 'http://x'); if (u.pathname === '/log') { logs.push(decodeURIComponent(u.search.slice(1))); return s.end(); } s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(u.pathname === '/' ? fs.readFileSync(path.join(here, 'page.html')) : ''); }).listen(0, '127.0.0.1');
/** 인터넷 쪽에서 정말 눌린 것과 쳐진 키 */
const told = async () => { await wait(300); book.say(`    인터넷 쪽이 겪은 일: ${logs.splice(0).join(', ') || '없음'}`); };

try {
  book.say(`# NVDA로 말로 써 보기 (${new Date().toISOString()})\n${JSON.stringify(env)}\n앞 창 막는 시간: ${(await hands.do('env')).lockMs}, NVDA가 켜진 뒤 윈도우의 화면 낭독기 표시: ${(await hands.do('env')).reader}, NVDA ${ps(`(Get-Item '${path.resolve(arg('nvda'), 'nvda.exe')}').VersionInfo.ProductVersion`)}`);
  await step('메모장 열기', () => notepad(hands), { least: 4000 }); await hands.type('abc'); await calm();
  if (arg('installer')) {
    if (want('web')) {
      book.head('인터넷에서 받은 설치 파일을 열면'); const f = path.resolve(path.dirname(arg('installer')), 'mallo.exe'); fs.copyFileSync(arg('installer'), f); fs.writeFileSync(`${f}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n');
      const r = await step('설치 파일 실행 (엔터)', () => run(hands, f), { least: 12000, quiet: 5000 }); await book.shot('web'); book.say(`    서명: ${ps(`(Get-AuthenticodeSignature '${f}').Status`)}`);
      if (!/^mallo$/i.test(r.front.app)) await walk('tab', 4, '탭'); else ps('Stop-Process -Name mallo -Force'); // 경고 없이 설치가 시작되면 멈추고, 아래에서 처음부터 한다
    }
    book.head('설치하고 처음 켜기');
    await step('설치 파일 실행 (엔터). 설치가 끝나면 말로가 저절로 켜진다', async () => { const t = Date.now(); await run(hands, path.resolve(arg('installer'))); for (let i = 0; i < 1300 && !ear.since(t).some((e) => e.k === '초점' && APP.test(e.app)); i++) await wait(500); }, { least: 5000, quiet: 6000, most: 700000 });
    cmd = `"${ps('(Get-ChildItem "$env:LOCALAPPDATA\\Programs" -Recurse -Filter Mallo.exe)[0].FullName')}"`; await quit(); await open('두 번째로 켜기');
  } else { book.head('저장소 소스로 처음 켜기'); cmd = `"${path.resolve(arg('electron'))}" "${process.cwd()}"`; await open('실행 창에서 처음 켜기'); }
  await book.shot('first'); book.say(`    열린 창: ${(await hands.do('windows')).map((w) => `${w.title} [${w.app}]`).join(' / ')}`);

  if (arg('probe')) { await hands.eye(path.join(out, 'events.jsonl')).catch((e) => book.say(`    (글이 바뀌는 알림을 적지 못함: ${e.message})`)); await probe('막 켠 뒤'); }
  await part('first', '첫 화면을 탭으로 걷기', async () => {
    await walk('tab', 9, '탭'); await walk('shift+tab', 1, '시프트와 탭');
    await tabTo(/^지금 창 읽어 줘 버튼/); await calm(); await step('지금 창 읽어 줘 버튼에서 엔터', key('enter'), { least: 7000 }); await see();
  });
  await part('again', '창을 닫은 뒤', async () => {
    await loud(); await front(MALLO); await step('알트와 F4로 닫기 (처음 닫으면 계속 켜져 있다고 알린다)', key('alt+f4'), { least: 9000 }); await book.shot('closed');
    await front('notepad'); await page.eval('(() => { const s = mallo.platform.stt; window.__mouth = s.listen; s.listen = async () => ({ error: "nomic" }); return 1; })()');
    await step('마이크가 없을 때 메모장에서 단축키로 부르기', CALL, { least: 6000 }); await see(); await page.eval('mallo.platform.stt.listen = __mouth, mallo.autoListen = true, 1');
    await open('닫아 둔 말로를 실행 창에서 다시 열기'); await book.shot('again');
    await step('다시 닫기', key('alt+f4'), { least: 4000 });
  });
  await part('cover', '말로 창을 가리거나 내려 두거나 닫았다가 돌아와도, 창 안의 짧은 알림이 들리는지', async () => {
    const ME = { app: MALLO, title: '^말로$' }, NOTE = { app: 'notepad' }; if (!arg('probe')) await hands.eye(path.join(out, 'events.jsonl')).catch((e) => book.say(`    (글이 바뀌는 알림을 적지 못함: ${e.message})`));
    // 크롬은 화면 낭독기에게 속창(Chrome_RenderWidgetHostHWND)을 내밀고 그 이름으로 알린다. NVDA는 그 속창이 보일 때만 알림 칸을 읽는다
    const inner = async () => `속창 ${(await hands.do('kids', ME).catch((e) => [{ class: e.message }])).filter((k) => !/D3D/.test(k.class)).map((k) => `${k.class.replace('Chrome_RenderWidgetHostHWND', '')}${k.on ? '켜짐' : '꺼짐'}`).join(', ') || '없음'}`;
    const once = async (when) => {
      await front(MALLO, '^말로$'); await input(); const a = await inner();
      const r = await step(`${when}: 입력란에서 알림 칸에만 짧은 알림`, () => page.eval(`(() => { const a = document.getElementById('announce'); a.textContent = ''; setTimeout(() => { a.textContent = '따로 알리는 말이에요.'; setTimeout(() => { a.textContent = ''; }, 4000); }, 60); return 1; })()`), { least: 4600 });
      const ok = r.heard.some((x) => /따로 알리는/.test(x.text)); book.say(`    ${ok ? '들림' : '✖ 안 들림'}. ${a}`); return ok;
    };
    await once('막 켠 뒤'); await front('notepad'); await once('메모장에 다녀온 뒤');
    await front('notepad'); await hands.do('big', NOTE); await wait(3000); book.say(`    꽉 채운 메모장이 가린 동안: ${await inner()}`); await once('꽉 채운 메모장이 다 가렸다가 돌아온 뒤'); await hands.do('back', NOTE); await wait(800);
    await front(MALLO, '^말로$'); await hands.do('small', ME); await wait(2000); await once('내려 두었다가 돌아온 뒤');
    await hands.do('nudge', ME); await wait(800); await once('밖에서 창 크기를 한 점 바꿨다 되돌린 뒤');
    await key('alt+f4')(); await wait(2500); await once('알트와 F4로 닫았다가 다시 연 뒤');
    await hands.do('wake', ME); await wait(800); await once('밖에서 숨은 속창을 다시 켠 뒤');
    await front('notepad'); await call('뉴스 읽어 줘', { least: 9000 }); await once('메모장에서 불러 긴 답을 들은 뒤');
    await quit(); await front('notepad'); await run(hands, `${cmd} --quiet --remote-debugging-port=${PORT}`); await wait(9000); page = await inside(PORT); await mouth(); await front('notepad'); await call('뉴스 읽어 줘', { least: 11000 }); await once('창 없이 켜고, 메모장에서 처음 불러 긴 답을 들은 뒤');
  });
  await part('start', '끄고 다시 켜기를 되풀이 (켤 때마다 인사만 한 번 읽는지)', async () => { for (let i = 1; i <= 4; i++) { await quit(); await open(`다시 켜기 ${i}`); } });
  await part('leave', '켜자마자 다른 창으로 가기 (시키지도 않은 일이 끝났다고 알리지 않는지, 첫 부름이 먹히지 않는지)', async () => {
    await quit(); await front('notepad');
    await step('켜고, 말로 창이 뜨자마자 메모장으로 가기', async () => { await run(hands, `${cmd} --remote-debugging-port=${PORT}`); for (let i = 0; i < 1200 && !APP.test((await hands.front()).app); i++) await wait(50); await hands.do('raise', { app: 'notepad' }); }, { least: 20000, quiet: 5000, most: 90000 });
    page = await inside(PORT); await mouth(); await see(); await call('지금 몇 시야'); await goOn();
  });
  await part('short', '메모장에서 부르고 짧은 답 듣기', async () => { await front('notepad'); await call('지금 몇 시야'); await book.shot('short'); await goOn(); });
  await part('long', '메모장에서 부르고 긴 답 듣기', async () => {
    await front('notepad'); await call('뉴스 읽어 줘', { least: 11000 }); await book.shot('long'); await walk('down', 2); await back(); await goOn();
    await step('알트와 탭으로 말로에 돌아가 보기', key('alt+tab'), { least: 3000 }); await step('다시 알트와 탭', key('alt+tab'), { least: 2500 }); await front('notepad');
    await call('오늘 수원 날씨', { least: 11000 }); await back(); await goOn();
    await call('뉴스 읽어 줘', { more: ', 듣다가 바로 ESC', then: async () => { for (let i = 0; i < 40 && !APP.test((await hands.front()).app); i++) await wait(300); await wait(2500); await hands.key('esc'); } }); await goOn();
  });
  await part('ask', '메모장에서 부르고 되묻는 말 듣기', async () => {
    await front('notepad'); await call('내일 부산 가는 기차 알아봐 줘', { least: 18000 }); await book.shot('ask'); await walk('tab', 3, '탭');
    await step('ESC 한 번', ESC, { least: 3000 }); await see(); if (APP.test((await hands.front()).app)) { await step('ESC 한 번 더', ESC, { least: 2500 }); await see(); } await goOn();
    await front('notepad'); await call(['내일 부산 가는 기차 알아봐 줘', '아니요'], { least: 18000 }); await back(); await goOn();
  });
  await part('notepad', '메모장을 읽고 누르기', async () => {
    const f = path.join(out, 'sample.txt'); fs.writeFileSync(f, `\ufeff${Array.from({ length: 80 }, (_, i) => `${i + 1}번째 줄. ${['수원', '부산', '대전', '광주'][i % 4]} 모임은 ${i % 12 + 1}월에 있어요.`).join('\r\n')}`); await run(hands, `notepad ${f}`); await wait(4000); await front('notepad', 'sample');
    await call('지금 창 읽어 줘', { least: 9000 }); await book.shot('notepad-read'); await walk('down', 2); await call('아래로 내려 줘', { least: 9000 }); await back();
    await call('아래로 내려 줘', { least: 9000 }); await back();
    const save = async () => { await step('다른 이름으로 저장 창 열기 (컨트롤, 시프트, S)', async () => { await hands.key('ctrl+shift+s'); for (let i = 0; i < 60 && (await hands.front()).class !== '#32770'; i++) await wait(300); }, { least: 4000 }); await hands.type('mallotest'); await calm(); }; // 파일 이름 칸에 커서가 있다. 메모장이 바쁘면 창이 늦게 뜬다
    await save(); await call('저장 버튼 어디 있어'); await book.shot('notepad-aim'); await step('스페이스', key('space'), { least: 3000 }); book.say(`    저장된 파일: ${fs.existsSync(path.join(out, 'mallotest.txt')) ? '있음' : '없음'}`); await book.shot('notepad-saved');
    if (!/^#32770$/.test((await hands.front()).class)) await save(); await call(['취소 버튼 눌러 줘', '네'], { least: 11000 }); await book.shot('notepad-cancel'); await shut();
  });
  await part('edge', '엣지를 읽고 누르기', async () => {
    await shut(); const more = '--no-first-run --no-default-browser-check --disable-sync --new-window';
    await step('엣지에서 시험용 쪽 열기 (다 읽기 전에 컨트롤로 멈춤)', async () => { await run(hands, `${hands.plain ? 'cmd /c start msedge' : 'msedge'} --user-data-dir=${path.resolve(out, '..', 'edge')} ${more} http://127.0.0.1:${site.address().port}/`); await wait(12000); await hands.key('ctrl'); }, { least: 13000 }); await front('msedge', '시험 신청서'); await book.shot('edge'); logs.length = 0;
    await call('지금 창 읽어 줘', { least: 9000 }); await walk('down', 2); await call('취소 버튼 어디 있어', { more: ' (말로 창이 앞에 있을 때)', least: 9000 }); await step('스페이스', key('space'), { least: 1500 }); await told();
    await call('저장 버튼 어디 있어'); await book.shot('edge-aim'); await step('스페이스', key('space'), { least: 1500 }); await told();
    await call('자세한 안내 링크 어디 있어'); await step('엔터', key('enter'), { least: 1500 }); await told();
    await call(['안내 더 보기 버튼 눌러 줘', '혼자 있어요']); await told();
    await call('이름 칸 어디 있어'); await step('abc 치기', () => hands.type('abc'), { least: 1200 }); await told();
    await call('아래로 내려 줘', { least: 9000 }); await book.shot('edge-down'); await back(); await call('메모장으로 가 줘'); await goOn();
    for (let i = 0; i < 2; i++) await hands.do('small', { app: 'notepad' }); await front('msedge', '시험 신청서'); await call('메모장으로 가 줘', { more: ' (메모장은 내려 둔 채)' }); await goOn();
  });
  await part('openers', '메모장에서 설정 화면과 폴더를 열어 달라고 하기', async () => {
    await shut();
    for (const [i, t] of ['소리 설정 열어 줘', '다운로드 폴더 열어 줘'].entries()) { await front('notepad'); await call(t, { least: 12000 }); await book.shot(`open-${i}`); if (/^(CabinetWClass|ApplicationFrameWindow)$/.test((await hands.front()).class)) { await hands.key('alt+f4'); await calm({ least: 1500 }); } }
  });
  await part('wait', '답을 기다리는 동안 (AI 자리에 12초 걸리는 시험용 대답을 넣음)', async () => {
    const typing = async () => { await wait(4000); await hands.type('the quick brown fox jumps over the lazy dog', 260); }, away = async () => { await wait(5000); await hands.do('raise', { app: 'explorer', title: '^Public' }); }, again = async () => { await step(`[${(await hands.front()).title}] 다시 단축키로 부르기`, CALL, { least: 7000, quiet: 3000 }); await see(); };
    await shut(); await run(hands, 'C:\\Users\\Public', { as: null }); await wait(4000); // 다녀올 다른 창. 보통 권한으로 켰을 때는 이 창만 관리자 권한이다
    await front('notepad'); await brain(12000, SHORT); await call(JOB, { more: ', 가만히 기다리기', least: 20000 }); await goOn();
    await brain(12000, SHORT); await call(JOB, { more: ', 기다리는 동안 계속 쓰기', then: typing, least: 23000 }); await book.shot('typing'); await step('쓰기를 멈추고 6초 있기', null, { least: 6000 }); await again(); await goOn();
    await brain(12000, SHORT); await call(JOB, { more: ', 기다리는 동안 다른 창으로 가기', then: away, least: 22000 }); await again();
    await front('notepad'); await brain(12000, LONG); await call(JOB, { more: ', 기다리는 동안 다른 창으로 가기 (긴 답)', then: away, least: 22000 }); await again(); await book.shot('away-long'); await back();
    await front('notepad'); await brain(12000, LONG); await call(JOB, { more: ', 기다리는 동안 컨트롤 키 한 번 (긴 답)', then: async () => { await wait(7000); await hands.key('ctrl'); }, least: 21000 }); await back(); await goOn();
    await front(MALLO); await step('말로 창을 알트와 F4로 닫아 두기', key('alt+f4'), { least: 3000 }); await front('notepad'); await brain(12000, LONG); await call(JOB, { more: ', 말로 창을 닫아 둔 채, 기다리는 동안 컨트롤 키 한 번 (긴 답)', then: async () => { await wait(7000); await hands.key('ctrl'); }, least: 21000 }); await back(); await goOn();
    await front('notepad'); await brain(12000, ['ask_user', { question: '몇 시 기차로 할까요?', choices: ['아침 7시 기차', '아침 8시 기차'] }], SHORT); await call([JOB], { more: ', 기다리는 동안 계속 쓰기 (되묻는 말)', then: typing, least: 23000 }); await again(); await walk('tab', 1, '탭'); await page.eval('mallo.stop(true), 1'); await brain(); await calm();
  });
  await part('write', '말로 창에서 글로 부탁하기', async () => {
    await front(MALLO); await write('지금 몇 시야'); await write('오늘 수원 날씨', { least: 8000 }); await write('뉴스 읽어 줘', { least: 8000 }); await walk('down', 2);
    await brain(12000, SHORT); await write(JOB, { more: ', 답은 12초 뒤', least: 17000 }); await brain(12000, SHORT); await write(JOB, { more: ', 4초 뒤 ESC 한 번', then: async () => { await wait(4000); await hands.key('esc'); }, least: 7000 }); await brain();
    await write('내일 부산 가는 기차 알아봐 줘'); await tabTo(/^아니요 버튼/); await calm(); await step('아니요에서 엔터', key('enter'), { least: 4000 }); await see();
    await write('메모장 열어 줘', { least: 9000 });
  });
  await part('live', '말로 창 안에서 짧게 알리는 말 (알림 칸의 모양마다 NVDA가 읽는지)', async () => {
    await front(MALLO); await tabTo(/^말하기 버튼/); await calm(); let n = 0;
    for (const [name, a] of [['지금 모양'], ['aria-live만 (0.6.1)', { 'aria-live': 'polite' }], ['role=status만', { role: 'status' }], ['role=status, aria-live, aria-atomic=false', { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' }], ['aria-live, aria-atomic=true', { 'aria-live': 'polite', 'aria-atomic': 'true' }]]) {
      if (a) await page.eval(`(() => { const x = document.createElement('div'); x.id = 'announce'; x.className = 'sr'; for (const [k, v] of Object.entries(${JSON.stringify(a)})) x.setAttribute(k, v); document.getElementById('announce').replaceWith(x); return 1; })()`); await wait(1500);
      await step(`알림 칸: ${name}`, () => page.eval(`mallo.emit({ type: 'announce', text: '${++n}번째 알림이에요.' }), 1`), { least: 5500 });
    }
  });
  await part('things', '할 수 있는 일', async () => {
    const enter = async () => { await tabTo(/^할 수 있는 일 버튼/, 'shift+tab'); await calm(); await step('할 수 있는 일에서 엔터', key('enter'), { least: 1500 }); };
    await front(MALLO); await enter(); await book.shot('things'); await walk('tab', 4, '탭'); await step('ESC', ESC, { least: 1200 });
    await enter(); await tabTo(/^시간 버튼/); await calm(); await step('시간에서 엔터', key('enter'), { least: 4000 }); await see();
    await enter(); await tabTo(/^지금 창 읽기 버튼/); await calm(); await step('지금 창 읽기에서 엔터', key('enter'), { least: 6000 }); await see();
  });
  await part('settings', '설정', async () => {
    await front(MALLO); await tabTo(/^설정 버튼/, 'shift+tab'); await calm(); await step('설정에서 엔터', key('enter'), { least: 1500 }); await book.shot('settings'); await walk('down', 3);
    for (let i = 1; i <= 40; i++) { await step(`탭 ${i}`, key('tab'), { least: 600, quiet: 800 }); const f = ear.focus(); if (/^대화로 돌아가기/.test(f.name)) break; if (/COLLAPSED/.test(f.states) && !/콤보/.test(f.role)) await step('  엔터로 펼치기', key('enter'), { least: 800, quiet: 800 }); }
    await tabTo(/^말로를 부르는 단축키/, 'shift+tab'); await calm(); await step('단축키 상자에서 아래 화살표', key('down'), { least: 1500 }); await step('위 화살표로 되돌리기', key('up'), { least: 1500 }); await book.shot('settings-key');
    await step('ESC 한 번', ESC, { least: 1200 }); if (!/^설정 버튼/.test(where())) await step('ESC 한 번 더', ESC, { least: 1200 }); await see();
  });
  await part('quiet', '컴퓨터를 켤 때 함께 켜진 것처럼, 창 없이 켜기', async () => {
    await quit(); await front('notepad'); await step('창 없이 켜기 (--quiet)', () => run(hands, `${cmd} --quiet --remote-debugging-port=${PORT}`), { least: 9000 }); page = await inside(PORT); await mouth(); await see();
    await front('notepad'); await call('지금 몇 시야'); await goOn(); await call('뉴스 읽어 줘', { least: 11000 }); await book.shot('quiet'); await back(); await goOn();
  });
  await part('connect', 'AI 연결을 마치면 말로로 돌아오는지', async () => {
    await front(MALLO); await write('AI 연결해 줘', { least: 9000, quiet: 5000 });
    for (const pick of ['처음이에요', '무료', '네']) { await tabTo(new RegExp(`^${pick} 버튼`)); await calm(); await step(`${pick}에서 엔터`, key('enter'), { least: pick === '네' ? 15000 : 9000, quiet: 5000, most: 90000 }); await see(); }
    await book.shot('login'); // 로그인은 하지 않는다. 로그인을 마치면 인터넷 창이 말로의 임시 문을 두드린다. 그 문만 두드려, 말로가 앞으로 오는지 본다
    const ports = ps('Get-NetTCPConnection -State Listen | Where-Object { (Get-Process -Id $_.OwningProcess).ProcessName -match "^(mallo|electron)$" } | ForEach-Object LocalPort').split(/\s+/).filter((p) => p && +p !== PORT); book.say(`    임시 문: ${ports}`);
    await hands.key('ctrl+l'); await wait(800); await hands.text(`localhost:${ports[0]}/callback?error=cancelled`); await wait(400); await calm();
    await step('로그인을 마치지 않고 돌아온 척하기 (인터넷 창에서 엔터)', key('enter'), { least: 9000, quiet: 4000 }); await see(); await book.shot('back'); await page.eval('mallo.stop(true), 1'); await calm();
  });
  if (arg('wav')) {
    await part('mic', '진짜로 말해 보기 (마이크 자리에 "지금 몇 시야"라고 녹음한 음성을 넣음)', async () => {
      await quit(); // 마이크 자리에 녹음한 말을 넣고 다시 켠다. 부를 때마다 녹음이 처음부터 나온다
      const [exe, ...rest] = cmd.match(/"[^"]+"|\S+/g), lnk = link('mallo-mic', exe.replaceAll('"', ''), [...rest, `--remote-debugging-port=${PORT}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${path.resolve(arg('wav'))}%noloop`].join(' '));
      await step('마이크가 있는 것처럼 켜기', async () => { const t = Date.now(); await run(hands, lnk, { as: null }); for (let i = 0; i < 120 && !ear.since(t).some((e) => e.k === '초점' && APP.test(e.app)); i++) await wait(500); }, { least: 5000, quiet: 4000, most: 120000 }); page = await inside(PORT); await see();
      for (let i = 0; i < 2; i++) { await front('notepad'); await call('지금 몇 시야', { more: ' (진짜 소리)', least: 13000 }); await goOn(); }
    });
    await part('ime', '한글 입력기로 쓰기', async () => {
      const typed = () => page.eval('({ value: document.getElementById("text").value, asked: [...document.querySelectorAll("#log h2")].slice(-3).map((x) => x.textContent) })');
      await front(MALLO); await input(); await step('한영 키', key('hangul'), { least: 1200 });
      await step('"지금 몇 시야"를 한글 입력기로 쓰기', async () => { for (const k of 'wlrma auc tldi') { await hands.key(k === ' ' ? 'space' : k); await wait(120); } }, { least: 1500 }); book.say(`    입력란: ${JSON.stringify(await typed())}`);
      await step('바로 엔터', key('enter'), { least: 4000 }); book.say(`    입력란: ${JSON.stringify(await typed())}`); await see();
    });
  }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; await book.shot('error'); } finally {
  try { for (const f of ps('Get-ChildItem $env:APPDATA -Recurse -Depth 2 -Filter mallo.log -ErrorAction SilentlyContinue | ForEach-Object FullName').split(/\r?\n/).filter(Boolean)) fs.copyFileSync(f, path.join(out, 'mallo.log')); } catch (e) { console.log('기록을 못 가져옴', e.message); }
  ear.quit(); hands.close(); page?.close(); site.close(); site.closeAllConnections(); setTimeout(() => process.exit(), 5000).unref();
}
