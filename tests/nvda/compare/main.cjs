// 시험용 작은 앱. 다른 프로그램이 앞에 있을 때 답을 들려주는 방법을 하나씩 해 본다. 시키는 일은 HTTP로 받는다(compare.mjs).
const { app, BrowserWindow, globalShortcut, Notification } = require('electron'); const http = require('node:http'), path = require('node:path');
process.on('uncaughtException', (e) => { console.error('시험용 앱 오류', e); app.exit(1); });
app.setPath('userData', path.join(require('node:os').tmpdir(), `mallo-compare-${process.pid}`));
const page = (title, body) => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`)}`;
let main, small, onKey = null; const events = [];
const note = (k, v) => events.push([Date.now(), k, v]);
const js = (w, code) => w.webContents.executeJavaScript(code, true);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 말로처럼 새 문단을 올리고 0.15초 뒤에 초점을 옮긴다 */
const answer = (w, t) => js(w, `new Promise((r)=>{const p=document.createElement('p');p.tabIndex=-1;p.textContent=${JSON.stringify(t)};document.getElementById('log').append(p);setTimeout(()=>{p.focus({preventScroll:true});r(document.hasFocus())},150)})`);
const set = (id, t) => js(main, `{const e=document.getElementById('${id}');e.textContent='';setTimeout(()=>{e.textContent=${JSON.stringify(t)}},60)}`);
/** 돌아가는 키(Esc). back: 창을 어떻게 비킬지 */
function esc(w, back) { w.webContents.on('before-input-event', (e, i) => { note('key', `${i.type} ${i.key}`); if (i.type === 'keyDown' && i.key === 'Escape') { e.preventDefault(); note('esc', back()); } }); }
let leave = 'blur';
const back = () => { if (leave === 'blur') main.blur(); if (leave === 'minimize') main.minimize(); if (leave === 'hide') main.hide(); return leave; };

function little(o = {}, body = '<main id="log"></main>', title = '말로') {
  small?.destroy(); small = new BrowserWindow({ width: 520, height: 260, show: false, title, alwaysOnTop: true, skipTaskbar: false, minimizable: false, maximizable: false, autoHideMenuBar: true, ...o, webPreferences: { backgroundThrottling: false } });
  esc(small, () => { small.destroy(); return 'small.destroy'; }); return small.loadURL(page(title, body)).then(() => small);
}

const ways = {
  // 지금 말로가 하는 것: 뒤에 있는 창 안에서 초점만 옮긴다
  now: (t) => answer(main, t),
  // (가) 말로 창을 앞으로
  show: async (t) => { main.show(); main.focus(); return answer(main, t); },
  focus: async (t) => { main.focus(); return answer(main, t); },
  steal: async (t) => { app.focus({ steal: true }); return answer(main, t); },
  top: async (t) => { main.setAlwaysOnTop(true); main.show(); main.focus(); main.setAlwaysOnTop(false); return answer(main, t); },
  topTop: async (t) => { main.setAlwaysOnTop(true); main.moveTop(); main.show(); main.focus(); return answer(main, t); },
  restore: async (t) => { main.minimize(); await wait(50); main.restore(); main.focus(); return answer(main, t); },
  answerThenShow: async (t) => { const r = await answer(main, t); main.show(); main.focus(); return r; },
  showThenWait: async (t) => { main.show(); main.focus(); await wait(1500); return answer(main, t); },
  answerThenRestore: async (t) => { const r = await answer(main, t); main.minimize(); await wait(50); main.restore(); main.focus(); return r; },
  // (나) 작은 새 창
  small: async (t) => { await little(); small.show(); small.focus(); return answer(small, t); },
  smallPlain: async (t) => { await little({ alwaysOnTop: false }, '<div id="log"></div>', '말로'); small.show(); small.focus(); return answer(small, t); },
  smallReady: async (t) => { await little({ alwaysOnTop: false }, `<div id="log"><p id="a" tabindex="-1">${t}</p></div><script>document.getElementById("a").focus()</script>`, '말로'); small.show(); small.focus(); return true; },
  smallDialog: async (t) => { await little({}, `<div id="log" role="alertdialog" aria-label="말로의 답" aria-describedby="d" tabindex="-1"><p id="d">${t}</p><button>닫기</button></div>`); small.show(); small.focus(); await js(small, 'document.getElementById("log").focus()'); return true; },
  // (다) 앞으로 나오지 않고 말하기
  live: (t) => set('polite', t),
  alert: (t) => set('alert', t),
  ariaNotify: (t) => js(main, `document.ariaNotify?(document.ariaNotify(${JSON.stringify(t)},{priority:'high'}),'있음'):'없음'`),
  topLive: async (t) => { main.setAlwaysOnTop(true); await wait(300); return set('polite', t); },
  topAlert: async (t) => { main.setAlwaysOnTop(true); await wait(300); return set('alert', t); },
  topNotify: async (t) => { main.setAlwaysOnTop(true); await wait(300); return ways.ariaNotify(t); },
  corner: async (t) => { await little({ focusable: false, frame: false }, '<div id="polite" aria-live="assertive"></div>'); small.showInactive(); await wait(600); return js(small, `{const e=document.getElementById('polite');e.textContent=${JSON.stringify(t)}}`); },
  toast: (t) => { const n = new Notification({ title: '말로', body: t }); n.on('show', () => note('toast', 'show')); n.on('failed', (_, e) => note('toast', String(e))); n.on('click', () => { note('toast', 'click'); main.show(); main.focus(); }); n.show(); return Notification.isSupported(); },
};
// 단축키를 누른 바로 그때 할 일
const keys = {
  none: () => {}, show: () => { main.show(); main.focus(); },
  showShort: () => { js(main, `{const b=document.querySelector('button');b.textContent='듣고 있어요';b.focus()}`); main.show(); main.focus(); },
  small: async () => { await little({}, '<main id="log"><p tabindex="-1" id="a">듣고 있어요.</p></main>'); small.show(); small.focus(); js(small, 'document.getElementById("a").focus()'); },
  smallQuiet: async () => { await little({}, '<main id="log" tabindex="-1"></main>', '말로'); small.show(); small.focus(); },
};
const state = () => ({ front: main.isFocused(), visible: main.isVisible(), min: main.isMinimized(), top: main.isAlwaysOnTop(), small: small && !small.isDestroyed() ? { front: small.isFocused(), visible: small.isVisible() } : null, events: events.splice(0) });
app.whenReady().then(async () => {
  app.setAppUserModelId('kr.mallo.compare'); app.setAccessibilitySupportEnabled(true);
  main = new BrowserWindow({ width: 760, height: 700, title: '말로 시험', webPreferences: { backgroundThrottling: false } }); esc(main, back);
  await main.loadURL(page('말로 시험', '<h1>말로 시험</h1><div id="log"><p>앞의 답이에요.</p></div><button>말하기</button><label>메시지 입력 <input></label><div id="polite" aria-live="polite"></div><div id="alert" role="alert"></div>'));
  note('hotkey', globalShortcut.register('Control+Shift+Space', () => { note('hotkey', 'pressed'); keys[onKey ?? 'none'](); }));
  http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c; const o = JSON.parse(b || '{}'); let r, error;
    try {
      if (o.way) r = await ways[o.way](o.text);
      if (o.key) onKey = o.key; if (o.leave) leave = o.leave;
      if (o.small) r = await answer(small, o.small);
      if (o.min) main.minimize();
      if (o.reset) { small?.destroy(); small = null; main.setAlwaysOnTop(false); onKey = null; leave = 'blur'; if (!main.isVisible() || main.isMinimized()) main.showInactive(); await js(main, 'document.querySelector("button").textContent="말하기";document.getElementById("polite").textContent=document.getElementById("alert").textContent=""'); }
    } catch (e) { error = String(e); }
    s.end(JSON.stringify({ r, error, ...state() }));
  }).listen(9444, '127.0.0.1');
});
