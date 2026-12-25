// 버튼에 대 놓기. "결제 버튼 어디 있어?" 하시면 누르지 않고, 화면 낭독기의 초점을 그 버튼으로 옮겨 놓는다.
// 맞는지 듣고 두 번 탭하는 것은 사람이 한다. 그래서 돈이 나가는 버튼도 여기까지는 함께 갈 수 있다. AI 없이 기기 안에서 한다.
import { josa } from './text.js';
import { fresh } from './screen.js';
import { guess, MAYBE } from './names.js';

// ── 알아듣기 ─────────────────────────────
const LEAD = /^(?:(?:음|어|저기|자|그럼|그러면|이제|말로야|지금|방금|좀|혹시|근데|그런데)\s+)+/;
const GIVE = '(?: ?(?:줘|줘요|주세요|줄래|줄래요|주라|봐|봐요|줘 봐))?';
const HOW = '(?: ?(?:좀|한번|한 번|빨리|얼른|바로|대신))*';
const SAID = '(?:어|니|나|나요|어요|는지|지|지요|냐|는데|는 거야|을까|을까요)?';
const NOUN = '버튼|단추|링크|아이콘|탭|스위치|체크 ?(?:박스|상자)|입력 ?(?:칸|란|창)|칸|메뉴';
const ON_IT = '(?:(?:여기|이 ?(?:화면|앱|창|페이지|사이트|프로그램)|지금 ?화면|화면)(?:에서|에|서)? ?)?';
const READER = '(?:톡백|보이스 ?오버|화면 ?낭독기|낭독기|엔브이디에이|NVDA|센스 ?리더|초점|포커스|커서)';
const AT = '(?:어디|어느 ?쪽|어느 ?쯤)(?: ?쯤)?(?:에|에서)?';
const TO = '(?:이동해|이동|가|옮겨|데려다|데려가|보내|갖다 ?대|대|맞춰)';
const re = (s) => new RegExp(`^(?:${s})$`, 'i');
const FIND = [
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})(?:의)?(?: ?(?:위치|자리))?(?:이|가|은|는|을|를)?${HOW} ?(?:${AT} ?(?:있|야|예요|에요|지|인지|냐|나와 ?있|붙어 ?있)|어딨|(?:위치|자리)(?:를|을)? ?알려)${SAID}(?: ?(?:알려|말해|찾아)${GIVE})?${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})(?:을|를|이|가)?${HOW} ?(?:찾아|찾기|못 ?찾겠어|안 ?(?:보여|찾아져))(?:서 ?${TO})?(?:요)?${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})(?:으로|로|에|에다|에다가)(?: ?${READER}(?:을|를)?)?${HOW} ?${TO}(?: ?(?:놔|놓아|둬))?${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})?(?:으로|로|에|에다|에다가) ?${READER}(?:을|를)?${HOW} ?${TO}(?: ?(?:놔|놓아|둬))?${GIVE}`),
  re(`${READER}(?:을|를)? ?${ON_IT}(.{1,24}?) ?(${NOUN})?(?:으로|로|에|에다|에다가)${HOW} ?${TO}(?: ?(?:놔|놓아|둬))?${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(버튼|단추)(?:을|를)?${HOW} ?알려${GIVE}`),
];
/** 버튼이라고 하지 않으셨을 때. 화면에 그런 이름이 있을 때만 받는다 */
const SOFT = [re(`${ON_IT}(.{1,16}?)(?:이|가|은|는)?${HOW} ?(?:${AT} ?(?:있|야|예요|에요|지)|어딨)${SAID}`), re(`(?:여기|이 ?(?:화면|앱|창|페이지|사이트)|지금 ?화면|화면)(?:에서|에|서) ?(.{1,16}?)(?:을|를|이|가)?${HOW} ?(?:찾아|찾기)${GIVE}`)];
const THIS = [
  re(`(?:이|지금|여기|방금|저|그) ?(?:이름 ?없는 ?)?(?:버튼|단추|그림|아이콘|이미지|링크)(?: ?이름)?(?:이|은|는|을|를)?${HOW} ?(?:뭐|무엇|무슨 ?(?:버튼|단추|그림|아이콘)|뭔 ?버튼)(?: ?(?:야|지|예요|에요|인지|인가|하는 ?(?:거야|버튼이야|건지)))?(?: ?(?:알려|말해|읽어))?${GIVE}`),
  re(`(?:그냥 ?)?(?:버튼|이미지|라벨 ?없음)(?:이|라고|이라고)(?:만|밖에)? ?(?:읽|나와|들려|해|하는데|읽는데|나오는데|들리는데)[가-힣 ]{0,14}`),
  re(`(?:이거|이게|이건) ?(?:무슨|뭔) ?(?:버튼|단추|아이콘)(?:이야|야|이지|이에요|예요)?`),
];
const NAMELESS = [re(`${ON_IT}(?:이름(?:이|표가)? ?(?:없는|안 ?붙은|모르는)|라벨 ?없는|이름을 ?(?:알 ?수 ?없는|모르는)) ?(?:버튼|단추|것|거|게|아이콘|그림)(?:들)?(?:이|은|는|을|를)?${HOW} ?(?:뭐가?|무엇이|몇 ?개나?|어떤 ?(?:게|것이))? ?(?:뭐야|있|돼|되|알려|읽어|말해|찾아|야|무슨 ?버튼)${SAID}${GIVE}`)];
/** 이름이 될 수 없는 말 */
const NOBODY = /^(?:여기|거기|저기|이거|이것|그거|그것|저거|나|내|너|네|지금|말로|우리|집|우리 ?집|누구|뭐|무엇|어떤|무슨|어느|이|그|저|이런|그런|아무|모든|다른|커서|초점|포커스|톡백|이름 ?없는|이름이 ?없는|누를 ?수 ?있는|빈|비어 ?있는|안 ?(?:쓴|채운|적은)|빠진|빼먹은|빠뜨린|(?:첫|두|세|네|다섯) ?번째|(?:이|지금|현재|여기) ?(?:화면|앱|창|페이지)(?:에|에 ?있는)?|(?:제일|가장|맨) ?(?:위|아래|처음|마지막|끝)|처음|끝|위|아래|왼쪽|오른쪽|뒤|앞|이전|다음)$/;
/** 휴대폰 몸통이나 건물에 있는 진짜 버튼. 화면에 없으면 화면 이야기가 아니다 */
export const REAL = /^(?:전원|음량|볼륨|소리|홈|측면|옆|사이드|빅스비|뒤로 ?가기|엘리베이터|승강기|호출|비상|비상 ?호출|초인종|벨|신호등|하차|하차 ?벨)$/;
const GEAR = /세탁기|건조기|레인지|밥솥|에어컨|보일러|정수기|인덕션|오븐|프라이어|세척기|냉장고|청정기|가습기|제습기|선풍기|안마|리모컨|리모콘|도어|인터폰|월\s?패드|키오스크|무인|자판기|엘리베이터|승강기|기계|비데|조작/;

/**
 * @returns {{do:'aim', name:string, noun?:string, sure?:boolean}|{do:'this'}|{do:'nameless'}|null}
 * sure가 false면 버튼이라고 하지 않으셨다. 화면에 그런 이름이 없으면 다른 부탁으로 듣는다
 */
export function wants(text, pc = false) {
  const s = text.trim().replace(/[.!?~…]+$/, '').replace(/\s+/g, ' ').replace(LEAD, ''), t = pc ? s : s.replace(/(검색|주소|댓글|메모|채팅|메시지|아이디|비밀 ?번호|인증 ?번호) ?(?:창|란)(?=[이가은는을를으로에 ]|$)/, '$1 칸');
  if (!t || t.length > 60 || /지 ?마|말고|방법|하는 ?법|어떻게|설명서/.test(t)) return null;
  if (!pc && NAMELESS.some((r) => r.test(t))) return { do: 'nameless' };
  if (!pc && THIS.some((r) => r.test(t))) return { do: 'this' };
  for (const r of FIND) {
    const m = t.match(r); if (!m) continue; const name = clean(m[1]);
    if (!name || NOBODY.test(name) || GEAR.test(name)) return null;
    return { do: 'aim', name, ...(m[2] ? { noun: noun(m[2]) } : {}), ...(m[2] === '메뉴' || m[2] === '링크' ? { sure: false } : {}) }; // "점심 메뉴 찾아 줘"는 버튼 이야기가 아닐 수 있다
  }
  for (const r of SOFT) { const m = t.match(r), name = m && clean(m[1]); if (name && !NOBODY.test(name) && !GEAR.test(name)) return { do: 'aim', name, sure: false }; }
  return null;
}
const noun = (s) => s.replace(/단추/, '버튼').replace(/\s/g, '');
/** "확인 버튼"처럼 부르신 것에서 이름과 종류. 이름이 될 수 없는 말이면 null */
export function called(s) { const m = s.trim().match(re(`(.{1,30}?)(?: ?(${NOUN}))?`)), name = m && clean(m[1]); return name && !NOBODY.test(name) ? { name, noun: m[2] ? noun(m[2]) : '' } : null; }
const clean = (s) => s.trim().replace(/^(?:그|저|이|맨|제일)\s/, '').replace(/\s?(?:이?라고\s?)?(?:써|쓰여|적혀|되어|돼)\s?있는$|\s?이?라는$/, '').replace(/\s?(?:하는|누르는)$/, '').replace(/^["'“‘]|["'”’]$/g, '').trim();

// ── 이름 견주기 ───────────────────────────
export const flat = (x) => (x ?? '').replace(/[\s.…:*()[\]·,!'"]/g, '').toLowerCase();
/** 앱마다 같은 일을 다른 이름으로 적는다 */
const SAME = [
  ['결제', '결제하기', '결제요청', '바로결제', '페이로결제', 'pay', 'checkout', '주문하기', '구매하기'], ['주문', '주문하기', '바로주문', '구매하기', '바로구매', 'order'], ['구매', '구매하기', '바로구매', '주문하기', 'buy'],
  ['장바구니', '카트', 'cart', 'basket', '쇼핑백', '바구니'], ['담기', '장바구니담기', '장바구니에담기', '카트에담기', '카트담기', 'addtocart'],
  ['검색', '찾기', '돋보기', 'search', 'find', '검색어입력'], ['닫기', '닫음', '창닫기', '팝업닫기', '엑스', 'close', 'x', '×', '✕', '✖', 'dismiss'],
  ['뒤로', '뒤로가기', '이전', '이전화면', '이전페이지', '이전으로', '위로이동', 'back', 'navigateup'], ['메뉴', '전체메뉴', '메뉴열기', '카테고리', 'menu', '햄버거'], ['더보기', '옵션더보기', '기타', '추가옵션', 'more', 'moreoptions'],
  ['설정', '환경설정', 'settings', 'preferences', '톱니바퀴'], ['보내기', '전송', '발송', 'send', '메시지보내기'], ['확인', 'ok', '예', '네', '동의', '완료'], ['취소', 'cancel', '아니요', '아니오'], ['다음', '다음단계', '계속', '계속하기', 'next', 'continue'],
  ['로그인', 'login', 'signin', '로그인하기'], ['회원가입', '가입하기', 'signup', 'join'], ['저장', '저장하기', 'save'], ['공유', '공유하기', 'share'], ['삭제', '지우기', '휴지통', 'delete', 'remove'], ['찜하기', '찜', '좋아요', '하트', '위시리스트', '즐겨찾기', '관심', 'like', 'wish', 'favorite'],
  ['알림', '알림함', '소식', 'notifications', '종'], ['내정보', '마이페이지', '마이', '프로필', '내계정', 'my', 'mypage', 'profile', 'account'], ['홈', '처음', '처음으로', '메인', 'home'], ['카메라', '사진찍기', '촬영', 'camera'], ['사진', '갤러리', '앨범', '사진첨부', 'photo', 'gallery'],
  ['전화', '통화', '전화걸기', '통화하기', 'call'], ['채팅', '대화', '메시지', '톡', 'chat', 'message'], ['재생', '틀기', 'play'], ['멈춤', '일시정지', '일시중지', 'pause'], ['새로고침', 'refresh', 'reload'], ['쓰기', '글쓰기', '작성', '작성하기', '연필', 'write', 'compose'], ['인증', '인증하기', '본인인증', '인증요청'],
  ['추가', '더하기', '플러스', 'add', 'plus'], ['빼기', '마이너스', '수량감소', 'minus'], ['음성입력', '마이크', '말로입력', 'mic'],
];
/** 이름표가 없는 버튼에 짐작한 이름 */
export const may = (e) => (e.label ?? '').startsWith(MAYBE) ? e.label.slice(MAYBE.length) : e.label ? '' : guess(e.hint) ?? '';
const known = (e) => !!e.label && !e.label.startsWith(MAYBE);
/** 말씀하신 이름의 버튼이나 칸. how: name 그대로, part 일부, same 뜻이 같은 다른 이름, guess 이름표가 없어 짐작한 것 */
export function seek(items, want, noun = '') {
  const w = flat(want), box = /칸|란|창/.test(noun); if (!w) return null;
  const l = items.filter((e) => e.tap && !(box && e.role !== '입력칸')), rank = (a, b) => !!a.disabled - !!b.disabled || !!a.bar - !!b.bar || a.label.length - b.label.length;
  const hit = (f) => l.filter((e) => known(e) && f(flat(e.label), flat(e.label.split(',')[0]))).sort(rank)[0];
  const named = hit((x, y) => x === w || y === w); if (named) return { e: named, how: 'name' };
  if (w.length > 1) { const p = hit((x) => x.includes(w) && x.length <= w.length + 60); if (p) return { e: p, how: 'part' }; }
  const more = SAME.filter((g) => g.includes(w)).sort((a, b) => a.indexOf(w) - b.indexOf(w)).flat().filter((x) => x !== w), alike = more.map((k) => hit((x, y) => x === k || y === k)).find(Boolean) ?? more.filter((k) => k.length > 2).map((k) => hit((x) => x.includes(k))).find(Boolean);
  if (alike) return { e: alike, how: 'same' };
  const g = l.find((e) => !known(e) && !e.password && ((n) => n && (n === w || more.includes(n) || w.length > 1 && n.includes(w)))(flat(may(e)))); return g ? { e: g, how: 'guess' } : null;
}
/** 화면 어디쯤인지. 화면 낭독기 없이 보시는 분과, 손가락으로 짚어 찾으시는 분께 */
export function place(e) {
  if (e?.x == null || e.y == null) return '';
  const v = e.y < 13 ? '맨 위' : e.y < 38 ? '위쪽' : e.y <= 62 ? '가운데' : e.y <= 87 ? '아래쪽' : '맨 아래'; if (e.wide) return `화면 ${v}`;
  const h = e.x < 34 ? '왼쪽' : e.x > 66 ? '오른쪽' : '가운데'; return v === '가운데' ? (h === '가운데' ? '화면 한가운데' : `화면 ${h} 가운데`) : `화면 ${v} ${h}`;
}
const WON = /[₩￦]\s?\d[\d,]*|\d{1,3}(?:,\d{3})+\s?원|\d+\s?만\s?(?:\d[\d,]*\s?)?원|\d{3,}\s?원/, ALL = /총|합계|결제\s?(?:예정\s?)?금액|최종|내실|지불|주문\s?금액|total/i, OFF = /할인|적립|쿠폰|포인트|배송|절약|최대|부터/;
/** 돈이 나갈 수 있는 버튼 가까이에 적힌 금액. 버튼 이름 안에 있으면 따로 말하지 않는다 */
export function price(items, e) {
  if (WON.test(e.label ?? '')) return null; const i = items.indexOf(e), l = [], text = (k) => items[k]?.label ?? '';
  for (let k = Math.max(0, i - 14); k < Math.min(items.length, i + 5); k++) { if (k === i) continue; const m = text(k).match(WON); if (!m) continue; const before = WON.test(text(k - 1)) ? '' : text(k - 1); l.push({ text: m[0].replace(/\s/g, ''), all: ALL.test(text(k)) || ALL.test(before), off: OFF.test(text(k)) || OFF.test(before), d: Math.abs(k - i) }); }
  const ok = l.filter((x) => !x.off), sum = ok.filter((x) => x.all), pick = (sum.length ? sum : ok).sort((a, b) => a.d - b.d)[0]; return pick ? { text: pick.text, all: pick.all } : null;
}

// ── 하기 ─────────────────────────────
export const BUY = /결제|주문|구매|송금|이체|충전|예매|예약|pay|buy|order|checkout/i, KIND = { 입력칸: '칸', 링크: '링크', 탭: '탭', 스위치: '스위치', 체크: '체크 상자', 라디오: '버튼' };
/** 버튼을 부르는 말. "검색 버튼 버튼"이 되지 않게 */
function call(e) { const n = known(e) ? (e.label.length > 44 ? e.label.split(',')[0] : e.label).slice(0, 60).trim() : may(e), k = KIND[e.role] ?? '버튼'; return new RegExp(`${k}$|[칸창란]$`).test(n) ? n : `${n} ${k}`; }
/** 말할 것과 옮길 자리. reader: 화면 낭독기를 쓰시는지. known: 쓰는 법을 이미 들으셨는지 */
function tell(s, { e, how }, { reader = false, pc = false, used = false, moved = 0, name = '' } = {}) {
  const n = call(e), at = place(e), won = BUY.test(`${n} ${name}`) ? price(s.items, e) : null, l = [];
  if (moved) l.push('화면을 내려서 찾았어요.');
  l.push(how === 'guess' ? `이름표가 없는 버튼인데, 아마 ${josa(may(e), '이에요/예요')}.` : how === 'same' ? `${josa(name, '이라는/라는')} 버튼은 없고, ${josa(n, '이/가')} 있어요.` : `${josa(n, '이/가')} 있어요.`);
  if (/켜짐|꺼짐|선택됨/.test(e.value ?? '') && ['스위치', '체크', '라디오', '탭'].includes(e.role)) l.push(`지금은 ${{ 켜짐: '켜져 있어요', 꺼짐: '꺼져 있어요' }[e.value] ?? '골라져 있어요'}.`);
  if (e.disabled) l.push('지금은 누를 수 없는 버튼이에요.');
  if (won) l.push(won.all ? `모두 ${josa(won.text, '이에요/예요')}.` : `가까이에 ${josa(won.text, '이라고/라고')} 나와 있어요.`);
  if (reader) l.push(`${pc ? '그 자리로' : '톡백을 거기로'} 옮길게요.`, ...(used || e.disabled ? [] : [`맞으면 ${pc ? '스페이스 키를 누르세요' : '두 번 탭하세요'}. 제가 누르지는 않아요.`]));
  else l.push(at ? `${at}에 테두리를 둘러 놓을게요.` : '테두리를 둘러 놓을게요.');
  return { summary: l.join(' '), aim: { id: e.id, name: how === 'guess' ? `아마 ${may(e)}` : n, at } };
}
const DOWN = 10, HERE = '지금은 말로 화면이에요. 버튼을 찾을 앱을 먼저 여시고, 거기에서 저를 불러 물어봐 주세요.';
const shut = (s, pc) => (s.none ? (pc ? '지금 열려 있는 창이 없어요. 찾으실 버튼이 있는 프로그램을 먼저 여세요.' : HERE) : s.locked ? `${josa(s.title || '이 프로그램', '은/는')} 관리자 권한으로 켜져 있어서 말로가 볼 수 없어요.` : s.busy ? '그 프로그램이 아직 바빠서 화면을 읽지 못했어요. 잠시 뒤에 다시 말씀해 주세요.' : s.noshot && !s.items.some((e) => e.label) ? '이 앱은 화면을 읽지 못하게 막아 두었어요.' : '');
/** 말로를 열고 물으셨으면, 쓰시던 앱으로 돌아가서 본다 */
async function front(dev) { let s = await dev.look(); if (s.self && dev.leave && (await dev.leave())) s = await dev.look(); return s; }
/** @returns {{summary, details?, aim?:{id,name,at}}|null} null이면 화면 이야기가 아니다 */
export async function run(dev, w, opt = {}) {
  const { pc = false } = opt, soft = w.sure === false; let s = soft ? await dev.look() : await front(dev);
  if (s.self) return soft || REAL.test(w.name) ? null : { summary: HERE };
  const no = shut(s, pc); if (no) return soft ? null : { summary: no };
  const first = s, found = (moved = 0) => { const hit = seek(s.items, w.name, w.noun); return hit && tell(s, hit, { ...opt, name: w.name, moved }); }; let r = found(); if (r) return r;
  if (soft) return null;
  // 보이는 곳에 없으면 아래로 내려 가며 찾는다. 하나씩 넘겨 찾으시는 수고를 대신한다
  let n = 0; while (s.more !== false && n < DOWN && !REAL.test(w.name) && !opt.stopped?.()) { const next = await dev.scroll('down', null).catch(() => null); if (!next?.items || next.app !== first.app || !fresh(s, next).length) break; s = next; n++; if ((r = found(n))) return r; }
  if (REAL.test(w.name)) return null;
  const like = near(first.items, w.name), blank = s.items.filter((e) => e.tap && !known(e) && !e.password && e.role !== '입력칸').length;
  return { summary: `${n ? '아래까지 내려 봤는데, ' : ''}${josa(w.name, '이라는/라는')} ${w.noun && w.noun !== '버튼' ? josa(w.noun, '은/는') : '버튼은'} 찾지 못했어요.${like.length ? ` 비슷한 것은 ${josa(like.join(', '), '이에요/예요')}.` : ''}${blank ? ` 이름표가 없는 버튼이 ${blank}개 있어요.` : ''}`, ...(like.length ? {} : { details: ['버튼 이름 알려 줘라고 하시면 있는 버튼을 읽어 드려요.'] }) };
}
/** 못 찾았을 때 권할 것: 글자가 많이 겹치는 버튼 */
export function near(items, want) {
  const w = [...new Set([...flat(want)])]; if (w.length < 2) return [];
  return [...new Set(items.filter((e) => e.tap && !e.bar && known(e) && !e.password).map((e) => e.label.split(',')[0].trim()).filter((x) => { const f = flat(x); return f.length <= 14 && w.filter((c) => f.includes(c)).length >= Math.max(2, Math.ceil(w.length * 0.6)); }))].slice(0, 3);
}
/** 이름표가 없는 버튼들 */
export async function nameless(dev, { still = false } = {}) {
  const s = await front(dev); if (s.self) return { summary: HERE }; const no = shut(s, false); if (no) return { summary: no };
  const l = s.items.filter((e) => e.tap && !known(e) && !e.password && e.role !== '입력칸'); if (!l.length) return { summary: '이 화면에는 이름표 없는 버튼이 없어요.' };
  const say = (e) => `${place(e) ? `${place(e)}, ` : ''}${e.pic ? `그림에 적힌 글은 ${e.pic}` : `아마 ${may(e)}`}`, sure = l.filter((e) => e.pic || may(e)), rest = l.length - sure.length, one = sure.find(may) ?? sure[0];
  return { summary: `이름표 없는 버튼이 ${l.length}개 있어요. ${sure.length ? `${rest ? `${sure.length}개는 짐작할 수 있어요. ` : ''}${sure.slice(0, 3).map(say).join('. ')}.` : '무슨 버튼인지는 알 수 없어요.'}`,
    details: [...sure.slice(3).map((e) => `${say(e)}.`), ...(rest && sure.length ? [`나머지 ${rest}개는 무슨 버튼인지 알 수 없어요.`] : []), ...(sure.length ? [`${may(one) || one.pic} 버튼 어디 있어라고 하시면 ${still ? '가서 누르시는 법을 알려' : '톡백을 거기로 옮겨'} 드려요.${may(one) ? ' 만든 곳이 적어 둔 이름에서 짐작한 것이라 틀릴 수 있어요.' : ''}`] : [])] };
}
/** 톡백이 "버튼"이라고만 읽을 때: 방금 톡백이 있던 자리가 무엇인지 */
export async function what(dev) {
  const f = await dev.focused?.(); if (!f) return { summary: '어느 버튼인지 알 수 없어요. 톡백으로 그 버튼에 가신 다음, 이어폰 버튼이나 접근성 버튼으로 저를 불러 물어봐 주세요.' };
  const at = place(f), inside = [...new Set(f.inside ?? [])].join(' ').trim(), side = (f.near ?? []).slice(0, 2), g = guess(f.hint), back = { aim: { id: f.id, name: f.label || g || '', at } };
  if (f.password) return { summary: `비밀번호 칸이에요.${at ? ` ${at}에 있어요.` : ''}`, ...back };
  if (f.label) return { summary: `${josa(f.role === '글' ? f.label : call(f), '이에요/예요')}.${f.disabled ? ' 지금은 누를 수 없어요.' : ''}`, ...back };
  if (inside) return { summary: `이름표는 없는데, 그림에 ${josa(inside, '이라고/라고')} 적혀 있어요.`, ...back };
  if (g) return { summary: `이름표가 없는 버튼이에요. 아마 ${josa(g, '이에요/예요')}. 만든 곳이 적어 둔 이름에서 짐작한 거예요.`, ...back };
  return { summary: `이름표가 없어서 무슨 버튼인지 알 수 없어요.${side.length ? ` 바로 옆에는 ${josa(side.join(', '), '이/가')} 있어요.` : ''}${at ? ` 자리는 ${josa(at, '이에요/예요')}.` : ''}`, ...back };
}
/** 답을 다 들으신 뒤에 부른다. 옮기지 못했으면 자리를 말로 알려 드린다 */
export async function go(dev, a, { pc = false } = {}) {
  const r = await dev.aim(a.id, a.name).catch(() => null); if (r?.ok) return null;
  return `${pc ? '그 자리로 옮기지 못했어요.' : '톡백을 옮기지 못했어요.'}${a.at ? ` ${josa(a.name || '그 버튼', '은/는')} ${a.at}에 있어요.${pc ? '' : ' 거기를 손가락으로 짚어 보세요.'}` : ''}`;
}
