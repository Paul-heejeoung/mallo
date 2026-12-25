// 컴퓨터용 껍데기. 기기 기능만 맡고, 판단은 core/가 한다.
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, safeStorage, globalShortcut, systemPreferences, session, net, Menu, Notification, Tray, nativeImage, powerMonitor } = require('electron');
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), http = require('node:http'), { execFile } = require('node:child_process');

// 맥에서 키체인 암호 창이 뜨지 않게 한다 (secrets.cjs 설명 참고)
if (process.platform === 'darwin') app.commandLine.appendSwitch('use-mock-keychain');
const box = require('./secrets.cjs').makeBox({ dir: () => app.getPath('userData'), safeStorage });
// 대답 없는 홈페이지를 끝없이 기다리지 않는다
const within = (p, ms, msg) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(msg)), ms); })]).finally(() => clearTimeout(t)); };
const testing = !app.isPackaged && process.env.MALLO_TEST === '1' || process.argv.includes('--smoke');
if (process.env.MALLO_DATA && !app.isPackaged) app.setPath('userData', process.env.MALLO_DATA);
const res = (...p) => (app.isPackaged ? path.join(process.resourcesPath, ...p) : path.join(__dirname, '..', ...p));
if (!app.requestSingleInstanceLock()) app.quit();

const mac = process.platform === 'darwin', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let win, web;
const trace = [];

// ── 저장 ──
const file = () => path.join(app.getPath('userData'), 'mallo.json');
let data; const load = () => (data ??= (() => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return { plain: {}, secret: {} }; } })());
const save = () => { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(`${file()}.tmp`, JSON.stringify(data), { mode: 0o600 }); fs.renameSync(`${file()}.tmp`, file()); };

// ── 음성 인식: 이 컴퓨터 안에서만 ──
let stt, vad, heard;
const sttDir = () => res('models', 'listen');
const sttAvailable = () => fs.existsSync(path.join(sttDir(), 'model.int8.onnx'));
function recognizer() {
  if (stt) return stt;
  const sherpa = require('sherpa-onnx-node'); const f = (n) => path.join(sttDir(), n);
  stt = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { senseVoice: { model: f('model.int8.onnx'), language: 'ko', useInverseTextNormalization: 1 }, tokens: f('tokens.txt'), numThreads: 2, provider: 'cpu', debug: 0 } });
  vad = new sherpa.Vad({ sileroVad: { model: f('silero_vad.onnx'), threshold: 0.45, minSilenceDuration: 0.25, minSpeechDuration: 0.12, windowSize: 512, maxSpeechDuration: 28 }, sampleRate: 16000, numThreads: 1, debug: 0 }, 40);
  return stt;
}
/** 말이 시작됐는지, 1.1초 조용해졌는지 보고 끝나면 한꺼번에 받아쓴다 */
function sttReset() { recognizer(); vad.reset(); heard = { all: [], rest: new Float32Array(0), n: 0, first: -1, lastVoice: 0 }; }
function feed(samples) {
  const h = heard; h.all.push(Float32Array.from(samples)); h.n += samples.length;
  const j = new Float32Array(h.rest.length + samples.length); j.set(h.rest); j.set(samples, h.rest.length);
  let i = 0; for (; i + 512 <= j.length; i += 512) vad.acceptWaveform(j.slice(i, i + 512));
  h.rest = j.slice(i);
  if (vad.isDetected()) { if (h.first < 0) h.first = h.n; h.lastVoice = h.n; }
  while (!vad.isEmpty()) vad.pop();
  const sec = h.n / 16000;
  if (h.first < 0) return { started: false, end: sec > 9, text: '' };
  if (h.n - h.lastVoice < 1.1 * 16000 && sec < 30) return { started: true, end: false, text: '' };
  return { started: true, end: true, text: transcribe() };
}
function transcribe() {
  const h = heard, from = Math.max(0, h.first - 0.7 * 16000), all = new Float32Array(h.n); let at = 0; for (const c of h.all) { all.set(c, at); at += c.length; }
  const st = stt.createStream(); st.acceptWaveform({ sampleRate: 16000, samples: all.slice(from) }); stt.decode(st);
  const t = stt.getResult(st).text.replace(/<\|[^|]*\|>/g, '').trim(); heard = null;
  return /[가-힣a-z0-9]/i.test(t) ? t : '';
}

// ── 다른 프로그램 읽고 누르기. 작은 도우미(desktop/hands)가 맡고, 여기서는 말을 전하기만 한다 ──
const { Hands } = require('./hands.cjs');
const logLine = (t) => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'mallo.log'), `${new Date().toISOString()} ${String(t).slice(0, 400)}\n`); } catch { /* 기록은 없어도 된다 */ } };
const hands = new Hands(path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'build'), 'hands', mac ? 'mallo-hands' : 'mallo-hands.exe'), ['--skip', String(process.pid)], logLine);
// 시험할 때는 쓰시는 분의 진짜 창을 읽지 않는다. 시험이 가짜 손을 넣거나, 깃허브에서 진짜 손을 쓰겠다고 밝힌 때만 움직인다
const real = !testing || process.env.MALLO_HANDS === '1' || process.argv.includes('--smoke');
const hand = (what, o, ms) => (testing && global.testHands ? Promise.resolve(global.testHands(what, o ?? {})) : real ? hands.ask(what, o, ms) : Promise.reject(new Error('시험에서는 다른 창을 읽지 않습니다.')));

// 답을 화면 낭독기로 들으시게 말로 창을 앞으로 가져온다. 쓰시던 창은 기억했다가 Esc로 돌아간다.
// from: 돌아갈 창. seen: 부르셨을 때나 말로가 만졌을 때 앞에 있던 창. 답이 나왔을 때 앞에 있는 것이 seen이 아니거나
// 글쇠를 치고 계시면, 그사이에 다른 일을 하고 계신 것이다. 쓰시던 글이 끊기지 않게 끼어들지 않고 알림만 보낸다
// rose: 말로가 스스로 앞으로 나왔는지. 맥에서 손쉬운 사용 권한이 없으면 from을 알 수 없어, 이것으로 돌아갈지를 정한다
let from = null, seen = null, upAt = 0, calledAt = 0, rose = false;
const idle = () => (testing ? global.testIdle ?? 99 : powerMonitor.getSystemIdleTime());
const isUp = () => (testing && global.testHands ? !!global.testUp : !!win && !win.isDestroyed() && win.isVisible() && win.isFocused());
const front = () => hand('front').then((f) => (f?.wid != null && !f.none ? f.wid : null), () => null);
const SAYS = new Set(['nvda', 'jaws', 'sense']); // 프로그램이 할 말을 대신 말해 주는 화면 낭독기
const tell = async (text) => !!text && !isUp() && SAYS.has(reader) && hand('say', { text: String(text).slice(0, 2000) }).then((r) => !!r?.by, () => false);
/** kind: call 단축키로 다시 부르심, ask 여쭙는 말, done 답, away 새 창이 떠서 그 창에 계셔야 함. short: 창을 옮기지 않고 말해도 되는 짧은 답. all: 답 전체 */
async function comeUp(kind = 'done', short = '', all = '') {
  if (isUp()) return true;
  const at = await front(), busy = Date.now() - calledAt > 4000 && idle() < 2; if (kind !== 'call' && (at != null ? seen !== at || busy : mac && busy)) { if (kind !== 'away') await handlers.notice(kind); return false; }
  if (short && await tell(short)) return true; if (kind === 'away') return false;
  from = at; upAt = Date.now();
  if (testing) { trace.push(['up', at]); if (global.testHands) global.testUp = true; return true; }
  if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (mac) app.focus({ steal: true });
  for (let i = 0; i < 8 && !isUp(); i++) await sleep(50);
  if (!isUp()) { // 윈도우는 뒤에 있는 프로그램이 스스로 앞으로 나오지 못하게 할 때가 있다. 그때는 도우미가 끌어 올린다
    await hand('raise', mac ? { pid: process.pid } : { hwnd: Number(win.getNativeWindowHandle().readBigUInt64LE()) }).catch(() => {});
    for (let i = 0; i < 10 && !isUp(); i++) await sleep(50);
  }
  if (isUp()) { rose = true; return true; } from = null;
  if (kind !== 'ask' && await tell(all)) return true; // 윈도우가 끝내 앞으로 내보내 주지 않으면 그 자리에서 읽어 드린다
  win.flashFrame?.(true); await handlers.notice(kind); return false;
}
/** 화면 낭독기가 하던 말을 마칠 때까지. 엔브이디에이는 다 읽은 때를 알려 준다. 아니면 어림한 만큼 기다린다 */
async function quiet(ms) {
  const t = Date.now(); if (testing && !global.testHands) return sleep(ms);
  if (reader === 'nvda') { await sleep(350); if (await hand('quiet', { ms: 30000 }, 33000).then((r) => !!r?.by, () => false)) return; }
  await sleep(Math.max(0, ms - (Date.now() - t)));
}
async function goBack() {
  const wid = from, up = rose; from = null; rose = false; if (wid == null) { if (!mac || !up || testing) return false; step(); return true; } // 말로를 가리면 맥이 바로 앞에 쓰시던 프로그램을 앞으로 보낸다
  if (testing) { trace.push(['back', wid]); if (global.testHands) { global.testUp = false; return true; } }
  return hand('go', { wid, quiet: true }).then(() => true, () => { step(); return true; });
}
/** 말로 창을 치운다. 윈도우에서 창을 숨기면 초점이 갈 곳을 잃어서, 작게 내려 두어 그 앞에 쓰시던 창이 앞으로 오게 한다 */
function step() { if (mac) app.hide(); else win.minimize(); } // 맥에서 창까지 숨기면, 커맨드와 탭으로 돌아왔을 때 창이 없고 초점도 답에서 첫 버튼으로 옮겨진다
/** 누르거나 쓰기 전에 그 창을 앞으로 보낸다. 말로가 앞에 있는 채로 누르면, 새로 뜬 창을 화면 낭독기가 알아채지 못한다 */
const ACT = new Set(['tap', 'type', 'key', 'scroll', 'point']);
async function reach(what, o) {
  if (ACT.has(what) && isUp()) { const wid = await front(); if (wid != null) { from = null; await hand('go', { wid, quiet: true }).catch(() => {}); if (testing && global.testHands) global.testUp = false; } }
  const r = await hand(what, o); if (what === 'go') seen = o.wid; else if (r?.wid != null && r.items) seen = r.wid; return r;
}

// ── 부르는 단축키. 센스리더처럼 먼저 쓰는 프로그램이 있으면 다른 것으로 바꾼다 ──
const KEYS = mac ? ['Control+Shift+Space', 'Control+Shift+M', 'Control+Shift+F8'] : ['Control+Shift+Space', 'Control+Alt+Space', 'Control+Shift+M', 'Control+Alt+M'];
const call = { key: null, extra: null, all: KEYS };
function called() { calledAt = Date.now(); if (!isUp()) front().then((w) => { seen = w; }); win.webContents.send('shortcut'); }
function takeKey(to) {
  const want = to ?? load().plain.callKey ?? KEYS[0], was = call.key, on = (k) => { try { return globalShortcut.register(k, called); } catch { return false; } };
  globalShortcut.unregisterAll(); call.extra = null;
  call.key = [want, ...(to ? [was] : KEYS)].filter(Boolean).find((k, i, l) => l.indexOf(k) === i && !global.testTaken?.includes(k) && on(k)) ?? null;
  if (to && call.key === to) handlers.storeSet('callKey', to);
  if (reader === 'sense' && call.key === KEYS[0] && on(KEYS[1])) call.extra = KEYS[1]; // 센스리더 창이 열려 있으면 컨트롤 시프트 스페이스를 센스리더가 가져간다
  global.shortcutOk = !!call.key; return { ...call, want };
}

// ── 화면 낭독기가 켜져 있는지. 켜져 있으면 말로는 소리를 내지 않고 화면 낭독기가 읽게 한다 ──
let reader = null; // 'vo', 'nvda', 'jaws', 'sense', 'narrator', 'zoom'
const READERS = [['nvda', /"nvda(_\w+)?\.exe"/i], ['sense', /"(xvsrd|xvascend|sense ?reader)[^"]*\.exe"/i], ['jaws', /"(jfw|fusion)\.exe"/i], ['narrator', /"narrator\.exe"/i], ['zoom', /"zt\.exe"/i]];
async function checkReader() {
  let now = null;
  if (testing) now = global.testReader ? (global.testReader === true ? 'nvda' : global.testReader) : null;
  else if (mac) now = (await run('/usr/bin/defaults', ['read', 'com.apple.universalaccess', 'voiceOverOnOffKey']))?.trim() === '1' ? 'vo' : null;
  else { const t = await run('tasklist.exe', ['/FO', 'CSV', '/NH']); if (t == null) return !!reader; now = READERS.find(([, r]) => r.test(t))?.[0] ?? null; }
  const was = reader; reader = now;
  if (!!was !== !!now && win && !win.isDestroyed()) win.webContents.send('reader', !!now);
  if (!mac && (was === 'sense') !== (now === 'sense') && call.key) takeKey();
  return !!now;
}

// ── 앱 열기 ──
const ALIAS = { 메모장: process.platform === 'darwin' ? 'Notes' : 'Notepad', 계산기앱: 'Calculator', 엣지: 'Microsoft Edge', 파워포인트: 'Microsoft PowerPoint', ...Object.fromEntries(['탐색기', '파일탐색기', '파일 탐색기'].map((k) => [k, process.platform === 'darwin' ? 'Finder' : 'File Explorer'])), 아웃룩: 'Microsoft Outlook', 팀즈: 'Microsoft Teams', 한글: 'Hancom Office HWP', 카카오톡: 'KakaoTalk', 카톡: 'KakaoTalk', 메일: 'Mail', 달력: 'Calendar', 캘린더: 'Calendar', 메모: 'Notes', 설정: process.platform === 'darwin' ? 'System Settings' : 'Settings', 파인더: 'Finder', 사파리: 'Safari', 크롬: 'Google Chrome', 음악: 'Music', 사진: 'Photos', 계산기: 'Calculator', 메시지: 'Messages', 문자: 'Messages', 지도: 'Maps', 노션: 'Notion', 슬랙: 'Slack', 엑셀: 'Microsoft Excel', 워드: 'Microsoft Word', 줌: 'zoom.us' };
const SOUND = { Control: '컨트롤', Shift: '시프트', Alt: '알트', Space: '스페이스', M: '엠', F8: '에프 팔' }, sound = (k) => k.split('+').map((x) => SOUND[x] ?? x).join(' ');
const norm = (s) => s.toLowerCase().replace(/[\s.]/g, '');
const run = (cmd, args) => new Promise((r) => execFile(cmd, args, { timeout: 15000, windowsHide: true }, (e, out) => r(e ? null : out)));
// 바로 열어 드리는 설정 화면. 윈도우 이름은 마이크로소프트 문서(launch-settings)에 있는 것, 맥 이름은 맥에 들어 있는 설정 화면의 것이다
const SETTING = mac ? { wifi: 'com.apple.wifi-settings-extension', bluetooth: 'com.apple.BluetoothSettings', display: 'com.apple.Displays-Settings.extension', sound: 'com.apple.Sound-Settings.extension', notify: 'com.apple.Notifications-Settings.extension', dnd: 'com.apple.Focus-Settings.extension', battery: 'com.apple.Battery-Settings.extension', location: 'com.apple.settings.PrivacySecurity.extension?Privacy_LocationServices', security: 'com.apple.Lock-Screen-Settings.extension', access: 'com.apple.Accessibility-Settings.extension', home: '' }
  : { wifi: 'network-wifi', bluetooth: 'bluetooth', airplane: 'network-airplanemode', network: 'network-mobilehotspot', display: 'display', sound: 'sound', notify: 'notifications', dnd: Number(os.release().split('.')[2]) >= 22000 ? 'notifications' : 'quiethours', battery: 'powersleep', location: 'privacy-location', security: 'signinoptions', access: 'easeofaccess', home: '' }; // 윈도우 11은 방해 금지가 알림 화면에 있다
const FOLDERS = { 다운로드: 'downloads', 내려받기: 'downloads', 문서: 'documents', '내 문서': 'documents', '바탕 화면': 'desktop', 바탕화면: 'desktop', 사진: 'pictures', 그림: 'pictures', 음악: 'music', 동영상: 'videos', 비디오: 'videos' };
/** "다운로드 폴더 열어 줘". 사진, 음악은 프로그램 이름이기도 해서 폴더라고 하셨을 때만 */
async function openFolder(name) {
  const m = name.trim().match(/^(.+?)\s*(폴더)?$/), k = FOLDERS[m?.[1]]; if (!k || !m[2] && !/^(다운로드|바탕 ?화면|내 문서)$/.test(m[1])) return null;
  return (await shell.openPath(app.getPath(k))) ? null : name;
}
const RUNS = /\.(exe|msi|msix|msixbundle|appx|appxbundle|appinstaller|bat|cmd|com|scr|pif|cpl|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|msc|reg|lnk|url|webloc|jar|app|pkg|mpkg|dmg|command|sh|zsh|py|tool|workflow|scpt|applescript|terminal|iso|img|chm|xll|docm|xlsm|pptm)$/i, PART = /\.(crdownload|part|partial|download|opdownload|tmp)$/i;
/** 다운로드 폴더에서 가장 나중에 받은 파일 */
async function recent() {
  if (testing) return global.testRecent ?? null;
  const dir = app.getPath('downloads'), l = (await fs.promises.readdir(dir, { withFileTypes: true })).filter((d) => d.isFile() && !d.name.startsWith('.') && !/^(desktop\.ini|thumbs\.db)$/i.test(d.name)); let best = null;
  for (const d of l.slice(0, 4000)) { const t = await fs.promises.stat(path.join(dir, d.name)).catch(() => null), at = t && Math.max(t.birthtimeMs || 0, t.mtimeMs); if (t && (!best || at > best.at)) best = { name: d.name, at }; }
  return best && { name: best.name.normalize('NFC'), at: best.at, runs: RUNS.test(best.name), part: PART.test(best.name) };
}
async function openRecent(name, show) {
  if (testing) { trace.push(['openRecent', name, !!show]); return true; }
  const now = await recent(); if (!now || now.name !== name) return false; // 여쭙는 사이에 다른 것이 받아졌으면 열지 않는다
  const dir = app.getPath('downloads'), real = (await fs.promises.readdir(dir)).find((x) => x.normalize('NFC') === name), file = real && path.join(dir, real); if (!file) return false;
  if (show || now.runs) { shell.showItemInFolder(file); return true; }
  return !(await shell.openPath(file));
}
async function openApp(name) {
  if (!name) return null;
  const dir = await openFolder(name); if (dir) return dir;
  const want = [name, ALIAS[name]].filter(Boolean).map(norm);
  const best = (list) => list.find((a) => want.includes(norm(a.name))) ?? list.find((a) => want.some((w) => w.length > 1 && norm(a.name).includes(w)));
  if (mac) {
    const known = real && await hand('apps').catch(() => null), hit = known && best(known.flatMap((a) => [a, { ...a, name: a.file }])); // 도우미는 "메모", "사진"처럼 화면에 보이는 우리말 이름을 안다
    if (hit) return (await run('/usr/bin/open', [hit.path])) === null ? null : name;
    const dirs = ['/Applications', '/System/Applications', '/System/Applications/Utilities', path.join(app.getPath('home'), 'Applications')];
    const list = dirs.flatMap((d) => { try { return fs.readdirSync(d).filter((f) => f.endsWith('.app')).map((f) => ({ name: f.slice(0, -4).normalize('NFC'), path: path.join(d, f) })); } catch { return []; } });
    const a = best(list); if (!a) return null;
    return (await run('/usr/bin/open', [a.path])) === null ? null : name;
  }
  const out = await run('powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | ConvertTo-Json']);
  let list = []; try { list = [].concat(JSON.parse(out)).map((a) => ({ name: a.Name, id: a.AppID })); } catch { return null; }
  const a = best(list); if (!a) return null;
  await run('explorer.exe', [`shell:AppsFolder\\${a.id}`]); return name;
}
/** 깔린 프로그램 이름 */
async function appNames() {
  if (mac) return (await hand('apps')).map((a) => ({ name: a.name }));
  const out = await run('powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | Select-Object -ExpandProperty Name']);
  return (out ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 300).map((name) => ({ name }));
}

// ── 말로 전용 인터넷 창 ──
let said = [], yes = [], acted = 0, came = 0; // 사이트가 띄운 창의 글, 확인으로 답해도 된다고 하신 글, 말로가 이 쪽에서 마지막으로 누른 때, 이 쪽에 온 때
const WEB = { width: 1100, height: 850, show: false, title: '말로 인터넷 창', webPreferences: { partition: 'persist:web', contextIsolation: true, sandbox: true, disableDialogs: true, backgroundThrottling: false, preload: path.join(__dirname, 'web-preload.cjs'), nodeIntegrationInSubFrames: true } };
const kids = []; // 홈페이지가 연 새 창(우편번호 찾기, 본인 인증, 신청서). 맨 뒤의 것이 지금 보는 창이다
let turn = null; // 직접 하시라고 넘긴 창
const webTop = () => kids.findLast((w) => !w.isDestroyed()) ?? webWin(), webAll = () => [web, ...kids].filter((w) => w && !w.isDestroyed()), webClean = () => { turn = null; for (const k of [...kids]) k.destroy(); };
const ups = new WeakSet(), upWeb = (w) => { ups.add(w); if (testing) trace.push(['web', w.webContents.getURL()]); else { w.show(); w.focus(); } }; // 직접 하시라고 보여 드린 창
const hideWeb = () => { turn = null; const l = webAll().filter((w) => ups.delete(w) | w.isVisible()); if (l.length && !testing) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } for (const w of l) w.hide(); }; // 말로를 먼저 앞에 둔다. 보던 창부터 숨기면 초점이 다른 프로그램으로 간다
/** 넘긴 창을 닫으셨거나, 주소를 고르셔서 스스로 닫혔다. 다 하신 것이니 말로로 돌아와 이어서 한다 */
const webDone = () => { hideWeb(); win.webContents.send('web-done'); };
function webWin() {
  if (web && !web.isDestroyed()) return web;
  web = new BrowserWindow(WEB); dress(web);
  web.on('close', (e) => { if (!quitting) { e.preventDefault(); if (turn === web) webDone(); else web.hide(); } });
  web.webContents.session.setPermissionRequestHandler((_, __, cb) => cb(false));
  web.webContents.session.on('will-download', (e) => e.preventDefault());
  return web;
}
function dress(web) {
  const wc = web.webContents;
  // 새 창에서 고른 주소나 인증한 결과는 보던 쪽으로 돌아가야 한다. 그래서 진짜 새 창으로 열고, 닫히면 보던 쪽으로 돌아온다. 다섯 겹이 되면 보던 창에서 잇는다. 누르지 않았는데 저절로 뜨는 창은 막는다
  wc.setWindowOpenHandler(({ url, postBody: b }) => {
    if (!/^(https?:|about:blank|$)/.test(url) || !(Date.now() - acted < 15000 || web.isVisible() && Date.now() - came > 2500)) return { action: 'deny' };
    if (kids.length < 5) return { action: 'allow', overrideBrowserWindowOptions: WEB };
    if (/^http/.test(url)) wc.loadURL(url, b ? { postData: b.data, extraHeaders: `content-type: ${b.contentType}${b.boundary ? `; boundary=${b.boundary}` : ''}` } : {}).catch(() => {}); return { action: 'deny' };
  });
  wc.on('did-create-window', (k) => { kids.push(k); dress(k); k.on('closed', () => { kids.splice(kids.indexOf(k), 1); if (quitting) return; if (turn === k) webDone(); else if (ups.has(k)) upWeb(webTop()); }); if (web.isVisible()) upWeb(k); });
  wc.on('will-prevent-unload', (e) => { if (!web.isVisible() || dialog.showMessageBoxSync(web, { message: '이 화면을 떠날까요? 적으신 내용이 저장되지 않을 수 있어요.', buttons: ['떠나기', '머물기'], defaultId: 0, cancelId: 1, noLink: true }) === 0) e.preventDefault(); }); // 막아 두면 다음 쪽으로 가지 못하고 멈춘다
  wc.on('did-navigate', () => { acted = 0; came = Date.now(); });
  wc.on('will-navigate', (e, url) => { if (!/^https?:/.test(url)) e.preventDefault(); });
  wc.setAudioMuted(true);
}
/** 사이트의 알림창과 확인창. 숨어 있을 때는 적어 두고 취소로 답한다. 여쭌 뒤 네라고 하신 바로 그 글에만 한 번 확인으로 답한다. 직접 하시는 중이면 진짜 창으로 여쭌다 */
ipcMain.on('web-dialog', async (e, type, text) => {
  const web = webAll().find((w) => w.webContents === e.sender); if (!web) { e.returnValue = null; return; }
  const t = String(text ?? '').slice(0, 500), kind = type === 'confirm' || type === 'prompt' ? type : 'alert', i = kind === 'confirm' ? yes.indexOf(t) : -1; let ok = kind === 'alert' || i >= 0; if (i >= 0) yes.splice(i, 1);
  if (web.isVisible()) { const r = await dialog.showMessageBox(web, { message: kind === 'prompt' ? `${t}\n\n글을 적는 창인데, 이 창에서는 적을 수 없어요.` : t, buttons: kind === 'confirm' ? ['확인', '취소'] : ['확인'], defaultId: 0, cancelId: kind === 'confirm' ? 1 : 0, noLink: true }).catch(() => ({ response: 1 })); ok = kind !== 'prompt' && r.response === 0; }
  if (said.length < 20) said.push({ type: kind, text: t, ok }); e.returnValue = ok;
});

// ── 로그인 한 번으로 잇기: 이 컴퓨터 안의 임시 문 ──
let door, doorDone;
const closeDoor = (v) => { door?.close(); door = null; const d = doorDone; doorDone = null; d?.(v); };
const done = () => `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>로그인이 끝났어요</title><body style="font:600 1.6rem/1.6 sans-serif;padding:2rem;background:#101010;color:#fffdf2"><h1>로그인이 끝났어요</h1><p>말로가 이어서 안내해 드려요. ${mac ? '말로가 앞으로 나오지 않으면, 커맨드 키를 누른 채 탭을 눌러 말로로 돌아가세요.' : `말로가 앞으로 나오지 않으면, ${call.key ? `${sound(call.key)} 키를 함께 누르세요` : '알트 키를 누른 채 탭을 눌러 말로로 돌아가세요'}.`} 이 창은 닫으셔도 돼요.</p>`;

const { LocalClaude } = require('./local-claude.cjs');
let claude; const local = () => (claude ??= new LocalClaude(path.join(app.getPath('userData'), 'claude')));

const handlers = {
  localOk: () => !!load().plain.devClaude && local().available(), localChat: (o) => { if (!load().plain.devClaude) throw new Error('off'); return local().chat(o); }, localStop: () => claude?.stop(),
  storeGet: (k) => load().plain[k], storeSet: (k, v) => { load().plain[k] = v; save(); },
  secretGet: (k) => box.open(load().secret[k]),
  secretSet: (k, v) => { if (v == null) delete load().secret[k]; else load().secret[k] = box.seal(v); save(); },
  async http({ url, method = 'GET', headers, body, timeout = 20000 }) {
    if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('안전하지 않은 주소');
    const r = await net.fetch(url, { method, headers, body, signal: AbortSignal.timeout(timeout), credentials: 'omit' });
    return { status: r.status, text: await r.text(), headers: Object.fromEntries(r.headers) };
  },
  readerOn: () => checkReader(),
  // 말로를 보고 계시지 않을 때 결과나 물음이 있다고 알린다. 내용은 개인정보일 수 있어 싣지 않는다
  notice: async (kind) => {
    if (!testing && (win.isFocused() || webAll().some((w) => w.isFocused()))) return false;
    const how = call.key ? `${sound(call.key)} 키를 누르시면` : '말로를 여시면', body = kind === 'ask' ? `말로가 여쭤볼 것이 있어요. ${how} 들려 드려요.` : `말로에게 시키신 일이 끝났어요. ${how} 들려 드려요.`;
    if (await tell(body)) return true; // 윈도우 알림은 화면 낭독기가 못 읽고 지나갈 때가 많다
    if (testing) { trace.push(['notice', body]); return true; } if (!Notification.isSupported()) return false;
    const x = new Notification({ title: '말로', body }); x.on('click', () => { win.show(); win.focus(); }); x.show(); return true;
  },
  clipRead: () => clipboard.readText().slice(0, 500), clipClear: () => clipboard.clear(),
  oauthPrepare: () => new Promise((ok) => {
    closeDoor(null);
    door = http.createServer((q, s) => {
      const u = new URL(q.url, 'http://localhost'); if (u.pathname !== '/callback') { s.writeHead(404); return s.end(); }
      s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(done());
      const v = Object.fromEntries(u.searchParams); setTimeout(async () => { closeDoor(v); if (!testing) await comeUp('call'); }, 200);
    });
    door.listen(0, 'localhost', () => ok(door.address().port));
  }),
  oauthWait: (url) => new Promise((ok) => { doorDone = ok; if (testing) trace.push(['open', url]); else shell.openExternal(url); setTimeout(() => { if (doorDone === ok) closeDoor(null); }, 10 * 60000); }),
  oauthCancel: () => closeDoor(null),
  openApp: (n) => (testing && process.env.MALLO_HANDS !== '1' ? (trace.push(['openApp', n]), n) : openApp(n)), appNames: () => appNames(), appAlias: (n) => [n, ALIAS[n], ...(/ ?폴더$/.test(n) ? [n.replace(/ ?폴더$/, ''), { downloads: 'Downloads', documents: 'Documents', desktop: 'Desktop', pictures: 'Pictures', music: 'Music', videos: 'Videos' }[FOLDERS[n.replace(/ ?폴더$/, '')]]] : [])].filter(Boolean), recent, openRecent,
  // 말씀하신 것이 있는 설정 화면. 정해 둔 이름만 받고, 그 화면이 없으면 false
  openSetting: async (page) => { const u = Object.hasOwn(SETTING, page) ? SETTING[page] : null; if (u == null) return false; const to = mac ? `x-apple.systempreferences:${u}` : `ms-settings:${u}`; if (testing && process.env.MALLO_HANDS !== '1') { trace.push(['open', to]); return true; } return shell.openExternal(to).then(() => true, () => false); },
  openUrl: (u) => { // 정해 둔 네 곳만 연다: 새 버전 파일, 무료 모델 설정, 네이버와 유튜브에서 찾은 화면
    if (!/^https:\/\/(github\.com\/Paul-heejeoung\/mallo\/releases\/download\/v[\d.]+\/mallo-[\w.-]+|openrouter\.ai\/settings\/privacy|search\.naver\.com\/search\.naver\?query=[\w%.!~*'()-]{1,900}|www\.youtube\.com\/results\?search_query=[\w%.!~*'()-]{1,900})$/.test(u)) throw new Error('안전하지 않은 주소');
    if (testing) trace.push(['open', u]); else return shell.openExternal(u);
  },
  webLoad: async (u, stay) => { if (!/^https?:\/\//.test(u)) throw new Error('주소가 아닙니다'); if (!stay) webClean(); const wc = webTop().webContents; let dom = false; const seen = () => { dom = true; }; wc.once('did-navigate', seen);
    try { await within(wc.loadURL(u), 12000, 'slow'); } catch (e) { if (e.message === 'slow') { wc.stop(); if (!dom) throw new Error('이 홈페이지가 12초 동안 대답하지 않습니다. 다른 곳에서 찾으세요.'); } else if (!/ERR_ABORTED/.test(String(e))) throw e; } finally { wc.off('did-navigate', seen); } },
  webSaid: () => said.splice(0), webAnswer: (l) => { yes = (Array.isArray(l) ? l : []).slice(0, 5).map(String); },
  webRun: (js, act) => { // 누르면 스스로 닫히는 새 창도 있다. 그러면 누른 것이다
    if (act) acted = Date.now(); const w = webTop(); let shut; const gone = new Promise((ok) => { shut = () => ok(act ? '{"v":true}' : null); w.once('closed', shut); });
    return within(Promise.race([w.webContents.executeJavaScriptInIsolatedWorld(999, [{ code: js }]).catch((e) => { if (w.isDestroyed()) return gone; throw e; }), gone]), 8000, '화면이 대답하지 않습니다').finally(() => w.off('closed', shut));
  },
  webDepth: () => kids.length, webLoading: () => webTop().webContents.isLoadingMainFrame(), webBack: () => { const w = webTop(), h = w.webContents.navigationHistory, i = h.getActiveIndex(); if (i > 0 && !/^about:/.test(h.getEntryAtIndex(i - 1)?.url ?? '')) h.goToIndex(i - 1); else if (kids.includes(w)) w.destroy(); },
  webShow: () => upWeb(turn = webTop()), webHide: () => hideWeb(),
  log: (t) => logLine(t),
  quit: () => { setTimeout(() => app.quit(), 200); },
  hands: (what, o) => reach(what, o), handsNew: () => hands.stop(), comeUp, goBack, tell, quiet, callKey: (to) => (to && KEYS.includes(to) ? takeKey(to) : { ...call, want: load().plain.callKey ?? KEYS[0] }),
  // 새 버전이 되면 맥은 예전에 켜 두신 권한을 새 앱의 것으로 치지 않는다. 켜져 보이지만 안 되는 줄을 지우고 다시 여쭙게 한다
  handsReset: async () => { if (!mac || !app.isPackaged || testing) return; hands.stop(); await run('/usr/bin/tccutil', ['reset', 'Accessibility', 'kr.mallo.app']); },
  startup: (on) => { if (testing) { if (on != null) global.testStartup = !!on; return !!global.testStartup; } if (on != null) app.setLoginItemSettings({ openAtLogin: !!on, args: ['--quiet'] }); return app.getLoginItemSettings(mac ? {} : { args: ['--quiet'] }).openAtLogin; },
  micPermission: () => (process.platform === 'darwin' ? systemPreferences.askForMediaAccess('microphone') : true),
  sttStart: () => sttReset(), sttFeed: (s) => feed(s),
  testListen: () => ({ error: 'silence' }), testRoute: () => global.testRoute ?? { headphones: false, name: '스피커' },
};
for (const [k, f] of Object.entries(handlers)) ipcMain.handle(k, (e, ...a) => { if (e.senderFrame !== win?.webContents.mainFrame) throw new Error('허용되지 않은 곳'); return f(...a); });
ipcMain.on('info', (e) => { e.returnValue = { testing, sttAvailable: sttAvailable(), laptop: process.platform === 'darwin', version: app.getVersion(), hasHands: hands.available() || testing && !!process.env.MALLO_HANDS, quiet: process.argv.includes('--quiet') || mac && app.getLoginItemSettings().wasOpenedAtLogin, os: process.platform, macos: mac ? parseInt(process.getSystemVersion(), 10) || 0 : 0, arch: app.runningUnderARM64Translation ? 'arm64' : process.arch }; });
ipcMain.on('trace', (_, k, v) => trace.push([k, v]));

let quitting = false, tray = null;
app.on('before-quit', () => { quitting = true; claude?.stop(); hands.stop(); });
app.on('activate', () => { win?.show(); });
/** 창을 닫으셔도 말로는 남아 있어, 어느 프로그램에서나 부르실 수 있다. 처음 한 번만 알려 드린다 */
function stay(e) {
  if (quitting || testing) return; e.preventDefault(); if (from != null) goBack(); else step(); if (load().plain.stayTold || !Notification.isSupported()) return;
  handlers.storeSet('stayTold', true); new Notification({ title: '말로는 계속 켜져 있어요', body: `${call.key ? `${sound(call.key)} 키를 함께 누르시면 언제든 다시 부르실 수 있어요. ` : ''}끄시려면 말로 끝내 줘라고 하세요.` }).show();
}
app.on('window-all-closed', () => app.quit());
app.on('second-instance', () => { win?.show(); win?.focus(); });

app.whenReady().then(async () => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '말로', submenu: [...(mac ? [{ role: 'hide', label: '말로 가리기' }, { role: 'close', label: '창 닫기' }] : []), { label: '말로 끝내기', accelerator: 'CommandOrControl+Q', click: () => app.quit() }] },
    { label: '편집', submenu: [{ role: 'cut', label: '잘라내기' }, { role: 'copy', label: '복사' }, { role: 'paste', label: '붙여넣기' }, { role: 'selectAll', label: '모두 선택' }] },
    { label: '보기', submenu: [{ role: 'zoomIn', label: '크게', accelerator: 'CommandOrControl+=' }, { role: 'zoomOut', label: '작게' }, { role: 'resetZoom', label: '원래 크기' }] },
  ]));
  app.setAppUserModelId('kr.mallo.app'); app.setAccessibilitySupportEnabled(true);
  session.defaultSession.setPermissionRequestHandler((_, perm, cb) => cb(perm === 'media'));
  const quiet = process.argv.includes('--quiet') || mac && app.getLoginItemSettings().wasOpenedAtLogin; // 컴퓨터를 켤 때 함께 켜진 것이면 창을 띄우지 않고 기다린다
  if (real && !process.argv.includes('--smoke')) hands.start();
  win = new BrowserWindow({ width: 760, height: 900, minWidth: 320, show: !quiet || !load().plain.welcomed, title: '말로', backgroundColor: '#0e1120', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('close', stay); win.on('closed', () => app.quit()); win.on('focus', () => { seen = null; checkReader(); win.webContents.send('front'); }); win.on('blur', () => { if (Date.now() - upAt > 1500) { from = null; rose = false; } }); setInterval(() => { if (win && !win.isDestroyed() && win.isFocused()) checkReader(); }, 15000).unref?.();
  if (!mac && !testing) { try { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')).resize({ width: 32, height: 32 })); tray.setToolTip('말로'); tray.setContextMenu(Menu.buildFromTemplate([{ label: '말로 열기', click: () => { win.show(); win.focus(); } }, { label: '말로 끝내기', click: () => app.quit() }])); tray.on('click', () => { win.show(); win.focus(); }); } catch (e) { logLine(e); } }
  global.trace = trace; global.mainWin = win;
  await win.loadFile(path.join(__dirname, '..', 'build', 'app', 'index.html'));
  takeKey(); global.called = called;
  if (process.argv.includes('--smoke')) smoke();
});

// 설치된 앱이 스스로 하는 간단한 점검 (윈도우 자동 시험에서도 쓴다)
async function smoke() {
  const out = { ok: false };
  try {
    await new Promise((r) => setTimeout(r, 3000));
    out.title = await win.webContents.executeJavaScript('document.querySelector("h1").textContent');
    await win.webContents.executeJavaScript('mallo.stop().then(()=>mallo.hear("지금 몇 시야"))');
    out.spoken = trace.filter((t) => t[0] === 'speak').map((t) => t[1]);
    out.voices = await win.webContents.executeJavaScript('new Promise(r=>{const f=()=>r(speechSynthesis.getVoices().filter(v=>/^ko/i.test(v.lang)).map(v=>v.name));f0=speechSynthesis.getVoices();f0.length?f():(speechSynthesis.onvoiceschanged=f,setTimeout(f,3000))})');
    if (sttAvailable()) {
      out.stt = 'loaded'; sttReset(); const f = process.argv.find((a) => a.startsWith('--smoke-wav='))?.slice(12);
      if (f) { const w = require('sherpa-onnx-node').readWave(f, false); let r = {}; for (let i = 0; i < w.samples.length && !r.end; i += 1600) r = feed(w.samples.slice(i, i + 1600)); out.heard = r.text; } else feed(new Float32Array(1600));
    }
    await handlers.secretSet('smoke', 'x'); out.secret = handlers.secretGet('smoke') === 'x'; handlers.secretSet('smoke', null);
    out.ok = out.title === '말로' && out.spoken.some((s) => /지금은 오/.test(s)) && out.stt === 'loaded' && out.secret;
  } catch (e) { out.error = String(e.stack ?? e); }
  const f = process.argv.find((a) => a.startsWith('--smoke-out='))?.slice(12); if (f) fs.writeFileSync(f, JSON.stringify(out, null, 1)); console.log(`SMOKE ${JSON.stringify(out)}`);
  quitting = true; app.exit(out.ok ? 0 : 1);
}
