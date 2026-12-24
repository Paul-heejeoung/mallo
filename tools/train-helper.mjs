// 작은 도우미 학습. 외부 라이브러리 없이 이 컴퓨터에서 몇 초에 끝난다.
import fs from 'node:fs';
import { DATA, HELD_OUT, expand } from './helper-data.mjs';
if (!fs.existsSync('core/helper-model.js')) fs.writeFileSync('core/helper-model.js', 'export const MODEL = null;\n');
const { features, infer, DIM } = await import('../core/helper.js');

let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const labels = Object.keys(DATA), K = labels.length, H = 64;
const PRE = ['', '', '', '음 ', '저기 ', '말로야 ', '어 ', '그 ', '좀 '];
const POST = ['', '', '', ' 주세요', '요', ' 봐', ' 좀', ' 부탁해'];
/** 음성 인식이 흔히 틀리는 모양: 받침 빠짐, 글자 빠짐, 비슷한 소리 */
function noise(s) {
  const a = [...s];
  if (rnd() < 0.35 && a.length > 3) {
    const i = Math.floor(rnd() * a.length), c = a[i].charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) { if (rnd() < 0.4 && a.length > 5) a.splice(i, 1); else a[i] = String.fromCharCode(0xac00 + Math.floor(c / 28) * 28 + (rnd() < 0.5 ? 0 : Math.floor(rnd() * 28))); }
  }
  return a.join('');
}
const sets = labels.map((l) => [...new Set(DATA[l].flatMap(expand))]);
const N = 420000;
const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) / 0.7; };
const mk = (n, s) => Float32Array.from({ length: n }, () => g() * s);
const P = [mk(DIM * H, 0.08), mk(H, 0.01), mk(H * K, 0.15), mk(K, 0.01)];
const net = () => ({ W: P[0], b: P[1], V: P[2], c: P[3], H, K });
for (let n = 0; n < N; n++) {
  const y = rnd() < 0.12 ? labels.indexOf('task') : Math.floor(rnd() * K);
  let t = pick(sets[y]);
  if (rnd() < 0.5) t = pick(PRE) + t + (t.length > 3 ? pick(POST) : '');
  const x = features(noise(t));
  const { h, p } = infer(x, net());
  const lr = 0.09 * (1 - n / N) + 0.004;
  const dh = new Float32Array(H);
  const step = (k, i, gr) => { P[k][i] -= lr * Math.max(-1, Math.min(1, gr)) ; };
  for (let k = 0; k < K; k++) {
    const e = p[k] - (k === y ? 0.95 : 0.05 / (K - 1));
    for (let i = 0; i < H; i++) if (h[i] > 0) dh[i] += e * P[2][i * K + k];
    for (let i = 0; i < H; i++) if (h[i] > 0) step(2, i * K + k, e * h[i]);
    step(3, k, e);
  }
  for (let i = 0; i < H; i++) if (h[i] > 0) { for (const [k, v] of x) step(0, k * H + i, dh[i] * v); step(1, i, dh[i]); }
}
const scales = [], bytes = [];
for (const p of P) { const m = p.reduce((a, v) => Math.max(a, Math.abs(v)), 1e-9); const s = m / 127; scales.push(+s.toPrecision(7)); for (const v of p) bytes.push(Math.round(v / s) & 255); }
fs.writeFileSync('core/helper-model.js', `// tools/train-helper.mjs 가 만든 파일. 직접 고치지 않는다.\nexport const MODEL = ${JSON.stringify({ hidden: H, labels, scales, data: Buffer.from(bytes).toString('base64') })};\n`);
const { understand } = await import(`../core/helper.js?v=${Date.now()}`).then(async () => {
  // 저장한 파일로 다시 확인
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync('node', ['--input-type=module', '-e', `import {understand} from './core/helper.js';import {HELD_OUT} from './tools/helper-data.mjs';console.log(JSON.stringify(HELD_OUT.map(([t])=>understand(t))))`], { encoding: 'utf8' });
  const r = JSON.parse(out); let i = 0; return { understand: () => r[i++] };
});
let ok = 0; for (const [t, want] of HELD_OUT) { const r = understand(t); if (r.intent === want) ok++; else console.log('틀림', t, '→', r.intent, r.score.toFixed(2), '정답', want); }
console.log(`배운 말 ${sets.reduce((a, s) => a + s.length, 0)}가지, 뜻 ${K}가지, 크기 ${(fs.statSync('core/helper-model.js').size / 1024).toFixed(0)}KB, 처음 보는 말 정답 ${ok}/${HELD_OUT.length}`);
