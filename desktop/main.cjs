// 컴퓨터용 껍데기. 기기 기능만 맡고, 판단은 core/가 한다.
const { app, BrowserWindow, ipcMain, shell, clipboard, safeStorage, globalShortcut, systemPreferences, session, net, Menu, Notification } = require('electron');
const path = require('node:path'), fs = require('node:fs'), http = require('node:http'), { execFile } = require('node:child_process');

// 맥에서 키체인 암호 창이 뜨지 않게 한다 (secrets.cjs 설명 참고)
if (process.platform === 'darwin') app.commandLine.appendSwitch('use-mock-keychain');
const box = require('./secrets.cjs').makeBox({ dir: () => app.getPath('userData'), safeStorage });
// 대답 없는 홈페이지를 끝없이 기다리지 않는다
const within = (p, ms, msg) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(msg)), ms); })]).finally(() => clearTimeout(t)); };
const testing = !app.isPackaged && process.env.MALLO_TEST === '1' || process.argv.includes('--smoke');
if (process.env.MALLO_DATA && !app.isPackaged) app.setPath('userData', process.env.MALLO_DATA);
const res = (...p) => (app.isPackaged ? path.join(process.resourcesPath, ...p) : path.join(__dirname, '..', ...p));
if (!app.requestSingleInstanceLock()) app.quit();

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

// ── 화면 낭독기가 켜져 있는지. 켜져 있으면 말로는 소리를 내지 않고 화면 낭독기가 읽게 한다 ──
let readerOn = false;
async function checkReader() {
  let on;
  if (testing) on = !!global.testReader;
  else if (process.platform === 'darwin') on = (await run('/usr/bin/defaults', ['read', 'com.apple.universalaccess', 'voiceOverOnOffKey']))?.trim() === '1';
  else { const t = await run('tasklist.exe', ['/FO', 'CSV', '/NH']); on = /"(nvda|jfw|narrator|zt|sense ?reader[^"]*)\.exe"/i.test(t ?? ''); }
  if (on !== readerOn) { readerOn = on; if (win && !win.isDestroyed()) win.webContents.send('reader', on); }
  return on;
}

// ── 앱 열기 ──
const ALIAS = { 카카오톡: 'KakaoTalk', 카톡: 'KakaoTalk', 메일: 'Mail', 달력: 'Calendar', 캘린더: 'Calendar', 메모: 'Notes', 설정: 'System Settings', 사파리: 'Safari', 크롬: 'Google Chrome', 음악: 'Music', 사진: 'Photos', 계산기: 'Calculator', 메시지: 'Messages', 문자: 'Messages', 지도: 'Maps', 노션: 'Notion', 슬랙: 'Slack', 엑셀: 'Microsoft Excel', 워드: 'Microsoft Word', 줌: 'zoom.us' };
const norm = (s) => s.toLowerCase().replace(/[\s.]/g, '');
const run = (cmd, args) => new Promise((r) => execFile(cmd, args, { timeout: 15000, windowsHide: true }, (e, out) => r(e ? null : out)));
async function openApp(name) {
  if (!name) return null;
  const want = [name, ALIAS[name]].filter(Boolean).map(norm);
  const best = (list) => list.find((a) => want.includes(norm(a.name))) ?? list.find((a) => want.some((w) => w.length > 1 && norm(a.name).includes(w)));
  if (process.platform === 'darwin') {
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

// ── 말로 전용 인터넷 창 ──
function webWin() {
  if (web && !web.isDestroyed()) return web;
  web = new BrowserWindow({ width: 1100, height: 850, show: false, title: '말로 인터넷 창', webPreferences: { partition: 'persist:web', contextIsolation: true, sandbox: true, disableDialogs: true, backgroundThrottling: false } });
  web.on('close', (e) => { if (!quitting) { e.preventDefault(); web.hide(); } });
  const wc = web.webContents;
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) wc.loadURL(url).catch(() => {}); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (!/^https?:/.test(url)) e.preventDefault(); });
  wc.session.setPermissionRequestHandler((_, __, cb) => cb(false));
  wc.session.on('will-download', (e) => e.preventDefault());
  wc.setAudioMuted(true);
  return web;
}

// ── 로그인 한 번으로 잇기: 이 컴퓨터 안의 임시 문 ──
let door, doorDone;
const closeDoor = (v) => { door?.close(); door = null; const d = doorDone; doorDone = null; d?.(v); };
const DONE = '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>로그인이 끝났어요</title><body style="font:600 1.6rem/1.6 sans-serif;padding:2rem;background:#101010;color:#fffdf2"><h1>로그인이 끝났어요</h1><p>이 창은 닫으셔도 돼요. 말로로 돌아가면 이어서 안내해 드려요.</p>';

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
  notice: (kind) => {
    if (!testing && (win.isFocused() || web?.isFocused?.()) || !Notification.isSupported()) return false;
    const body = kind === 'ask' ? '말로가 여쭤볼 것이 있어요. 말로를 열고 대답해 주세요.' : '맡기신 일의 결과가 나왔어요. 말로를 열면 들으실 수 있어요.';
    if (testing) { trace.push(['notice', body]); return true; }
    const x = new Notification({ title: '말로', body }); x.on('click', () => { win.show(); win.focus(); }); x.show(); return true;
  },
  clipRead: () => clipboard.readText().slice(0, 500), clipClear: () => clipboard.clear(),
  oauthPrepare: () => new Promise((ok) => {
    closeDoor(null);
    door = http.createServer((q, s) => {
      const u = new URL(q.url, 'http://localhost'); if (u.pathname !== '/callback') { s.writeHead(404); return s.end(); }
      s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(DONE);
      const v = Object.fromEntries(u.searchParams); setTimeout(() => { closeDoor(v); if (!testing) { win.show(); win.focus(); app.focus({ steal: true }); } }, 200);
    });
    door.listen(0, 'localhost', () => ok(door.address().port));
  }),
  oauthWait: (url) => new Promise((ok) => { doorDone = ok; if (testing) trace.push(['open', url]); else shell.openExternal(url); setTimeout(() => { if (doorDone === ok) closeDoor(null); }, 10 * 60000); }),
  oauthCancel: () => closeDoor(null),
  openApp: (n) => (testing ? (trace.push(['openApp', n]), n) : openApp(n)),
  openUrl: (u) => { // 정해 둔 두 곳만 연다
    if (!/^https:\/\/(github\.com\/Paul-heejeoung\/mallo\/releases\/download\/v[\d.]+\/mallo-[\w.-]+|openrouter\.ai\/settings\/privacy)$/.test(u)) throw new Error('안전하지 않은 주소');
    if (testing) trace.push(['open', u]); else return shell.openExternal(u);
  },
  webLoad: async (u) => { if (!/^https?:\/\//.test(u)) throw new Error('주소가 아닙니다'); const wc = webWin().webContents; let dom = false; const seen = () => { dom = true; }; wc.once('did-navigate', seen);
    try { await within(wc.loadURL(u), 12000, 'slow'); } catch (e) { if (e.message === 'slow') { wc.stop(); if (!dom) throw new Error('이 홈페이지가 12초 동안 대답하지 않습니다. 다른 곳에서 찾으세요.'); } else if (!/ERR_ABORTED/.test(String(e))) throw e; } finally { wc.off('did-navigate', seen); } },
  webRun: (js) => within(webWin().webContents.executeJavaScriptInIsolatedWorld(999, [{ code: js }]), 8000, '화면이 대답하지 않습니다'),
  webLoading: () => webWin().webContents.isLoadingMainFrame(), webBack: () => { const h = webWin().webContents.navigationHistory; const i = h.getActiveIndex(); if (i > 0) h.goToIndex(i - 1); },
  webShow: () => { if (!testing) { webWin().show(); webWin().focus(); } }, webHide: () => { if (web && !web.isDestroyed() && web.isVisible()) { web.hide(); win.focus(); } },
  log: (t) => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'mallo.log'), `${new Date().toISOString()} ${String(t).slice(0, 400)}\n`); } catch { /* 기록은 없어도 된다 */ } },
  micPermission: () => (process.platform === 'darwin' ? systemPreferences.askForMediaAccess('microphone') : true),
  sttStart: () => sttReset(), sttFeed: (s) => feed(s),
  testListen: () => ({ error: 'silence' }), testRoute: () => global.testRoute ?? { headphones: false, name: '스피커' },
};
for (const [k, f] of Object.entries(handlers)) ipcMain.handle(k, (e, ...a) => { if (e.senderFrame !== win?.webContents.mainFrame) throw new Error('허용되지 않은 곳'); return f(...a); });
ipcMain.on('info', (e) => { e.returnValue = { testing, sttAvailable: sttAvailable(), laptop: process.platform === 'darwin', version: app.getVersion(), os: process.platform, arch: app.runningUnderARM64Translation ? 'arm64' : process.arch }; });
ipcMain.on('trace', (_, k, v) => trace.push([k, v]));

let quitting = false;
app.on('before-quit', () => { quitting = true; claude?.stop(); });
app.on('window-all-closed', () => app.quit());
app.on('second-instance', () => { win?.show(); win?.focus(); });

app.whenReady().then(async () => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ label: '말로', submenu: [{ role: 'hide', label: '말로 가리기' }, { role: 'quit', label: '말로 끝내기' }] }] : []),
    { label: '편집', submenu: [{ role: 'cut', label: '잘라내기' }, { role: 'copy', label: '복사' }, { role: 'paste', label: '붙여넣기' }, { role: 'selectAll', label: '모두 선택' }] },
    { label: '보기', submenu: [{ role: 'zoomIn', label: '크게', accelerator: 'CommandOrControl+=' }, { role: 'zoomOut', label: '작게' }, { role: 'resetZoom', label: '원래 크기' }] },
  ]));
  app.setAppUserModelId('kr.mallo.app'); app.setAccessibilitySupportEnabled(true);
  session.defaultSession.setPermissionRequestHandler((_, perm, cb) => cb(perm === 'media'));
  win = new BrowserWindow({ width: 760, height: 900, minWidth: 320, title: '말로', backgroundColor: '#0e1120', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('closed', () => app.quit()); win.on('focus', () => checkReader()); setInterval(() => { if (win && !win.isDestroyed() && win.isFocused()) checkReader(); }, 15000).unref?.();
  global.trace = trace; global.mainWin = win;
  await win.loadFile(path.join(__dirname, '..', 'build', 'app', 'index.html'));
  globalShortcut.register('Control+Shift+Space', () => { win.webContents.send('shortcut'); });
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
