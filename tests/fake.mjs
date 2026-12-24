import { Mallo } from '../core/app.js';
export function fake(over = {}) {
  const store = new Map(), secret = new Map();
  const p = {
    kind: 'desktop', spoken: [], signals: [], route: { headphones: false, name: '' }, http: async () => { throw new Error('network'); },
    tts: { speak: async (t) => { p.spoken.push(t); }, stop() {} },
    stt: { available: false, listen: async () => ({ error: 'none' }) },
    signal: (n) => p.signals.push(n),
    store: { get: async (k) => store.get(k), set: async (k, v) => void store.set(k, v) },
    secret: { get: async (k) => secret.get(k) ?? null, set: async (k, v) => void (v == null ? secret.delete(k) : secret.set(k, v)) },
    audioRoute: async () => p.route, onRoute: (f) => { p.fireRoute = (r) => { p.route = r; f(r); }; },
    clipboard: { read: async () => p.clip ?? '', clear: async () => { p.clip = ''; } },
    ...over,
  };
  p.all = () => p.spoken.join('\n');
  p.clear = () => { p.spoken.length = 0; p.signals.length = 0; };
  return p;
}
export async function boot(p, opt) {
  await p.store.set('welcomed', true);
  const m = new Mallo(p, opt); p.events = []; m.on((e) => p.events.push(e));
  await m.start(); p.clear(); p.events.length = 0; return m;
}
export const until = async (f, ms = 2000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('기다려도 안 됨: ' + f); await new Promise((r) => setTimeout(r, 5)); } };
