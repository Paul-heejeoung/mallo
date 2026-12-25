// 카메라로 종이의 글자를 읽는다. 글자가 다 들어오게 말로 이끌고, 잘 보일 때 스스로 읽는다. 사람이 "찍기"를 누를 일이 없다.
import { wait } from './speaker.js';

const PAPER = '약\\s?봉투|약\\s?봉다리|약\\s?통|약\\s?봉지|약\\s?상자|처방전|우편물|편지|고지서|영수증|명함|종이|설명서|메뉴판|안내문|안내판|간판|포장지|유통\\s?기한|라벨|상자|봉투|책|전단지|서류|표지판';
export function wants(t) {
  if (/화면|카톡|카카오|문자|메시지|메일|뉴스|알림|추천|방법|\s법|읽을\s?만한|골라|어디서|어디\s?있|접기|앱|열어|주문/.test(t)) return false;
  if (/고지서|청구서/.test(t) && /(언제|얼마)/.test(t)) return true;
  return /(카메라|사진\s?(을\s?)?찍)/.test(t) && /(읽|봐|알려)/.test(t) || new RegExp(`(${PAPER})`).test(t) && /(읽어|읽을|뭐라고|확인해\s?줘|봐\s?줘|봐\s?봐)/.test(t)
    || /^(이|요)\s?(약|종이|봉투|상자|캔|통)\s?(이|은|을)?\s?(뭔지|뭐라고\s?(써|적)\S*)\s?(좀\s?)?(읽|봐|알려)/.test(t) || /^(이거|이것|이게|이건|여기|앞에\s?(있는\s?)?(거|글자|글)?|글자|글씨)\s?(좀|에)?\s?(뭐라고\s?(써|적|쓰)|읽어|봐\s?줘)/.test(t) || /^찍어\s?서\s?(좀\s?)?(읽어|알려|봐)/.test(t);
}

/** "이거 버려도 되는 종이야?" */
export const wantsToss = (t) => /^(?:말로야?\s?)?(?:이거|이것|이건|(?:이|요)\s?(?:종이|우편물|우편|편지|봉투|고지서|영수증|안내문|전단지|전단|서류))(?:는|은|를|을|도)?\s?(?:그냥\s?|이제\s?)?버려도\s?(?:돼|되나|되니|될까|괜찮아|되는\s?(?:거|것|종이|우편물|편지|서류|건)?\s?(?:야|이야|예요|이에요|지|이지|가|인지\s?(?:봐|알려|읽어)\s?(?:줘|주세요)))(?:요)?[.!?~]*$/.test(t);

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

/** 틀리면 곤란한 숫자들(두 자리 이상). 쉼표와 띄어쓰기는 무시한다 */
export const numbers = (lines) => [...new Set((lines.join('\n').match(/\d[\d,]*/g) ?? []).map((x) => x.replace(/,/g, '')).filter((x) => x.length >= 2))];
/** 앞에 읽은 숫자 가운데 다시 읽었을 때 안 보인 것 */
export const differ = (a, b) => { const s = new Set(numbers(b)); return numbers(a).filter((x) => !s.has(x)); };
export const wantsCheck = (t) => /^(이거|그거|방금\s?(거|것|읽은\s?(거|것))|숫자|금액|날짜)?(이|가|은|는)?\s?(맞는지|맞나|확실한지|틀린\s?거?\s?없는지)\s?(좀\s?)?(한\s?번\s?더\s?|다시\s?)?(봐|확인해|읽어|알려)?\s?(줘|줘요|주세요|줄래)?[.?!]?$|^(한\s?번\s?더|다시)\s?(확인해|봐)\s?(줘|줘요|주세요|줄래)[.?!]?$/.test(t.trim());
export const spoken = (n) => (n.length <= 4 ? n : [...n].join(' '));

/**
 * @param {{eyes, say:(t)=>void, tick:()=>void, stopped:()=>boolean, now?:()=>number, limit?:number}} o
 * @returns {Promise<{lines:string[], cut:boolean}|null>}
 */
export async function read({ eyes, say, tick, stopped, now = Date.now, limit = 40000, gap = 250, enough = null, miss = '날짜가 아직 안 보여요. 포장을 천천히 돌려 보세요. 뚜껑이나 바닥에 있을 때도 많아요.' }) {
  const cam = await eyes.open(); const t0 = now(); /** 눈으로 확인할 수 없는 사람을 대신해, 숫자는 몇 번 더 읽어 맞춰 본다 */
  const twice = async (lines) => { let left = numbers(lines); for (let i = 0; i < 3 && left.length && !stopped(); i++) { await wait(gap); const f = await eyes.frame(turn); const s = new Set(numbers(order(clean(f.lines)))); left = left.filter((x) => !s.has(x)); } return left; };
  let turn = 0, best = null, before = 0, none = 0, lit = false, told = t0 + 1500, tries = 0;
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
      if (enough?.(order(l))) { const lines = order(l), doubt = await twice(lines); return stopped() ? null : { lines, cut: false, found: true, doubt }; }
      tick(); const c = cut(l), score = n * (c.length ? 0.7 : 1);
      if (!best || score > best.score) best = { score, l, c };
      const steady = before && Math.abs(n - before) <= Math.max(2, before * 0.15); before = n;
      if (enough) { tell(miss); if (n >= 4) turn = steady ? (turn + 90) % 360 : turn; await wait(gap); continue; }
      if (steady && !c.length || now() - t0 > 15000 && best.score >= 8 && steady) break;
      if (c.length) tell(hint(c, turn)); else if (!steady) tell('글자가 보여요. 그대로 계세요.');
      await wait(gap);
    }
    if (best && !stopped()) { best.lines = order(best.l); best.doubt = await twice(best.lines); }
  } finally { await eyes.close().catch(() => {}); }
  return best && !stopped() ? { lines: best.lines, cut: best.c.length > 0, doubt: best.doubt } : null;
}

/** "이 약 이름이 뭐야", "이 약 언제 먹어". AI가 없을 때는 카메라로 봉투를 읽어 드린다 */
export const wantsPill = (t) => /^(말로야\s|저기\s)?(이|요)\s?(약|봉투|상자|병)(은|이|을|의)?\s?(이름(이|은|을)?\s?)?(뭐야|뭐예요|뭔데|뭐지|무슨\s?약(이야|이에요|이지)?|뭔지\s?(좀\s?)?(알려|봐|읽어)\s?(줘|주세요)|(언제|몇\s?(번|알|개)|하루에\s?몇\s?번|어떻게)\s?(먹어|먹는\s?(거야|거지|건지)|먹어야\s?(돼|되|해)|먹지)|알려\s?줘|뭐라고\s?(써|적혀)\s?있어)(요)?[.!?]*$/.test(t.trim());
/** "이 돈 얼마야". 통장이나 값을 묻는 말은 아니다 */
export const wantsMoney = (t) => /^(말로야\s|저기\s)?(이|지금\s?이|손에\s?든|내가\s?(들고|갖고)\s?있는|방금\s?받은)?\s?(돈|지폐|현금)(이|은|는|을|좀)?\s?(얼마(짜리)?|몇\s?원(짜리)?|무슨\s?(돈|지폐))\s?(이?야|이?예요|인지|이?니|인가|이?지)?(요)?(\s?(좀\s?)?(알려|봐|읽어|말해)\s?(줘|줘요|주세요|봐))?[.!?]*$|^(말로야\s)?(이\s?)?(지폐|돈)(를|을)?\s?(좀\s?)?(읽어|봐|구별해|구분해|알아봐)\s?(줘|줘요|주세요)[.!?]*$|^(이거|이게|이건|이\s?돈|이\s?지폐)?\s?얼마짜리\s?(돈|지폐)(이?야|이?예요|이?지)?[.!?]*$|^((이거|이게|이건|이\s?돈|이\s?지폐)\s?)?((오만|만|오천|천)\s?원\s?짜리\s?(이?야|이?예요|맞아|맞나|맞지|이?지)?(요)?\s?){1,2}[.!?]*$/.test(t.trim());
const NOTE = [['오만 원', /오만원|50000/], ['만 원', /(?<![오\d])만원|(?<!\d)10000(?!\d)/], ['오천 원', /오천원|(?<!\d)5000(?!\d)/], ['천 원', /(?<![오\d])천원|(?<!\d)1000(?!\d)/]];
/** 한국은행이 찍힌 지폐의 금액들. 값이 적힌 영수증이나 가격표를 돈으로 듣지 않는다. 없으면 null */
export function money(lines) {
  const s = lines.join(' ').replace(/[\s,.]+/g, ''); if (!/한국은행|은행권|BANKOFKOREA|KOREA.{0,8}WON/i.test(s)) return null;
  const w = NOTE.filter(([, re]) => re.test(s)).map(([n]) => n); return w.length ? w : null;
}
/** 귀로 듣기 좋은 덩어리로 묶는다 */
export function pieces(lines, max = 110) {
  const out = []; let b = ''; for (const x of lines) { if (b && b.length + x.length > max) { out.push(b); b = ''; } b += (b ? '. ' : '') + x.replace(/[.,]+$/, ''); } if (b) out.push(b); return out;
}

// ── 읽은 글에서 중요한 것 먼저 ──
const DATE = /(?<!\d)(?:(20\d{2}|\d{2})\s?(?:[.\-/]|년)\s?)(\d{1,2})\s?(?:[.\-/]|월)\s?(\d{1,2})(?!\d)|(?<!\d)(20\d{2})(\d{2})(\d{2})(?!\d)/g;
/** 글 속의 날짜들 → [{d: Date, at}] */
export function dates(s) {
  const out = []; for (const m of s.matchAll(DATE)) { const y = +(m[1] ?? m[4]), mo = +(m[2] ?? m[5]), da = +(m[3] ?? m[6]); const Y = y < 100 ? 2000 + y : y; const d = new Date(Y, mo - 1, da); if (Y >= 2020 && Y <= 2045 && mo >= 1 && d.getMonth() === mo - 1 && d.getDate() === da) out.push({ d, at: m.index }); } return out;
}
export const wantsDate = (t) => !/지나면|보통|얼마나|약이|약인데|버섯|술|임신|(신청|반납|회의|내는|표|예약)\s?날짜|지난\s?(우유|약|\S+\s?(먹|마셔))|지났는데\s?먹|넘었는데|어떻게|방법|\s법/.test(t) && (/(유통|소비)\s?기한|날짜\s?(가|는)?\s?지났/.test(t) && /(읽|알려|봐|확인|언제|며칠|지났|돼|되|찾)/.test(t) || /^(이거|이것|이게|이건|요거)\s?(지금\s?)?(먹어도\s?(돼|되)|상했)/.test(t.trim()));
const say = (d) => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
export function expiry(lines, now) {
  const s = lines.join(' '), l = dates(s); if (!l.length) return null;
  const mark = /(유통|소비)\s?기한|까지|EXP|BEST/i.test(s), last = l.reduce((a, b) => (b.d > a.d ? b : a)).d, t = new Date(now); const n = Math.round((last - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
  const left = n > 0 ? `${n}일 남았어요` : n === 0 ? '오늘까지예요' : `${-n}일 지났어요`;
  return mark || l.length > 1 && n >= 0 ? `기한은 ${say(last)}, ${left}.` : `찍힌 날짜는 ${say(last)}, ${n < 0 ? `${-n}일 전이에요` : left}. 기한인지 만든 날인지는 적혀 있지 않아요.`;
}
/** 고지서면 {amount, due}, 아니면 null */
export function bill(lines) {
  const s = lines.join('\n'); if (!/고지서|청구서|납부|관리비|청구\s?금액|과태료|체납|독촉/.test(s) || /영수증|납부\s?완료/.test(s)) return null;
  const money = (x) => [...x.matchAll(/(\d{1,3}(?:,\d{3})+|\d{4,8})\s?원?/g)].map((m) => +m[1].replace(/,/g, '')).filter((v) => v >= 100);
  let amount = null, due = null;
  lines.forEach((x, i) => {
    const near = `${x} ${lines[i + 1] ?? ''}`;
    if (amount == null && /(납부|청구|내실|납기\s?내|합계|총)\s?(하실|할)?\s?(금액|액|요금)?/.test(x) && !/기한|마감|기일|기간/.test(x)) amount = money(x.replace(DATE, ''))[0] ?? (/(금액|액)/.test(x) ? money((lines[i + 1] ?? '').replace(DATE, ''))[0] : null) ?? null;
    if (!due && /(납부|납기)\s?(기한|마감|기일|일)?|기한|까지/.test(x)) { const c = dates(/기한|마감|기일|까지|납기/.test(x) ? near : x).filter(() => /기한|마감|기일|까지|납기/.test(near)); due = c.at(-1)?.d ?? null; }
  });
  return amount || due ? { amount, due } : null;
}
export function billSay(b, doubt) { return `돈 내라는 종이 같아요. ${[b.amount && `금액은 ${b.amount.toLocaleString('en')}원`, b.due && `내는 날은 ${say(b.due)}까지`].filter(Boolean).join(', ')}${b.due ? '예요' : '이에요'}. ${doubtSay(doubt, b)}`; }
/** 숫자를 얼마나 믿어도 되는지. 여러 번 같아도 틀릴 수 있으니 확실하다고 말하지 않는다 */
export function doubtSay(doubt, b) {
  const key = b ? [b.amount && String(b.amount), b.due && String(b.due.getFullYear())].filter(Boolean) : null, bad = (doubt ?? []).filter((x) => !key || key.includes(x) || b.due && [b.due.getMonth() + 1, b.due.getDate()].some((v) => +x === v));
  return bad.length ? '숫자가 읽을 때마다 조금 달라요. 맞는지 다시 봐 줘라고 하시거나, 다른 분께 확인해 주세요.' : doubt ? '여러 번 읽어도 숫자가 같았어요. 그래도 잘못 읽을 수 있어요.' : '한 번만 읽은 것이라 숫자가 틀릴 수 있어요. 다른 분께도 확인해 주세요.';
}
