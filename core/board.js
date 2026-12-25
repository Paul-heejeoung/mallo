// 가전 버튼판. 카메라로 기계의 버튼 이름을 읽어, 휴대폰 화면에 같은 자리로 옮겨 놓는다.
// 화면을 손가락으로 짚으면 톡백이 그 버튼의 이름을 읽으니, 기계 앞에서 헤매지 않고 자리를 먼저 익히실 수 있다.
// 보는 것은 글자의 자리뿐이다. 사진은 휴대폰 밖으로 나가지 않고, AI를 연결하지 않아도 된다.
import { clean, cut, hint } from './eyes.js';
import { wait } from './speaker.js';
import { josa } from './text.js';

// ── 알아듣기 ─────────────────────────────
const ONE = '세탁\\s?건조기|세탁기|건조기|워시\\s?타워|전자\\s?레인지|밥솥|에어컨|보일러|에어\\s?프라이어|식기\\s?세척기|식세기|김치\\s?냉장고|냉장고|공기\\s?청정기|가습기|제습기|선풍기|서큘레이터|안마\\s?의자|안마기|온도\\s?조절기|비데|전기\\s?장판|전기\\s?매트|온수\\s?매트|복사기|프린터|러닝\\s?머신|의류\\s?관리기|스타일러|로봇\\s?청소기|청소기|오디오|라디오|녹음기|티브이|티비|텔레비전|TV|셋\\s?톱\\s?박스|인터폰|월\\s?패드|키오스크|무인\\s?주문기|자판기|엘리베이터|승강기|전화기|기계|가전(?:\\s?제품)?';
/** 손으로 더듬다 데거나 켜질 수 있는 기계. 글자는 읽어 드리되 자리는 알려 드리지 않는다 */
const HOT = '인덕션|전기\\s?레인지|가스\\s?레인지|하이라이트|오븐|다리미|온수기|정수기|커피\\s?(?:머신|기계)';
/** 잘못 알려 드리면 큰일이 나거나, 비밀번호를 누르는 기계 */
const NEVER = '도어\\s?록|도어\\s?락|디지털\\s?키|금고|현금\\s?인출기|에이티엠|ATM|혈압계|혈당\\s?(?:계|측정기)|인슐린\\s?\\S*|호흡기|산소\\s?\\S*|의료\\s?(?:기기|기)';
const ANY = `(?:(?:${ONE}|${HOT}|[가-힣]{1,6})\\s?)?리모[컨콘]|${HOT}|${NEVER}|${ONE}`;
/** 기계에 흔히 적힌 이름 */
const KEYS = '표준|탈수|헹굼|세탁|불림|삶음|급속|건조|이불|울\\s?섬세|울|섬세|통\\s?세척|통\\s?살균|동작|일시\\s?정지|동작\\s?일시\\s?정지|시작\\s?일시\\s?정지|취사|백미|현미|잡곡|보온|쾌속|데우기|해동|조리|냉방|난방|제습|송풍|풍량|풍향|온도|온수|냉수|정수|얼음|외출|예약|잠금|살균|비데|세정|층|닫힘|열림|\\d{1,2}\\s?층|지하\\s?\\d?\\s?층?|비상\\s?호출|채널|음량|볼륨|외부\\s?입력|음소거|전원|켜기|끄기|시작|취소|정지|멈춤|메뉴|모드|선택|확인|이전|다음|\\d+\\s?(?:분|초|층|번)?';
const BUTTON = '(?:버튼|보턴|버턴|단추|글자|글씨)', PANEL = '(?:버튼|보턴|단추)\\s?판', DO = '\\s?(?:줘|줘요|주세요|줄래|줄래요|봐|봐요|볼래|볼까|두세요|둬)?(?:요)?';
const GEARS = new RegExp(ANY, 'i'), LEAD = /^(?:(?:음|어|저기|자|그럼|그러면|이제|말로야|지금|혹시|방금|근데|그런데)\s)+/;
const FIND = '(?:이|가|은|는|을|를|의)?\\s?(?:위치(?:를|가|는)?\\s?)?(?:좀\\s?)?(?:어디(?:에|야|지|예요|에요|인지|쯤|냐|죠|있|\\s있)?|어딨|어느\\s?쪽|몇\\s?번째|찾아|찾을|찾기|못\\s?찾|알려|짚어|가르쳐|안내)[가-힣\\s]*';
const R = {
  mark: new RegExp(`^(?:(${ANY})(?:에서|에|의)?\\s?)?(.{1,12}?)\\s?${BUTTON}?\\s?(?:위|옆)?에(?:다가|다|만)?\\s?(?:볼록\\s?|볼록한\\s?|점자\\s?|동그란\\s?)?(?:스티커|표시|테이프|점자)(?:를|을|가|이)?\\s?(?:붙|해\\s?(?:놨|놓|뒀|두)|했|있)[가-힣\\s]*$`, 'i'),
  drop: new RegExp(`^(?:(${ANY})(?:의)?\\s?)?${PANEL}(?:을|를)?\\s?(?:좀\\s?|다\\s?|모두\\s?|전부\\s?)?(?:지워|지우|삭제|없애|버려|잊어)[가-힣\\s]*$`, 'i'),
  open: new RegExp(`^(?:(${ANY})(?:의)?\\s?)?${PANEL}(?:을|를|으로|로)?\\s?(?:좀\\s?|다시\\s?)?(?:열어|보여|켜|띄워|꺼내|가|볼래|보기|열기)${DO}$`, 'i'),
  list: new RegExp(`^(?:저장한|저장해\\s?둔|기억한|기억하는|만들어\\s?둔|내|우리\\s?집)?\\s?${PANEL}(?:은|는|이|가|들)?\\s?(?:목록|뭐뭐|뭐|무엇|어떤|몇\\s?개)[가-힣\\s]*$`),
  read: new RegExp(`^(?:이\\s?|저\\s?|우리\\s?집\\s?)?(${ANY})(?:에는|에서|에|의)?\\s?(?:있는\\s?|달린\\s?)?(?:${PANEL}|버튼|보턴|단추|메뉴|글자|글씨|조작\\s?(?:판|부))(?:들)?(?:이|을|를|은|는|에)?\\s?(?:이름|자리|위치|배치)?(?:들)?(?:이|을|를|은|는)?\\s?(?:뭐|뭔|무슨|무엇|어떤|읽|알려|말해|들려|있어|있나|있는지|봐|찍어|익히|익혀|배우|배울|외우|외울|외워|만들|새로|다시|좀|한\\s?번|카메라)[가-힣\\s]*$|^(?:이\\s?|저\\s?|우리\\s?집\\s?)?(${ANY})(?:에|에는)?\\s?(?:무슨|어떤)\\s?(?:버튼|단추|메뉴)[가-힣\\s]*$`, 'i'),
  where: new RegExp(`^(?:이\\s?|저\\s?|우리\\s?집\\s?)?(${ANY})(?:에서|에|의|에\\s?있는|\\s?(?:조작\\s?)?판에서)?\\s?(.{1,14}?)\\s?(${BUTTON})?${FIND}$`, 'i'),
  soon: new RegExp(`^(?:그럼\\s?|그러면\\s?|그리고\\s?|거기서\\s?|여기서\\s?|이번엔\\s?|이번에는\\s?)?(.{1,12}?)\\s?${BUTTON}?(?:${FIND}|(?:은|는)(?:요)?)$`),
};
const NOT = /화면|휴대폰|핸드폰|앱|어플|카톡|카카오|문자|홈페이지|사이트|인터넷|유튜브|설명서|고장|사용법|쓰는\s?법|방법|추천|가격|얼마|파는|사고\s?싶|사\s?줘|주문해|창에|프로그램|스마트\s?싱스|씽큐|수리|서비스\s?센터/;
/** 부르는 이름이 달라도 같은 기계다 */
export const gearName = (s) => { const t = s.replace(/\s+/g, ' ').trim().replace(/리모콘/, '리모컨').replace(/티브이|티비|텔레비전|tv/i, 'TV').replace(/식세기/, '식기세척기').replace(/승강기/, '엘리베이터'); return t.replace(/(세탁|전자|에어|식기|김치|공기|안마|온도|전기|온수|러닝|의류|로봇|셋|셋톱|톱|월|무인|가전|커피|가스|워시)\s(?=\S)/g, '$1').replace(/(\S)리모컨$/, '$1 리모컨'); };
/** 버튼에 적힌 말로 바꾼다: 켜는 버튼은 전원, 멈추는 버튼은 정지 */
const VERB = [[/^(?:켜|키|끄|껐다\s?켜)(?:는|고\s?끄는)?(?:\s?것|\s?거)?$/, '전원'], [/^(?:시작하|돌리|돌아가게\s?하)는?$/, '시작'], [/^(?:멈추|세우|정지하)는?$/, '정지'], [/^올라가는?$/, '위로'], [/^내려가는?$/, '아래로'], [/^(?:문\s?)?여는?$/, '열림'], [/^(?:문\s?)?닫는?$/, '닫힘'], [/^취소하는?$/, '취소']];
function tidy(s) {
  let t = s.trim(); for (let i = 0; i < 3; i++) t = t.replace(new RegExp(`^(?:그|저|이|거기|여기|있는|에서|에|맨|제일)\\s|\\s?${BUTTON}$|(?:이?라고\\s?)?(?:써|쓰여|쓰인|적힌|적혀|된|되어)\\s?(?:있는)?$|이?라고$`, 'g'), '').trim();
  const v = VERB.find(([re]) => re.test(t)); if (v) return v[1];
  return t.replace(/(?<=.)(?:을|를|이|가|은|는)$/, (x) => (/^(취사|표준|온도)$/.test(t) ? x : '')).replace(/^(버튼|단추|글자|글씨|그|저|이)$/, '').trim();
}
const kind = (g) => (new RegExp(`^(?:${NEVER})$`, 'i').test(g) ? 'never' : new RegExp(`^(?:${HOT})$`, 'i').test(g) ? 'hot' : null);
const put = (o, g) => { const gear = g ? gearName(g) : null, k = g && kind(g.trim()); return { ...o, ...(gear ? { gear } : {}), ...(k ? { risk: k } : {}) }; };
/**
 * @param {{open?:object|null}} o open: 방금 보신 버튼판. 있으면 기계 이름을 안 부르셔도 그 기계 이야기로 듣는다
 * @returns {{do:'read'|'where'|'open'|'drop'|'list'|'mark', gear?:string, name?:string, again?:boolean, risk?:'hot'|'never'}|null}
 */
export function wants(text, { open = null } = {}) {
  const t = text.trim().replace(/[.!?~…]+$/, '').replace(/\s+/g, ' ').replace(LEAD, '');
  if (!t || t.length > 50 || /지\s?마|말고/.test(t) || NOT.test(t)) return null;
  if (R.list.test(t)) return { do: 'list' };
  let m = t.match(R.drop); if (m) return put({ do: 'drop' }, m[1]);
  m = t.match(R.open); if (m) return put({ do: 'open' }, m[1]);
  m = t.match(R.mark); if (m && (m[1] || open)) { const name = tidy(m[2]); if (name) return put({ do: 'mark', name }, m[1]); }
  m = t.match(R.where); if (m) { const name = tidy(m[2]); if (name && !GEARS.test(name) && !/^(뭐|무슨|어떤|모든|다른|무엇|새로|다시|좀)/.test(name) && (m[3] || new RegExp(`^(?:${KEYS})$`).test(name))) return put({ do: 'where', name }, m[1]); }
  m = t.match(R.read); if (m && !/어디|찾/.test(t)) return put({ do: 'read', ...(/다시|새로|또/.test(t) ? { again: true } : {}) }, m[1] ?? m[2]);
  if (open) { m = t.match(R.soon); const name = m && tidy(m[1]), g = name && name.length < 11 && find(open, name); if (g && !g.same && g.s >= 0.8) return { do: 'where', name }; }
  return null;
}

// ── 글자 견주기 ───────────────────────────
const NUM = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9, 십: 10, 한: 1, 두: 2, 세: 3, 네: 4 };
const flat = (s) => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}+\-]/gu, '');
/** "삼 층"은 판에 3으로 적혀 있다 */
function digits(s) {
  const t = flat(s).replace(/^지하/, 'b').replace(/(층|번)$/, ''); if (/^b?\d+$/.test(t)) return t;
  const m = t.match(/^(b?)(?:([일이삼사오육칠팔구])?(십))?([일이삼사오육칠팔구])?$/); if (!m || !m[3] && !m[4]) return null;
  return `${m[1]}${(m[3] ? (m[2] ? NUM[m[2]] : 1) * 10 : 0) + (m[4] ? NUM[m[4]] : 0)}`;
}
const jamo = (s) => { const o = []; for (const c of flat(s)) { const n = c.charCodeAt(0) - 0xac00; if (n >= 0 && n < 11172) o.push(`ㄱ${Math.floor(n / 588)}`, `ㅏ${Math.floor((n % 588) / 28)}`, ...(n % 28 ? [`ㅎ${n % 28}`] : [])); else o.push(c); } return o; };
/** 0~1. 카메라가 한두 획을 잘못 읽어도 같은 글자로 본다 */
export function like(a, b) {
  const x = jamo(a), y = jamo(b); if (!x.length || !y.length) return 0; let row = y.map((_, i) => i + 1);
  for (let i = 0; i < x.length; i++) { let up = i, left = i + 1; row = row.map((v, j) => { const w = x[i] === y[j] ? up : 1 + Math.min(up, v, left); up = v; left = w; return w; }); }
  return 1 - row.at(-1) / Math.max(x.length, y.length);
}
/** 기계마다 같은 일을 다른 이름으로 적는다 */
const SAME = [['시작', '동작', 'start', '스타트', '운전', '동작일시정지', '시작일시정지'], ['전원', 'power', '켜기', '끄기', 'on', 'off'], ['정지', '멈춤', '일시정지', 'stop', 'pause', '동작일시정지', '시작일시정지'], ['취소', 'cancel'], ['열림', 'open'], ['닫힘', 'close'], ['헹굼', 'rinse'], ['탈수', 'spin'], ['세탁', 'wash', '빨래'], ['건조', 'dry'], ['예약', 'timer', 'delay', '타이머'], ['온도', 'temp', '물온도'], ['취사', 'cook', '백미'], ['메뉴', 'menu', '모드', 'mode'], ['선택', '확인', 'ok', 'enter', 'select'], ['데우기', '간편데우기', 'warm'], ['해동', 'defrost'], ['표준', 'normal', '일반'], ['급속', 'quick', '스피드', 'speed', '쾌속'], ['음량', '볼륨', 'vol', 'volume'], ['채널', 'ch', 'channel'], ['음소거', 'mute', '조용히']];
/** 기계에 흔히 적히는 말. 한 획 틀리게 읽은 것을 바로잡는다 */
const WORDS = new Set('표준 표준세탁 강력 강력세탁 섬세 섬세세탁 울 울섬세 이불 아기옷 운동복 급속 급속세탁 쾌속 소량쾌속 통세척 통살균 삶음 알뜰삶음 불림 세탁 헹굼 헹굼탈수 탈수 건조 물온도 물높이 예약 전원 동작 일시정지 동작일시정지 시작 시작일시정지 잠금 어린이보호 소리 조명 냉수 온수 정수 냉각 취사 백미 현미 잡곡 보온 쾌속취사 재가열 자동세척 메뉴 선택 취소 확인 시간 분 데우기 간편데우기 해동 조리 레인지 오븐 그릴 발효 냉방 난방 제습 송풍 자동 풍량 풍향 온도 터보 취침 외출 난방수 실내 목욕 살균 세정 비데 건조 노즐 수압 변기온도 정지 열림 닫힘 비상호출 채널 음량 음소거 외부입력 이전 다음 뒤로 홈 상 하 좌 우 켜짐 꺼짐 타이머 회전 우유 피자 팝콘 즉석밥 냉동밥 만두 찐빵 계란찜 도시락 희망온도 무풍 절전 좌우 상하 호출 바람세기 강풍 약풍 미풍 청정 필터 급속건조 고온살균 스팀 인공지능 맞춤세탁'.split(' '));
/** 읽은 글에서 버튼판에 쓸 것만. 기계에 흔한 이름은 카메라가 자신 없어해도 받는다 */
export const sift = (l) => l.filter((x) => clean([x]).length || (x.c ?? 1) >= 0.15 && WORDS.has(flat(x.t)));
/** 남은 시간이 나오는 창. 볼 때마다 숫자가 바뀐다 */
const CLOCK = '시간 표시창';
/** 만든 곳 이름이나 광고 글. 버튼이 아니다 */
const BRAND = /^(?:lg|엘지|samsung|삼성(?:전자)?|winia|위니아|daewoo|대우|cuckoo|쿠쿠|cuchen|쿠첸|carrier|캐리어|coway|코웨이|panasonic|philips|필립스|xiaomi|inverter|인버터|direct\s?drive|dd|turbo\s?wash|smart|wi-?fi|bespoke|비스포크|objet|오브제|trom|트롬|whisen|휘센|디오스|dios|energy|에너지.*|\d+(?:\.\d+)?\s?(?:kg|l|w|v|hz|ml|cm|mm))$/i;

/** 찾으시는 이름과 가장 가까운 칸. twins: 이름이 같은 다른 칸, same: 뜻은 같지만 다른 이름, near: 비슷한 이름들 */
export function find(board, want) {
  const w = flat(want), num = digits(want), all = board.rows.flatMap((r, i) => r.map((c, j) => ({ c, r: i, i: j }))).filter((x) => x.c.t); if (!w) return null;
  const score = (t) => {
    const k = flat(t); if (num) return digits(t) === num ? 1 : t.split(/\s+/).some((x) => digits(x) === num) ? 0.9 : 0;
    if (k === w) return 1; if (w.length > 1 && k.startsWith(w)) return 0.92 - Math.min(0.1, (k.length - w.length) * 0.02); if (w.length > 1 && k.includes(w)) return 0.86 - Math.min(0.1, (k.length - w.length) * 0.02);
    return w.length > 1 ? Math.max(like(k, w), ...t.split(/[\s/·,|]+/).map((x) => (flat(x).length > 1 ? like(x, w) : 0))) * 0.8 : 0;
  };
  const l = all.map((x) => ({ ...x, s: score(x.c.t) })).sort((a, b) => b.s - a.s), top = l[0];
  if (top?.s >= 0.62) return { ...top, twins: l.filter((x) => x !== top && flat(x.c.t) === flat(top.c.t)) };
  const g = SAME.filter((x) => x.includes(w)).flat(), o = all.find((x) => g.includes(flat(x.c.t))); if (o) return { ...o, same: o.c.t, twins: [] };
  return null;
}

// ── 여러 장을 한 판으로 맞추기 ────────────────────
// 한 장으로는 버튼 이름의 넷 가운데 셋쯤만 읽힌다. 몇 초 동안 여러 장을 읽어, 함께 보이는 글자의 자리로 맞추어 한 판으로 모은다.
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;
/** 한 줄로 붙어 읽힌 이름들은 넓은 틈에서 나눈다. 자리는 사진의 가로를 1로 본 길이다 @param r 사진의 세로÷가로 */
export function bits(lines, r) {
  const out = [];
  for (const l of lines) {
    const p = []; for (const [t, x, y, w, h] of l.e?.length > 1 ? l.e : [[l.t, l.x, l.y, l.w, l.h]]) { const b = p.at(-1); if (b && x - (b.x + b.w) < Math.min(h, b.h) * r * 0.85) Object.assign(b, { t: `${b.t} ${t}`, w: x + w - b.x, y: Math.min(b.y, y), h: Math.max(b.h, h) }); else p.push({ t, x, y, w, h }); }
    for (const b of p) { const t = b.t.replace(/^[\s.,·:;|/\\\-_'"()[\]]+|[\s.,·:;|/\\\-_'"()[\]]+$/g, '').replace(/\s+/g, ' '); if (flat(t)) out.push({ t, key: flat(t), c: [b.x + b.w / 2, (b.y + b.h / 2) * r], w: b.w, h: b.h * r, a: ((l.a ?? 0) * Math.PI) / 180, q: l.c ?? 0.7 }); }
  }
  return out;
}
/** 지금 사진의 자리를 첫 사진의 자리로 옮기는 셈. 짝이 넉넉하고 고루 퍼져 있으면 기울기까지, 아니면 옮김과 돌림과 크기만 */
function fit(pairs) {
  let l = pairs, to = null;
  for (let turn = 0; turn < 4; turn++) {
    if (l.length < 2) return null; const n = l.length, m = (f, i) => l.reduce((s, x) => s + x[f][i], 0) / n, q = [m('q', 0), m('q', 1)], p = [m('p', 0), m('p', 1)]; let xx = 0, xy = 0, yy = 0, A = [0, 0, 0, 0], a = 0, b = 0;
    for (const x of l) { const [u, v] = [x.q[0] - q[0], x.q[1] - q[1]], [s, t] = [x.p[0] - p[0], x.p[1] - p[1]]; xx += u * u; xy += u * v; yy += v * v; A = [A[0] + s * u, A[1] + s * v, A[2] + t * u, A[3] + t * v]; a += u * s + v * t; b += u * t - v * s; }
    const d = xx * yy - xy * xy, tr = xx + yy; if (tr < 1e-6) return null;
    const M = n >= 5 && d / (tr * tr) > 0.012 ? [(A[0] * yy - A[1] * xy) / d, (A[1] * xx - A[0] * xy) / d, (A[2] * yy - A[3] * xy) / d, (A[3] * xx - A[2] * xy) / d] : [a / tr, -b / tr, b / tr, a / tr];
    to = [...M, p[0] - M[0] * q[0] - M[1] * q[1], p[1] - M[2] * q[0] - M[3] * q[1]]; const off = l.map((x) => far(go(to, x.q), x.p)), keep = l.filter((_, i) => off[i] <= Math.max(0.018, med(off) * 2.6)); if (keep.length === l.length || keep.length < 2) break; l = keep;
  }
  const z = Math.sqrt(Math.abs(to[0] * to[3] - to[1] * to[2])); return z > 0.25 && z < 4 ? bend(pairs, to) : null;
}
const go = (t, [x, y]) => { const d = t[6] == null ? 1 : t[6] * x + t[7] * y + 1; return [(t[0] * x + t[1] * y + t[4]) / d, (t[2] * x + t[3] * y + t[5]) / d]; };
/** 비스듬히 비춘 사진은 먼 쪽이 작게 나온다. 짝이 여덟이 넘으면 그것까지 편다 */
function bend(pairs, flatly) {
  const err = (t) => med(pairs.map((x) => far(go(t, x.q), x.p))), good = pairs.filter((x) => far(go(flatly, x.q), x.p) < Math.max(0.03, err(flatly) * 3)); if (good.length < 8) return flatly;
  const M = Array.from({ length: 8 }, () => Array(9).fill(0)); for (const { q: [x, y], p: [u, v] } of good) for (const [k, b] of [[[x, y, 0, 0, 1, 0, -u * x, -u * y], u], [[0, 0, x, y, 0, 1, -v * x, -v * y], v]]) for (let i = 0; i < 8; i++) { for (let j = 0; j < 8; j++) M[i][j] += k[i] * k[j]; M[i][8] += k[i] * b; }
  for (let i = 0; i < 8; i++) M[i][i] += i > 5 ? 2e-3 : 1e-9; // 조금 흔들린 글자 하나에 판이 휘지 않게
  for (let i = 0; i < 8; i++) { let p = i; for (let k = i + 1; k < 8; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-12) return flatly; for (let k = 0; k < 8; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 9; j++) M[k][j] -= f * M[i][j]; } }
  const t = M.map((r, i) => r[8] / r[i]); return t.every(Number.isFinite) && Math.abs(t[6]) + Math.abs(t[7]) < 0.9 && err(t) < err(flatly) ? t : flatly;
}
/** 그 글의 기울기를 첫 사진에서의 기울기로 */
const tilt = (t, x) => { const p = go(t, x.c), q = go(t, [x.c[0] + Math.cos(x.a) * 0.02, x.c[1] + Math.sin(x.a) * 0.02]); return Math.atan2(q[1] - p[1], q[0] - p[0]); };
export class Sheet {
  constructor() { this.known = []; this.shots = 0; this.lost = 0; this.both = new Set(); }
  /** 사진 한 장을 더한다. 새로 알게 된 이름의 수를 돌려준다 */
  add(lines, r) {
    const now = bits(lines, r); if (now.length < 2) return 0; for (const x of now) if (now.some((y) => y !== x && y.key === x.key)) this.both.add(x.key);
    if (!this.known.length) { this.shots = 1; for (const x of now) this.#put(x, x.c); return now.length; }
    const once = (l, key) => l.filter((y) => y.key === key).length === 1, pairs = [], used = new Set();
    for (const x of now) {
      if (!once(now, x.key)) continue; let k = once(this.known, x.key) ? this.known.find((y) => y.key === x.key) : null;
      if (!k && x.key.length > 2) { const g = this.known.map((y) => [like(y.key, x.key), y]).filter(([s]) => s >= 0.8).sort((a, b) => b[0] - a[0]); if (g.length === 1 || g.length && g[0][0] > g[1][0] + 0.1) k = g[0][1]; }
      if (k && !used.has(k)) { used.add(k); pairs.push({ q: x.c, p: k.p }); }
    }
    const to = fit(pairs);
    if (!to) { if (++this.lost >= 3 && now.length >= this.known.length * 0.7) { this.known = []; this.lost = 0; return this.add(lines, r); } return 0; } // 처음에 엉뚱한 곳을 비추고 있었다
    this.lost = 0; this.shots++; const z = Math.sqrt(Math.abs(to[0] * to[3] - to[1] * to[2])), taken = new Set(); let fresh = 0;
    for (const x of now) {
      const p = go(to, x.c), h = x.h * z, near = this.known.filter((k) => !taken.has(k)).map((k) => [far(k.p, p), k]).filter(([d, k]) => d < Math.max(k.h, h) * (k.key !== x.key ? 0.75 : once(now, x.key) ? 3.4 : 1.6)).sort((a, b) => a[0] - b[0])[0]?.[1];
      if (near) { taken.add(near); near.p = [near.p[0] + (p[0] - near.p[0]) / (near.n + 1), near.p[1] + (p[1] - near.p[1]) / (near.n + 1)]; near.n++; near.v.set(x.t, (near.v.get(x.t) ?? 0) + x.q); near.a.push(tilt(to, x)); near.key = flat(best(near.v)); } else { this.#put({ ...x, w: x.w * z, h, a: tilt(to, x) }, p); fresh++; }
    }
    return fresh;
  }
  #put(x, p) { if (this.known.length < 90) this.known.push({ key: x.key, p, w: x.w, h: x.h, n: 1, v: new Map([[x.t, x.q]]), a: [x.a] }); }
  /** 어긋나게 맞춰져 두 번 적힌 이름. 한 사진에 둘이 함께 나온 적이 없으면 같은 버튼이다 */
  #merged(l) {
    const out = []; for (const k of [...l].sort((x, y) => y.n - x.n)) {
      const t = flat(right(best(k.v))), o = out.find((y) => { const u = flat(right(best(y.v))), h = Math.max(y.h, k.h); return (u === t ? !this.both.has(t) : t.length > 1 && u.length > 1 && k.n <= y.n / 2 && like(u, t) >= 0.6) && far(y.p, k.p) < (u !== t ? h * 1.6 : this.shots > 3 ? Math.max(h * 5, 0.2) : h * 5); }); if (o) { o.n += k.n; for (const [x, q] of k.v) o.v.set(x, (o.v.get(x) ?? 0) + q); } else out.push(k); }
    return out;
  }
  get size() { return this.known.length; }
  /** 모은 이름을 줄과 칸으로 나눈다 */
  rows() {
    const ok = (k) => k.n > 1 || this.shots < 4 || WORDS.has(k.key); // 네 장 넘게 보았는데 한 번만 나온 낯선 글은 잘못 읽은 것이다
    const turns = this.known.flatMap((k) => k.a), a = level(this.known, med(turns), turns.filter((x) => x === 0).length > turns.length / 4 ? 0.24 : 0.09), c = Math.cos(a), s = Math.sin(a);
    let l = this.#merged(this.known.filter(ok)).map((k) => ({ t: /^\d{1,2}\s?[:：]\s?\d{2}$/.test(best(k.v)) ? CLOCK : right(best(k.v)), x: k.p[0] * c + k.p[1] * s, y: -k.p[0] * s + k.p[1] * c, w: k.w, h: k.h }));
    const tall = med(l.map((x) => x.h)), notes = []; l = l.filter((x) => { const long = flat(x.t).length > 9 && !WORDS.has(flat(x.t)); if (BRAND.test(x.t.trim()) || x.t.trim().split(/\s+/).every((w) => BRAND.test(w)) || flat(x.t).length > 16 || !/[\p{L}\p{N}]/u.test(x.t)) return false; if (long || /누르|누름|초간|초\s?이상|하세요|마세요|주의/.test(x.t)) { notes.push(x); return false; } return true; });
    return lay(chain(stack(l, tall), tall), notes, tall);
  }
}
/** 글이 놓인 기울기. 글자 하나의 기울기 둘레에서, 이름들이 가장 많이 나란해지는 기울기를 고른다 */
function level(l, a, loose) { // loose: 글자의 기울기를 알려 주지 않는 기계에서는 넓게 찾는다
  if (l.length < 4) return a; const tall = med(l.map((k) => k.h)), unit = med(l.map((e) => Math.min(...l.filter((f) => f !== e).map((f) => far(e.p, f.p))))); let top = { s: -1, u: 0 };
  for (let u = -0.42; u <= 0.42; u += 0.0175) { const c = Math.cos(a + u), s = Math.sin(a + u); let n = 0; for (const e of l) for (const f of l) { const x = (f.p[0] - e.p[0]) * c + (f.p[1] - e.p[1]) * s; if (x <= 0 || x > unit * 6) continue; const y = (f.p[1] - e.p[1]) * c - (f.p[0] - e.p[0]) * s; n += Math.exp(-((y / (tall * 0.45)) ** 2)); } n *= Math.exp(-((u / loose) ** 2) / 2); if (n > top.s) top = { s: n, u }; }
  return a + top.u;
}
/** 줄로 묶는다. 비스듬히 비추면 줄들이 나란하지 않으므로, 높이가 아니라 바로 옆 이름을 따라가며 잇는다 */
function chain(l, tall) {
  l.sort((p, q) => p.x - q.x); const near = l.map((e) => Math.min(...l.filter((f) => f !== e).map((f) => Math.hypot(e.x - f.x, e.y - f.y)))).filter(Number.isFinite), unit = med(near) || 0.1;
  const slope = (e, f) => Math.abs((f.y - e.y) / (f.x - e.x)), next = (e, d) => { let b = null; for (const f of l) { const x = (f.x - e.x) * d; if (f === e || x <= (e.w + f.w) * 0.3 || x > unit * 4.5 || slope(e, f) > 0.2 && Math.abs(f.y - e.y) > tall * 0.6) continue; if (!b || x < b.x) b = { x, f }; } return b?.f ?? null; };
  const rows = [], of = new Map(); for (const e of l) { const p = next(e, -1), r = p && next(p, 1) === e ? of.get(p) : null; if (r) { r.push(e); of.set(e, r); } else { const n = [e]; rows.push(n); of.set(e, n); } }
  // 가운데가 넓게 비어 끊긴 줄은, 곧게 이으면 만나는 것끼리 잇는다
  const at = (r, x, end) => { const p = end > 0 ? r.at(-1) : r[0], k = r.length > 1 ? (r.at(-1).y - r[0].y) / (r.at(-1).x - r[0].x) : 0; return p.y + k * (x - p.x); };
  for (let again = true; again;) { again = false; for (const p of rows) { const q = rows.filter((q) => q !== p && q[0].x > p.at(-1).x && Math.abs((at(p, q[0].x, 1) + at(q, p.at(-1).x, -1)) / 2 - (q[0].y + p.at(-1).y) / 2) < tall * 0.9 && Math.abs(at(p, q[0].x, 1) - q[0].y) < tall * 1.3).sort((x, y) => x[0].x - y[0].x)[0]; if (q) { p.push(...q); rows.splice(rows.indexOf(q), 1); again = true; break; } } }
  return rows.map((r) => ({ y: r.reduce((n, x) => n + x.y, 0) / r.length, l: r })).sort((p, q) => p.y - q.y);
}
const best = (v) => [...v].sort((a, b) => b[1] - a[1] || (WORDS.has(flat(b[0])) ? 1 : 0) - (WORDS.has(flat(a[0])) ? 1 : 0))[0][0];
/** 흔한 이름에서 한 획만 다르면 그 이름으로 */
function right(t) { const k = flat(t); if (WORDS.has(k) || k.length < 2 || /\d|[a-z]/i.test(k)) return t; const g = [...WORDS].filter((w) => w.length === k.length).map((w) => [like(w, k), w]).filter(([s]) => s >= 0.8).sort((a, b) => b[0] - a[0]); return g.length === 1 || g.length && g[0][0] > g[1][0] + 0.05 ? g[0][1] : t; }
/** 한 버튼에 두 줄로 적힌 이름(동작 / 일시정지)은 하나로. 불빛 옆에 줄줄이 적힌 이름은 그대로 둔다 */
function stack(l, tall) {
  const under = (a) => l.find((b) => b !== a && b.y > a.y && b.y - a.y < tall * 1.45 && Math.abs(a.x - b.x) < Math.max(a.w, b.w) * 0.4), gone = new Set(), out = [];
  for (const a of [...l].sort((p, q) => p.y - q.y)) { if (gone.has(a)) continue; const b = under(a), more = b && under(b), above = l.some((x) => under(x) === a); if (b && !more && !above) { gone.add(b); out.push({ t: `${a.t} ${b.t}`, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: Math.max(a.w, b.w), h: a.h }); } else out.push(a); }
  return out;
}
/** 옆 이름까지의 보통 거리. even: 고르게 놓인 판이라 몇 칸인지 세어도 되는지 */
function spacing(rows) {
  const g = rows.flatMap((r) => { const l = r.filter((c) => c.t); return l.slice(1).map((c, i) => c.x - l[i].x); }).sort((a, b) => a - b), step = g[Math.floor(g.length * 0.4)] ?? 0;
  return { step, even: g.length > 3 && g.filter((x) => { const n = Math.round(x / step); return n > 0 && Math.abs(x - n * step) < step * (n > 1 ? 0.22 : 0.14); }).length >= g.length * 0.85 };
}
const FAR = 1.6; // 보통 거리의 이만큼을 넘으면 바로 옆이라고 하지 않는다. 사이에 못 읽은 버튼이 있을 수 있다
/** 화면에 놓을 자리로. x는 판의 왼쪽 끝이 0, 오른쪽 끝이 1. 사이가 넓게 비면 글자 없는 자리를 둔다(s: 그 너비) */
function lay(rows, notes, tall) {
  if (!rows.length) return []; const all = rows.flatMap((r) => r.l), { step } = spacing(rows.map((r) => r.l)), lo = Math.min(...all.map((e) => e.x)), hi = Math.max(...all.map((e) => e.x));
  const pad = step ? step / 2 : Math.max(0.1, (hi - lo) / 4), width = hi - lo + pad * 2, to = (n) => Math.round(n * 1000) / 1000;
  return rows.map((r) => r.l.flatMap((e, i) => {
    const n = notes.filter((x) => Math.abs(x.x - e.x) < Math.max(e.w, x.w) * 0.6 && Math.abs(x.y - e.y) < tall * 2.6).map((x) => x.t)[0], gap = i ? e.x - r.l[i - 1].x : 0;
    return [...(gap > step * FAR ? [{ t: null, x: to((e.x - gap / 2 - lo + pad) / width), s: to((gap - step) / width) }] : []), { t: e.t, x: to((e.x - lo + pad) / width), ...(n ? { note: n } : {}) }];
  }));
}
/** 줄마다 놓을 상자들의 너비. i가 없는 것은 줄 앞뒤의 빈 곳이다. 여기는 짚으셔도 조용하다 */
export function boxes(rows) {
  const step = spacing(rows).step || 0.3; return rows.map((r) => {
    const cut = r.slice(1).map((c, j) => (r[j].t ? (c.t ? (r[j].x + c.x) / 2 : c.x - c.s / 2) : r[j].x + r[j].s / 2)), from = r[0].x > step * 1.1 ? r[0].x - step / 2 : 0, end = 1 - r.at(-1).x > step * 1.1 ? r.at(-1).x + step / 2 : 1;
    return [...(from ? [{ w: from }] : []), ...r.map((_, i) => ({ i, w: Math.max(0.04, (cut[i] ?? end) - (i ? cut[i - 1] : from)) })), ...(end < 1 ? [{ w: 1 - end }] : [])];
  });
}

/**
 * 카메라로 몇 초 동안 여러 장을 읽는다. 새 이름이 더 나오지 않으면 스스로 끝낸다
 * @param {{eyes, say:(t)=>void, tick:()=>void, stopped:()=>boolean, now?:()=>number, limit?:number}} o
 * @returns {Promise<object[][]|null>} 줄마다 칸들
 */
export async function scan({ eyes, say, tick, stopped, now = Date.now, limit = 45000, gap = 200, sheet = new Sheet() }) {
  const cam = await eyes.open(), t0 = now(); let turn = 0, tries = 0, lit = false, blank = 0, still = 0, told = t0 + 2500, off = 0;
  const tell = (t, every = 5500) => { if (now() - told > every) { told = now(); say(t); } };
  try {
    while (!stopped() && now() - t0 < limit) {
      const f = await eyes.frame(turn), l = sift(f.lines), n = l.reduce((s, x) => s + flat(x.t).length, 0); if (stopped()) return null;
      if (!lit && cam?.flash && f.light < 45) { lit = true; await eyes.light(true); tell('어두워서 불을 켰어요.', 0); await wait(gap * 2); continue; }
      if (n >= 4) {
        const v = l.reduce((a, x) => { const r = ((x.a ?? 0) * Math.PI) / 180, w = x.t.length; return [a[0] + Math.cos(r) * w, a[1] + Math.sin(r) * w]; }, [0, 0]), a = Math.round((Math.atan2(v[1], v[0]) * 2) / Math.PI) * 90;
        if (a && tries < 4) { tries++; turn = (turn - a + 720) % 360; continue; }
      } else if (++blank % 3 === 0 && !sheet.size) turn = (turn + 90) % 360;
      if (n < 4) { tell(blank % 10 < 5 ? '글자가 아직 안 보여요. 휴대폰을 버튼에 붙였다가 천천히 떼어 보세요.' : '글자가 안 보여요. 전원을 켜야 글자가 나오는 기계도 있어요. 전원을 켜고 다시 비춰 보세요.'); await wait(gap); continue; }
      const had = sheet.size, got = sheet.add(l, f.r ?? 4 / 3); if (got) { still = 0; tick(); } else still++;
      const c = cut(l); if (c.length && still < 3 && off < 4) { off++; tell(hint(c, turn).replace('글이 화면보다 커요', '버튼판이 화면보다 커요')); } else if (got && had) tell('잘 보여요. 그대로 조금만 더 비춰 주세요.');
      if (sheet.shots >= 5 && still >= 3 && (!c.length || still >= 6)) break;
      await wait(gap);
    }
  } finally { await eyes.close().catch(() => {}); }
  return stopped() ? null : sheet.rows();
}

// ── 말로 풀기 ──────────────────────────────
export const names = (b) => b.rows.flat().filter((c) => c.t && c.t !== CLOCK).map((c) => c.t);
export const count = (b) => names(b).length;
export const BLANK = '글자 없는 자리';
const N = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'], num = (n) => N[n] ?? String(n);
const line = (r) => r.map((c, i) => (c.t ? `${i && !r[i - 1].t ? '조금 떨어져서 ' : ''}${c.t}` : null)).filter(Boolean).join(', ');
/** 읽은 버튼을 위에서부터 한 줄씩. 몇째 줄인지는 말하지 않는다. 통째로 못 읽은 줄이 있을 수 있다 */
export const lines = (b) => b.rows.map((r, i) => `${b.rows.length === 1 ? '왼쪽부터' : i === 0 ? '위에서부터 읽을게요. 왼쪽부터' : i === b.rows.length - 1 ? '마지막 줄은' : '그 아랫줄은'} ${line(r)}.`);
/** 그 버튼이 무엇의 옆인지. 이웃의 이름은 거의 틀리지 않지만, 몇째 줄 몇째 칸인지는 못 읽은 글자 때문에 자주 틀린다 */
export function around(b, r, i) {
  const row = b.rows[r], me = row[i], step = spacing(b.rows).step, out = [], side = (d) => { for (let k = i + d; row[k]; k += d) if (row[k].t) { const n = Math.abs(row[k].x - me.x) / (step || 0.3); return { t: row[k].t, far: n > FAR, way: n > 3 ? '멀리' : '조금' }; } return null; }, L = side(-1), Rr = side(1);
  if (!me.t) return L && Rr ? [`${josa(L.t, '과/와')} ${Rr.t} 사이예요.`, '그림만 있는 버튼이 있을 수도 있어요.'] : [];
  if (L && Rr && L.far === Rr.far) out.push(`${josa(L.t, '과/와')} ${Rr.t} 사이에 있어요.${L.far ? ' 양쪽 다 조금 떨어져 있어요.' : ''}`);
  else if (L && !L.far) out.push(`${L.t} 바로 오른쪽이에요.`); else if (Rr && !Rr.far) out.push(`${Rr.t} 바로 왼쪽이에요.`);
  else if (L || Rr) out.push(`${(L ?? Rr).t}에서 ${L ? '오른쪽' : '왼쪽'}으로 ${(L ?? Rr).way} 떨어져 있어요.`);
  // 바로 윗줄에 없으면 그 윗줄까지 본다. 줄이 어긋나게 놓인 기계가 있다
  const over = (d) => { for (let k = 1; k < 3; k++) { const c = b.rows[r + d * k]?.filter((e) => e.t).map((e) => [Math.abs(e.x - me.x), e]).sort((p, q) => p[0] - q[0])[0]; if (c && c[0] < (step || 0.3) * 0.6) return { t: c[1].t, near: k === 1 }; } return null; }, up = over(-1), down = over(1);
  if (up && down) out.push(`위에는 ${josa(up.t, '이/가')}, 아래에는 ${josa(down.t, '이/가')} 있어요.`); else if (up || down) { const x = up ?? down; out.push(`${x.near ? '바로 ' : ''}${up ? '위' : '아래'}에는 ${josa(x.t, '이/가')} 있어요.`); }
  return out;
}
/** 볼록 스티커를 붙인 버튼에서 어느 쪽인지. 고르게 놓인 판에서만 몇 칸인지 센다 */
function from(b, r, i) {
  if (!b.mark) return null; const m = find(b, b.mark); if (!m) return null; if (m.r === r && m.i === i) return '볼록 스티커를 붙이신 그 버튼이에요.';
  const { step, even } = spacing(b.rows), line2 = r - m.r, dx = (b.rows[r][i].x - m.c.x) / (step || 0.3), n = Math.round(dx), head = `스티커 붙이신 ${m.c.t} 버튼에서`;
  if (!even) return `${head} ${[Math.abs(dx) > 0.5 && (dx > 0 ? '오른쪽' : '왼쪽'), line2 && (line2 > 0 ? '아래' : '위')].filter(Boolean).join(' ')}이에요.`.replace('위이에요', '위예요').replace('아래이에요', '아래예요');
  const v = line2 ? `${line2 > 0 ? '아래로' : '위로'} ${num(Math.abs(line2))} 줄` : '', h = n ? `${n > 0 ? '오른쪽으로' : '왼쪽으로'} ${num(Math.abs(n))} 칸` : '';
  return `${head} ${[v, h].filter(Boolean).join(', ')}${h ? '쯤' : ''}이에요.`;
}
/** @returns {{summary:string, details?:string[], at?:[number,number]}} */
export function where(b, want) {
  const g = find(b, want); if (!g) { const l = names(b); return { summary: `${b.name}에서 ${josa(want, '이라는/라는')} 글자는 읽지 못했어요.`, details: [`읽은 이름은 ${l.slice(0, 12).join(', ')}${l.length > 12 ? ` 말고도 ${l.length - 12}개 더 있어요` : '이에요'}.`, `그림만 있는 버튼일 수도 있어요. 다시 보시려면 ${b.name} 버튼 다시 읽어 줘라고 하세요.`] }; }
  const t = g.c.t, a = around(b, g.r, g.i), s = from(b, g.r, g.i), first = g.same ? `${josa(want, '이라는/라는')} 글자는 없고, 같은 일을 하는 ${t} 버튼이 있어요.` : g.s < 0.86 && flat(t) !== flat(want) ? `${josa(want, '이라는/라는')} 글자는 없고, 비슷한 것으로 ${josa(t, '이/가')} 있어요.` : '';
  const head = `${first ? `${first} ` : ''}${josa(t, '은/는')} ${a[0] ?? '따로 떨어져 있어요.'}`;
  if (g.twins.length) return { summary: `${josa(t, '이라는/라는')} 버튼이 ${num(g.twins.length + 1)} 개예요. 하나는 ${a[0] ?? '따로 떨어져 있어요.'}`, details: [...a.slice(1), ...g.twins.map((x) => `다른 하나는 ${around(b, x.r, x.i)[0] ?? '따로 떨어져 있어요.'}`)], at: [g.r, g.i] };
  return { summary: `${head}${s ? ` ${s}` : a[1] ? ` ${a[1]}` : ''}`, details: [...(s && a[1] ? [a[1]] : []), ...(g.c.note ? [`그 버튼 곁에 ${josa(g.c.note, '이라고/라고')} 적혀 있어요.`] : [])], at: [g.r, g.i] };
}
/** 연습용. 체험판과 웹에서 카메라 없이 짚어 보실 수 있다 */
export const SAMPLE = { name: '연습 세탁기', sample: true, rows: [
  [{ t: '표준', x: 0.1 }, { t: '이불', x: 0.3 }, { t: '울 섬세', x: 0.5 }, { t: '급속', x: 0.7 }, { t: '통세척', x: 0.9, note: '3초간 누름' }],
  [{ t: '물 온도', x: 0.1 }, { t: '헹굼', x: 0.3 }, { t: '탈수', x: 0.5 }, { t: '예약', x: 0.7 }, { t: '건조', x: 0.9 }],
  [{ t: '전원', x: 0.1 }, { t: '잠금', x: 0.5 }, { t: '동작 일시정지', x: 0.9 }]] };
