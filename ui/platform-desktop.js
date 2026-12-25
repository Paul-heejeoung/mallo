import { tone } from './signals.js';
import * as speech from './voices.js';
import { makeWeb } from '../core/web-page.js';
import { named } from '../core/names.js';
import { cover } from './cover.js';

const EAR = /이어폰|헤드폰|헤드셋|에어팟|버즈|headphone|headset|earphone|earbud|airpods|buds|pods|WH-|WF-|QC\d|shokz|aftershokz|openrun|beats|hands-free/i;
const LOUD = /스피커|speaker|display|monitor|hdmi|tv|built-in output|internal|soundbar|homepod/i;

export function desktop() {
  const n = window.malloNative;
  let cancel = null, rec = null;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), hand = (what, o) => n.hands(what, o), flat = (x) => (x ?? '').toLowerCase().replace(/[\s.]/g, '');
  /** 부르는 이름은 프로그램 이름과 창 제목을 함께. 인터넷 창은 제목을 보아야 은행인지 알 수 있다 */
  const shape = (s) => { if (s?.items) { const w = s.window ?? ''; s.program = s.title; s.title = !w || w === s.title ? s.title : w.includes(s.title) ? w : `${s.title}, ${w}`; } return named(s); };
  const poor = (s) => { if (s.none || s.locked || s.seen || s.items.some((e) => e.password)) return false; const l = s.items.filter((e) => !e.bar), t = l.filter((e) => e.tap), ok = t.filter((e) => e.label && !/^이름 없는/.test(e.label)); return l.filter((e) => e.label).length < 3 || t.length > 3 && t.length - ok.length > ok.length; };
  let able = null; // 화면을 찍을 수 있는지. 맥은 따로 허락하셔야 해서, 읽다가 갑자기 권한 창이 뜨지 않게 먼저 알아본다
  const can = async (again) => { if (again) await n.handsNew(); return (able = (await hand('ready').catch(() => null)) ?? { on: false, see: false, ocr: false }); };
  /** 이름표가 거의 없는 창이면, 찍어서 컴퓨터 안에서 글자를 읽어 보탠다 */
  const rich = async (raw) => { const s = shape(raw); if (!poor(s)) return s; if (!able) await can(); if (!able.see || !able.ocr) return { ...s, blind: true }; try { return shape(await hand('see')); } catch { return { ...s, blind: true }; } };
  const pc = !n.hasHands ? null : {
    can, ready: async () => (await can()).on, back: () => n.goBack(),
    openSettings: async (stale, what = 'hands') => { if (stale) await n.handsReset(); await hand('ask', { what }).catch(() => {}); },
    apps: () => n.appNames(), windows: () => hand('windows'),
    go: async (wid) => rich(await hand('go', { wid })),
    look: async () => rich(await hand('look')), see: async () => shape(await hand('see')),
    tap: async (id) => rich(await hand('tap', { item: id })), aim: (id) => hand('aim', { item: id }), type: async (id, text, enter) => rich(await hand('type', { item: id, text, enter: !!enter })), key: async (keys) => rich(await hand('key', { keys })),
    scroll: async (dir, on) => rich(await hand('scroll', { dir, ...(on != null ? { on } : {}) })), point: async (x, y) => shape(await hand('point', { x, y })),
    picture: () => hand('picture').then(shape), photo: (whole) => hand('photo', { whole: !!whole }).then(shape),
    open: async (name) => { if (!(await p.openApp(name))) throw new Error(`${name} 프로그램을 찾지 못했습니다.`); let s; for (let i = 0; i < 6; i++) { s = await pc.look(); if (s.items.length > 2) break; await wait(500); } return s; },
  };

  const p = {
    kind: 'desktop', version: n.version, os: n.os, macos: n.macos, arch: n.arch, openUrl: (u) => n.openUrl(u),
    // 맥 보이스오버, 윈도우 엔브이디에이와 내레이터, 센스리더. 화면 낭독기는 옮긴 초점을 스스로 읽는다
    reader: { on: () => n.readerOn?.() ?? false, onChange: (f) => n.onReader?.(f), hush() {}, hold: (kind, short, all) => n.comeUp(kind, short, all), tell: (t) => n.tell(t), quiet: (ms) => n.quiet(ms) },
    signal: (name) => { n.trace?.('signal', name); tone(name); },
    tts: {
      voices: speech.list,
      async speak(text, { rate = 1, volume = 1, voice: id = '' } = {}) {
        n.trace?.('speak', text);
        if (n.testing) return;
        let off = false;
        const voice = await Promise.race([speech.choose(id), new Promise((r) => { cancel = () => { off = true; r(); }; })]); if (off) return;
        await new Promise((done) => {
          const u = new SpeechSynthesisUtterance(text); if (voice) u.voice = voice; u.lang = 'ko-KR'; u.rate = rate; u.volume = volume;
          const guard = setTimeout(end, 4000 + text.length * 400 / rate);
          function end() { clearTimeout(guard); cancel = null; done(); }
          u.onend = u.onerror = end; cancel = end; speechSynthesis.speak(u);
        });
      },
      stop() { speechSynthesis.cancel(); cancel?.(); },
    },
    stt: {
      available: n.sttAvailable,
      async listen() {
        rec?.finish({ error: 'cancelled' });
        if (n.testing) return n.testListen();
        let stream;
        try { if (!(await n.micPermission())) return { error: 'permission' }; // 윈도우에서는 화면 낭독기 목소리처럼 컴퓨터에서 나는 소리를 모두 마이크에서 뺀다. 맥에서는 그러려면 따로 권한을 여쭈어야 해서 쓰지 않는다
          stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: n.os === 'win32' ? { ideal: 'all' } : true, noiseSuppression: true, autoGainControl: true } }); }
        catch (e) { return { error: /^(NotFound|DevicesNotFound|NotReadable|Overconstrained)/.test(e?.name ?? '') ? 'nomic' : 'permission' }; }
        const ctx = new AudioContext({ sampleRate: 16000 });
        const src = URL.createObjectURL(new Blob(['registerProcessor("t",class extends AudioWorkletProcessor{b=[];process(i){const c=i[0][0];if(c){this.b.push(...c);if(this.b.length>=1600)this.port.postMessage(new Float32Array(this.b.splice(0)))}return true}})'], { type: 'text/javascript' }));
        await ctx.audioWorklet.addModule(src); URL.revokeObjectURL(src);
        const node = new AudioWorkletNode(ctx, 't'); ctx.createMediaStreamSource(stream).connect(node);
        await n.sttStart();
        return new Promise((resolve) => {
          const finish = (r) => { if (!rec) return; rec = null; node.port.onmessage = null; stream.getTracks().forEach((t) => t.stop()); ctx.close(); resolve(r); };
          rec = { finish }; const t0 = Date.now(); let busy = false; const q = [];
          node.port.onmessage = async (e) => {
            q.push(e.data); if (busy) return; busy = true;
            while (q.length && rec) {
              const s = await n.sttFeed(q.shift());
              if (s.end || Date.now() - t0 > 32000) { finish(s.text ? { text: s.text } : { error: 'silence' }); }
            }
            busy = false;
          };
        });
      },
      stop() { rec?.finish({ error: 'cancelled' }); },
    },
    store: { get: (k) => n.storeGet(k), set: (k, v) => n.storeSet(k, v) },
    secret: { get: (k) => n.secretGet(k), set: (k, v) => n.secretSet(k, v) },
    http: (r) => n.http(r),
    async audioRoute() {
      if (n.testing) return n.testRoute();
      try {
        const d = (await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === 'audiooutput');
        const out = d.find((x) => x.deviceId === 'default') ?? d[0]; const name = (out?.label ?? '').replace(/^(default|기본값|기본)\s*-\s*/i, '');
        return { headphones: EAR.test(name) ? true : LOUD.test(name) ? false : null, name };
      } catch { return { headphones: null, name: '' }; }
    },
    onRoute(f) { let last = ''; navigator.mediaDevices?.addEventListener('devicechange', async () => { const r = await p.audioRoute(); if (r.name !== last) { last = r.name; f(r); } }); n.onTestRoute?.(f); },
    clipboard: { read: () => n.clipRead(), clear: () => n.clipClear() },
    async oauth(build) { const port = await n.oauthPrepare(); const url = await build(`http://localhost:${port}/callback`); return n.oauthWait(url); },
    oauthCancel: () => n.oauthCancel(),
    // 이미 열려 있으면 그 창으로 옮기고, 아니면 연 다음 창이 앞에 나올 때까지 기다린다
    async openApp(name) {
      const names = (await n.appAlias(name)).map(flat).filter((x) => x.length > 1), mine = (w) => names.some((x) => flat(w.title).includes(x) || flat(w.window).includes(x));
      const was = pc && await hand('windows').catch(() => null), old = was?.find((w) => names.includes(flat(w.title))) ?? was?.find((w) => names.some((x) => flat(w.title).includes(x)));
      if (old) { await hand('go', { wid: old.wid, quiet: true }); return name; }
      if (!(await n.openApp(name))) return null; if (!was) return name;
      for (let i = 0; i < 32; i++) {
        await wait(250); const l = await hand('windows').catch(() => null), w = l?.find((x) => !was.some((y) => y.wid === x.wid)) ?? l?.find(mine); if (!w) continue;
        if (!w.front || i > 6) await hand('go', { wid: w.wid, quiet: true }).catch(() => {}); break;
      }
      return name;
    },
    ...(pc ? { phone: pc, pc } : {}), home: () => n.goBack(), startup: (on) => n.startup(on), quit: () => n.quit(), online: async () => navigator.onLine, setting: (page) => n.openSetting(page), recent: () => n.recent(), openRecent: (name, show) => n.openRecent(name, show), callKey: (to) => n.callKey(to),
    /** 창 이름을 찾을 때 쓸 이름들. 엣지는 Microsoft Edge이기도 하다 */
    names: (name) => n.appAlias(name),
    notice: { allowed: async () => true, allow: async () => true, show: (kind) => n.notice(kind) },
    async battery() { const b = await navigator.getBattery?.(); return b && !(b.charging && b.level === 1 && b.chargingTime === 0 && !n.laptop) ? { percent: Math.round(b.level * 100), charging: b.charging } : null; },
    web: makeWeb({ load: (u, stay) => n.webLoad(u, stay), run: (js, act) => n.webRun(js, act), said: () => n.webSaid(), answer: (l) => n.webAnswer(l), loading: () => n.webLoading(), depth: () => n.webDepth(), back: () => n.webBack(), show: () => n.webShow(), hide: () => n.webHide() }),
    localClaude: { available: () => n.localOk(), chat: (o) => n.localChat(JSON.parse(JSON.stringify(o))), stop: () => n.localStop() },
    log: (t) => n.log(t), cover,
  };
  n.onShortcut(() => window.__malloCall()); n.onFront?.(() => window.__malloFront?.()); n.onWebDone?.(() => { if (window.mallo?.pending?.hint === '다 했어요') window.mallo.hear('다 했어요'); });
  return p;
}
