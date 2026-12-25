// 시험용 작은 앱. 텍스트 편집기가 앞에 있을 때 답을 들려주는 방법을 하나씩 해 본다. 시키는 일은 HTTP로 받는다(compare.mjs).
const { app, BrowserWindow, globalShortcut, Notification } = require('electron'); const http = require('node:http'), path = require('node:path');
process.on('uncaughtException', (e) => { console.error('시험용 앱 오류', e); app.exit(1); });
app.setPath('userData', path.join(require('node:os').tmpdir(), `mallo-compare-${process.pid}`));
const page = (title, body) => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}<script>window.n=0</script></body></html>`)}`;
let main, small, onKey = 'none', leave = 'raise'; const events = [], note = (k, v) => events.push([Date.now(), k, v]);
const js = (w, code) => w.webContents.executeJavaScript(code, true), wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 답을 어떤 모양의 글로 올릴지. p가 지금 말로의 모양이다. 초점이 갔을 때 보이스오버가 글을 읽는 모양을 찾는다
const KINDS = {
  p: '<p tabindex=-1>글</p>', h2: '<h2 tabindex=-1>글</h2>', label: '<p tabindex=-1 aria-label="글">글</p>', labelled: '<div role=group tabindex=-1 aria-labelledby=t번><p id=t번>글</p></div>', article: '<article tabindex=-1 aria-label="글"><p>글</p></article>',
  img: '<p role=img tabindex=-1 aria-label="글">글</p>', button: '<button>글</button>', field: '<textarea readonly rows=3 cols=50 aria-label="답">글</textarea>', dialog: '<div role=alertdialog tabindex=-1 aria-label="말로의 답" aria-describedby=t번><p id=t번>글</p></div>', wrap: '<div tabindex=-1><p>글</p></div>',
  // 답 뒤에 붙는 "그룹이(가) 비어 있음"을 없앨 수 있는 모양이 있는지
  div: '<div tabindex=-1>글</div>', span: '<p tabindex=-1><span>글</span></p>', tail: '<p tabindex=-1>글<span> </span></p>', named: '<p tabindex=-1 aria-roledescription="답">글</p>', namedSpan: '<p tabindex=-1 aria-roledescription="답"><span>글</span><span> </span></p>', note: '<p role=note tabindex=-1>글</p>', noteNamed: '<p role=note aria-roledescription="답" tabindex=-1>글</p>', noteMore: '<p role=note aria-roledescription="답" tabindex=-1>글<span> 자세한 내용이 2개 이어져요.</span></p>',
};
/** 답만 올린다 */
const put = (w, t, kind = 'p') => js(w, `{const n=++window.n,d=document.createElement('div');d.innerHTML=${JSON.stringify(KINDS[kind])}.replaceAll('글',${JSON.stringify(t)}).replaceAll('번',n);d.firstChild.id='a'+n;document.getElementById('log').append(d.firstChild)}0`);
/** 그 문단에 초점을 둔다 */
const land = (w) => js(w, `document.getElementById('a'+window.n).focus({preventScroll:true}),document.hasFocus()`);
/** 같은 문단을 새로 만들어 다시 초점을 둔다. 지금 말로가 돌아왔을 때 하는 것 */
const again = (w) => js(w, `new Promise((r)=>{const p=document.getElementById('a'+window.n),q=p.cloneNode(true);p.replaceWith(q);setTimeout(()=>{q.focus({preventScroll:true});r(document.hasFocus())},60)})`);
/** 0.7의 comeUp과 같은 방법으로 창을 앞으로 */
async function up(w = main) { const t = Date.now(); if (w.isMinimized()) w.restore(); w.show(); w.focus(); app.focus({ steal: true }); for (let i = 0; i < 60 && !w.isFocused(); i++) await wait(10); note('앞으로', `${Date.now() - t}밀리초 ${w.isFocused()}`); return w.isFocused(); }
const live = (id, t) => js(main, `{const e=document.getElementById('${id}');e.textContent='';setTimeout(()=>{e.textContent=${JSON.stringify(t)}},60)}0`);
function esc(w, back) { w.webContents.on('before-input-event', (e, i) => { if (i.type !== 'keyDown') return; note('글쇠', i.key); if (i.key === 'Escape') { e.preventDefault(); back(); } }); }
/** 원래 프로그램으로 돌아가기. raise: 도우미가 그 프로그램을 앞으로(0.7의 방법), hide: 이 앱을 감추기 */
const back = () => { note('돌아가기', leave); if (leave === 'hide') app.hide(); else fetch('http://127.0.0.1:9445/back').catch(() => {}); };
async function little(o = {}, title = '말로') {
  small?.destroy(); small = new BrowserWindow({ width: 520, height: 240, show: false, title, minimizable: false, maximizable: false, ...o, webPreferences: { backgroundThrottling: false } });
  esc(small, () => { small.destroy(); if (o.type !== 'panel') back(); }); await small.loadURL(page(title, '<div id="log"></div>')); return small;
}
const front = (ms) => async (t, kind) => { await put(main, t, kind); await up(); if (ms) await wait(ms); return land(main); };
const ways = {
  now: async (t) => { await put(main, t); return land(main); }, // 0.6.1: 뒤에 있는 창 안에서 초점만
  front0: front(0), front150: front(150), front250: front(250), front400: front(400), front700: front(700), front1200: front(1200),
  before: async (t, kind) => { await put(main, t, kind); await land(main); return up(); }, // 뒤에서 초점을 먼저 두고 앞으로
  frontLive: async (t) => { await put(main, t); await up(); await wait(150); return live('alert', t); }, // 앞으로 온 뒤 초점 대신 aria-live assertive
  frontNotify: async (t) => { await put(main, t); await up(); await wait(150); return ways.notifyHigh(t); },
  beforeNotify: async (t) => { await ways.before(t); await wait(150); return ways.notifyHigh(t); }, // 초점은 먼저 두고, 앞으로 온 뒤 알림말
  beforeLive: async (t) => { await ways.before(t); await wait(150); return live('alert', t); },
  beforeAgain: async (t, kind) => { await put(main, t, kind); await land(main); await up(); await wait(700); return again(main); },
  noTitle: async (t) => { main.setTitle(' '); await js(main, 'document.title=" "'); return front(0)(t); }, // 창 이름을 비우고
  titleIs: async (t) => { await js(main, `document.title=${JSON.stringify(t)}`); main.setTitle(t); return up(); }, // 답을 창 이름으로
  small: async (t) => { await little(); await put(small, t); await up(small); return land(small); },
  panel: async (t) => { await little({ type: 'panel' }); await put(small, t); small.show(); small.focus(); for (let i = 0; i < 40 && !small.isFocused(); i++) await wait(10); note('판', small.isFocused()); return land(small); }, // 앱은 그대로 두고 글쇠만 받는 판(스포트라이트처럼)
  panelBefore: async (t) => { await little({ type: 'panel' }); await put(small, t); await land(small); small.show(); small.focus(); return true; },
  polite: (t) => live('polite', t), assertive: (t) => live('alert', t),
  notify: (t) => js(main, `document.ariaNotify?(document.ariaNotify(${JSON.stringify(t)}),'있음'):'없음'`), notifyHigh: (t) => js(main, `document.ariaNotify?(document.ariaNotify(${JSON.stringify(t)},{priority:'high'}),'있음'):'없음'`),
  toast: (t) => { const n = new Notification({ title: '말로', body: t }); n.on('show', () => note('알림', '떴음')); n.on('failed', (_, e) => note('알림', `안 뜸 ${e}`)); n.on('click', () => note('알림', '누름')); n.show(); return Notification.isSupported(); },
  voice: (t) => js(main, `{const u=new SpeechSynthesisUtterance(${JSON.stringify(t)});u.lang='ko-KR';speechSynthesis.speak(u)}0`), // 말로가 제 목소리로
};
// 단축키를 누른 바로 그때 할 일
const keys = { none: () => {}, up: async () => { await put(main, '듣고 있어요.'); await up(); land(main); }, upQuiet: () => up() };
const state = () => ({ front: main.isFocused(), small: small && !small.isDestroyed() ? small.isFocused() : null, events: events.splice(0) });
app.whenReady().then(async () => {
  app.setAccessibilitySupportEnabled(true);
  main = new BrowserWindow({ width: 760, height: 600, title: '말로', webPreferences: { backgroundThrottling: false } }); esc(main, back);
  await main.loadURL(page('말로', '<main><h1>말로 시험</h1><div id="log"><p>앞의 답이에요.</p></div><button>말하기</button><label>메시지 입력 <input></label></main><div id="polite" aria-live="polite"></div><div id="alert" aria-live="assertive"></div>'));
  note('단축키', globalShortcut.register('Control+Shift+Space', () => { note('단축키', '눌림'); keys[onKey](); }));
  http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c; const o = JSON.parse(b || '{}'); let r, error;
    try {
      if (o.way) r = await ways[o.way](o.text, o.kind); if (o.key) onKey = o.key; if (o.leave) leave = o.leave;
      if (o.reset) { small?.destroy(); small = null; onKey = 'none'; leave = 'raise'; main.setTitle('말로'); await js(main, 'document.title="말로";document.getElementById("polite").textContent=document.getElementById("alert").textContent="";document.activeElement?.blur()'); }
    } catch (e) { error = String(e); }
    s.end(JSON.stringify({ r, error, ...state() }));
  }).listen(9444, '127.0.0.1');
});
