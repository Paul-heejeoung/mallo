// 앱에 든 작은 도우미. 인터넷 없이 말뜻을 고르는 작은 신경망이다.
// 답을 지어내지 않는다. 뜻(intent)만 고르고, 할 말은 사람이 써 둔 것을 쓴다.
import { MODEL } from './helper-model.js';

export const DIM = 2048;

export function features(text) {
  const s = `^${text.toLowerCase().replace(/[^가-힣a-z0-9]/g, '').slice(0, 80)}$`;
  const m = new Map();
  const put = (k, w) => { const h = hash(k); m.set(h % DIM, (m.get(h % DIM) ?? 0) + (h & 0x40000000 ? -w : w)); };
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= s.length; i++) put(n + s.slice(i, i + n), n === 1 ? 0.5 : 1);
  // 받침이나 모음을 잘못 들어도 비슷하게 보이도록 첫소리와 가운뎃소리만으로도 본다
  let j = '';
  for (const ch of s) { const c = ch.charCodeAt(0) - 0xac00; j += c >= 0 && c < 11172 ? String.fromCharCode(0x3400 + Math.floor(c / 28)) : ch; }
  for (let i = 0; i + 2 <= j.length; i++) put(`j${j.slice(i, i + 2)}`, 0.6);
  let norm = 0; for (const v of m.values()) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return [...m].map(([k, v]) => [k, v / norm]);
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; return h >>> 1; }

let net;
function load() {
  if (net) return net;
  const bin = atob(MODEL.data), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const q = new Int8Array(u.buffer);
  const H = MODEL.hidden, K = MODEL.labels.length;
  let at = 0; const take = (n, scale) => { const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = q[at++] * scale; return f; };
  const [s1, s2, s3, s4] = MODEL.scales;
  return (net = { W: take(DIM * H, s1), b: take(H, s2), V: take(H * K, s3), c: take(K, s4), H, K });
}

export function infer(x, { W, b, V, c, H, K }) {
  const h = Float32Array.from(b);
  for (const [k, v] of x) for (let i = 0; i < H; i++) h[i] += W[k * H + i] * v;
  const o = Float32Array.from(c);
  for (let i = 0; i < H; i++) if (h[i] > 0) for (let k = 0; k < K; k++) o[k] += h[i] * V[i * K + k]; else h[i] = 0;
  const mx = Math.max(...o); let sum = 0;
  for (let k = 0; k < K; k++) sum += o[k] = Math.exp(o[k] - mx);
  for (let k = 0; k < K; k++) o[k] /= sum;
  return { h, p: o };
}

/** @returns {{intent:string, score:number}} */
export function understand(text) {
  text = text.replace(/에이\s?아이|\bAI\b|\bai\b/g, '인공지능').replace(/에이\s?피\s?아이\s?키/g, 'API 키');
  if (!/[가-힣a-z0-9]/i.test(text)) return { intent: 'unsure', score: 0 }; // 못 알아들은 소리를 '네'로 넘겨짚지 않는다
  const n = load();
  const { p } = infer(features(text), n);
  let best = 0; for (let k = 1; k < p.length; k++) if (p[k] > p[best]) best = k;
  return { intent: MODEL.labels[best], score: p[best] };
}
