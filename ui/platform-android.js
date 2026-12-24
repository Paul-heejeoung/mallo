import { tone, VIBES } from './signals.js';
import { makeWeb } from '../core/web-page.js';

// 안드로이드 껍데기(Java)와 이야기한다. call(이름, 인자들) → 약속
export function android() {
  const A = window.MalloAndroid, wait = new Map(); let n = 0, routeFn = null;
  window.__malloReply = (id, ok, json) => { const w = wait.get(id); if (!w) return; wait.delete(id); const v = json == null ? null : JSON.parse(json); ok ? w[0](v) : w[1](new Error(v)); };
  window.__malloRoute = (json) => routeFn?.(JSON.parse(json));
  const call = (name, ...a) => new Promise((r, j) => { const id = ++n; wait.set(id, [r, j]); A.call(id, name, JSON.stringify(a)); });
  let opening = false;
  const phone = Object.fromEntries(['ready', 'openSettings', 'apps', 'look', 'tap', 'type', 'scroll', 'back', 'finish'].map((k) => [k, (...a) => call(`phone.${k}`, ...a)]));
  phone.open = async (name) => { const r = await call('phone.open', name); if (!r) throw new Error(`${name} 앱이 깔려 있지 않습니다.`); return phone.look(); };
  return {
    kind: 'android', guide: true,
    signal: (name) => { tone(name); call('vibrate', VIBES[name] ?? [0, 30]); },
    tts: { speak: (t, o) => call('tts.speak', t, o?.rate ?? 1, o?.volume ?? 1), stop: () => call('tts.stop') },
    stt: { listen: () => call('stt.listen'), stop: () => call('stt.stop') },
    store: { get: async (k) => { const v = await call('store.get', k); return v == null ? undefined : JSON.parse(v); }, set: (k, v) => call('store.set', k, v == null ? null : JSON.stringify(v)) },
    secret: { get: (k) => call('secret.get', k), set: (k, v) => call('secret.set', k, v) },
    http: (r) => call('http', r),
    audioRoute: () => call('audioRoute'), onRoute: (f) => { routeFn = f; },
    clipboard: { read: () => call('clip.read'), clear: () => call('clip.clear') },
    async oauth(build) { const port = await call('oauth.prepare'); const url = await build(`http://localhost:${port}/callback`); opening = true; try { return await call('oauth.wait', url); } finally { opening = false; } },
    oauthOpen: () => opening, oauthCancel: () => call('oauth.cancel'),
    openApp: async (name) => call('phone.open', name),
    battery: () => call('battery'), setVolume: (d) => call('volume', d),
    calendar: { list: (a, b) => call('calendar.list', a, b), add: (e) => call('calendar.add', e) },
    phone,
    web: makeWeb({ load: (u) => call('web.load', u), run: (js) => call('web.run', js), loading: () => call('web.loading'), back: () => call('web.back'), show: () => call('web.show'), hide: () => call('web.hide') }),
    log: (t) => call('log', t), ready: () => { window.mallo.on((e) => { if (e.type === 'state') call('state', e.state); }); return call('ready'); },
  };
}
