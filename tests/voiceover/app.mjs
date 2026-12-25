// 말로 맥판을 진짜 보이스오버로, 키보드만으로 써 보고 들리는 말을 그대로 적는다. 깃허브의 맥에서만 돈다(먼저 ready.sh).
// 사용: node tests/voiceover/app.mjs (--app /Applications/Mallo.app | --source) [--own] [--out 폴더] [--only ear,first,weather,...] [--sec 430] [--models 소리 알아듣기 모델 폴더]
//  --app 공개된 앱을 켠다 / --source 이 저장소의 소스를 일렉트론으로 켠다(먼저 npm run bundle)
//  --used 처음 인사를 벌써 들은 사람으로 시작한다
//  --own 파인더에서 연 것처럼 켜지 않고 이 프로그램이 직접 켠다. 깃허브 맥이 이 프로그램에 준 손쉬운 사용 권한을 말로가 물려받아서, 권한을 켠 사용자의 맥처럼 된다
//  --fixed 고칠 제안(proposal.patch)을 덧댄 소스다. 방법을 바꿔 보지 않고 말로가 하는 대로 듣는다
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Hands, Sound, Ear, Book, startVO, stopVO, inside, memo, writer, match, osa, sh, wait, flat } from './mac.mjs';
if (process.env.GITHUB_ACTIONS !== 'true') { console.error('깃허브의 맥에서만 돌립니다. 쓰시는 맥의 보이스오버를 켜지 않으려고 막았습니다.'); process.exit(1); }
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]?.startsWith('--') ? '' : process.argv[i + 1] ?? ''; };
const out = path.resolve(arg('out') || 'vo-out'); fs.mkdirSync(out, { recursive: true }); const only = arg('only')?.split(',').filter(Boolean), want = (k) => !only?.length || only.includes(k);
const src = process.argv.includes('--source'), own = process.argv.includes('--own'), PORT = 9333, APP = src ? 'com.github.Electron' : 'kr.mallo.app', EDIT = 'com.apple.TextEdit', until = Date.now() + (+arg('sec') || 430) * 1000;
const hands = new Hands(); await hands.ready; const sound = new Sound(path.join(out, 'sound.wav')), ear = new Ear(hands, sound), book = new Book(out, 'voiceover-app', ear, hands), step = (...a) => book.step(...a);
let page, data; const rows = []; // rows: 답을 들려준 때마다 한 줄. 끝에 얼마나 들렸는지 견준다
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
/** 파인더에서 두 번 누른 것처럼 연다 (--own이면 직접 켠다) */
async function open(name, { fresh = false, ...o } = {}) {
  if (fresh || !data) { data = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-vo-')); if (process.argv.includes('--used')) fs.writeFileSync(path.join(data, 'mallo.json'), JSON.stringify({ plain: { welcomed: true }, secret: {} })); }
  const box = src ? path.resolve('node_modules/electron/dist/Electron.app') : path.resolve(arg('app')), args = [...(src ? [process.cwd()] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${data}`];
  const r = await step(name, async (t) => {
    const came = () => hands.all.some((e) => e.t >= t && e.k === '앞' && e.bundle === APP);
    if (own) spawn(path.join(box, 'Contents/MacOS', src ? 'Electron' : 'Mallo'), args, { env: { ...process.env, MALLO_DATA: data }, stdio: 'ignore' });
    else { const e = sh(`open -n -a "${box}" --env MALLO_DATA="${data}" --args ${args.map((x) => `"${x}"`).join(' ')}`); if (e) book.say(`    ${e}`); }
    for (let i = 0; i < (own ? 50 : 150) && !came(); i++) await wait(200);
    if (!came()) { book.say('    (스스로 앞으로 나오지 않아서 앞으로 가져옴)'); await hands.do('raise', { bundle: APP }); await wait(2500); }
    page = await inside(PORT); let n = 0; for (; n < 100 && !(await page.eval(`typeof mallo!=='undefined'&&!!document.querySelector('#log .turn')`)); n++) await wait(200); if (n > 10) { book.say(`    (첫 글이 ${n / 5}초 늦게 나옴)`); await wait(3500); } // 느린 맥에서는 창만 먼저 뜬다
  }, { least: 6000, quiet: 3500, most: 80000, ...o });
  await see(); await allow(); return r;
}
const quit = async () => { page?.close(); page = null; await go(APP); await step('커맨드 Q로 끝내기', () => hands.key('cmd+q'), { least: 1500, quiet: 1200 }); for (let i = 0; i < 30 && /^\d/.test(sh(`pgrep -f -- "--remote-debugging-port=${PORT}"`)); i++) await wait(200); };
/** 한 갈래. 막히면 적고 화면을 찍은 뒤 다음 갈래로 간다. need: 이만큼(초) 남지 않았으면 건너뛴다 */
async function part(key, title, fn, need = 45) {
  if (!want(key)) return; if (Date.now() > until - need * 1000) return book.say(`\n(시간이 모자라 건너뜀: ${title})`); book.head(title);
  try { await fn(); } catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot(`error-${key}`); try { await go(APP); await hands.key('esc'); await hands.key('esc'); await calm(); } catch { /* 다음 갈래에서 다시 본다 */ } }
}
// ── 다른 프로그램을 쓰다가 부르기
const edit = () => hands.do('look', { bundle: EDIT }).catch((e) => ({ caret: `(못 봄 ${e.message})`, value: '' }));
/** 텍스트 편집기를 앞에 두고, 첫 줄 셋째 글자 뒤에 한 글자를 쓴다 */
async function writing() { await hands.key('ctrl'); await go(EDIT); await hands.key('cmd+up'); await hands.key('right', { times: 3 }); await hands.text('가'); await wait(400); await hands.key('ctrl'); await calm({ most: 4000 }); return edit(); }
// 0.7은 뒤에 있는 창에서 초점을 답에 먼저 두고 창을 앞으로 가져온다. 고칠 만한 것 둘은 말로의 파일을 고치지 않고, 켜져 있는 말로 안에서만 잠깐 바꿔 본다
const fixed = process.argv.includes('--fixed'), KEEP = fixed ? '제안대로 고친 말로' : '지금 그대로', AFTER = '창이 앞으로 온 뒤 0.4초에 초점', NOTE = '초점은 그대로, 0.15초 뒤 알림말(ariaNotify)', HOW = {
  [KEEP]: 'h(...a)', [AFTER]: '(async()=>{const p=document.activeElement;p.blur();const ok=await h(...a);if(ok){await w(400);p.focus({preventScroll:true})}return ok})()', [NOTE]: "(async()=>{const p=document.activeElement,ok=await h(...a);if(ok){await w(150);document.ariaNotify(a[2]||p.textContent,{priority:'high'})}return ok})()",
};
const row = (r, what, how, text) => rows.push({ what, how, text, i: book.data.indexOf(r), up: r.apps.find((a) => a.bundle === APP)?.at ?? null, front: r.front.app });
/** 텍스트 편집기에서 단축키로 부르고 부탁한다. 마이크 자리에는 ms 뒤에 받아 적은 글을 넣는다. then: 그사이에 할 일 */
async function call(text, how = KEEP, { ms = 1500, then, as = text, ...o } = {}) {
  if (fixed) how = KEEP;
  await page.eval(`(()=>{const r=mallo.platform.reader,h=window.__hold??=r.hold,w=(m)=>new Promise((x)=>setTimeout(x,m));window.__log=[];if(h)r.hold=async(...a)=>{const t=Date.now(),up=document.hasFocus(),ok=await(up?h(...a):${HOW[how]});__log.push([a[0],up?'벌써 앞':'뒤에서',ok?'앞으로 옴':'안 옴',Date.now()-t+'밀리초']);return ok};
    mallo.platform.stt.listen=async()=>{const t=window.__say,m=window.__ms;window.__say=null;await w(m??1500);return t?{text:t}:{error:'cancelled'}};mallo.platform.stt.stop=()=>{};return 1})()`);
  const was = await writing(); await page.eval(`window.__say=${JSON.stringify(text)},window.__ms=${ms},1`);
  const r = await step(`텍스트 편집기에서 컨트롤, 시프트, 스페이스를 누르고 "${text}"라고 부탁 [${how}]`, async () => { await hands.key('ctrl+shift+space'); await then?.(); }, { least: 5000, quiet: 2100, most: 45000, ...o });
  const a = await page.eval(`(()=>{const t=[...document.querySelectorAll('#log .turn')].at(-1),e=document.activeElement;return{answer:t?[...t.children].map((p)=>p.textContent.trim()):[],hold:window.__log,at:e?.tagName+' '+(e?.textContent??'').trim().slice(0,30),focus:document.hasFocus(),state:document.documentElement.dataset.state}})()`);
  row(r, as, how, a.answer[0] ?? ''); book.say(`    말로 안: ${JSON.stringify(a)}\n    부르기 전 커서: ${was.caret}`); return r;
}
/** Esc로 쓰던 창에 돌아간다. 돌아갔으면 이어서 써지는지도 본다 */
async function esc({ to = EDIT, ...o } = {}) {
  if ((await hands.front()).bundle === EDIT) { book.say('    (텍스트 편집기가 그대로 앞에 있어 Esc를 누르지 않음)'); return true; }
  const r = await step('Esc (쓰던 창으로)', () => hands.key('esc'), { least: 2200, quiet: 1300, most: 5000, ...o }); if (r.front.bundle !== to) { book.say(`    ✖ 쓰던 창으로 돌아가지 않음. 앞에 있는 것: ${r.front.app}`); return false; } if (to !== EDIT) return true;
  const v = await edit(); await hands.text('끝'); await wait(300); const n = await edit(); await hands.key('back'); book.say(`    텍스트 편집기로 돌아감. 커서 ${v.caret}, 이어서 친 글자가 ${n.value !== v.value ? '들어감' : '안 들어감'}`); return true;
}
/** 커맨드와 탭으로 바로 앞 프로그램에. text: 그때 다시 읽는지 볼 답 */
async function tabKey(where, text) { const r = await step(`커맨드와 탭 (${where})`, () => hands.key('cmd+tab', { hold: 120 }), { least: 3500, quiet: 1800, most: 15000 }); if (text) row(r, '커맨드와 탭으로 돌아왔을 때 같은 답', '-', '저는 말로예요. 시키신 일을 대신 하고, 결과를 소리와 진동으로 알려 드려요.'); return r; }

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

  await part('mic', '소리가 마이크를 겸하지 않는 장치로 나갈 때 처음 켜기 (마이크를 묻는 창이 뜨는지)', async () => { // 깃허브 맥의 블랙홀은 스피커이면서 마이크라, 신호음을 내기만 해도 맥이 마이크를 묻는지 본다
    book.say(`    ${sh('build/vo-hand --out ""')}`); await open('말로를 처음 열기 (이때의 소리는 녹음되지 않아 글로만 적는다)', { fresh: true, least: 12000, mute: true }); book.shot('first-speaker'); await quit(); book.say(`    ${sh('build/vo-hand --out BlackHole')}`); await wait(1500);
  });
  book.head('처음 켜기'); { const r = await open('말로를 처음 열기', { fresh: true }); row(r, '처음 켤 때의 인사', '-', await page.eval(`document.querySelector('#log .turn')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''`)); } book.shot('first'); book.say(`    보이스오버 커서 아래: ${await cursor()}`);
  await part('first', '처음 켠 화면에서 돌아다니기', async () => { await right(8); await tabs(7); });
  await part('weather', '날씨 묻기 (글로)', async () => {
    await ask('오늘 날씨', { least: 6000, quiet: 3000 }); await see(); book.shot('weather'); await allow(); await ask('수원', { least: 7000, quiet: 3000 }); await see(); await right(4); await tabs(2);
  });
  await part('ask', '글로 부탁하기', async () => { await ask('지금 몇 시야'); await see(); await ask('지금 몇 시야'); await see(); }); // 같은 물음을 다시: 같은 답이어도 다시 읽는지
  // ── 0.7부터: 텍스트 편집기를 쓰다가 단축키로 부르고, 답이 나오면 말로 창이 앞으로 온다
  await part('call', '텍스트 편집기에서 불러 짧은 답 듣기, Esc, 커맨드와 탭', async () => {
    await call('너는 누구야'); if (!(await esc({ most: 25000 }))) await tabKey('텍스트 편집기로');
    if (fixed) { await tabKey('말로에 다시', '너는 누구야'); await tabKey('다시 텍스트 편집기로'); await call('지금 몇 시야'); await esc(); return; }
    await call('너는 누구야', AFTER); if (!(await esc())) await step('커맨드 H (말로 가리기)', () => hands.key('cmd+h'), { least: 2500, quiet: 1500, most: 12000 });
    await tabKey('말로에 다시', '너는 누구야'); await tabKey('다시 텍스트 편집기로'); await call('너는 누구야', NOTE); if (!(await esc())) await tabKey('텍스트 편집기로'); await call('지금 몇 시야'); await esc();
  }, 90);
  await part('long', '텍스트 편집기에서 불러 여러 줄 답 듣기 (날씨)', async () => {
    await page.eval(`mallo.platform.store.set('city', '수원')`); await call('오늘 날씨', KEEP, { least: 6500 }); await esc(); if (fixed) return; await call('오늘 날씨', AFTER, { least: 6500 }); await right(3); await esc(); await call('오늘 날씨', NOTE, { least: 6500 }); await esc();
  }, 80);
  await part('cut', '답을 읽는 도중에 쓰던 창으로 돌아가기', async () => {
    const soon = (k, o) => ({ least: 9000, most: 30000, then: async () => { for (let i = 0; i < 80 && (await hands.front()).bundle !== APP; i++) await wait(100); await wait(2500); await hands.key(k, o); } });
    await call('너는 누구야', NOTE, { as: '너는 누구야 (2.5초 듣다가 Esc)', ...soon('esc') }); await go(EDIT); await calm({ most: 4000 });
    await call('너는 누구야', NOTE, { as: '너는 누구야 (2.5초 듣다가 커맨드와 탭)', ...soon('cmd+tab', { hold: 120 }) }); await tabKey('듣다 만 말로에 다시', '너는 누구야'); await esc(); await go(EDIT);
  }, 60);
  await part('question', '텍스트 편집기에서 부른 뒤 여쭙는 말과 고르기', async () => {
    await call('말로 끝내 줘'); book.say(`    (아니요까지 탭 ${await tabTo(/^아니요/)}번)`); await calm(); await step('아니요에서 스페이스', () => hands.key('space'), { least: 3000 }); await see(); await esc();
    await call('말로 끝내 줘', AFTER); book.say(`    (아니요까지 보이스오버 키와 오른쪽 화살표 ${await voTo(/^아니요/)}번)`); await step('아니요에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 3000 }); await see(); await esc();
  }, 70);
  await part('missed', '답이 나오기 전에 다른 창으로 옮긴 때', async () => {
    sh('open "$HOME"'); await wait(2500); const away = { ms: 4000, least: 7000, then: async () => { await wait(1200); await hands.do('raise', { bundle: 'com.apple.finder' }); } };
    await call('너는 누구야', KEEP, away); book.shot('missed'); await calm(); row(await step('파인더에서 단축키를 다시 누르기 (놓친 답을 들으려고)', () => hands.key('ctrl+shift+space'), { least: 4500, quiet: 2200 }), '놓친 답, 단축키를 다시', KEEP, '저는 말로예요. 시키신 일을 대신 하고, 결과를 소리와 진동으로 알려 드려요.'); await see(); await esc({ to: 'com.apple.finder' });
    await call('너는 누구야', KEEP, away); await calm(); row(await step('독에서 누른 것처럼 말로를 앞으로 (놓친 답을 들으려고)', () => hands.do('raise', { bundle: APP }), { least: 4500, quiet: 2200 }), '놓친 답, 말로를 직접 앞으로', KEEP, '저는 말로예요. 시키신 일을 대신 하고, 결과를 소리와 진동으로 알려 드려요.'); await see(); sh('osascript -e \'tell application "Finder" to close every window\'');
  }, 60);
  await part('typing', '글자를 계속 치는 동안 답이 온 때', async () => {
    await call('너는 누구야', KEEP, { ms: 6000, least: 10000, then: async () => { await wait(2500); for (const c of '나다라마바사아자차카타파하거너더러머버서') { await hands.text(c, { gap: 0 }); await wait(230); } } });
    book.say(`    친 글자: "나다라마바사아자차카타파하거너더러머버서" · 메모의 첫머리: "${flat((await edit()).value).slice(0, 40)}" · 말로 입력란: "${await page.eval('document.getElementById("text").value')}"`); if ((await hands.front()).bundle === EDIT) { await calm(); row(await step('글을 다 쓰고 단축키를 누르기 (기다리던 답을 들으려고)', () => hands.key('ctrl+shift+space'), { least: 4500, quiet: 2200 }), '글을 다 쓰고 단축키를 눌러 들은 답', KEEP, '저는 말로예요. 시키신 일을 대신 하고, 결과를 소리와 진동으로 알려 드려요.'); } await esc();
  }, 40);
  await part('window', '"지금 창 읽어 줘" (손쉬운 사용 권한이 있는 때)', async () => {
    if (!(await page.eval('mallo.platform.phone?.ready?.() ?? false'))) return book.say('    (손쉬운 사용 권한이 없어 건너뜀)');
    await call('지금 창 읽어 줘', KEEP, { least: 6000 }); await esc(); await call('지금 창 읽어 줘', AFTER, { least: 6000 }); book.shot('window'); await right(3); await esc(); await call('열려 있는 창 알려 줘', AFTER, { least: 6000 }); await esc();
  }, 60);
  await part('denied', '"지금 창 읽어 줘" (손쉬운 사용 권한이 없는 때)', async () => {
    if (await page.eval('mallo.platform.phone?.ready?.() ?? false')) return book.say('    (손쉬운 사용 권한이 있어 건너뜀)');
    await call('지금 창 읽어 줘', AFTER, { least: 6000 }); book.say(`    (네까지 탭 ${await tabTo(/^네/)}번)`); await calm(); await step('네에서 스페이스 (설정을 열어 달라고)', () => hands.key('space'), { least: 16000, quiet: 4000, most: 50000 }); await see(); book.shot('settings-open'); book.say(`    떠 있는 창: ${(await hands.do('windows')).slice(0, 6).join(' / ')}`);
    await page.eval('mallo.stop(),1'); sh('pkill -x "System Settings"; pkill -i universalAccessAuthWarn'); await calm();
  }, 60);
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
  await part('start', '여러 번 켜 보기 (인사가 들리는지)', async () => { for (let i = 2; i <= 8 && Date.now() < until - 40000; i++) { await quit(); row(await open(`${i}번째로 켜기`), `${i}번째로 켤 때의 인사`, '-', '말로예요. 무엇을 도와드릴까요?'); } }, 60);
  await part('shut', '커맨드 W로 말로 창을 닫은 뒤', async () => {
    const shown = async () => book.say(`    떠 있는 말로 창: ${(await hands.do('windows')).filter((x) => /Electron|Mallo|말로/.test(x)).join(' / ') || '없음'}`);
    await go(EDIT); await go(APP); await calm(); await step('커맨드 W (말로 창 닫기)', () => hands.key('cmd+w'), { least: 2500, quiet: 1500, most: 8000 }); await shown();
    await go(EDIT); await calm({ most: 4000 }); await tabKey('닫은 말로에 다시'); await shown(); await see(); await go(EDIT); await call('너는 누구야'); await shown(); await go(EDIT);
  }, 50);
  await part('again', '두 번째로 켜기', async () => { await quit(); row(await open('두 번째로 켜기'), '두 번째로 켤 때의 인사', '-', '말로예요. 무엇을 도와드릴까요?'); book.shot('second'); if (want('call')) return void row(await step('인사로 다시 초점 두기 (창이 앞에 온 지 한참 뒤)', () => page.eval('mallo.speaker.repeat(),1'), { least: 2500 }), '인사로 다시 초점', '-', '말로예요. 무엇을 도와드릴까요?'); await right(3); book.say(`    (오늘 날씨 알려 줘 버튼까지 탭 ${await tabTo(/^오늘 날씨 알려 줘/)}번)`); await calm(); await step('오늘 날씨 알려 줘에서 보이스오버 키와 스페이스', () => hands.key('ctrl+alt+space'), { least: 7000, quiet: 3000 }); await see(); }, 60);
  if (page) await quit();
  if (want('closed')) { book.head('말로를 끝낸 뒤'); await go(EDIT); await calm(); await step('텍스트 편집기에서 컨트롤, 시프트, 스페이스', () => hands.key('ctrl+shift+space'), { least: 3000 }); }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; book.shot('error'); } finally {
  await stopVO(hands).catch(() => {}); await sound.stop(); let w = null; try { w = arg('models') ? writer(arg('models')) : null; } catch (e) { book.say(`    소리를 글로 옮기지 못함: ${e.message}`); }
  try { book.finish(w); } catch (e) { console.log('공책을 마저 채우지 못함', e); }
  const deaf = !sound.parts.length, table = rows.map((r) => {
    const d = book.data[r.i], given = deaf ? d.heard.map((h) => ({ from: h.at, to: h.at + h.text.length * 110, text: h.text })) : d.ears ?? [], m = match(r.text, given); Object.assign(r, m);
    return `${r.what} | ${r.how} | ${deaf ? '(글로만) ' : ''}${m.verdict}${m.at == null ? '' : ` ${m.at}초${r.up == null ? '' : `(창이 온 뒤 ${(m.at - r.up / 1000).toFixed(1)}초)`}`} ${Math.round(m.cover * 100)}%${m.twice ? ' 두 번' : ''}${m.lost ? ` 빠진 곳: ${m.lost}` : ''} | 앞말: ${m.before || '없음'} | 뒷말: ${m.after || '없음'} | 끝에 앞: ${r.front} | 답: ${r.text}`;
  }); if (rows.length) { fs.writeFileSync(path.join(out, 'answers.txt'), table.join('\n')); fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1)); console.log(`\n${'═'.repeat(20)} 답마다 한 줄 ${'═'.repeat(20)}\n${table.join('\n')}`); }
  page?.close(); sh(`pkill -f -- "--remote-debugging-port=${PORT}"`); hands.close();
}
process.exit(process.exitCode ?? 0);
