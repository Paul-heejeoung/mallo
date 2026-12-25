import * as speech from './voices.js';
import { tone, VIBES } from './signals.js';
import { ear } from './ear.js';

// 설치하지 않고 써 보는 체험판. 두뇌는 앱과 같고, 메시지만 지어낸 것이다. 진짜 카카오톡과 문자에는 닿지 않는다.
const ONLY = '안드로이드 휴대폰에 설치한 말로에서 할 수 있어요.'; // 아이폰에는 설치하는 말로가 없다
/** 홈페이지의 보기 설정에서 고르신 글자 크기와 색을 처음 값으로 이어받는다. 여기서 따로 고르시면 그것을 쓴다 */
function chosen() {
  try { const v = JSON.parse(localStorage.getItem('mallo.view')); if (!v || !(v.size || v.theme || v.width)) return undefined; const s = Number(v.size) || 1; return { size: [1, 1.3, 1.7, 2.4].reduce((a, x) => (Math.abs(x - s) < Math.abs(a - s) ? x : a)), theme: v.theme || 'auto', width: v.width || 'full' }; } catch { return undefined; }
}
export function web() {
  const real = document.documentElement.dataset.edition === 'web'; // 'web'이면 설치 없이 진짜로 쓰는 말로, 아니면 체험판
  const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition, mem = new Map(), ago = (m) => Date.now() - m * 60000;
  let read = false, cancel = null, heard = false, told = false;
  /** 소리가 나지 않는 브라우저. 조용히 넘어가면 앱이 멈춘 줄 아신다 */
  const mute = () => { if (told) return; told = true; tone('error'); dispatchEvent(new Event('mallo-mute')); };
  const talks = [
    { id: '1', kind: 'kakao', who: '엄마', group: false, fresh: true, canReply: true, items: [{ from: '엄마', text: '오늘 저녁에 올 때 두부 좀 사 와', time: ago(10) }] },
    { id: '2', kind: 'sms', who: '행복은행', group: false, fresh: true, canReply: false, items: [{ from: '행복은행', text: '국민연금 612,000원이 입금되었습니다. 잔액 1,840,500원', time: ago(42) }] },
    { id: '3', kind: 'kakao', who: '산악회', group: true, fresh: true, canReply: true, items: [{ from: '영수', text: '토요일 아침 9시에 관악산 입구에서 봐요', time: ago(65) }] },
  ];
  const pf = {
    kind: 'web', signal: (n) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(VIBES[n]?.slice(1) ?? []); } catch { /* 진동이 없는 기기 */ } tone(n); },
    trial: {
      hello: '말로 체험판이에요. 연습용 메시지가 세 개 와 있어요. 카카오톡 읽어 줘라고 말하거나 써 보세요.',
      sent: ' 체험판이라 진짜로 나가지는 않았어요.', friend: '체험판에서는 연습용 메시지를 보낸 엄마와 산악회에게만 답장해 보실 수 있어요.',
      eyes: `체험판에서는 카메라를 쓰지 않아요. 약 봉투나 고지서 읽기는 ${ONLY}`, update: '체험판은 항상 최신 버전이에요.', task: `그 일은 체험판에서 하지 못해요. 기차표 찾기나 다른 앱 대신 쓰기는 ${ONLY}`,
      news: `뉴스는 ${ONLY}`, open_app: `다른 앱 열기는 ${ONLY}`, calendar: `달력은 ${ONLY}`, read_screen: `다른 앱 화면 읽기는 ${ONLY}`, press: `대신 누르기는 ${ONLY}`,
      connect: `AI 연결은 ${ONLY}`, login_way: `AI 연결은 ${ONLY}`, have_key: `AI 연결은 ${ONLY}`, connect_service: `다른 서비스 연결은 ${ONLY}`,
    },
    /** 브라우저는 사람이 한 번 누른 뒤에만 소리를 내게 한다. 시작하기를 누를 때까지 기다린다 */
    gate: () => new Promise((r) => { const b = document.getElementById('begin'); const c = document.getElementById('begin-reader'); c.disabled = b.disabled = false; b.onclick = c.onclick = (e) => { read = e.currentTarget === c; tone('done'); if (!read) try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch { /* 소리 없는 브라우저 */ } document.getElementById('intro').hidden = true; document.getElementById('app').hidden = false; if (!read) document.getElementById('talk').focus(); r(); }; }),
    reader: { on: async () => read, hush() {} }, // 홈페이지는 화면 낭독기가 켜져 있는지 알 수 없어, 시작할 때 고르신 대로 한다
    tts: {
      voices: speech.list,
      async speak(text, { rate = 1, volume = 1, voice: id = '' } = {}) {
        (window.__said ??= []).push(text); let off = false; const voice = await Promise.race([speech.choose(id), new Promise((r) => { cancel = () => { off = true; r(); }; })]); if (off) return; if (!window.speechSynthesis) { mute(); return new Promise((r) => { const t = setTimeout(r, 400 + text.length * 60); cancel = () => { clearTimeout(t); r(); }; }); }
        await new Promise((done) => {
          const u = new SpeechSynthesisUtterance(text); if (voice) u.voice = voice; u.lang = 'ko-KR'; u.rate = rate; u.volume = volume;
          const guard = setTimeout(end, 4000 + text.length * 400 / rate); function end() { clearTimeout(guard); cancel = null; done(); }
          u.onstart = () => { heard = true; }; u.onend = end; u.onerror = (e) => { if (!heard && !/interrupted|canceled/.test(e.error)) mute(); end(); }; cancel = end; window.__u = u; speechSynthesis.speak(u); // __u: 말하는 도중에 치워지면 끝 신호가 오지 않는 브라우저가 있다
        });
      },
      stop() { window.speechSynthesis?.cancel(); cancel?.(); },
    },
    stt: ear(Rec, { granted: async () => (await navigator.permissions?.query({ name: 'microphone' }))?.state === 'granted' }),
    store: { get: async (k) => (k === 'welcomed' ? true : mem.get(k) ?? (k === 'look' ? chosen() : undefined)), set: async (k, v) => { mem.set(k, v); } }, // 아무것도 남기지 않는다
    secret: { get: async () => null, set: async () => {} },
    async http(r) { const x = await fetch(r.url, { method: r.method ?? 'GET' }); return { status: x.status, text: await x.text(), headers: {} }; },
    audioRoute: async () => ({ headphones: null, name: '' }), onRoute() {}, // 인터넷 앱은 이어폰이 꽂혔는지 알 수 없다. 모른다고 해야 틀린 말을 하지 않는다
    messages: { ready: async () => true, openSettings: async () => {}, list: async () => talks, async reply(id, text) { talks.find((t) => t.id === id).items.push({ from: '나', text, time: Date.now() }); setTimeout(() => dispatchEvent(new Event('mallo-replied')), 1500); } },
    async battery() { const b = await navigator.getBattery?.(); return b ? { percent: Math.round(b.level * 100), charging: b.charging } : null; },
    log() {},
  };
  return real ? live(pf, (v) => { if (v != null) read = v; return read; }) : pf;
}

/** 설치 없이 진짜로 쓰는 말로. 설정만 이 브라우저에 남고, AI 열쇠는 화면을 닫으면 사라진다 */
function live(pf, reading) {
  let box; try { box = localStorage; box.getItem('mallo.x'); } catch { const m = new Map(); box = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; } // 저장을 막아 둔 브라우저에서도 열린다
  const P = 'mallo.', L = box, $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search), NO = ONLY;
  const load = (k) => { try { return JSON.parse(L.getItem(P + k)) ?? undefined; } catch { return undefined; } };
  let key = null, done = null, saved = null; try { saved = JSON.parse(sessionStorage.getItem(P + 'login')); sessionStorage.removeItem(P + 'login'); } catch { /* 없음 */ }
  const back = saved && !q.has('shared') && (q.has('code') || !saved.told) ? { ...saved, code: q.get('code'), got: q.get('state') } : null, shared = q.has('shared'); if (location.search) history.replaceState(null, '', location.pathname); // 주소에 남은 확인 번호를 바로 지운다
  delete pf.trial; delete pf.messages;
  const start = pf.gate, input = $('photo');
  input.addEventListener('cancel', () => done?.('none'));
  input.onchange = async () => { const f = input.files[0]; input.value = ''; if (f) done?.(await shrink(f).catch(() => 'bad')); };
  return Object.assign(pf, {
    lite: {
      letters: `카카오톡과 문자는 ${NO}`, news: `뉴스는 ${NO}`, open_app: `다른 앱 열기는 ${NO}`, calendar: `달력은 ${NO}`, notifications: `온 메시지 읽기는 ${NO}`, read_screen: `다른 앱 화면 읽기는 ${NO}`, press: `대신 누르기는 ${NO}`,
      connect_service: `다른 서비스 연결은 ${NO}`, update: '설치하지 않고 쓰는 말로는 항상 최신 버전이에요.', screen: '여기서는 다른 화면을 볼 수 없어요. 화면을 캡처한 뒤에 사진 설명해 줘라고 하시고, 그 사진을 골라 주세요.',
    },
    store: { get: async (k) => (k === 'welcomed' ? true : load(k) ?? (k === 'look' ? chosen() : undefined)), set: async (k, v) => { try { if (k === 'voice' && v && v !== 'auto') L.setItem(P + 'how', JSON.stringify(v)); v == null ? L.removeItem(P + k) : L.setItem(P + k, JSON.stringify(v)); } catch { /* 저장을 막아 둔 브라우저 */ } } },
    secret: { get: async (k) => (k === 'ai.key' ? key : null), set: async (k, v) => { if (k === 'ai.key') key = v; } }, // 화면을 닫으면 사라진다
    async http(r) {
      const c = new AbortController(), t = setTimeout(() => c.abort(), r.timeout ?? 20000);
      try { const x = await fetch(r.url, { method: r.method ?? 'GET', headers: r.headers, body: r.body, signal: c.signal }); return { status: x.status, text: await x.text(), headers: {} }; } catch { throw new Error(c.signal.aborted ? 'timeout' : 'network'); } finally { clearTimeout(t); }
    },
    async gate() {
      if (load('how') === 'reader') { reading(true); $('intro').hidden = true; $('app').hidden = false; return; } // 지난번에 화면 낭독기를 고르셨으면 바로 연다
      if (back?.code) $('intro').querySelector('.big1').textContent = '로그인이 끝났어요. 이어서 쓰시려면 아래에서 하나를 누르세요.';
      await start(); await this.store.set('how', reading() ? 'reader' : 'mallo'); await this.store.set('voice', null);
    },
    openUrl: async (u) => { window.open(u, '_blank', 'noopener'); },
    callback: location.origin + location.pathname,
    site: new URL('../', location).href,
    link: true, // 새 창은 사람이 누른 순간에만 열린다
    outside: /Android|iPhone/.test(navigator.userAgent) ? { tel: true } : undefined, // 휴대폰의 인터넷 앱에서는 누르시면 걸리는 전화 걸기 버튼(tel:)을 드린다. 컴퓨터에는 걸 전화가 없다
    /** 보내기 창은 앱을 정해 열 수 없고, 누르신 그 순간에 바로 불러야 열린다. 화면의 버튼에서만 부른다 */
    send: navigator.share && (/Android|iPhone|iPad/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) ? async (text) => { try { await navigator.share({ text }); return 'ok'; } catch (e) { return e.name === 'AbortError' ? 'closed' : 'no'; } } : undefined,
    async copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } },
    canLeave() { try { sessionStorage.setItem(P + 't', '1'); sessionStorage.removeItem(P + 't'); return true; } catch { return false; } },
    leave(url, keep) { this.left = true; sessionStorage.setItem(P + 'login', JSON.stringify(keep)); location.assign(url); },
    online: async () => navigator.onLine !== false,
    /** 로그인하지 않고 뒤로 돌아오시면 떠나기 전 화면이 그대로 되살아난다. 부탁하신 말은 버리고, 맡긴 사진은 꺼내면서 지운다. 앞으로 가서 마저 로그인하실 수는 있게 둔다 */
    async again() { this.left = false; try { const s = JSON.parse(sessionStorage.getItem(P + 'login')); if (s) sessionStorage.setItem(P + 'login', JSON.stringify({ ...s, wish: undefined, told: true })); } catch { /* 없음 */ } return { back: {}, shared: await kept.take().catch(() => null) }; },
    ready: async () => (back ? null : await (saved ? kept.drop() : kept.tidy()).catch(() => {}), { back, shared: shared ? await take().catch(() => ({})) : back ? await kept.take().catch(() => null) : null }),
    shared: kept,
    /** 사진 한 장. 누르셔야 카메라나 앨범이 열린다. 그만두시면 null */
    camera: {
      ask: () => new Promise((r) => { done = (v) => { done = null; r(v); }; }),
      open(cam) { cam ? input.setAttribute('capture', 'environment') : input.removeAttribute('capture'); input.click(); },
      drop() { done?.(null); },
    },
  });
}
async function shrink(file) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}
/** 다른 앱에서 공유로 보내신 글이나 사진. 이 기기 안의 서비스 일꾼이 받아 두었다. 읽자마자 지운다 */
async function take() {
  const c = await caches.open('mallo-shared'); let text = '', file = null;
  try { text = await (await c.match('text'))?.text() ?? ''; file = await (await c.match('file'))?.blob() ?? null; } finally { await caches.delete('mallo-shared'); }
  return { text, image: file ? await shrink(file).catch(() => 'bad') : null };
}
/** AI에 로그인하러 다녀오시는 동안만 맡아 두는 사진. 10분이 지나면 보지 않고 지운다 */
const kept = {
  async keep(image) { const c = await caches.open('mallo-kept'); await c.put('image', new Response(image)); await c.put('at', new Response(String(Date.now()))); },
  async drop() { await caches.delete('mallo-kept'); },
  /** 묵은 것만. 다른 탭에서 로그인하시는 동안 맡긴 사진은 두어야 한다 */
  async tidy() { if (!(await caches.has('mallo-kept'))) return; const at = Number(await (await (await caches.open('mallo-kept')).match('at'))?.text()); if (!(Date.now() - at < 600000)) await this.drop(); },
  async take() { try { const c = await caches.open('mallo-kept'), at = Number(await (await c.match('at'))?.text()), i = await (await c.match('image'))?.text(); return i && Date.now() - at < 600000 ? { image: i } : null; } finally { await caches.delete('mallo-kept'); } },
};
