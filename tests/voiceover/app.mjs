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
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot('error'); } finally {
  await stopVO(hands); await sound.stop(); let w = null; try { w = arg('models') ? writer(arg('models')) : null; } catch (e) { book.say(`    소리를 글로 옮기지 못함: ${e.message}`); }
  try { book.finish(w); } catch (e) { console.log('공책을 마저 채우지 못함', e); }
  page?.close(); sh(`pkill -f -- "--remote-debugging-port=${PORT}"`); hands.close();
}
process.exit(process.exitCode ?? 0);
