// 말로 맥판을 진짜 보이스오버로, 키보드만으로 써 보고 들리는 말을 그대로 적는다. 깃허브의 맥에서만 돈다(먼저 ready.sh).
// 사용: node tests/voiceover/app.mjs (--app /Applications/Mallo.app | --source) [--out 폴더] [--only ear,first,weather,...] [--mic BlackHole: 스피커 소리가 마이크로 들어가게] [--sec 430] [--models 소리 알아듣기 모델 폴더]
//  --app 공개된 앱을 켠다 / --source 이 저장소의 소스를 일렉트론으로 켠다(먼저 npm run bundle)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Hands, Sound, Ear, Book, startVO, stopVO, inside, memo, writer, osa, sh, wait, flat } from './mac.mjs';
if (process.env.GITHUB_ACTIONS !== 'true') { console.error('깃허브의 맥에서만 돌립니다. 쓰시는 맥의 보이스오버를 켜지 않으려고 막았습니다.'); process.exit(1); }
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]?.startsWith('--') ? '' : process.argv[i + 1] ?? ''; };
const out = path.resolve(arg('out') || 'vo-out'); fs.mkdirSync(out, { recursive: true }); const only = arg('only')?.split(',').filter(Boolean), want = (k) => !only?.length || only.includes(k);
const src = process.argv.includes('--source'), PORT = 9333, APP = src ? 'com.github.Electron' : 'kr.mallo.app', EDIT = 'com.apple.TextEdit', until = Date.now() + (+arg('sec') || 430) * 1000;
const hands = new Hands(); await hands.ready; const sound = new Sound(path.join(out, 'sound.wav')), ear = new Ear(hands, sound), book = new Book(out, 'voiceover-app', ear, hands), step = (...a) => book.step(...a);
let page, data;
const calm = (o) => ear.settle(Date.now(), { least: 200, quiet: 900, ...o });
const now = () => page.eval(`(() => { const e = document.activeElement; return { tag: e?.tagName, name: (e?.labels?.[0]?.textContent || e?.getAttribute?.('aria-label') || e?.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 70) }; })()`);
/** 탭을 눌러 그 자리까지 간다. 몇 번 눌렀는지 돌려준다 */
async function tabTo(re, key = 'tab', max = 30) { let v; for (let i = 0; i <= max; i++) { v = await now(); if (re.test(v.name) && !/^(BODY|MAIN)$/.test(v.tag)) return i; await hands.key(key); await wait(250); } throw new Error(`탭으로 가지 못함: ${re}. 지금은 ${JSON.stringify(v)}`); }
const input = async () => { const n = await tabTo(/^메시지 입력/); await calm(); if (n) book.say(`    (입력란까지 탭 ${n}번)`); };
/** 입력란에 쓰고 엔터 */
async function ask(text, o = {}) { await input(); await hands.text(text); await wait(600); await calm(); return step(`"${text}" 쓰고 엔터`, () => hands.key('enter'), { least: 3500, quiet: 2500, ...o }); }
const see = async (name = '') => book.say(`    말로 안${name ? `(${name})` : ''}: ${JSON.stringify(await page.eval(`({ reader: mallo.speaker.reader, state: document.documentElement.dataset.state, at: document.activeElement?.tagName, active: document.activeElement?.textContent?.trim().slice(0, 60) || document.activeElement?.id, hasFocus: document.hasFocus(), last: [...document.querySelectorAll('#log .turn')].at(-1)?.innerText.slice(0, 400), choices: [...document.querySelectorAll('#choices button')].map((x) => x.textContent) })`))}`);
const cursor = () => (hands.ear === '오사스크립트' ? osa('tell application "VoiceOver" to return text under cursor of vo cursor') : hands.do('cursor')).then(flat, (e) => `(못 물음: ${e.message})`);
/** 보이스오버 키와 화살표로 그 자리까지 간다. 지나는 것마다 적는다 */
async function voTo(re, key = 'ctrl+alt+right', max = 14) { for (let i = 0; i <= max; i++) { if (re.test(await cursor())) return i; await step(`보이스오버 키와 ${/right/.test(key) ? '오른쪽' : '왼쪽'} 화살표 ${i + 1}번`, () => hands.key(key), { least: 700, quiet: 900 }); } throw new Error(`보이스오버 커서로 가지 못함: ${re}. 지금은 ${await cursor()}`); }
const go = async (bundle) => { for (let i = 0; i < 4; i++) { await hands.do('raise', { bundle }); await wait(500); if ((await hands.front()).bundle === bundle) return; } throw new Error(`${bundle}을 앞으로 가져오지 못함`); };
/** 마이크를 써도 되는지 맥이 묻는 창이 떠 있으면, 들리는 대로 가서 허용을 누른다 */
async function allow() {
  if ((await hands.front()).bundle !== 'com.apple.UserNotificationCenter') return;
  for (let i = 0; i < 4 && !/^(Allow|허용)(?! ?안)/.test(await cursor()); i++) await step('마이크를 묻는 창에서 보이스오버 키와 오른쪽 화살표', () => hands.key('ctrl+alt+right'), { least: 700, quiet: 900, most: 4000 });
  await step('허용에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 4500, quiet: 2500 }); await see();
}
/** 파인더에서 두 번 누른 것처럼 연다 */
async function open(name, { fresh = false, more = '' } = {}) {
  if (fresh || !data) data = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-vo-'));
  const cmd = src ? `open -n -a "${path.resolve('node_modules/electron/dist/Electron.app')}" --env MALLO_DATA="${data}" --args "${process.cwd()}" --remote-debugging-port=${PORT} ${more}` : `open -n -a "${path.resolve(arg('app'))}" --args --remote-debugging-port=${PORT} --user-data-dir="${data}" ${more}`;
  await step(name, async (t) => { const r = sh(cmd); if (r) book.say(`    ${r}`); for (let i = 0; i < 150 && !hands.all.some((e) => e.t >= t && e.k === '앞' && e.bundle === APP); i++) await wait(200); }, { least: 6000, quiet: 3500, most: 80000 });
  page = await inside(PORT); await see(); await allow();
}
const quit = async () => { page?.close(); page = null; await go(APP); await step('커맨드 Q로 끝내기', () => hands.key('cmd+q'), { least: 1500, quiet: 1200 }); for (let i = 0; i < 30 && /^\d/.test(sh(`pgrep -f -- "--remote-debugging-port=${PORT}"`)); i++) await wait(200); };
/** 한 갈래. 막히면 적고 화면을 찍은 뒤 다음 갈래로 간다. need: 이만큼(초) 남지 않았으면 건너뛴다 */
async function part(key, title, fn, need = 45) {
  if (!want(key)) return; if (Date.now() > until - need * 1000) return book.say(`\n(시간이 모자라 건너뜀: ${title})`); book.head(title);
  try { await fn(); } catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot(`error-${key}`); try { await go(APP); await hands.key('esc'); await hands.key('esc'); await calm(); } catch { /* 다음 갈래에서 다시 본다 */ } }
}
// 돌아다닐 때는 안내("이 버튼을 클릭하려면…")가 끝나기를 기다리지 않고 다음 글쇠를 누른다. 첫 번째만 끝까지 듣는다
const each = (i) => ({ least: 700, quiet: 800, most: i > 1 ? 4500 : 20000 });
const right = async (n) => { for (let i = 1; i <= n; i++) await step(`보이스오버 키와 오른쪽 화살표 ${i}번`, () => hands.key('ctrl+alt+right'), each(i)); };
const tabs = async (n) => { for (let i = 1; i <= n; i++) await step(`탭 ${i}번`, () => hands.key('tab'), each(i)); };

try {
  book.say(`# 보이스오버로 말로 써 보기 (${new Date().toISOString()})\n${sh('sw_vers').replace(/\s+/g, ' ')} · ${src ? `소스 ${sh('git rev-parse --short HEAD')}` : `공개된 판 ${sh(`defaults read "${path.resolve(arg('app'))}/Contents/Info" CFBundleShortVersionString`)}`}\n${JSON.stringify(await hands.do('env'))}`);
  if (arg('mic') != null) book.say(`    마이크: ${sh(`build/vo-hand --mic "${arg('mic')}"`)}`);
  await sound.start((t) => book.say(t)); await memo(hands, out); await step('보이스오버 켜기 (텍스트 편집기가 앞에 있음)', () => startVO(hands, (t) => book.say(t)), { least: 3000, quiet: 2500 }); book.shot('voiceover');

  await part('ear', '귀 시험: 글이 나온 때와 소리가 난 때', async () => {
    const say = (t) => osa(`tell application "VoiceOver" to output "${t}"`, 10);
    await step('보이스오버에게 한 문장을 시키기', () => say('내일 서울은 맑고 조금 따뜻해요. 우산은 챙기지 않으셔도 돼요.'), { least: 2000 });
    await step('긴 문장을 시키고 2초 뒤 컨트롤 키로 끊기', async () => { const p = say('가운데 끊어 볼 긴 문장이에요. 처음에는 산과 바다를 이야기하고, 그다음에는 시장과 골목을 이야기하고, 마지막에는 겨울밤을 이야기해요.'); await wait(2000); await hands.key('ctrl'); await p; }, { least: 3500, soft: true });
    book.say(`    보이스오버 커서 아래: ${await cursor()}`);
  });

  book.head('처음 켜기'); await open('말로를 처음 열기', { fresh: true }); book.shot('first'); book.say(`    보이스오버 커서 아래: ${await cursor()}`);
  await part('first', '처음 켠 화면에서 돌아다니기', async () => { await right(8); await tabs(7); });
  await part('weather', '날씨 묻기 (글로)', async () => {
    await ask('오늘 날씨', { least: 6000, quiet: 3000 }); await see(); book.shot('weather'); await allow(); await ask('수원', { least: 7000, quiet: 3000 }); await see(); await right(4); await tabs(2);
  });
  await part('ask', '글로 부탁하기', async () => { await ask('지금 몇 시야'); await see(); await ask('지금 몇 시야'); await see(); }); // 같은 물음을 다시: 같은 답이어도 다시 읽는지
  await part('front', '텍스트 편집기를 앞에 두고 부르기', async () => {
    const state = () => page.eval('document.documentElement.dataset.state'), at = () => hands.do('look', { bundle: EDIT }).then((v) => v.caret);
    await go(EDIT); await hands.key('cmd+up'); await hands.key('right', { times: 3 }); await hands.text('가'); await wait(300); await calm(); let st;
    await step('텍스트 편집기에서 컨트롤, 시프트, 스페이스 (처음)', async () => { await hands.key('ctrl+shift+space'); await wait(500); st = await state(); }, { least: 5000, quiet: 2000 }); book.say(`    누르고 0.5초 뒤 말로의 상태: ${st}\n    떠 있는 창: ${(await hands.do('windows')).slice(0, 5).join(' / ')}`); await see(); book.shot('hotkey');
    await allow();
    await page.eval('mallo.stop(),1'); await calm(); await go(EDIT); const c0 = await at();
    sh('build/vo-hand --mic BlackHole'); await step('텍스트 편집기에서 단축키를 누르고 "지금 몇 시야"라고 말하기 (마이크 자리에 다른 목소리)', async () => { await hands.key('ctrl+shift+space'); await wait(1100); sh('/usr/bin/say -v Yuna "지금 몇 시야"'); }, { least: 7000, quiet: 3000 }); sh('build/vo-hand --mic'); await see(); book.shot('called');
    await page.eval('mallo.stop(),1'); await calm(); await go(EDIT); await step('텍스트 편집기가 앞에 있는 동안 "지금 몇 시야"의 답이 도착', () => page.eval('mallo.hear("지금 몇 시야"),1'), { least: 5000 }); await see(); book.shot('behind');
    book.say(`    텍스트 편집기의 커서: ${JSON.stringify(c0)} -> ${JSON.stringify(await at())}`); await step('커맨드와 탭으로 말로에 돌아가기', () => hands.key('cmd+tab'), { least: 4000 }); await see(); await page.eval('mallo.stop(),1'); await calm();
    await go(EDIT); await step('컨트롤, 옵션, 시프트, 스페이스 (보이스오버의 마우스 누르기)', async () => { await hands.key('ctrl+alt+shift+space'); await wait(500); st = await state(); }, { least: 1500 }); book.say(`    말로의 상태: ${st}`); await go(APP); await calm();
  }, 75);
  await part('confirm', '되묻기', async () => {
    await ask('내일 부산 가는 기차 알아봐 줘'); await see(); book.shot('confirm');
    book.say(`    (보이스오버 키와 오른쪽 화살표 ${await voTo(/^네(,| 버튼|$)/)}번 만에 "네")`); await voTo(/^아니요/); await step('아니요에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 3000 }); await see();
    await ask('내일 부산 가는 기차 알아봐 줘'); await tabs(2); await tabTo(/^아니요/, 'shift+tab'); await calm(); await step('아니요에서 스페이스', () => hands.key('space'), { least: 3000 }); await see();
  });
  await part('job', '오래 걸리는 일 (AI 자리에 시험용 대답을 넣음)', async () => {
    const job = '내일 부산 가는 기차 찾아 줘', type = async () => { await input(); await hands.text(job); await wait(400); await calm(); };
    await page.eval(`mallo.ai = { chat: () => new Promise((r) => setTimeout(() => r({ tool_calls: [{ id: '1', function: { name: 'finish', arguments: JSON.stringify({ summary: '내일 부산 가는 기차는 오전에 세 대 있어요.', private: false }) } }] }), 12000)) }, 1`);
    await type(); await step(`"${job}" 쓰고 엔터, 답은 12초 뒤`, () => hands.key('enter'), { least: 15500, quiet: 2500 }); await see();
    await type(); await step('다시 부탁하고 3초 뒤 Esc', async () => { await hands.key('enter'); await wait(3000); await hands.key('esc'); }, { least: 5500, quiet: 2000 }); await see(); await page.eval('mallo.stop(),mallo.ai = null,1'); await calm();
  });
  await part('things', '할 수 있는 일', async () => {
    book.say(`    (버튼까지 시프트와 탭 ${await tabTo(/^할 수 있는 일/, 'shift+tab')}번)`); await calm(); await step('할 수 있는 일에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 1500 }); await see(); book.shot('things'); await right(5);
    await step('보이스오버 키와 왼쪽 화살표 여섯 번 (제목 앞에 돌아가기가 있는지)', () => hands.key('ctrl+alt+left', { times: 6 }), { least: 1500, quiet: 900 });
    await step('Esc', () => hands.key('esc'), { least: 1500 }); await see();
    await tabTo(/^할 수 있는 일/, 'shift+tab'); await calm(); await hands.key('space'); await wait(1200); await calm(); book.say(`    (시간까지 탭 ${await tabTo(/^시간/)}번)`); await calm(); await step('시간에서 스페이스', () => hands.key('space'), { least: 3000 }); await see();
  });
  await part('settings', '설정', async () => {
    book.say(`    (버튼까지 시프트와 탭 ${await tabTo(/^설정/, 'shift+tab')}번)`); await calm(); await step('설정에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 1500 }); await see(); book.shot('settings'); await right(8);
    book.say(`    (글자 크기까지 탭 ${await tabTo(/^글자 크기/)}번)`); await step('글자 크기에 초점', null, { least: 600, quiet: 900 }); await step('보이스오버 키와 스페이스로 펼치기', () => hands.key('ctrl+alt+space'), { least: 1200, quiet: 1000 }); await step('아래 화살표', () => hands.key('down'), { least: 700, quiet: 900 }); await step('Esc로 접기', () => hands.key('esc'), { least: 1000, quiet: 1000 }); await see();
    await step('접은 뒤 Esc 한 번 더', () => hands.key('esc'), { least: 1200 }); await see();
  });
  await part('vo', '보이스오버의 방법으로 돌아다니기', async () => {
    await ask('지금 몇 시야'); await step('보이스오버 키와 홈 (맨 위로)', () => hands.key('ctrl+alt+home'), { least: 1000, quiet: 1000 }); const seen = [];
    for (let i = 0; i < 26; i++) { const c = await cursor(); seen.push(c || '(이름 없음)'); if (seen.length > 2 && c === seen.at(-2) && c === seen.at(-3)) break; await hands.key('ctrl+alt+right'); await wait(450); } book.say(`    오른쪽 화살표로 지나간 차례: ${seen.map((c, i) => `${i + 1}) ${c}`).join(' ')}`);
    await calm(); await step('보이스오버 키와 U (로터)', () => hands.key('ctrl+alt+u'), { least: 1500, quiet: 1200 }); book.shot('rotor');
    for (let i = 1; i <= 4; i++) { await step(`로터에서 오른쪽 화살표 ${i}`, () => hands.key('right'), { least: 900, quiet: 900 }); book.shot(`rotor-${i}`); } for (let i = 1; i <= 3; i++) await step(`로터에서 아래 화살표 ${i}`, () => hands.key('down'), { least: 700, quiet: 900 }); await step('로터에서 Esc', () => hands.key('esc'), { least: 1200 }); await see();
    for (let i = 1; i <= 2; i++) await step(`보이스오버 키와 커맨드 H (다음 제목) ${i}`, () => hands.key('ctrl+alt+cmd+h'), { least: 900, quiet: 900 });
    await step('보이스오버 키와 A (여기부터 읽기)', () => hands.key('ctrl+alt+a'), { least: 3000, quiet: 2000, most: 25000 }); await step('컨트롤로 멈추기', () => hands.key('ctrl'), { least: 800, quiet: 900 });
  }, 75);
  await part('again', '두 번째로 켜기', async () => { await quit(); await open('두 번째로 켜기'); book.shot('second'); await right(3); book.say(`    (오늘 날씨 알려 줘 버튼까지 탭 ${await tabTo(/^오늘 날씨 알려 줘/)}번)`); await calm(); await step('오늘 날씨 알려 줘에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 7000, quiet: 3000 }); await see(); }, 60);
  if (page) await quit();
  if (want('closed')) { book.head('말로를 끝낸 뒤'); await go(EDIT); await calm(); await step('텍스트 편집기에서 컨트롤, 시프트, 스페이스', () => hands.key('ctrl+shift+space'), { least: 3000 }); }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot('error'); } finally {
  await stopVO(hands).catch(() => {}); await sound.stop(); let w = null; try { w = arg('models') ? writer(arg('models')) : null; } catch (e) { book.say(`    소리를 글로 옮기지 못함: ${e.message}`); }
  try { book.finish(w); } catch (e) { console.log('공책을 마저 채우지 못함', e); }
  page?.close(); sh(`pkill -f -- "--remote-debugging-port=${PORT}"`); hands.close();
}
process.exit(process.exitCode ?? 0);
