// 카메라로 종이의 글자를 읽는다. 글자가 다 들어오게 말로 이끌고, 잘 보일 때 스스로 읽는다. 사람이 "찍기"를 누를 일이 없다.
import { wait } from './speaker.js';

const PAPER = '약\\s?봉투|약\\s?봉지|약\\s?상자|처방전|우편물|편지|고지서|영수증|명함|종이|설명서|메뉴판|안내문|안내판|간판|포장지|유통\\s?기한|라벨|상자|봉투|책|전단지|서류|표지판';
export function wants(t) {
  if (/화면|카톡|카카오|문자|메시지|메일|뉴스|알림/.test(t)) return false;
  return /(카메라|사진\s?(을\s?)?찍)/.test(t) && /(읽|봐|알려)/.test(t) || new RegExp(`(${PAPER})`).test(t) && /(읽어|뭐라고|보여|확인해|봐\s?줘|알려)/.test(t)
    || /^(이거|이것|이게|이건|여기|앞에\s?(있는\s?)?(거|글자|글)?|글자|글씨)\s?(좀|에)?\s?(뭐라고\s?(써|적|쓰)|읽어)/.test(t);
}

const letters = (l) => l.reduce((n, x) => n + x.t.replace(/[^\p{L}\p{N}]/gu, '').length, 0);
/** 믿을 만한 줄만 */
export const clean = (l) => l.filter((x) => (x.c == null || x.c >= 0.35) && /[\p{L}\p{N}]/u.test(x.t));

/** 같은 높이의 글은 왼쪽부터 한 줄로, 줄은 위에서부터 */
export function order(l) {
  const rows = [];
  for (const x of [...l].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))) {
    const mid = x.y + x.h / 2, r = rows.at(-1);
    if (r && Math.abs(r.mid - mid) < Math.min(r.h, x.h) * 0.5) { r.l.push(x); r.mid = (r.mid * (r.l.length - 1) + mid) / r.l.length; } else rows.push({ mid, h: x.h, l: [x] });
  }
  return rows.map((r) => r.l.sort((a, b) => a.x - b.x).map((x) => x.t.trim()).join(', '));
}

/** 글이 어느 쪽에서 잘렸나 */
export function cut(l) {
  const e = 0.012, n = { 왼: 0, 오른: 0, 위: 0, 아래: 0 };
  for (const x of l) { if (x.x <= e) n.왼++; if (x.x + x.w >= 1 - e) n.오른++; if (x.y <= e) n.위++; if (x.y + x.h >= 1 - e) n.아래++; }
  const need = Math.max(1, l.length * 0.15);
  return Object.keys(n).filter((k) => (k === '위' || k === '아래' ? n[k] >= 1 : n[k] >= need));
}
const ROUND = ['위', '오른', '아래', '왼'];
/** 글이 거꾸로 놓였으면 사진을 turn만큼 돌려 읽었으므로, 휴대폰 기준의 방향으로 되돌린다 */
export const real = (side, turn) => ROUND[(ROUND.indexOf(side) - turn / 90 + 4) % 4];
export function hint(sides, turn) {
  if (sides.length > 1) return '글이 화면보다 커요. 휴대폰을 조금 더 멀리 떼어 주세요.';
  const s = real(sides[0], turn); return `${s === '왼' || s === '오른' ? `${s}쪽` : s === '위' ? '위쪽' : '아래쪽'}이 잘렸어요. 휴대폰을 ${s === '왼' || s === '오른' ? `${s}쪽으로` : s === '위' ? '위로' : '아래로'} 조금 옮겨 주세요.`;
}

/**
 * @param {{eyes, say:(t)=>void, tick:()=>void, stopped:()=>boolean, now?:()=>number, limit?:number}} o
 * @returns {Promise<{lines:string[], cut:boolean}|null>}
 */
export async function read({ eyes, say, tick, stopped, now = Date.now, limit = 40000, gap = 250 }) {
  const cam = await eyes.open(); const t0 = now(); let turn = 0, best = null, before = 0, none = 0, lit = false, told = t0 + 1500, tries = 0;
  const tell = (t) => { if (now() - told > 5000) { told = now(); say(t); } };
  try {
    while (!stopped() && now() - t0 < limit) {
      const f = await eyes.frame(turn); const l = clean(f.lines), n = letters(l);
      if (stopped()) return null;
      if (!lit && cam?.flash && f.light < 45) { lit = true; await eyes.light(true); tell('어두워서 불을 켰어요.'); await wait(gap * 2); continue; }
      // 종이가 돌아가 있으면 사진을 돌려 읽는다
      if (n >= 4) {
        const v = l.reduce((a, x) => { const r = (x.a ?? 0) * Math.PI / 180, w = x.t.length; return [a[0] + Math.cos(r) * w, a[1] + Math.sin(r) * w]; }, [0, 0]); const a = Math.round(Math.atan2(v[1], v[0]) * 2 / Math.PI) * 90;
        if (a && tries < 4) { tries++; turn = (turn - a + 720) % 360; before = 0; continue; }
      } else if (++none % 3 === 0) turn = (turn + 90) % 360;
      if (n < 4) { before = 0; if (none >= 4) tell(none % 8 < 4 ? '글자가 아직 안 보여요. 휴대폰을 종이에서 두 뼘쯤 위로 들어 보세요.' : '글자가 안 보여요. 종이를 뒤집어 보시거나, 휴대폰을 천천히 옆으로 옮겨 보세요.'); await wait(gap); continue; }
      tick(); const c = cut(l), score = n * (c.length ? 0.7 : 1);
      if (!best || score > best.score) best = { score, l, c };
      const steady = before && Math.abs(n - before) <= Math.max(2, before * 0.15); before = n;
      if (steady && !c.length || now() - t0 > 15000 && best.score >= 8 && steady) break;
      if (c.length) tell(hint(c, turn)); else if (!steady) tell('글자가 보여요. 그대로 계세요.');
      await wait(gap);
    }
  } finally { await eyes.close().catch(() => {}); }
  return best && !stopped() ? { lines: order(best.l), cut: best.c.length > 0 } : null;
}

/** 귀로 듣기 좋은 덩어리로 묶는다 */
export function pieces(lines, max = 110) {
  const out = []; let b = ''; for (const x of lines) { if (b && b.length + x.length > max) { out.push(b); b = ''; } b += (b ? '. ' : '') + x.replace(/[.,]+$/, ''); } if (b) out.push(b); return out;
}
