// 말로 컴퓨터판을 진짜 NVDA로, 키보드만으로 써 보고 들리는 말을 그대로 적는다. 윈도우에서만 돈다.
// 사용: node tests/nvda/app.mjs --nvda <NVDA 폴더> (--installer <설치 파일> | --electron <electron.exe>) [--out 폴더] [--only first,ask,...]
//  --wav 음성 파일을 주면 마이크 자리에 넣어 말로 부탁해 보고, 한글 입력기로도 써 본다(먼저 korean.ps1)
//  --installer 공개된 설치 파일을 깔아서 쓴다 / --electron 저장소 소스를 그대로 켠다(먼저 npm run bundle)
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { Hands, Book, startNvda, inside, run, notepad, wait } from './win.mjs';
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; };
const out = path.resolve(arg('out') ?? 'nvda-out'); fs.mkdirSync(out, { recursive: true }); const only = arg('only')?.split(','), want = (k) => !only || only.includes(k);
const ps = (c) => execFileSync('pwsh', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); ${c}`], { encoding: 'utf8' }).trim();
const hands = new Hands(); await hands.ready;
const env = await hands.do('env'); await hands.do('lock', { ms: 200000 }); // 보통 윈도우의 값. 시험하는 곳은 이 값이 다르다
const ear = await startNvda(path.resolve(arg('nvda')), out), book = new Book(out, ear, hands), step = (...a) => book.step(...a);
const PORT = 9333, APP = /^(mallo|electron)$/i; let cmd, page;
const calm = (o) => ear.settle(Date.now(), { least: 200, quiet: 900, ...o });
const where = () => { const f = ear.focus(); return `${(f?.name ?? '').trim()} ${f?.role}`; };
/** 탭을 눌러 그 자리까지 간다. 몇 번 눌렀는지 돌려준다 */
async function tabTo(re, key = 'tab', max = 30) { for (let i = 0; i <= max; i++) { if (re.test(where())) return i; await hands.key(key); await wait(400); } throw new Error(`탭으로 가지 못함: ${re}. 지금은 ${where()}`); }
const browsing = () => ear.read().findLast((e) => e.k === '효과음' && /^(focus|browse)Mode/.test(e.name))?.name === 'browseMode.wav';
const input = async () => { const n = await tabTo(/^메시지 입력 입력란/); await calm(); if (n) book.say(`    (입력란까지 탭 ${n}번)`); if (browsing()) { await hands.key('enter'); await calm(); } };
/** 입력란에 쓰고 엔터 */
async function ask(text, o = {}) { await input(); await hands.text(text); await wait(500); return step(`"${text}" 쓰고 엔터`, () => hands.key('enter'), { least: 4000, quiet: 2500, ...o }); }
const see = async (name = '') => book.say(`    말로 안${name ? `(${name})` : ''}: ${JSON.stringify(await page.eval(`({ reader: mallo.speaker.reader, state: document.documentElement.dataset.state, active: document.activeElement?.textContent?.trim().slice(0, 60) || document.activeElement?.id, hasFocus: document.hasFocus(), last: [...document.querySelectorAll('#log .turn')].at(-1)?.innerText.slice(0, 200) })`))}`);
const front = async (app) => { for (let i = 0; i < 5; i++) { await hands.do('raise', { app }); await wait(700); if (new RegExp(app, 'i').test((await hands.front()).app)) return; } throw new Error(`${app}을 앞으로 가져오지 못함`); };
const MALLO = '^(mallo|electron)$';
async function open(name, more = '') {
  await step(name, async () => { const t = Date.now(); await run(hands, `${cmd} --remote-debugging-port=${PORT} ${more}`.trim()); for (let i = 0; i < 120 && !ear.since(t).some((e) => e.k === '초점' && APP.test(e.app)); i++) await wait(500); }, { least: 5000, quiet: 4000, most: 120000 });
  page = await inside(PORT); await see();
}
/** 한 갈래. 막히면 적고 화면을 찍은 뒤 다음 갈래로 간다 */
async function part(key, title, fn) {
  if (!want(key)) return; book.head(title);
  try { await fn(); } catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; await book.shot(`error-${key}`); try { await front(MALLO); await hands.key('esc'); await hands.key('esc'); await calm(); } catch { /* 다음 갈래에서 다시 본다 */ } }
}
/** 막 깔린 윈도우 11은 한동안 방해 금지가 켜져 있어 알림이 뜨지 않는다. 알림 창을 열어 끈다 */
const loud = async () => {
  if (+(env.os.match(/10\.0\.(\d+)/)?.[1] ?? 0) < 22000) return;
  await step('알림 창(윈도우와 N)에서 방해 금지 끄기', async () => { await hands.key('win+n'); await wait(3000); for (let i = 0; i < 12 && !/disturb|방해/i.test(where()); i++) { await hands.key('tab'); await wait(600); } if (/disturb|방해/i.test(where())) { await hands.key('space'); await wait(1200); } await hands.key('esc'); }, { least: 1500, soft: true }); await book.shot('loud');
};
const close = async () => { page?.close(); page = null; await front(MALLO); await step('알트와 F4로 닫기', () => hands.key('alt+f4'), { least: 2500 }); };

try {
  book.say(`# NVDA로 말로 써 보기 (${new Date().toISOString()})\n${JSON.stringify(env)}\n앞 창 막는 시간: ${(await hands.do('env')).lockMs}, NVDA가 켜진 뒤 윈도우의 화면 낭독기 표시: ${(await hands.do('env')).reader}`);
  await step('메모장 열기', () => notepad(hands), { least: 4000 });
  if (arg('installer')) {
    if (want('web')) {
      book.head('인터넷에서 받은 설치 파일을 열면'); const f = path.resolve(path.dirname(arg('installer')), 'mallo.exe'); fs.copyFileSync(arg('installer'), f); fs.writeFileSync(`${f}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n');
      const r = await step('설치 파일 실행 (엔터)', () => run(hands, f), { least: 12000, quiet: 5000 }); await book.shot('web'); book.say(`    서명: ${ps(`(Get-AuthenticodeSignature '${f}').Status`)}`);
      if (!/^mallo$/i.test(r.front.app)) { for (let i = 1; i <= 4; i++) await step(`탭 ${i}번`, () => hands.key('tab'), { least: 700, quiet: 900 }); await step('Esc로 닫기', () => hands.key('esc'), { least: 1500 }); } else ps('Stop-Process -Name mallo -Force'); // 경고 없이 설치가 시작되면 멈추고, 아래에서 처음부터 한다
    }
    book.head('설치하고 처음 켜기');
    await step('설치 파일 실행 (엔터). 설치가 끝나면 말로가 저절로 켜진다', async () => { const t = Date.now(); await run(hands, path.resolve(arg('installer'))); for (let i = 0; i < 1300 && !ear.since(t).some((e) => e.k === '초점' && APP.test(e.app)); i++) await wait(500); }, { least: 5000, quiet: 6000, most: 700000 });
    cmd = `"${ps('(Get-ChildItem "$env:LOCALAPPDATA\\Programs" -Recurse -Filter Mallo.exe)[0].FullName')}"`;
  } else {
    book.head('저장소 소스로 처음 켜기'); cmd = `"${path.resolve(arg('electron'))}" "${process.cwd()}"`; await open('실행 창에서 열기');
  }
  await book.shot('first'); book.say(`    열린 창: ${(await hands.do('windows')).map((w) => `${w.title} [${w.app}]`).join(' / ')}`);
  if (want('first')) {
    for (let i = 1; i <= 7; i++) await step(`탭 ${i}번`, () => hands.key('tab'), { least: 700, quiet: 900 });
    for (let i = 1; i <= 2; i++) await step(`시프트와 탭 ${i}번`, () => hands.key('shift+tab'), { least: 700, quiet: 900 });
    await close(); await open('두 번째로 켜기'); await book.shot('second');
  } else if (arg('installer')) { await close(); await open('두 번째로 켜기'); }

  await part('hint', '첫 화면에서 "오늘 날씨 알려 줘" 버튼', async () => { await tabTo(/^오늘 날씨 알려 줘 버튼/); await calm(); await step('오늘 날씨 알려 줘에서 엔터', () => hands.key('enter'), { least: 8000, quiet: 3000 }); await see(); });
  await part('ask', '글로 부탁하기', async () => {
    await ask('지금 몇 시야'); await see(); await step('답을 들은 뒤 탭', () => hands.key('tab'), { least: 700, quiet: 900 });
    await ask('오늘 수원 날씨', { least: 8000, quiet: 3000 }); await see(); await book.shot('weather');
    await step('아래 화살표', () => hands.key('down'), { least: 700, quiet: 900 }); await step('아래 화살표', () => hands.key('down'), { least: 700, quiet: 900 });
    await ask('뉴스 읽어 줘', { least: 8000, quiet: 3000 }); await see(); await book.shot('news');
    for (let i = 1; i <= 4; i++) await step(`아래 화살표 ${i}`, () => hands.key('down'), { least: 700, quiet: 900 });
    await step('뉴스를 듣다가 탭', () => hands.key('tab'), { least: 700, quiet: 900 });
    await ask('도와줘'); await see(); for (let i = 1; i <= 9; i++) await step(`아래 화살표 ${i}`, () => hands.key('down'), { least: 700, quiet: 900 });
  });
  await part('job', '오래 걸리는 일 (AI 자리에 시험용 대답을 넣음)', async () => {
    const job = '내일 부산 가는 기차 찾아 줘', type = async () => { await input(); await hands.text(job); await wait(400); };
    await page.eval(`mallo.ai = { chat: () => new Promise((r) => setTimeout(() => r({ tool_calls: [{ id: '1', function: { name: 'finish', arguments: JSON.stringify({ summary: '내일 부산 가는 기차는 오전에 세 대 있어요.', private: false }) } }] }), 12000)) }, 1`);
    await type(); await step(`"${job}" 쓰고 엔터, 답은 12초 뒤`, () => hands.key('enter'), { least: 16000, quiet: 3000 }); await see();
    await type(); await step('다시 부탁하고 3초 뒤 ESC 한 번', async () => { await hands.key('enter'); await wait(3000); await hands.key('esc'); }, { least: 5500, quiet: 2000 }); await see(); await step('ESC 한 번 더', () => hands.key('esc'), { least: 2500 }); await see();
    await page.eval('mallo.stop(),1'); await calm(); await type(); await step('부탁하고 알트와 탭으로 메모장에 가서 답을 기다리기', async () => { await hands.key('enter'); await wait(2500); await hands.key('alt+tab'); }, { least: 22000, quiet: 3000 }); await see(); await book.shot('job-behind');
    await step('알트와 탭으로 말로에 돌아가기', () => hands.key('alt+tab'), { least: 4000 }); await see(); await page.eval('mallo.stop(),mallo.ai = null,1'); await calm();
  });
  await part('confirm', '되묻기', async () => {
    await ask('내일 부산 가는 기차 알아봐 줘'); await see(); await book.shot('confirm');
    for (let i = 1; i <= 3; i++) await step(`탭 ${i}번`, () => hands.key('tab'), { least: 700, quiet: 900 });
    await tabTo(/^아니요 버튼/, 'shift+tab'); await calm(); await step('아니요에서 엔터', () => hands.key('enter'), { least: 3000 }); await see();
  });
  await part('things', '할 수 있는 일', async () => {
    book.say(`    (버튼까지 시프트와 탭 ${await tabTo(/^할 수 있는 일 버튼/, 'shift+tab')}번)`); await calm(); await step('할 수 있는 일에서 엔터', () => hands.key('enter'), { least: 1500 }); await book.shot('things');
    for (let i = 1; i <= 3; i++) await step(`탭 ${i}번`, () => hands.key('tab'), { least: 700, quiet: 900 });
    await step('Esc', () => hands.key('esc'), { least: 1200 }); await see();
    await step('다시 할 수 있는 일에서 엔터', () => hands.key('enter'), { least: 1500 }); await tabTo(/^시간 버튼/); await calm(); await step('시간에서 엔터', () => hands.key('enter'), { least: 3000 }); await see();
  });
  // 고칠 방법을 켜 있는 앱에 끼워 넣어 본다: 고르시면 화면이 바뀌기 전에 방금 하신 부탁("나: ...")으로 초점을 옮긴다
  await part('fix', '할 수 있는 일을 이렇게 고치면', async () => {
    await page.eval(`{ const land = () => { const h = [...document.querySelectorAll('#log h2')].at(-1); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }; for (const b of document.querySelectorAll('#easy button')) { const f = b.onclick; b.onclick = () => { f(); land(); }; } } 1`);
    await tabTo(/^할 수 있는 일 버튼/, 'shift+tab'); await hands.key('enter'); await wait(1500); await tabTo(/^시간 버튼/); await calm(); await step('시간에서 엔터', () => hands.key('enter'), { least: 3000 }); await see();
  });
  await part('settings', '설정', async () => {
    book.say(`    (버튼까지 시프트와 탭 ${await tabTo(/^설정 버튼/, 'shift+tab')}번)`); await calm(); await step('설정에서 엔터', () => hands.key('enter'), { least: 1500 }); await book.shot('settings');
    for (let i = 1; i <= 4; i++) await step(`아래 화살표 ${i}`, () => hands.key('down'), { least: 700, quiet: 900 });
    for (let i = 1; i <= 7; i++) { const r = await step(`탭 ${i}번`, () => hands.key('tab'), { least: 700, quiet: 900 }); if (/버튼 축소됨$/.test(r.heard.map((x) => x.text).join(' '))) await step('  엔터로 펼치기', () => hands.key('enter'), { least: 900, quiet: 900 }); }
    await tabTo(/콤보상자$/, 'shift+tab'); await calm(); await step('선택 상자에서 아래 화살표', () => hands.key('down'), { least: 900, quiet: 900 }); await step('위 화살표로 되돌리기', () => hands.key('up'), { least: 900, quiet: 900 });
    await step('선택 상자에서 Esc 한 번', () => hands.key('esc'), { least: 1000 }); await step('Esc 한 번 더', () => hands.key('esc'), { least: 1000 }); await see();
  });
  await part('front', '메모장을 앞에 두고 부르기', async () => {
    await front('notepad'); await calm(); await hands.text('a'); await calm();
    await step('메모장에서 컨트롤, 시프트, 스페이스 (마이크 없음)', () => hands.key('ctrl+shift+space'), { least: 6000 }); await see(); await book.shot('hotkey');
    await step('메모장이 앞에 있는 동안 "지금 몇 시야"의 답이 도착', () => page.eval('mallo.hear("지금 몇 시야"),1'), { least: 8000 }); await see(); await book.shot('behind');
    await step('메모장이 앞에 있는 동안 뉴스가 도착', () => page.eval('mallo.hear("뉴스 읽어 줘"),1'), { least: 10000 }); await see();
    await step('메모장이 앞에 있는 동안 되묻기가 도착', () => page.eval('mallo.hear("내일 부산 가는 기차 알아봐 줘"),1'), { least: 8000 }); await see();
    await loud(); await front('notepad'); await calm();
    for (const [i, kind] of ['done', 'ask', 'done'].entries()) { await step(`말로가 뒤에 있을 때 보내는 알림 ${i + 1} (${kind})`, () => page.eval(`mallo.platform.notice.show("${kind}")`), { least: 9000 }); await book.shot(`notice${i + 1}`); }
    await step('알트와 탭으로 말로에 돌아가기', () => hands.key('alt+tab'), { least: 4000 }); await see(); await page.eval('mallo.stop(),1'); await calm({ quiet: 2000 });
    await front('notepad'); await calm(); await step('이미 켜 있는 말로를 실행 창에서 다시 열기', () => run(hands, cmd), { least: 7000, quiet: 3000 }); await see();
  });
  await part('connect', 'AI 연결', async () => {
    await front(MALLO); await ask('AI 연결해 줘', { least: 9000, quiet: 5000 }); await see();
    for (const pick of ['처음이에요', '무료', '네']) { await tabTo(new RegExp(`^${pick} 버튼`)); await calm(); if (pick === '네') { await see('로그인 직전'); await book.shot('before-login'); } await step(`${pick}에서 엔터`, () => hands.key('enter'), { least: pick === '네' ? 15000 : 9000, quiet: 5000, most: 90000 }); await see(); }
    await book.shot('login'); // 로그인은 하지 않는다
    await step('알트와 탭으로 말로에 돌아가기', () => hands.key('alt+tab'), { least: 4000 }); await see();
    await step('알트와 탭으로 다시 인터넷 창', () => hands.key('alt+tab'), { least: 4000 });
    // 로그인을 마치면 인터넷 창이 말로의 임시 문을 두드린다. 로그인 없이 그 문만 두드려, 말로가 앞으로 오는지 본다
    const ports = ps('Get-NetTCPConnection -State Listen | Where-Object { (Get-Process -Id $_.OwningProcess).ProcessName -match "^(mallo|electron)$" } | ForEach-Object LocalPort').split(/\s+/).filter((p) => p && +p !== PORT); book.say(`    임시 문: ${ports}`);
    await hands.key('ctrl+l'); await wait(800); await hands.text(`localhost:${ports[0]}/callback?error=cancelled`); await wait(400); await calm();
    await step('로그인을 마치지 않고 돌아온 척하기 (인터넷 창에서 엔터)', () => hands.key('enter'), { least: 9000, quiet: 4000 }); await see(); await book.shot('back');
  });
  if (arg('wav')) {
    await part('ime', '한글 입력기로 쓰기', async () => {
      const typed = () => page.eval('({ value: document.getElementById("text").value, asked: [...document.querySelectorAll("#log h2")].slice(-3).map((x) => x.textContent) })');
      await front(MALLO); await input(); await step('한영 키', () => hands.key('hangul'), { least: 1200 });
      await step('"지금 몇 시야"를 한글 입력기로 쓰기', async () => { for (const k of 'wlrma auc tldi') { await hands.key(k === ' ' ? 'space' : k); await wait(120); } }, { least: 1500 }); book.say(`    입력란: ${JSON.stringify(await typed())}`);
      await step('바로 엔터', () => hands.key('enter'), { least: 4000 }); book.say(`    입력란: ${JSON.stringify(await typed())}`); await see(); await book.shot('ime');
      if ((await typed()).value) await step('엔터 한 번 더', () => hands.key('enter'), { least: 4000 }); book.say(`    입력란: ${JSON.stringify(await typed())}`);
    });
    /** 마이크 자리에 녹음한 말을 넣고 다시 켠다. 부를 때마다 녹음이 처음부터 나온다 */
    const openMic = async () => {
      await front(MALLO); await close();
      const link = path.resolve('mallo-mic.lnk'), [exe, ...rest] = cmd.match(/"[^"]+"|\S+/g), old = cmd; ps(`$l = (New-Object -ComObject WScript.Shell).CreateShortcut('${link}'); $l.TargetPath = ${exe.replaceAll('"', "'")}; $l.Arguments = '${[...rest, `--remote-debugging-port=${PORT}`, '--inspect=9229', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${path.resolve(arg('wav'))}%noloop`].join(' ')}'; $l.Save()`);
      cmd = link; try { await open('마이크가 있는 것처럼 켜기'); } finally { cmd = old; }
    };
    /** 메모장에 쓰다가 단축키로 부르고 말한다 */
    const call = async (more = '') => { await front('notepad'); await hands.key('end'); await hands.type('a'); await calm(); await step(`메모장에서 컨트롤, 시프트, 스페이스로 부르고 "지금 몇 시야"라고 말하기${more}`, () => hands.key('ctrl+shift+space'), { least: 14000, quiet: 4000 }); await see(); };
    /** 하던 글을 이어서 써 본다 */
    const goOn = async () => { const before = await hands.written(); await step('이어서 bc 치기', () => hands.type('bc'), { least: 1200 }); book.say(`    메모장의 글: "${before}" -> "${await hands.written()}"`); };
    await part('mic', '말로 부탁하기 (마이크 자리에 "지금 몇 시야"라고 녹음한 음성을 넣음)', async () => {
      await openMic(); await tabTo(/^말하기 버튼/); await calm(); await step('말하기에서 엔터 치고 "지금 몇 시야"라고 말하기', () => hands.key('enter'), { least: 14000, quiet: 4000 }); await see();
      await call(); await book.shot('mic-behind'); await goOn(); await step('알트와 탭으로 말로에 돌아가기', () => hands.key('alt+tab'), { least: 4000 }); await see();
    });
    // ── 고칠 방법을 켜 있는 앱에 끼워 넣어 본다. 제품 코드는 그대로다
    await part('fore', '이렇게 고치면 (가): 단축키를 누른 순간 말로 창을 앞으로, ESC는 쓰시던 창으로', async () => {
      await openMic(); const main = await inside(9229, () => true);
      await main.eval(`{ const { globalShortcut } = process.mainModule.require('electron'), w = global.mainWin; let came = false; globalShortcut.unregister('Control+Shift+Space');
        globalShortcut.register('Control+Shift+Space', () => { if (!w.isFocused()) { came = true; if (global.talkFirst) w.webContents.executeJavaScript('document.getElementById("talk").focus({ preventScroll: true })'); if (w.isMinimized()) w.restore(); w.show(); w.focus(); } w.webContents.send('shortcut'); });
        w.webContents.on('before-input-event', (_, i) => { if (came && i.type === 'keyDown' && i.key === 'Escape') { came = false; w.blur(); } }); } 1`);
      for (const talk of [false, true]) { await main.eval(`global.talkFirst = ${talk}, 1`); await call(talk ? ' (초점을 말하기 버튼에 옮겨 두고 앞으로)' : ''); await book.shot(`fore-${talk}`); await step('ESC로 돌아가기', () => hands.key('esc'), { least: 2500 }); await goOn(); }
      main.close();
    });
    await part('own', '이렇게 고치면 (라): 말로 창이 앞에 없을 때만 말로 목소리로 읽기', async () => {
      await openMic();
      await page.eval(`{ const sp = speechSynthesis.speak.bind(speechSynthesis); window.__own = []; speechSynthesis.speak = (u) => { const o = { text: u.text, voice: u.voice?.name, at: Date.now() }; __own.push(o); for (const k of ['start', 'end', 'error']) u.addEventListener(k, (e) => { o[k] = e.error ?? Date.now() - o.at; }); sp(u); };
        const r = mallo.platform.reader, on = r.on; r.on = async () => document.hasFocus() && on(); for (const k of ['focus', 'blur']) addEventListener(k, () => mallo.setVoice(mallo.voice, false)); } 1`);
      const own = async () => book.say(`    말로가 제 목소리로 읽은 글: ${JSON.stringify(await page.eval('__own.splice(0)'))}`);
      await call(); await own(); await goOn();
      for (const t of ['뉴스 읽어 줘', '내일 부산 가는 기차 알아봐 줘']) { await step(`메모장이 앞에 있는 동안 "${t}"의 답이 도착`, () => page.eval(`mallo.hear(${JSON.stringify(t)}),1`), { least: 14000 }); await see(); await own(); }
      await step('알트와 탭으로 말로에 돌아가기', () => hands.key('alt+tab'), { least: 5000 }); await see(); await own();
    });
  }
  if (page) { await front(MALLO); await close(); }
  if (want('closed')) { book.head('말로를 닫은 뒤'); await front('notepad'); await calm(); await step('메모장에서 컨트롤, 시프트, 스페이스', () => hands.key('ctrl+shift+space'), { least: 5000 }); }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; await book.shot('error'); } finally { ear.quit(); hands.close(); page?.close(); }
