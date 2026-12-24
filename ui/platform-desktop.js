import { tone } from './signals.js';
import { makeWeb } from '../core/web-page.js';

const EAR = /이어폰|헤드폰|헤드셋|에어팟|버즈|headphone|headset|earphone|earbud|airpods|buds|pods|WH-|WF-|QC\d|shokz|aftershokz|openrun|beats|hands-free/i;
const LOUD = /스피커|speaker|display|monitor|hdmi|tv|built-in output|internal|soundbar|homepod/i;

export function desktop() {
  const n = window.malloNative;
  let voice = null, cancel = null, rec = null;
  const voices = () => new Promise((r) => { const v = speechSynthesis.getVoices(); if (v.length) return r(v); speechSynthesis.onvoiceschanged = () => r(speechSynthesis.getVoices()); setTimeout(() => r(speechSynthesis.getVoices()), 1500); });
  const pick = async () => { const v = (await voices()).filter((x) => /^ko/i.test(x.lang)); return v.find((x) => /premium|enhanced|고품질|natural|online/i.test(x.name)) ?? v.find((x) => /yuna|유나|heami|sunhi|sun-hi/i.test(x.name)) ?? v[0]; };

  const p = {
    kind: 'desktop', version: n.version, os: n.os, arch: n.arch, openUrl: (u) => n.openUrl(u),
    // 맥 보이스오버, 윈도우 엔브이디에이와 내레이터, 센스리더. 화면 낭독기는 옮긴 초점을 스스로 읽는다
    reader: { on: () => n.readerOn?.() ?? false, onChange: (f) => n.onReader?.(f), hush() {} },
    signal: (name) => { n.trace?.('signal', name); tone(name); },
    tts: {
      async speak(text, { rate = 1, volume = 1 } = {}) {
        voice ??= await pick(); n.trace?.('speak', text);
        if (n.testing) return;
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
        try { if (!(await n.micPermission())) return { error: 'permission' }; stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
        catch { return { error: 'permission' }; }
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
    openApp: (name) => n.openApp(name),
    async battery() { const b = await navigator.getBattery?.(); return b && !(b.charging && b.level === 1 && b.chargingTime === 0 && !n.laptop) ? { percent: Math.round(b.level * 100), charging: b.charging } : null; },
    web: makeWeb({ load: (u) => n.webLoad(u), run: (js) => n.webRun(js), loading: () => n.webLoading(), back: () => n.webBack(), show: () => n.webShow(), hide: () => n.webHide() }),
    localClaude: { available: () => n.localOk(), chat: (o) => n.localChat(JSON.parse(JSON.stringify(o))), stop: () => n.localStop() },
    log: (t) => n.log(t),
  };
  n.onShortcut(() => window.mallo.press());
  return p;
}
