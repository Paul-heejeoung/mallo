// 가전 버튼판 모의실험: 진짜 기계처럼 놓인 이름들을, 손에 든 휴대폰(기울고 돌아가고 멀어짐)으로 여러 장 읽는다.
// 글자를 넷에 하나쯤 놓치고 가끔 한 획을 틀리게 읽는 것까지 흉내 낸다. 길이는 센티미터.
import { around } from '../core/board.js';
/** 씨앗이 같으면 늘 같은 흉내 */
export function dice(seed) { let s = seed >>> 0 || 1; const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; for (let i = 0; i < 5; i++) r(); r.g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.2832 * r()); return r; }
const row = (y, l, h = 0.45) => l.map(([t, x]) => ({ t, x, y, h, w: Math.max(0.5, [...t].reduce((n, c) => n + (/[가-힣]/.test(c) ? 0.95 : c === ' ' ? 0.35 : 0.6), 0) * h) }));
const each = (from, step, l) => l.map((t, i) => [t, from + step * i]);
/** 줄마다 왼쪽부터 */
export const PANELS = {
  통돌이: [row(1, each(3, 3.2, ['표준', '이불', '울 섬세', '급속', '통세척', '불림', '아기옷'])), row(4.2, each(3, 3.2, ['물 온도', '물높이', '세탁', '헹굼', '탈수', '예약'])), row(7.4, [['전원', 3], ['잠금', 12.6], ['동작 일시정지', 22.2]])],
  드럼: [row(1, each(2, 2.6, ['물 온도', '헹굼', '탈수', '건조', '예약', '알림음'])), row(3.6, [['전원', 2], ['동작 일시정지', 15]])],
  전자레인지: [row(1, each(2, 2.9, ['데우기', '해동', '조리'])), row(3.2, each(2, 2.9, ['우유', '피자', '팝콘'])), row(5.4, each(2, 2.9, ['10분', '1분', '10초'])), row(7.6, [['취소', 2], ['시작', 7.8]])],
  에어컨리모컨: [row(1, [['전원', 1.4], ['운전 선택', 4.2]], 0.32), row(2.7, [['온도', 2.8]], 0.32), row(4.6, [['풍량', 1.4], ['풍향', 2.8], ['제습', 4.2]], 0.32), row(6, [['취침', 1.4], ['예약', 2.8], ['취소', 4.2]], 0.32)],
  밥솥: [row(1, each(2, 3.4, ['메뉴', '예약', '보온', '취소'])), row(3.4, [['잡곡', 2], ['자동세척', 5.4], ['취사', 12.2]])],
  엘리베이터: [...Array(6)].map((_, i) => row(1 + i * 2.6, [[String(11 - i * 2), 2], [String(12 - i * 2), 5]], 1)).concat([row(17.6, [['열림', 2], ['닫힘', 5]], 0.6)]),
};
export const truth = (p) => PANELS[p].map((r) => r.map((e) => e.t));
const blur = (t, R) => { const i = Math.floor(R() * t.length), c = t.charCodeAt(i) - 0xac00; if (c < 0 || c >= 11172) return t; const n = Math.floor(c / 28) * 28, e = c % 28; return t.slice(0, i) + String.fromCharCode(0xac00 + n + (e ? 0 : 4)) + t.slice(i + 1); };
/** 사진 n장. tilt: 기울기(도), miss: 놓칠 확률, wrong: 틀리게 읽을 확률 */
export function shots(name, n, { seed = 1, tilt = 18, roll = 8, miss = 0.22, wrong = 0.05, extra = true } = {}) {
  const R = dice(seed * 7919 + 13), all = PANELS[name].flat(), lo = [Math.min(...all.map((e) => e.x - e.w / 2)), Math.min(...all.map((e) => e.y))], hi = [Math.max(...all.map((e) => e.x + e.w / 2)), Math.max(...all.map((e) => e.y))], cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, r = 4 / 3, f = 1.05, out = [];
  for (let k = 0; k < n; k++) {
    const d = Math.max((hi[0] - lo[0]) * f, ((hi[1] - lo[1]) * f) / r) * (1.1 + R() * 0.5) + 2, ax = (R.g() * tilt * Math.PI) / 360, ay = (R.g() * tilt * Math.PI) / 360, az = (R.g() * roll * Math.PI) / 180, ox = cx + R.g() * 1.2, oy = cy + R.g() * 1.2;
    const see = (x, y) => { let X = x - ox, Y = y - oy, Z = 0; [Y, Z] = [Y * Math.cos(ax), Y * Math.sin(ax)]; [X, Z] = [X * Math.cos(ay) + Z * Math.sin(ay), Z * Math.cos(ay) - X * Math.sin(ay)]; [X, Y] = [X * Math.cos(az) - Y * Math.sin(az), X * Math.sin(az) + Y * Math.cos(az)]; return [0.5 + (f * X) / (d + Z), r / 2 + (f * Y) / (d + Z)]; };
    const lines = []; for (const e of all) {
      if (R() < miss) continue; const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => see(e.x + (u * e.w) / 2, e.y + (v * e.h) / 2)), xs = p.map((q) => q[0]), ys = p.map((q) => q[1] / r); if (Math.min(...xs) < 0.005 || Math.max(...xs) > 0.995 || Math.min(...ys) < 0.005 || Math.max(...ys) > 0.995) continue;
      lines.push({ t: R() < wrong ? blur(e.t, R) : e.t, x: Math.min(...xs) + R.g() * 0.002, y: Math.min(...ys) + R.g() * 0.002, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), a: (Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180) / Math.PI + R.g() * 1.2, c: 0.5 + R() * 0.45 });
    }
    if (extra) { const p = see(hi[0] - 2, lo[1] - 2.2); if (p[1] > 0.02) lines.push({ t: 'INVERTER', x: p[0] - 0.05, y: p[1] / r, w: 0.1, h: 0.015, a: 0, c: 0.8 }); }
    out.push({ light: 120, r, lines });
  }
  return out;
}
/** 말하는 그대로를 채점한다. "사이", "바로"라고 하면 정말 바로 옆이어야 하고, "떨어져 있어요"라고 하면 방향이 맞아야 한다 */
export function grade(rows, lab) {
  const k = (t) => t.replace(/\s/g, ''), L = lab.map((r) => r.map(k)), all = L.flat(), o = { all: all.length, read: 0, ok: 0, bad: 0, none: 0, extra: 0, bads: [] };
  for (const c of rows.flat()) if (c.t && !all.includes(k(c.t))) { o.extra++; o.bads.push(`모르는 이름 ${c.t}`); }
  const b = { rows }, same = (n, r) => r.indexOf(k(n));
  for (const r of L) for (const [C, t] of r.entries()) {
    const y = rows.findIndex((x) => x.some((c) => c.t && k(c.t) === t)); if (y < 0) continue; o.read++; const say = around(b, y, rows[y].findIndex((c) => c.t && k(c.t) === t)), s = say.find((x) => /사이|쪽/.test(x)); if (!s) { o.none++; continue; }
    const loose = /떨어져/.test(s), m = s.match(/^(.+?)[과와] (.+) 사이에/), pair = m ? [[m[1], -1], [m[2], 1]] : [[s.match(/^(.+?)(?: 바로|에서) (?:오른쪽|왼쪽)/)[1], /오른쪽/.test(s) ? -1 : 1]];
    const bad = pair.filter(([n, d]) => { const a = same(n, r); return a < 0 || Math.sign(a - C) !== d || !loose && Math.abs(a - C) !== 1; }); if (bad.length) { o.bad++; o.bads.push(`${t}: ${s}`); } else o.ok++;
  }
  return o;
}
