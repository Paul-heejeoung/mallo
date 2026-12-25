// 말로 맥판을 진짜 보이스오버로, 키보드만으로 써 보고 들리는 말을 그대로 적는다. 깃허브의 맥에서만 돈다(먼저 ready.sh).
// 사용: node tests/voiceover/app.mjs (--app /Applications/Mallo.app | --source) [--out 폴더] [--only ear,first,ask,...] [--models 소리 알아듣기 모델 폴더]
//  --app 공개된 앱을 켠다 / --source 이 저장소의 소스를 일렉트론으로 켠다(먼저 npm run bundle)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Hands, Sound, Ear, Book, startVO, stopVO, inside, memo, writer, sh, wait, flat } from './mac.mjs';
if (process.env.GITHUB_ACTIONS !== 'true') { console.error('깃허브의 맥에서만 돌립니다. 쓰시는 맥의 보이스오버를 켜지 않으려고 막았습니다.'); process.exit(1); }
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]?.startsWith('--') ? '' : process.argv[i + 1] ?? ''; };
const out = path.resolve(arg('out') || 'vo-out'); fs.mkdirSync(out, { recursive: true }); const only = arg('only')?.split(',').filter(Boolean), want = (k) => !only?.length || only.includes(k);
const src = process.argv.includes('--source'), PORT = 9333, APP = src ? 'com.github.Electron' : 'kr.mallo.app', EDIT = 'com.apple.TextEdit';
const hands = new Hands(); await hands.ready; const sound = new Sound(path.join(out, 'sound.wav')), ear = new Ear(hands, sound), book = new Book(out, 'voiceover-app', ear, hands), step = (...a) => book.step(...a);
let page, data;
const calm = (o) => ear.settle(Date.now(), { least: 200, quiet: 900, ...o });
const now = () => page.eval(`(() => { const e = document.activeElement; return { tag: e?.tagName, name: (e?.labels?.[0]?.textContent || e?.getAttribute?.('aria-label') || e?.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 70) }; })()`);
/** 탭을 눌러 그 자리까지 간다. 몇 번 눌렀는지 돌려준다 */
async function tabTo(re, key = 'tab', max = 30) { let v; for (let i = 0; i <= max; i++) { v = await now(); if (re.test(v.name) && !/^(BODY|MAIN)$/.test(v.tag)) return i; await hands.key(key); await wait(250); } throw new Error(`탭으로 가지 못함: ${re}. 지금은 ${JSON.stringify(v)}`); }
const input = async () => { const n = await tabTo(/^메시지 입력/); await calm(); if (n) book.say(`    (입력란까지 탭 ${n}번)`); };
/** 입력란에 쓰고 엔터 */
async function ask(text, o = {}) { await input(); await hands.text(text); await wait(600); await calm(); return step(`"${text}" 쓰고 엔터`, () => hands.key('enter'), { least: 3500, quiet: 2500, ...o }); }
const see = async (name = '') => book.say(`    말로 안${name ? `(${name})` : ''}: ${JSON.stringify(await page.eval(`({ reader: mallo.speaker.reader, state: document.documentElement.dataset.state, active: document.activeElement?.textContent?.trim().slice(0, 60) || document.activeElement?.id, hasFocus: document.hasFocus(), last: [...document.querySelectorAll('#log .turn')].at(-1)?.innerText.slice(0, 200), choices: [...document.querySelectorAll('#choices button')].map((x) => x.textContent) })`))}`);
const cursor = () => hands.do('cursor').then(flat, (e) => `(못 물음: ${e.message})`);
/** 보이스오버 키와 화살표로 그 자리까지 간다. 지나는 것마다 적는다 */
async function voTo(re, key = 'ctrl+alt+right', max = 14) { for (let i = 0; i <= max; i++) { if (re.test(await cursor())) return i; await step(`보이스오버 키와 ${/right/.test(key) ? '오른쪽' : '왼쪽'} 화살표 ${i + 1}번`, () => hands.key(key), { least: 700, quiet: 900 }); } throw new Error(`보이스오버 커서로 가지 못함: ${re}. 지금은 ${await cursor()}`); }
const go = async (bundle) => { for (let i = 0; i < 4; i++) { await hands.do('raise', { bundle }); await wait(500); if ((await hands.front()).bundle === bundle) return; } throw new Error(`${bundle}을 앞으로 가져오지 못함`); };
/** 파인더에서 두 번 누른 것처럼 연다 */
async function open(name, { fresh = false, more = '' } = {}) {
  if (fresh || !data) data = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-vo-'));
  const cmd = src ? `open -n -a "${path.resolve('node_modules/electron/dist/Electron.app')}" --env MALLO_DATA="${data}" --args "${process.cwd()}" --remote-debugging-port=${PORT} ${more}` : `open -n -a "${path.resolve(arg('app'))}" --args --remote-debugging-port=${PORT} --user-data-dir="${data}" ${more}`;
  await step(name, async (t) => { const r = sh(cmd); if (r) book.say(`    ${r}`); for (let i = 0; i < 100 && !hands.all.some((e) => e.t >= t && e.k === '앞' && e.bundle === APP); i++) await wait(200); }, { least: 5000, quiet: 4000, most: 90000 });
  page = await inside(PORT); await see();
}
const quit = async () => { page?.close(); page = null; await go(APP); await step('커맨드 Q로 끝내기', () => hands.key('cmd+q'), { least: 2000 }); for (let i = 0; i < 30 && sh(`pgrep -f -- "--remote-debugging-port=${PORT}"`).match(/^\d/); i++) await wait(200); };
/** 한 갈래. 막히면 적고 화면을 찍은 뒤 다음 갈래로 간다 */
async function part(key, title, fn) {
  if (!want(key)) return; book.head(title);
  try { await fn(); } catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot(`error-${key}`); try { await go(APP); await hands.key('esc'); await hands.key('esc'); await calm(); } catch { /* 다음 갈래에서 다시 본다 */ } }
}

try {
  book.say(`# 보이스오버로 말로 써 보기 (${new Date().toISOString()})\n${sh('sw_vers').replace(/\s+/g, ' ')} · ${src ? `소스 ${sh('git rev-parse --short HEAD')}` : `공개된 판 ${sh(`defaults read "${path.resolve(arg('app'))}/Contents/Info" CFBundleShortVersionString`)}`}\n${JSON.stringify(await hands.do('env'))}`);
  await memo(hands, out); await step('보이스오버 켜기 (텍스트 편집기가 앞에 있음)', () => startVO(hands, (t) => book.say(t)), { least: 6000, quiet: 3000 }); book.shot('voiceover');
  if (sound.err || !sound.n) book.say(`    소리 녹음: ${sound.err || '받은 소리가 없음'}`);

  await part('ear', '귀 시험: 글이 나온 때와 소리가 난 때', async () => {
    const say = (t) => hands.do('script', { text: `tell application "VoiceOver" to output "${t}"` });
    await step('보이스오버에게 한 문장을 시키기', () => say('내일 서울은 맑고 조금 따뜻해요. 우산은 챙기지 않으셔도 돼요.'), { least: 2000 });
    await step('긴 문장을 시키고 1.5초 뒤 컨트롤 키로 끊기', async () => { await say('가운데 끊어 볼 긴 문장이에요. 처음에는 산과 바다를 이야기하고, 그다음에는 시장과 골목을 이야기하고, 마지막에는 겨울밤을 이야기해요.'); await wait(1500); await hands.key('ctrl'); }, { least: 3000 });
    await step('한 문장을 시키고 바로(0.1초 뒤) 다른 문장을 시키기', async () => { await say('첫째 문장은 산을 이야기해요.'); await wait(100); await say('둘째 문장은 바다를 이야기해요.'); }, { least: 3000 });
    await step('텍스트 편집기에서 보이스오버 키와 F2 (지금 창 읽기)', () => hands.key('ctrl+alt+f2'), { least: 1500 });
    book.say(`    보이스오버 커서 아래: ${await cursor()}`); fs.writeFileSync(path.join(out, 'vo-log.txt'), sh('log show --last 90s --style compact --info --debug --predicate \'process == "VoiceOver"\' | cut -c1-300 | tail -4000', { maxBuffer: 1 << 26 }));
  });

  book.head('처음 켜기'); await open('말로를 처음 열기', { fresh: true }); book.shot('first'); book.say(`    보이스오버 커서 아래: ${await cursor()}`);
  await part('first', '처음 켠 화면에서 탭으로 돌아다니기', async () => {
    for (let i = 1; i <= 7; i++) await step(`탭 ${i}번`, () => hands.key('tab'), { least: 700, quiet: 900 });
    for (let i = 1; i <= 2; i++) await step(`시프트와 탭 ${i}번`, () => hands.key('shift+tab'), { least: 700, quiet: 900 });
    await quit(); await open('두 번째로 켜기'); book.shot('second');
  });
  await part('hint', '첫 화면에서 "오늘 날씨 알려 줘" 버튼', async () => { book.say(`    (버튼까지 탭 ${await tabTo(/^오늘 날씨 알려 줘/)}번)`); await calm(); await step('오늘 날씨 알려 줘에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 7000, quiet: 3000 }); await see(); });
  await part('ask', '글로 부탁하기', async () => {
    await ask('지금 몇 시야'); await see(); await step('답을 들은 뒤 탭', () => hands.key('tab'), { least: 700, quiet: 900 });
    await ask('지금 몇 시야'); await see(); // 같은 물음을 다시: 같은 답이어도 다시 읽는지
    await ask('오늘 날씨', { least: 7000, quiet: 3000 }); await see(); book.shot('weather'); await ask('수원', { least: 7000, quiet: 3000 }); await see();
    await ask('뉴스 읽어 줘', { least: 8000, quiet: 3000, most: 45000 }); await see(); book.shot('news');
    await step('뉴스를 듣다가 Esc', () => hands.key('esc'), { least: 1500 }); await see();
    await ask('도와줘', { most: 30000 }); await see(); await step('듣다가 Esc', () => hands.key('esc'), { least: 1500 });
  });
  await part('confirm', '되묻기', async () => {
    await ask('내일 부산 가는 기차 알아봐 줘'); await see(); book.shot('confirm');
    book.say(`    (보이스오버 키와 오른쪽 화살표 ${await voTo(/^네(,| 버튼|$)/)}번 만에 "네")`); await voTo(/^아니요/); await step('아니요에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 3000 }); await see();
    await ask('내일 부산 가는 기차 알아봐 줘'); for (let i = 1; i <= 2; i++) await step(`탭 ${i}번`, () => hands.key('tab'), { least: 700, quiet: 900 }); await tabTo(/^아니요/, 'shift+tab'); await calm(); await step('아니요에서 스페이스', () => hands.key('space'), { least: 3000 }); await see();
  });
  await part('job', '오래 걸리는 일 (AI 자리에 시험용 대답을 넣음)', async () => {
    const job = '내일 부산 가는 기차 찾아 줘', type = async () => { await input(); await hands.text(job); await wait(400); await calm(); };
    await page.eval(`mallo.ai = { chat: () => new Promise((r) => setTimeout(() => r({ tool_calls: [{ id: '1', function: { name: 'finish', arguments: JSON.stringify({ summary: '내일 부산 가는 기차는 오전에 세 대 있어요.', private: false }) } }] }), 12000)) }, 1`);
    await type(); await step(`"${job}" 쓰고 엔터, 답은 12초 뒤`, () => hands.key('enter'), { least: 15500, quiet: 2500 }); await see();
    await type(); await step('다시 부탁하고 3초 뒤 Esc', async () => { await hands.key('enter'); await wait(3000); await hands.key('esc'); }, { least: 5500, quiet: 2000 }); await see(); await page.eval('mallo.stop(),mallo.ai = null,1'); await calm();
  });
  await part('things', '할 수 있는 일', async () => {
    book.say(`    (버튼까지 시프트와 탭 ${await tabTo(/^할 수 있는 일/, 'shift+tab')}번)`); await calm(); await step('할 수 있는 일에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 1500 }); await see(); book.shot('things');
    for (let i = 1; i <= 5; i++) await step(`보이스오버 키와 오른쪽 화살표 ${i}번`, () => hands.key('ctrl+alt+right'), { least: 700, quiet: 900 });
    await step('보이스오버 키와 왼쪽 화살표 (제목 앞에 돌아가기가 있는지)', () => hands.key('ctrl+alt+left', { times: 6 }), { least: 1500, quiet: 900 });
    await step('Esc', () => hands.key('esc'), { least: 1500 }); await see();
    await tabTo(/^할 수 있는 일/, 'shift+tab'); await calm(); await hands.key('space'); await wait(1200); await calm(); book.say(`    (시간까지 탭 ${await tabTo(/^시간/)}번)`); await calm(); await step('시간에서 스페이스', () => hands.key('space'), { least: 3000 }); await see();
  });
  await part('settings', '설정', async () => {
    book.say(`    (버튼까지 시프트와 탭 ${await tabTo(/^설정/, 'shift+tab')}번)`); await calm(); await step('설정에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 1500 }); await see(); book.shot('settings');
    for (let i = 1; i <= 8; i++) await step(`보이스오버 키와 오른쪽 화살표 ${i}번`, () => hands.key('ctrl+alt+right'), { least: 700, quiet: 900 });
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
  });
  await part('front', '텍스트 편집기를 앞에 두고 부르기', async () => {
    const listening = () => page.eval('document.documentElement.dataset.state'), at = () => hands.do('look', { bundle: EDIT }).then((v) => v.caret);
    await go(EDIT); await hands.key('cmd+up'); await hands.key('right', { times: 3 }); await calm(); await hands.text('가'); await calm();
    let st; await step('텍스트 편집기에서 컨트롤, 시프트, 스페이스 (처음)', async () => { await hands.key('ctrl+shift+space'); await wait(500); st = await listening(); }, { least: 5000, quiet: 2500 }); book.say(`    누르고 0.5초 뒤 말로의 상태: ${st}`); await see(); book.shot('hotkey'); book.say(`    떠 있는 창: ${(await hands.do('windows')).slice(0, 5).join(' / ')}`);
    await page.eval('mallo.stop(),1'); await calm();
    await go(EDIT); await step('컨트롤, 옵션, 시프트, 스페이스 (보이스오버의 마우스 누르기)', async () => { await hands.key('ctrl+alt+shift+space'); await wait(500); st = await listening(); }, { least: 2000 }); book.say(`    말로의 상태: ${st}`);
    await go(EDIT); const c0 = await at(); await step('텍스트 편집기가 앞에 있는 동안 "지금 몇 시야"의 답이 도착', () => page.eval('mallo.hear("지금 몇 시야"),1'), { least: 6000 }); await see(); book.shot('behind');
    await step('텍스트 편집기가 앞에 있는 동안 되묻기가 도착', () => page.eval('mallo.hear("내일 부산 가는 기차 알아봐 줘"),1'), { least: 6000 }); await see();
    for (const kind of ['done', 'ask']) { await step(`말로가 뒤에 있을 때 보내는 알림 (${kind})`, () => page.eval(`mallo.platform.notice.show("${kind}")`), { least: 7000 }); book.shot(`notice-${kind}`); }
    book.say(`    텍스트 편집기의 커서: ${c0} -> ${await at()}`); await step('커맨드와 탭으로 말로에 돌아가기', () => hands.key('cmd+tab'), { least: 4000 }); await see(); await page.eval('mallo.stop(),1'); await calm({ quiet: 1500 });
    await step('커맨드와 탭으로 텍스트 편집기에 돌아가기', () => hands.key('cmd+tab'), { least: 2500 }); book.say(`    텍스트 편집기의 커서: ${await at()}`);
  });
  if (page) await quit();
  if (want('closed')) { book.head('말로를 끝낸 뒤'); await go(EDIT); await calm(); await step('텍스트 편집기에서 컨트롤, 시프트, 스페이스', () => hands.key('ctrl+shift+space'), { least: 3000 }); }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot('error'); } finally {
  await stopVO(hands); await sound.stop(); let w = null; try { w = arg('models') ? writer(arg('models')) : null; } catch (e) { book.say(`    소리를 글로 옮기지 못함: ${e.message}`); }
  try { book.finish(w); } catch (e) { console.log('공책을 마저 채우지 못함', e); }
  page?.close(); sh(`pkill -f -- "--remote-debugging-port=${PORT}"`); hands.close();
}
process.exit(process.exitCode ?? 0);
