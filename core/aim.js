// 버튼에 대 놓기. "결제 버튼 어디 있어?" 하시면 누르지 않고, 화면 낭독기의 초점을 그 버튼으로 옮겨 놓는다.
// 맞는지 듣고 두 번 탭하는 것은 사람이 한다. 그래서 돈이 나가는 버튼도 여기까지는 함께 갈 수 있다. AI 없이 기기 안에서 한다.
import { josa } from './text.js';
import { fresh } from './screen.js';
import { guess, MAYBE } from './names.js';

// ── 알아듣기 ─────────────────────────────
const LEAD = /^(?:(?:음|어|저기|자|그럼|그러면|이제|말로야|지금|방금|좀|혹시|근데|그런데)\s+)+/;
const GIVE = '(?: ?(?:줘|줘요|주세요|줄래|줄래요|주라|봐|봐요|줘 봐))?';
const HOW = '(?: ?(?:좀|한번|한 번|빨리|얼른|바로|대신))*';
const SAID = '(?:어|니|나|나요|노|어요|는지|지|지요|냐|는데|는 거야|을까|을까요)?(?: ?(?:모르겠어|모르겠네|모르겠어요|모르겠는데))?';
const NOUN = '버튼|보턴|버턴|단추|링크|아이콘|탭|스위치|체크 ?(?:박스|상자)|입력 ?(?:칸|란|창)|칸|메뉴';
const ON_IT = '(?:(?:여기|이 ?(?:화면|앱|창|페이지|사이트|프로그램)|지금 ?화면|화면)(?:에서|에|서)? ?)?';
const READER = '(?:톡백|보이스 ?오버|화면 ?낭독기|낭독기|엔브이디에이|NVDA|센스 ?리더|초점|포커스|커서)';
const AT = '(?:어디|어느 ?쪽|어느 ?쯤)(?: ?쯤)?(?:에|에서)?';
const TO = '(?:이동해|이동|가|옮겨|데려다|데려가|보내|갖다 ?대|대|맞춰)';
const re = (s) => new RegExp(`^(?:${s})$`, 'i');
const FIND = [
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})(?:의)?(?: ?(?:위치|자리))?(?:이|가|은|는|을|를)?${HOW} ?(?:${AT} ?(?:있|야|예요|에요|지|인지|냐|나와 ?있|붙어 ?있)|어딨|(?:위치|자리)(?:를|을)? ?알려)${SAID}(?: ?(?:알려|말해|찾아)${GIVE})?${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})(?:을|를|이|가)?${HOW} ?(?:찾아|찾기|짚어|못 ?찾겠(?:어|네|는데|다)|안 ?(?:보여|보이네|보인다|찾아져))(?:서 ?${TO})?(?:요)?${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})(?: ?앞)?(?:으로|로|에|에다|에다가)(?: ?${READER}(?:을|를)?)?${HOW} ?${TO}(?: ?(?:놔|놓아|둬))?${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(버튼|보턴|단추)(?:은|이|도)? ?(?:있(?:어|나|니|어요|나요)|없(?:어|나|니|어요|나요|네|는데)|있는지 ?(?:봐|알려|확인해))${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})?(?:으로|로|에|에다|에다가) ?${READER}(?:을|를)?${HOW} ?${TO}(?: ?(?:놔|놓아|둬))?${GIVE}`),
  re(`${READER}(?:을|를)? ?${ON_IT}(.{1,24}?) ?(${NOUN})?(?:으로|로|에|에다|에다가)${HOW} ?${TO}(?: ?(?:놔|놓아|둬))?${GIVE}`),
  re(`${ON_IT}(.{1,24}?) ?(버튼|보턴|단추)(?:을|를)?${HOW} ?알려${GIVE}`),
];
/** 이름을 한마디로: 사는 버튼은 구매, 돈 내는 버튼은 결제, 광고 닫는 버튼은 닫기 */
const ALIAS = [[/^(?:물건 ?)?사(?:는|기)$/, '구매'], [/^돈 ?내(?:는|기)$/, '결제'], [/^결재/, '결제'], [/^(?:(?:이|그|저)?(?:거|것)?(?:을|를)? ?)?(?:광고|팝업|안내|알림|창|화면|배너)?(?:를|을)? ?(?:창)?(?:을|를)? ?(?:닫(?:는|기)|끄(?:는|기)|없애(?:는|기))$/, '닫기'], [/^뒤로 ?(?:가는|가기|돌아가는)$/, '뒤로'], [/^(?:글|댓글)? ?쓰(?:는|기)$/, '쓰기'], [/^점 ?(?:세|셋|3) ?개$|^점점점$/, '더보기'], [/^(?:줄|작대기) ?(?:세|셋|3) ?개$/, '메뉴'], [/^(?:번호|전화번호) ?(?:넣|쓰|적)는$/, '번호'], [/^(.{2,8}?)(?:을|를)? ?하는$/, '$1']];
const alias = (n) => { for (const [r, to] of ALIAS) if (r.test(n)) return n.replace(r, to); return n; };
/** 버튼이라고 하지 않으셨을 때. 화면에 그런 이름이 있을 때만 받는다 */
const SOFT = [re(`${ON_IT}(.{1,16}?)(?:은|는|을|를)? ?(?:어디서|어디에서|어디를|어딜|뭘|무엇을) ?(?:해|하지|하나|하나요|해요|하는 ?거야|하는 ?거지|하는 ?건가요|눌러|누르지|눌러야 ?(?:해|돼|되지|하지|하나요|되나요)|누르면 ?(?:돼|되지|되나요)|누르는 ?거야)(?:요)?`), re(`${ON_IT}(.{1,16}?)(?: ?(?:데|곳|거|것|게))?(?:이|가|은|는)?${HOW} ?(?:${AT} ?(?:있|야|예요|에요|지)|어딨)${SAID}`), re(`(?:여기|이 ?(?:화면|앱|창|페이지|사이트)|지금 ?화면|화면)(?:에서|에|서) ?(.{1,16}?)(?:을|를|이|가)?${HOW} ?(?:찾아|찾기)${GIVE}`)];
const THIS = [
  re(`(?:이|지금|여기|방금|저|그) ?(?:이름 ?없는 ?)?(?:버튼|단추|그림|아이콘|이미지|링크)(?: ?이름)?(?:이|은|는|을|를)?${HOW} ?(?:뭐|무엇|무슨 ?(?:버튼|단추|그림|아이콘)|뭔 ?버튼)(?: ?(?:야|지|예요|에요|인지|인가|하는 ?(?:거야|버튼이야|건지)))?(?: ?(?:알려|말해|읽어))?${GIVE}`),
  re(`(?:그냥 ?)?(?:버튼|이미지|라벨 ?없음)(?:이|라고|이라고)(?:만|밖에)? ?(?:읽|나와|들려|해|하는데|읽는데|나오는데|들리는데)[가-힣 ]{0,14}`),
  re(`(?:이거|이게|이건) ?(?:무슨|뭔) ?(?:버튼|단추|아이콘)(?:이야|야|이지|이에요|예요)?`),
];
const NAMELESS = [re(`${ON_IT}(?:이름(?:이|표가)? ?(?:없는|안 ?붙은|모르는)|라벨 ?없는|이름을 ?(?:알 ?수 ?없는|모르는)) ?(?:버튼|단추|것|거|게|아이콘|그림)(?:들)?(?:이|은|는|을|를)?${HOW} ?(?:뭐가?|무엇이|몇 ?개나?|어떤 ?(?:게|것이))? ?(?:뭐야|있|돼|되|알려|읽어|말해|찾아|야|무슨 ?버튼)${SAID}${GIVE}`)];
/** "결제 버튼 어떻게 눌러": 그 버튼이 어디 있고 어떻게 누르는지 물으신 말씀이다 */
const MUST = '(?:야 ?(?:해|돼|되지|되나|하지|하나|할까))?', HOWTO = [
  re(`${ON_IT}(.{1,24}?) ?(${NOUN})(?:을|를|은|는)?${HOW} ?(?:어떻게${HOW} ?(?:하면 ?)?(?:눌러${MUST}|찾아${MUST}|누르(?:지|니|나|면 ?(?:돼|되지|되나)|는 ?(?:거야|거지|건가))|찾지)|(?:누르|찾)는 ?(?:법|방법)(?:이|은|을)?(?: ?(?:뭐야|뭐지|알려|가르쳐|말해)${GIVE})?)(?:요)?`),
  re(`${ON_IT}(.{1,16}?)(?:을|를|은|는)?${HOW} ?어떻게${HOW} ?(?:눌러${MUST}|누르(?:지|니|나|면 ?(?:돼|되지|되나)|는 ?(?:거야|거지|건가)))(?:요)?`),
], TOOL = /^(?:(?:톡백|보이스 ?오버|화면 ?낭독기|낭독기|키보드|손가락)(?:에서|으로|로|에)?|버튼|보턴|단추|링크|탭|메뉴|아이콘|스위치)$/;
/** 이름이 될 수 없는 말 */
const NOBODY = /^(?:여기|거기|저기|이거|이것|그거|그것|저거|나|내|너|네|지금|말로|우리|집|우리 ?집|누구|뭐|무엇|어떤|무슨|어느|이|그|저|이런|그런|아무|모든|다른|큰|작은|커서|초점|포커스|톡백|이름 ?없는|이름이 ?없는|누를|누를 ?수 ?있는|빈|비어 ?있는|안 ?(?:쓴|채운|적은)|빠진|빼먹은|빠뜨린|길게|짧게|꾹|(?:한|두|세|네) ?번만?|(?:첫|두|세|네|다섯) ?번째(?: ?[거것])?|(?:빨간|빨강|파란|파랑|노란|노랑|초록|주황|하얀|까만|검은|검정|회색|흰)(?:색)?|(?:(?:이|지금|현재|여기) ?)?(?:화면|앱|창|페이지)(?:에|에서|에 ?있는)?|(?:제일|가장|맨) ?(?:위|아래|밑|처음|마지막|끝)(?:에|에 ?있는)?(?: ?(?:큰|작은))?)$/, EDGE = /^(?:화면 ?)?(?:맨|제일|가장) ?(위|아래|밑)(?:쪽)?(?:에|에 ?있는)?(?: ?(큰|작은|긴|넓은))?$/, SIDEWORD = /^(?:처음|끝|위|아래|왼쪽|오른쪽|뒤|앞|이전|다음)$/; // "다음 버튼"은 이름이지만 "다음 어디야"는 아니다
/** 휴대폰 몸통이나 건물에 있는 진짜 버튼. 화면에 없으면 화면 이야기가 아니다 */
export const REAL = /^(?:전원|음량|볼륨|소리|홈|측면|옆|사이드|빅스비|뒤로 ?가기|엘리베이터|승강기|호출|비상|비상 ?호출|초인종|벨|신호등|하차|하차 ?벨)$/;
const GEAR = /세탁기|건조기|레인지|밥솥|에어컨|보일러|정수기|인덕션|오븐|프라이어|세척기|냉장고|청정기|가습기|제습기|선풍기|안마|리모컨|리모콘|도어|인터폰|월\s?패드|키오스크|무인|자판기|엘리베이터|승강기|기계|비데|조작/;

/**
 * @returns {{do:'aim', name:string, noun?:string, sure?:boolean}|{do:'this'}|{do:'nameless'}|null}
 * sure가 false면 버튼이라고 하지 않으셨다. 화면에 그런 이름이 없으면 다른 부탁으로 듣는다
 */
/** "맨 아래 버튼 뭐야" */
const WHICH = /^(?:(?:이|지금) ?)?(?:(?:화면|앱|창)(?:의|에서|에)? ?)?(?:(?:맨|제일|가장) ?(위|아래|밑|처음|앞|끝|마지막)|(첫 ?번째|첫째|처음|마지막))(?:에|의|쪽)? ?(?:있는 ?)?(?:버튼|단추)(?:은|는|이|가)? ?(?:뭐|무엇|무슨 ?버튼)(?:가)? ?(?:야|예요|이에요|지|있어|있나|있지|인지 ?(?:알려|말해|읽어) ?(?:줘|주세요|줄래))(?:요)?$/;
export function wants(text, pc = false) {
  const s = text.trim().replace(/[.!?~…]+$/, '').replace(/\s+/g, ' ').replace(LEAD, ''), t = pc ? s : s.replace(/(검색|주소|댓글|메모|채팅|메시지|아이디|비밀 ?번호|인증 ?번호) ?(?:창|란)(?=[이가은는을를으로에 ]|$)/, '$1 칸'); // 컴퓨터의 "메모 창"은 다른 창이다
  if (!t || t.length > 60) return null;
  const h = HOWTO.map((r) => t.match(r)).find(Boolean), hn = h && !TOOL.test(h[1].trim()) ? title(h[1], h[2]) : null; if (hn) return { do: 'aim', ...hn, sure: false, ...(hn.noun && !GEAR.test(hn.name) && !REAL.test(hn.name) ? { how: true } : {}) }; // 기계나 건물의 버튼일 수도 있어, 화면에 있을 때만 받는다
  if (/지 ?마|말고|방법|하는 ?법|어떻게|설명서/.test(t)) return null;
  if (!pc && NAMELESS.some((r) => r.test(t))) return { do: 'nameless' };
  if (!pc && THIS.some((r) => r.test(t))) return { do: 'this' };
  const wh = t.match(WHICH); if (wh) { const up = /^(?:위|처음|앞|첫)/.test(wh[1] ?? wh[2]); return { do: 'aim', name: `맨 ${up ? '위' : '아래'}`, noun: '버튼', edge: up ? 'top' : 'bottom' }; }
  for (const r of FIND) {
    const m = t.match(r); if (!m) continue; const n = title(m[1], m[2]); if (!n || SIDEWORD.test(n.name) && !n.noun) return null;
    return { do: 'aim', ...n, ...(GEAR.test(n.name) || /메뉴|링크/.test(n.noun) && r !== FIND[0] ? { sure: false } : {}) }; // 가전 이야기일 수도 있고, 스마트홈 앱의 버튼일 수도 있다. 화면에 있으면 화면의 것이다. "점심 메뉴 찾아 줘"도 그렇다
  }
  for (const r of SOFT) { const m = t.match(r), name = m && alias(clean(m[1])); if (name && !NOBODY.test(name) && !SIDEWORD.test(name)) return { do: 'aim', name, sure: false }; }
  return null;
}
/** 부르신 이름과 종류. 이름이 될 수 없는 말이면 null */
function title(s, kind) {
  const noun = (kind ?? '').replace(/단추|보턴|버턴/, '버튼').replace(/\s/g, ''), at = noun === '버튼' && s.trim().match(EDGE); if (at) return { name: `맨 ${at[1] === '위' ? '위' : '아래'}`, noun, edge: at[1] === '위' ? 'top' : 'bottom' };
  const name = alias(clean(s)); return !name || NOBODY.test(name) || name === '입력' && /[칸란창]/.test(noun) ? null : { name, ...(noun ? { noun } : {}) }; // "입력칸 찾아 줘"는 칸을 모두 묻는 말이다
}
/** "확인 버튼 눌러 줘"에서 누를 것. 이름이 될 수 없는 말이면 null */
export function called(s) { const m = s.trim().match(re(`(.{1,30}?)(?: ?(${NOUN}))?`)), n = m && title(m[1], m[2]); return n && (n.noun || !SIDEWORD.test(n.name) || /^(?:다음|이전|처음)$/.test(n.name)) ? n : null; }
const clean = (s) => s.trim().replace(/^(?:그|저|이|맨|제일)\s/, '').replace(/\s?(?:이?라고\s?)?(?:써|쓰여|적혀|되어|돼)\s?있는$|\s?이?라는$/, '').replace(/\s?누르는$/, '').replace(/^["'“‘]|["'”’]$/g, '').trim();

// ── 이름 견주기 ───────────────────────────
export const flat = (x) => (x ?? '').replace(/[\s.…:*()[\]·,!'"]/g, '').toLowerCase();
/** 앱마다 같은 일을 다른 이름으로 적는다 */
const SAME = [
  ['결제', '결제하기', '결제요청', '바로결제', '페이로결제', 'pay', 'checkout', '주문하기', '구매하기', '구독하기', '무료로시작하기', '무료체험시작하기', '멤버십시작하기', '이용권구매'], ['주문', '주문하기', '바로주문', '구매하기', '바로구매', 'order'], ['구매', '구매하기', '바로구매', '주문하기', 'buy'],
  ['장바구니', '카트', 'cart', 'basket', '쇼핑백', '바구니'], ['담기', '장바구니담기', '장바구니에담기', '카트에담기', '카트담기', 'addtocart'],
  ['검색', '찾기', '돋보기', 'search', 'find', '검색어입력'], ['닫기', '닫음', '창닫기', '팝업닫기', '광고닫기', '엑스', 'close', 'x', '×', '✕', '✖', '╳', 'dismiss', 'closead', '건너뛰기', 'skip', '광고건너뛰기'],
  ['뒤로', '뒤로가기', '이전', '이전화면', '이전페이지', '이전으로', '위로이동', 'back', 'navigateup'], ['메뉴', '전체메뉴', '메뉴열기', '카테고리', 'menu', '햄버거'], ['더보기', '옵션더보기', '기타', '추가옵션', 'more', 'moreoptions'],
  ['설정', '환경설정', 'settings', 'preferences', '톱니바퀴'], ['보내기', '전송', '발송', 'send', '메시지보내기'], ['확인', 'ok', '예', '네', '완료'], ['취소', 'cancel', '아니요', '아니오'], ['다음', '다음단계', '계속', '계속하기', 'next', 'continue'],
  ['로그인', 'login', 'signin', '로그인하기'], ['회원가입', '가입하기', 'signup', 'join'], ['저장', '저장하기', 'save'], ['공유', '공유하기', 'share'], ['삭제', '지우기', '휴지통', 'delete', 'remove'], ['찜하기', '찜', '좋아요', '하트', '위시리스트', '즐겨찾기', '관심', 'like', 'wish', 'favorite'],
  ['알림', '알림함', '소식', 'notifications', '종'], ['내정보', '마이페이지', '마이', '프로필', '내계정', 'my', 'mypage', 'profile', 'account'], ['홈', '처음', '처음으로', '메인', 'home'], ['카메라', '사진찍기', '촬영', 'camera'], ['사진', '갤러리', '앨범', '사진첨부', 'photo', 'gallery'],
  ['전화', '통화', '전화걸기', '통화하기', 'call'], ['채팅', '대화', '메시지', '톡', 'chat', 'message'], ['재생', '틀기', 'play'], ['멈춤', '일시정지', '일시중지', 'pause'], ['새로고침', 'refresh', 'reload'], ['쓰기', '글쓰기', '작성', '작성하기', '연필', 'write', 'compose'], ['인증', '인증하기', '본인인증', '인증요청'],
  ['추가', '더하기', '플러스', 'add', 'plus'], ['빼기', '마이너스', '수량감소', 'minus'], ['음성입력', '마이크', '말로입력', 'mic'],
];
/** 이름표가 없는 버튼에 짐작한 이름 */
export const may = (e) => (e.label ?? '').startsWith(MAYBE) ? e.label.slice(MAYBE.length) : e.label ? '' : guess(e.hint) ?? '';
const known = (e) => !!e.label && !e.label.startsWith(MAYBE);
/** 이름에 붙은 값과 개수를 뗀 것. "2개 상품 주문하기"는 주문하기다 */
const bare = (l) => flat((l ?? '').replace(/(?:총\s?)?[₩￦]?\d[\d,]*\s?(?:만\s?)?원(?:의|을|를)?|\(?\d+\s?(?:개|건|명|매|장|편|권)\)?(?:의)?(?:\s?상품)?|\b(?:btn|button)\b/gi, ' ').replace(/\s?(?:버튼|단추)$/, ''));
/** 하는 버튼이 아니라 딸린 메뉴: 결제수단 변경, 주문내역, 구매평 */
const SIDE = '(?:/?(?:수단|방법|방식|내역|목록|정보|비밀번호|카드|관리|안내|약관|이용|규정|취소|변경|설정|대행|상태|예정|환불|위치|혜택|할인|기록|어|평|후기|문의|조회|이력|현황|서비스|계좌|통장|날짜|시간|유지|일시|처|자명))';
const PICK = /^(?:라디오|체크|스위치|탭|선택지|선택 상자)$/, DOES = '(?:하기|완료|요청|진행|신청|할게요|합니다|확정|하러가기|시작하기|시작)?$';
/** 뜻이 반대인 버튼: "해지하지 않고 혜택 받기"는 해지 버튼이 아니다 */
const NOT = /(?:하지|지)\s?(?:않|마|말)|않(?:을|고|기|음)|안\s?(?:할|함|하|해|받|볼|보)|말고|나중에|계속\s?(?:이용|유지|쓰)|유지\s?하기/;
/**
 * 말씀하신 이름의 버튼이나 칸.
 * how: name 그대로, does 그 일을 하는 버튼(결제 → 밀어서 결제), same 뜻이 같은 다른 이름, part 이름의 일부, guess 이름표가 없어 짐작한 것, place 자리로 짐작한 것
 * twins: 이름까지 똑같은 것이 여럿일 때 모두. picks: 이름이 서로 다른 후보가 여럿이라 여쭤야 할 때
 */
export function seek(items, want, noun = '') {
  const w = flat(want), box = /칸|란|창/.test(noun); if (!w) return null; const pick = /^(?:탭|스위치|체크.*)$/.test(noun) ? new RegExp(noun.slice(0, 2)) : null;
  const l = items.filter((e) => (e.tap || e.role === '입력칸') && (box ? e.role === '입력칸' : !/버튼|아이콘|링크/.test(noun) || e.role !== '입력칸')), named = l.filter((e) => known(e) && (NOT.test(want) || !NOT.test(e.label)));
  const cost = (e) => (pick ? !pick.test(e.role ?? '') : PICK.test(e.role ?? '') ? 1 : 0) * 4 + (e.disabled ? 2 : 0) + (e.bar ? 1 : 0), by = (a, b) => cost(a) - cost(b) || a.label.length - b.label.length;
  const found = (f, how, apart = false) => {
    const hits = named.filter((e) => f(flat(e.label), flat(e.label.split(',')[0]), bare(e.label))).sort(by); if (!hits.length) return null;
    const best = hits.filter((e) => cost(e) === cost(hits[0])), names = [...new Set(best.map((e) => bare(e.label)))];
    if (apart && names.length > 1) return { e: best[0], how, picks: names.map((n) => best.find((e) => bare(e.label) === n)).sort((a, b) => items.indexOf(a) - items.indexOf(b)) };
    const twins = best.filter((e) => bare(e.label) === bare(best[0].label)); return { e: best[0], how, ...(twins.length > 1 ? { twins } : {}) };
  };
  const plain = found((x, y, z) => x === w || y === w || z === w, 'name'), verb = w.endsWith('하기') ? found((x, y, z) => z === w.slice(0, -2), 'name') : found((x, y, z) => z === `${w}하기` || y === `${w}하기`, 'name');
  // "결제"가 이미 고른 탭이나 라디오의 이름이고 따로 "결제하기"가 있으면 결제하기다
  const first = plain && verb ? (cost(plain.e) > cost(verb.e) ? verb : plain) : plain ?? verb; if (first && (cost(first.e) < 4 || pick)) return first;
  if (w.length > 1) { const re = new RegExp(`${esc(w.replace(/하기$/, ''))}${DOES}`), side = new RegExp(`${esc(w)}${SIDE}`), d = found((x, y, z) => (re.test(z) || re.test(y)) && !side.test(z), 'does', true); if (d && cost(d.e) < 4) return d; }
  const more = SAME.filter((g) => g.includes(w)).sort((a, b) => a.indexOf(w) - b.indexOf(w)).flat().filter((x) => x !== w);
  const same = (ok) => { for (const k of more) { const h = found((x, y, z) => x === k || y === k || z === k, 'same'); if (h && ok(h.e)) return h; } return null; };
  // 장바구니를 찾으시면 아래쪽 '카트' 탭도 그것이다. 고르는 라디오나 체크 상자는 뜻이 비슷해도 아니다
  const s = same((e) => cost(e) < 4) ?? first ?? same((e) => e.role === '탭'); if (s) return s;
  if (w.length > 1) { const side = new RegExp(`${esc(w)}${SIDE}`), p = found((x) => x.includes(w) && x.length <= w.length + 60 && !side.test(x), 'part', true); if (p) return p; }
  for (const k of more.filter((k) => k.length > 2)) { const h = found((x, y, z) => z.endsWith(k) || z.startsWith(k) && !new RegExp(`^${esc(k)}${SIDE}`).test(z), 'same'); if (h && cost(h.e) < 4) return h; }
  const g = l.find((e) => !known(e) && !e.password && ((n) => n && (n === w || more.includes(n) || w.length > 1 && n.includes(w)))(flat(may(e)))); if (g) return { e: g, how: 'guess' };
  // 광고 창의 닫기: 이름표도 단서도 없지만, 구석에 홀로 있는 작은 버튼
  if (w === '닫기') { const c = l.filter((e) => !known(e) && !may(e) && e.small && e.y < 66 && (e.x > 78 || e.x < 22)); if (c.length === 1) return { e: c[0], how: 'place' }; }
  // "배 담기 버튼": 앞의 말은 버튼 곁에 적힌 이름이다
  const words = want.trim().split(/\s+/); for (let i = words.length - 1; i > 0; i--) { const h = seek(items, words.slice(i).join(' '), noun), near = flat(words.slice(0, i).join('')), t = (h?.twins ?? (h ? [h.e] : [])).find((e) => flat(around(items, e, 5).join(' ')).includes(near)); if (t) return { e: t, how: 'name' }; }
  return null;
}
/** 더 맞는 것이 아래에 있을 수 있는 것: 버튼을 찾으시는데 고르는 항목이거나, 돈이 나가는 버튼을 찾으시는데 이름의 일부만 맞는 것 */
export const soso = (h, name, noun = '') => { const buy = BUY.test(name), r = h.e.role ?? ''; return buy && h.how === 'part' || PICK.test(r) && !/^(?:탭|스위치|체크)/.test(noun) && (buy || h.how !== 'name' && r !== '탭'); };
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** 그 버튼 바로 앞에 적힌 글들. 가까운 것부터 */
function around(items, e, n) { const i = items.indexOf(e), out = []; for (let k = i - 1; k >= 0 && out.length < n; k--) { const x = items[k]; if (x.tap && x.role !== '링크' && x.role !== '항목' && bare(x.label) === bare(e.label)) break; if (x.label && !x.password) out.push(x.label); } return out; }
/** 똑같은 이름의 버튼이 여럿일 때, 무엇의 버튼인지. 값만 적힌 글은 이름이 아니다 */
const whose = (items, e) => (around(items, e, 5).find((t) => !WON.test(t) && /[가-힣A-Za-z]{2}|[가-힣]/.test(t) && !/^(?:무료\s?배송|품절|할인|쿠폰|\d+%|별점|리뷰).*$/.test(t)) ?? '').split(',')[0].slice(0, 24);
/** 화면 어디쯤인지. 화면 낭독기 없이 보시는 분과, 손가락으로 짚어 찾으시는 분께 */
export function place(e) {
  if (e?.x == null || e.y == null) return '';
  const v = e.y < 13 ? '맨 위' : e.y < 38 ? '위쪽' : e.y <= 62 ? '가운데' : e.y <= 87 ? '아래쪽' : '맨 아래'; if (e.wide) return `화면 ${v}`;
  const h = e.x < 34 ? '왼쪽' : e.x > 66 ? '오른쪽' : '가운데'; return v === '가운데' ? (h === '가운데' ? '화면 한가운데' : `화면 ${h} 가운데`) : `화면 ${v} ${h}`;
}
const WON = /(?:[₩￦]\s?\d[\d,]*|\d{1,3}(?:,\d{3})+\s?원|\d+\s?만\s?(?:\d[\d,]*\s?)?원|\d{3,}\s?원)/;
const PAY = /결제\s?(?:예정\s?|할\s?|하실\s?)?금액|최종|내실|낼\s?(?:돈|금액)|지불|청구\s?금액|납부\s?(?:하실\s?)?금액|총\s?결제/, ALL = /^총$|총\s?(?:액|금액|주문|합계|\d)|합계|주문\s?금액|total/i;
const OFF = /할인|적립|쿠폰|포인트|마일리지|배송|배달\s?팁|배달비|절약|아[꼈낀]|최대|최소|부터|상품\s?(?:금액|합계|가격)|정가|할부|개월|환급|혜택|캐시|수수료|보증금|잔액|한도|(?:^|\s)월\s?[₩￦]?\d|매월|매달|이후|다음\s?달/;
/** 나중에 저절로 나가는 돈. 모르고 누르시지 않게 그 줄을 그대로 읽는다 */
const LATER = /(?:^|\s)(?:월|매월|매달|연|매년)\s?[₩￦]?\d[\d,]*\s?원|(?:자동|정기)\s?(?:으로\s?)?(?:결제|갱신|연장|청구)|이후\s?(?:에는\s?)?(?:월|매월|매달|연)|(?:무료|체험).{0,12}(?:끝나면|종료|이후|뒤)/, SPLIT = /할부|개월|무이자/;
/**
 * 돈이 나갈 수 있는 버튼 가까이에 적힌 금액. "모두 얼마"라고 잘라 말하지 않고 적힌 이름과 함께 그대로 옮긴다.
 * 이름 없는 금액이 여럿이면 어느 것인지 알 수 없으므로 말하지 않는다. 버튼 이름에 금액이 있으면 톡백이 읽는다
 * @returns {{text:string, later?:string}|null}
 */
export function price(items, e) {
  const i = items.indexOf(e), l = [], text = (k) => items[k]?.label ?? ''; let later = '';
  for (let k = Math.max(0, i - 24); k < Math.min(items.length, i + 7); k++) {
    const t = text(k); if (k === i) continue; if (!later && LATER.test(t) && t.length < 70 && !SPLIT.test(`${text(k - 1)} ${t} ${text(k + 1)}`)) later = t.trim(); if (items[k].tap && items[k].role !== '항목') continue;
    const m = t.match(WON); if (!m) continue; const own = t.replace(m[0], ' ').replace(/[:：\s]+/g, ' ').trim(), name = own || (WON.test(text(k - 1)) || items[k - 1]?.tap ? '' : text(k - 1)).trim(), all = `${name} ${t}`;
    if (OFF.test(all) || /^\s?-|^−/.test(t)) continue; l.push({ won: m[0].replace(/\s/g, ''), name: name.length <= 40 ? name.replace(/[:：]\s*$/, '') : '', at: PAY.test(all) ? 2 : ALL.test(all) ? 1 : 0, d: Math.abs(k - i) });
  }
  if (WON.test(e.label ?? '')) return later ? { text: '', later } : null;
  const top = Math.max(-1, ...l.map((x) => x.at)), best = l.filter((x) => x.at === top).sort((x, y) => x.d - y.d), one = top > 0 ? best[0] : new Set(best.map((x) => x.won)).size === 1 ? best[0] : null;
  // 이름 없이 값만 적혀 있으면, 상품을 사는 버튼에서만 읽는다. 결제 버튼에서 읽으면 낼 돈으로 들으신다
  const plain = one && !one.name && /구매|주문|예약|예매|담기/.test(e.label ?? ''), text0 = one?.name ? `${one.name} ${one.won}` : plain ? one.won : '';
  return text0 || later ? { text: text0, ...(later ? { later } : {}) } : null;
}
/** 그 버튼 가까이에 적힌 금액을 들려드릴 말로 */
export const money = (p) => (p ? [p.text ? `${josa(p.text, '이라고/라고')} 적혀 있어요.` : '', p.later ? `'${p.later}'${josa(p.later, '이라는/라는').slice(p.later.length)} 말도 있어요.` : ''].filter(Boolean).join(' ') : '');

// ── 하기 ─────────────────────────────
export const BUY = /결제|주문|구매|송금|이체|충전|예매|예약|납부|구독|이용권|무료로|pay|buy|order|checkout/i, KIND = { 입력칸: '칸', 링크: '링크', 탭: '탭', 스위치: '스위치', 체크: '체크 상자', 라디오: '버튼' };
/** 버튼을 부르는 말. "검색 버튼 버튼"이 되지 않게 */
function call(e) { const n = known(e) ? (e.label.length > 44 ? e.label.split(',')[0] : e.label).slice(0, 60).replace(/[.\s]+$/, '') : may(e), k = KIND[e.role] ?? '버튼'; return new RegExp(`${k}$|[칸창란]$`).test(n) ? n : `${n} ${k}`; }
const TH = [['첫', '하나', '일', '맨위', '처음'], ['두', '둘', '이'], ['세', '셋', '삼'], ['네', '넷', '사'], ['다섯', '오'], ['여섯', '육']];
/** 여럿 가운데 말씀하신 것의 차례. 모르겠으면 -1 */
export function choose(names, a) {
  const f = flat(a).replace(/(?:버튼|단추)?(?:으로|로|이요|요|이야|야)?(?:가|가줘|가주세요|해줘|주세요|할게|할래)?$/, ''), n = names.map(flat); if (!f) return -1;
  const same = n.findIndex((x) => x === f); if (same >= 0) return same;
  if (/마지막|맨아래|맨끝/.test(f)) return names.length - 1; const m = f.match(/^(\d+)(?:번|번째)?(?:것|거)?$/); if (m) return +m[1] >= 1 && +m[1] <= names.length ? +m[1] - 1 : -1;
  const th = TH.findIndex((l) => l.some((x) => new RegExp(`^${x}(?:번째|째|번)(?:것|거)?$`).test(f)) || f === l[0] && l[0].length > 1 || ['맨위', '처음', '하나', '둘', '셋', '넷'].some((x) => x === f && l.includes(x))); if (th >= 0 && th < names.length) return th;
  if (/^(?:아무거나|네|응|예|그래|첫번째|첫째)/.test(f)) return 0;
  const hit = n.map((x, i) => [x, i]).filter(([x]) => x.includes(f) || f.includes(x)); return hit.length === 1 ? hit[0][1] : -1;
}
/** 컴퓨터에서는 키보드의 자리가 거기로 간다. 무슨 키로 누르는지는 종류마다 다르다 */
const by = (e) => (e.disabled ? '' : e.role === '입력칸' ? '거기에 바로 쓰시면 돼요.' : `맞으면 ${/^(?:링크|메뉴|선택지|항목)$/.test(e.role) ? '엔터' : '스페이스'} 키를 누르세요.`);
/** 말할 것과 옮길 자리. reader: 화면 낭독기를 쓰시는지. used: 쓰는 법을 이미 들으셨는지. 다 들으셔야 움직이므로 짧게 말한다 */
function tell(s, { e, how, twins, picks }, { reader = false, pc = false, used = false, moved = 0, name = '' } = {}) {
  const many = twins && twins.map((x) => ({ x, of: whose(s.items, x) })).filter((x) => x.of), ask = picks ? picks.map((x) => ({ x, of: call(x).replace(/ 버튼$/, '') })) : many && many.length === twins.length && new Set(many.map((x) => x.of)).size === twins.length ? many : null;
  if (ask) {
    const l = ask.slice(0, 4).map((x) => x.of), rest = ask.length - l.length, to = (e) => tell(s, { e, how: 'name' }, { reader, pc, used, moved: 0, name });
    return { summary: `${moved ? '화면을 내려 봤어요. ' : ''}${picks ? `${josa(name, '이/가')} 들어간 버튼이` : `${call(e)}이`} ${ask.length}개 있어요. ${josa(l.join(', '), '이에요/예요')}.${rest ? ` 이 밖에 ${rest}개 더 있어요.` : ''} 어느 것으로 갈까요?`, pick: { names: ask.map((x) => x.of), to: (a) => { const k = choose(ask.map((x) => x.of), a); return k < 0 ? null : to(ask[k].x); } } };
  }
  const n = call(e), at = place(e), l = [];
  if (how === 'guess') l.push(`이름표가 없는 버튼인데, 아마 ${josa(may(e), '이에요/예요')}.`); else if (how === 'place') l.push(`이름표가 없는 작은 버튼이 ${at}에 있어요. 자리로 보아 ${josa(name, '일/일')} 수 있어요.`);
  else if (how === 'edge') l.push(`지금 화면 ${name}에는 ${known(e) ? n : '이름표 없는 버튼'}이 있어요.`); else if (how === 'same') l.push(`${josa(name, '이라는/라는')} 버튼은 없고, ${josa(n, '이/가')} 있어요.`); else l.push(`${moved ? '아래에서 ' : ''}${josa(n, '을/를')} 찾았어요.`);
  if (twins) l.push(`같은 버튼이 ${twins.length}개 있는데, 그 가운데 첫째예요.`);
  if (/켜짐|꺼짐|선택됨/.test(e.value ?? '') && ['스위치', '체크', '라디오', '탭'].includes(e.role)) l.push(`지금은 ${{ 켜짐: '켜져 있어요', 꺼짐: '꺼져 있어요' }[e.value] ?? '골라져 있어요'}.`);
  if (e.disabled) l.push('지금은 누를 수 없는 버튼이에요.');
  if (BUY.test(`${n} ${name}`) && !PICK.test(e.role ?? '')) { const m = money(price(s.items, e)); if (m) l.push(m); }
  // 쓰는 법을 아시면 여기까지만 말한다. 톡백이 그 버튼에 가서 이름을 스스로 읽는다
  if (pc) { if (!used || !reader) l.push('그 자리로 옮길게요.', ...[by(e)].filter(Boolean)); }
  else if (reader) { if (!used) l.push('톡백을 거기로 옮길게요.', ...(e.disabled ? [] : ['맞으면 두 번 탭하세요.'])); }
  else l.push(how === 'place' ? '테두리를 둘렀어요.' : `${at ? `${at}에 ` : ''}테두리를 둘렀어요.`);
  return { summary: l.join(' '), aim: spotOf(e) };
}
/** 말로가 누르지 않는 버튼을 넘겨 드릴 때. 거기까지 모시고, 누르는 것은 맡긴다 */
export function hand(s, e, { reader = false, pc = false } = {}) {
  const at = place(e);
  return { summary: [`${josa(call(e), '은/는')} 돈이 나갈 수 있어서 제가 누르지 않아요.`, money(price(s.items, e)), pc ? `그 자리로 옮길게요. ${by(e)}`.trim() : reader ? '톡백을 거기로 옮길게요. 맞으면 두 번 탭하세요.' : `${at ? `${at}에 ` : ''}테두리를 둘렀어요. 맞으면 직접 눌러 주세요.`].filter(Boolean).join(' '), aim: spotOf(e) };
}
/** 옮길 자리 하나. AI가 넘길 때도 쓴다 */
export const spotOf = (e) => ({ id: e.id, name: known(e) ? call(e) : may(e) ? `아마 ${may(e)}` : '이름표 없는 버튼', at: place(e) });
const DOWN = 10, HERE = '지금은 말로 화면이에요. 버튼을 찾을 앱을 먼저 여시고, 거기에서 저를 불러 물어봐 주세요.';
const shut = (s, pc) => (s.none ? (pc ? '지금 열려 있는 창이 없어요. 찾으실 버튼이 있는 프로그램을 먼저 여세요.' : HERE) : s.locked ? `${josa(s.title || '이 프로그램', '은/는')} 관리자 권한으로 켜져 있어서 말로가 볼 수 없어요.` : s.busy ? '그 프로그램이 아직 바빠서 화면을 읽지 못했어요. 잠시 뒤에 다시 말씀해 주세요.' : s.noshot && !s.items.some((e) => e.label) ? '이 앱은 화면을 읽지 못하게 막아 두었어요.' : '');
/** 말로를 열고 물으셨으면, 쓰시던 앱으로 돌아가서 본다 */
async function front(dev) { let s = await dev.look(); if (s.self && dev.leave && (await dev.leave())) s = await dev.look(); return s; }
/** @returns {{summary, details?, aim?:{id,name,at}}|null} null이면 화면 이야기가 아니다 */
/** 맨 아래(위)의 버튼. 늘 떠 있는 아래쪽 탭은 빼고, 넓은 것을 먼저 고른다 */
export function edge(items, at) {
  const l = items.filter((e) => e.tap && !e.bar && e.y !== undefined && /^(?:버튼|링크|아이콘|이미지 글자)$/.test(e.role)); if (!l.length) return null;
  const y = l.map((e) => e.y).sort((a, b) => a - b).at(at === 'top' ? 0 : -1), row = l.filter((e) => Math.abs(e.y - y) <= 3); return { e: row.find((e) => e.wide) ?? row.at(at === 'top' ? 0 : -1), how: 'edge' };
}
/** 보이는 곳에 없으면 아래로 내려 가며 찾는다. 찾은 화면, 없으면 null. 끝까지 본 화면은 last에 남긴다 */
export async function below(dev, first, found, stopped, last = {}) {
  let s = first; last.s = s; last.n = 0;
  while (s.more !== false && last.n < DOWN && !stopped?.()) { const next = await dev.scroll?.('down', null).catch(() => null); if (!next?.items || next.app !== first.app || !fresh(s, next).length) break; s = last.s = next; last.n++; if (found(s)) return s; }
  return null;
}
export async function run(dev, w, opt = {}) {
  const { pc = false } = opt, soft = w.sure === false; let s = soft ? await dev.look() : await front(dev);
  if (s.self) return soft || REAL.test(w.name) ? null : { summary: HERE };
  const no = shut(s, pc); if (no) return soft ? null : { summary: no };
  const first = s, hit = (x) => (w.edge ? edge(x.items, w.edge) : seek(x.items, w.name, w.noun)), sure = (x) => { const h = hit(x); return h && !soso(h, w.name, w.noun) ? h : null; }, said = (h, moved = 0) => tell(s, h, { ...opt, name: w.name, moved });
  const h = hit(s); if (h && (soft || s.more === false || sure(s))) return said(h);
  if (soft) return null; if (w.edge) return { summary: '이 화면에서 누를 버튼을 찾지 못했어요.' };
  // 하나씩 넘겨 찾으시는 수고를 대신한다
  const end = {}; let at = h ? 0 : -1; if (!REAL.test(w.name) && await below(dev, s, (x) => { if (at < 0 && hit(x)) at = end.n; return sure(x); }, opt.stopped, end)) { s = end.s; return said(sure(s), end.n); } s = end.s ?? s; const n = end.n ?? 0;
  // 끝까지 봐도 더 맞는 것이 없으면, 아까 본 덜 맞는 것으로 되돌아간다
  if (at >= 0) for (let i = 0; i <= n - at + 1; i++) { const x = hit(s); if (x) return said(x, at); const up = await dev.scroll?.('up', null).catch(() => null); if (!up?.items) break; s = up; }
  if (REAL.test(w.name)) return null;
  // 이름표 없는 버튼이 있거나 읽히는 버튼이 거의 없으면, 그림 속의 글자도 읽어 본다. 휴대폰 안에서만 읽는다
  const mute = (x) => x.items.filter((e) => e.tap && !known(e) && !e.password && e.role !== '입력칸').length;
  if (dev.see && !opt.stopped?.() && (mute(s) || s.items.filter((e) => e.tap && !e.bar).length < 4)) { const seen = await dev.see().catch(() => null), hit = seen?.items && !seen.self && seek(seen.items, w.name, w.noun); if (hit && hit.how !== 'part') return tell(seen, hit, { ...opt, name: w.name, moved: n }); }
  const like = near(first.items, w.name), blank = mute(s);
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
export async function go(dev, a, { pc = false, stay = false } = {}) {
  const r = await dev.aim(a.id, a.name, stay).catch(() => null); if (r?.ok) return null;
  return `${pc ? '그 자리로 옮기지 못했어요.' : '톡백을 옮기지 못했어요.'}${a.at ? ` ${josa(a.name || '그 버튼', '은/는')} ${a.at}에 있어요.${pc ? '' : ' 거기를 손가락으로 짚어 보세요.'}` : ''}`;
}
