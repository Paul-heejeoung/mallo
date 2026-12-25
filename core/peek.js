// 어디서든 부르기: 말로를 휴대폰의 디지털 어시스턴트로 고르면, 다른 앱을 쓰시다가 측면 버튼으로 부르실 수 있다.
// 접근성 권한이 없어도 부르신 때의 화면을 한 장 받아 휴대폰 안에서 읽고, 누를 것이 어디쯤인지 알려 드린다. 대신 누르지는 못한다.
import { josa } from './text.js';
import * as screen from './screen.js';
import * as aim from './aim.js';
import { wait } from './speaker.js';
import { verdict } from './messages.js';

// ── 알아듣기 ─────────────────────────────
const GIVE = '(?: ?(?:줘|줘요|주세요|줄래|줄래요|주라|봐|봐요|줘 봐))?';
const SAID = '(?:어|니|나|나요|어요|는지|지|지요|냐|는데|는 거야|을까|을까요)?';
const HOW = '(?: ?(?:좀|한번|한 번|전부|다|쭉|빨리|얼른))*';
const LEAD = /^(?:(?:음|어|저기|자|그럼|그러면|이제|말로야|혹시|근데|그런데)\s+)+/;
const re = (s) => new RegExp(`^(?:${s})$`);
const BTN = /버튼|단추/.source;
const BUTTON = `(?:측면|옆|옆에 ?있는|사이드|전원|빅스비) ?(?:${BTN})(?:으로|에서|로|(?:을|를)? ?(?:길게 ?)?(?:누르면|눌러서|눌러))?`;
const ANY = '(?:어디서(?:든지?|나)|아무 ?(?:데|곳)서나|다른 ?(?:앱|화면)(?:에서도?|을? ?(?:쓰다가도?|쓰면서|쓸 ?때도?)))', ME = '말로(?:를|을|는|은)?';
const ASSIST = '(?:디지털 ?|기본 ?)*(?:어시스[턴던]트|비서 ?앱)(?: ?앱)?';
const HEAD = `(?:${ME} ?)?(?:${ANY}|${BUTTON})(?: ?${ME})?`;
const CALL = `${HEAD} ?(?:부르기|부르는 ?(?:것|거|기능)|부를 ?수 ?있게|부르게|불러지게|열리게|나오게)`;
const SET = '(?:바꿔|바꾸기|골라|고르기|설정해|지정해|등록해|해|쓰게 ?해)', TELL = `${HOW} ?(?:뭐야|뭐예요|있어|있어요|알려|가르쳐|말해)?${GIVE}`;
const ON = [re(`${CALL}(?:을|를)?${HOW} ?(?:켜|켜기|켤래|켜고 ?싶어|되게 ?해|해|설정해)${GIVE}`), re(`${HEAD} ?(?:부르고|열고) ?싶(?:어|어요|은데)`), re(`${ME} ?${ASSIST}(?:로|으로) ?${SET}${GIVE}`), re(`${ASSIST}(?:을|를)? ?말로로 ?${SET}${GIVE}`), re(`디지털 ?어시스[턴던]트(?: ?앱)?(?: ?설정)?(?:을|를)?${HOW} ?(?:켜|켜기|열어|설정해)${GIVE}`)];
const OFF = [re(`${CALL}(?:을|를)?${HOW} ?(?:꺼|끄기|끌래|끄고 ?싶어|해제해)${GIVE}`), re(`${ASSIST}(?:을|를)?${HOW} ?(?:구글|제미나이|원래)(?:로|으로|대로| ?것으로)? ?(?:바꿔|돌려|되돌려|해)(?: ?(?:놔|놓아))?${GIVE}`),
  re(`(?:헤이 ?|오케이 ?)?(?:구글|제미나이)(?:이|가|를|을)?(?: ?(?:이제|갑자기|왜|자꾸))*${HOW} ?(?:안 ?(?:돼|되네|되는데|불러져|나와|나오네)|(?:쓰게|되게|부르게) ?해|돌려 ?놔)(?:요)?${GIVE}`)];
const WAY = [
  re(`(?:${ME}|(?:${ME} ?)?(?:빨리|바로|금방|쉽게)|${HEAD})(?: ?(?:빨리|바로|금방|쉽게))?(?: ?${ME})? ?(?:부르는|여는|불러내는) ?(?:법|방법)(?:을|를|이|은|는)?${TELL}`), re(`${HEAD} ?쓰는 ?(?:법|방법)(?:을|를|이|은|는)?${TELL}`),
  re(`(?:${ME}|${HEAD}) ?(?:어떻게 ?(?:불러|부르지|부르나요|부르면 ?(?:돼|되나요)|부르는 ?(?:거야|건가요))|부르려면(?: ?(?:어떻게 ?(?:해|하면 ?돼|하지|해야 ?돼)|뭘 ?눌러))?)(?:요)?`),
  re(`${CALL}(?:은|는|이|가)? ?(?:뭐야|뭐예요|뭔데|무슨 ?(?:기능|말)이야|어떻게 ?(?:해|켜|하는 ?거야|써)|(?:켜는|하는|쓰는) ?(?:법|방법)${TELL})(?:요)?`), re(`${ME} ?(?:빨리|바로|금방|쉽게) ?(?:부르기|열기|부르고 ?싶어|열고 ?싶어)`),
];
const WHICH = `(?:이|은|을|를)?${HOW} ?(?:뭐야|뭐예요|뭐 ?있어|뭐가 ?있어|뭐지|있어|알려|말해|읽어|확인해)${GIVE}(?:요)?`;
const STATUS = [
  re(`(?:(?:지금|현재|말로(?:에|에서|가)?) ?)+(?:켜진|켜져 ?있는|켜 ?둔|켜 ?놓은) ?(?:것|거|게|건|기능|권한)(?:들)?${WHICH}`), re(`(?:켜진|켜져 ?있는|켜 ?둔|켜 ?놓은) ?(?:기능|권한)(?:들)?${WHICH}`),
  re(`(?:(?:지금|현재) ?)?말로(?:에|에서|가|는)? ?(?:지금 ?)?(?:뭐가|무엇이|뭐) ?켜져 ?있${SAID}(?: ?(?:알려|말해)${GIVE})?`), re(`(?:(?:지금|현재|말로(?:에|에서|가)?) ?)*(?:무슨|어떤|뭔) ?(?:기능|권한)(?:이|들이)? ?켜져 ?있${SAID}(?: ?(?:알려|말해)${GIVE})?`),
  re(`(?:말로 ?)?권한(?: ?(?:상태|목록))?(?:을|를|이|은)?${HOW} ?(?:알려|말해|읽어|확인해|뭐 ?있어|뭐가 ?켜져 ?있어)${GIVE}`),
];
// 다른 앱 위에 떠 있을 때만: "여기"와 "이거"는 그 앱의 화면이다
const HERE = '(?:(?:여기|이거|이것|저거|이 ?(?:글|화면|앱|부분|창|페이지|기사|메일|공지|문서|문자|메시지|대화)|지금 ?(?:화면|이거)|화면|글|글자|내용|메일|기사|공지|페이지|보이는 ?(?:것|거)|나온 ?(?:것|거))(?: ?(?:내용|전체|글|글자))?(?:을|를|에|에는|엔|에서|에 ?있는 ?(?:것|거|글|글자|내용)(?:을|를)?)?)';
const READ = [re(`${HERE}(?: ?다시)?${HOW} ?(?:읽어|들려|낭독해)${GIVE}`), re(`${HOW} ?읽어${GIVE}`), re(`${HERE}? ?(?:뭐라고|뭐가|뭐|뭔|무엇이|무슨 ?(?:글|말|내용)이?)${HOW} ?(?:써 ?있|쓰여 ?있|적혀 ?있|나와 ?있|나와|나왔|떴|떠 ?있|보여|돼 ?있|되어 ?있)${SAID}(?: ?(?:알려|말해|읽어)${GIVE})?`), re(`${HERE} ?(?:뭐가|뭐|무엇이) ?있${SAID}(?: ?(?:알려|말해|읽어)${GIVE})?`)];
const SHUT = re(`(?:말로(?:를)? ?(?:판|창|화면)?(?:을|를)? ?|판(?:을)? ?)?${HOW} ?(?:닫아|닫기|닫을래|닫고 ?싶어)${GIVE}|말로(?:를)?${HOW} ?(?:꺼|끄기|끌래|종료해|끝내|치워)${GIVE}`);
const ALL = re(`(?:${HERE} ?)?(?:전부|다|모두|싹|쭉|처음부터 ?끝까지|끝까지)(?: ?다)?${HOW} ?(?:읽어|들려|낭독해)${GIVE}`), HOME = re(`(?:휴대폰 ?)?홈(?: ?화면)?(?:으로|로)${HOW} ?(?:가|이동|이동해|나가|보내|돌아가)${GIVE}`);
const PART = re(`(?:(?:이 ?|지금 ?)?(?:화면|페이지|앱)(?:의|에서)? ?)?((?:맨 ?|제일 ?|가장 ?)?(?:위|아래|밑)|가운데|중간|상단|하단)(?:쪽|부분)?(?:에|의)?(?: ?있는)?(?: ?(?:것|거|글|글자|내용))?(?:을|를|만|은|는)?${HOW} ?(?:읽어${GIVE}|(?:뭐라고|뭐가|뭐|무엇이|무슨 ?(?:글|말)이) ?(?:써 ?있|쓰여 ?있|적혀 ?있|나와 ?있|있|보여)${SAID}(?: ?(?:알려|말해|읽어)${GIVE})?)`);
const PRESS = re(`(?:([^.?!]{1,30}?)(?:을|를)?)?(?: ?(?:좀|한번|한 번|빨리|대신|찾아서|찾아))* ?(?:눌러|클릭해|터치해)${GIVE}`);
const GO = /(?:이동|이동해|가|옮겨|데려다|데려가|보내|갖다 ?대|대|맞춰)(?: ?(?:놔|놓아|둬))?(?: ?(?:줘|줘요|주세요|줄래|줄래요|주라|봐|봐요|줘 봐))?$/;
/** 화면에서 말씀하신 쪽. 자리를 말하는 눈금(aim.place)과 같다 */
const area = (p) => (/맨|제일|가장/.test(p) ? (/위/.test(p) ? ['맨 위', 0, 12] : ['맨 아래', 88, 100]) : /위|상단/.test(p) ? ['위쪽', 0, 37] : /가운데|중간/.test(p) ? ['가운데', 38, 62] : ['아래쪽', 63, 100]);
const TAKE = { read: 'read', menu: 'read', see: 'see', where: 'where', taps: 'taps', boxes: 'boxes', spot: 'this' }, MOVE = { scroll: 'move', back: 'move', type: 'write', dictate: 'write' };

/** 지금 화면을 콕 집어 하신 말씀인지. "화면에 나온 인증번호 읽어 줘"는 문자를 읽어 달라는 말이 아니다 */
export const about = (t) => /^(?:(?:이|지금|보이는) ?)*(?:화면|페이지|창)(?:에|에서|의)?\s|^여기(?:에|서|에서)?\s/.test(t.trim());

/**
 * over: 측면 버튼으로 불려 다른 앱 위에 떠 있는지. 아니면 켜고 끄는 말만 받는다.
 * bare: 접근성이 없는 기본판. 다른 앱의 화면을 읽거나 버튼을 찾아 달라는 말도 여기서 받아, 그 앱에서 부르시는 법을 알려 드린다
 */
export function wants(text, over = false, bare = false) {
  const t = text.trim().replace(/[.!?~…]+$/, '').replace(/\s+/g, ' ').replace(LEAD, ''); if (!t || t.length > 60) return null;
  const is = (l) => l.some((r) => r.test(t));
  if (is(OFF)) return { do: 'off', maybe: /구글|제미나이/.test(t) && !/어시|비서|부르기/.test(t) };
  if (is(WAY)) return { do: 'way' };
  if (is(ON)) return { do: 'on' };
  if (is(STATUS)) return { do: 'status' };
  if (/^(?:상단 ?|휴대폰 ?)?(?:알림|상태) ?(?:창|바)/.test(t)) return null; // 알림창은 부르신 때의 화면에 들어 있지 않다
  // 버튼을 찾는 말은 전체판의 '버튼에 대 놓기'와 똑같이 알아듣는다(aim.js). 접근성이 켜져 있으면 그쪽이 톡백까지 옮겨 드린다
  const a = over || bare ? aim.wants(t) : null; if (a && a.do !== 'aim') return a;
  if (a && (over || a.sure !== false)) return { do: 'find', name: a.name, noun: a.noun ?? '', sure: a.sure !== false || !!a.how, ...(a.edge ? { edge: a.edge } : {}), ...(GO.test(t) ? { go: true } : {}) };
  if (/어떻게|방법|\s법|지 ?마|말고/.test(t)) return null;
  if (over) {
    const p = t.match(PRESS); if (p) return /주고\s/.test(p[1] ?? '') ? null : { do: 'press', name: '', noun: '', ...(p[1] ? aim.called(p[1]) : null) }; // "화면 읽어 주고 확인 눌러 줘"는 두 가지 일이다
    const q = t.match(PART); if (q) return { do: 'read', at: area(q[1]) }; if (HOME.test(t)) return { do: 'move', home: true };
    if (ALL.test(t)) return { do: 'read', all: true, ...(re(HERE + '.*').test(t) ? {} : { sure: false }) }; // 읽어 드리던 것이 남아 있으면 그것을 마저 읽으라는 말씀이다
    if (is(READ)) return { do: 'read', ...(/^메일/.test(t) ? { mail: true, sure: false } : {}) }; if (SHUT.test(t)) return { do: 'shut' };
  }
  if (!over && /^(?:지금 ?)?이 ?앱/.test(t)) return null; // 말로 화면에서 "이 앱은 뭐 하는 거야"는 말로 이야기다
  const w = over || bare ? screen.wants(text, over) ?? (bare ? ((x) => (/^(boxes|dismiss)$/.test(x?.do) ? x : null))(screen.wants(text, true)) : null) : null; if (w && TAKE[w.do]) return { do: TAKE[w.do], ...(w.empty ? { empty: true } : {}) };
  // 대신 누르지는 못하니, 누르실 것이 어디쯤인지 알려 드린다
  if (w?.do === 'dismiss' || over && w?.do === 'close' && !w.name) return { do: 'press', name: '닫기', noun: '버튼', popup: true }; if (!over) return null; if (w?.do === 'check') return { do: 'press', name: w.name, noun: '' };
  const x = screen.wants(text, false); return x && MOVE[x.do] ? { do: MOVE[x.do], back: x.do === 'back', dir: x.dir } : null;
}

// ── 읽기 ─────────────────────────────
const flat = aim.flat, first = (e) => (e.label ?? '').split(', ')[0];
const MAIL = /mail|outlook|android\.gm$/, BODY = /^(?:전원|음량|볼륨|소리|홈|측면|옆|사이드|빅스비)$/, HARD = '그건 휴대폰에 있는 버튼이라 제가 대신 누르지는 못해요.';
const TALK = /^(com\.kakao\.talk|com\.samsung\.android\.messaging|com\.google\.android\.apps\.messaging|com\.android\.mms)$/;
const UNNAMED = '이 화면은 이름표가 없는 곳이 있어서, 휴대폰 안에서 화면을 찍어 글자를 읽었어요. 몇 글자는 틀릴 수 있어요';
const KIND = { 버튼: '버튼', 링크: '링크', 입력칸: '입력칸', 탭: '탭', 스위치: '스위치', 체크: '체크박스', 라디오: '라디오 버튼' };
/** 항목 하나를 들려드릴 말로. 켜져 있는지는 아는 것만 말한다 */
function tell(e) {
  const k = KIND[e.role] ?? '', on = e.checked == null ? '' : e.role === '스위치' ? (e.checked ? ', 켜짐' : ', 꺼짐') : e.checked ? ', 선택됨' : /체크|라디오/.test(e.role) ? ', 선택 안 됨' : '';
  return `${e.label}${k && !e.label.endsWith(k) ? ` ${k}` : ''}${e.role === '입력칸' && e.value ? `, ${e.value}` : ''}${on}${e.disabled ? ', 지금은 못 눌러요' : ''}`;
}
/** 이름 없는 칸도 있다고 알려 드리고, 비밀번호 칸은 이름만 남긴다 */
const tidy = (s) => ({ ...s, items: s.items.map((e) => (e.tap && /[^.]\.$/.test(e.label ?? '') ? { ...e, label: e.label.slice(0, -1) } : e)).map((e) => (e.password ? { ...e, password: false, value: undefined, label: e.label || '비밀번호' } : e.role === '입력칸' && !e.label ? { ...e, label: '이름 없는' } : e)) });
/** 이름과 종류: "확인 버튼". 대화 목록처럼 이름에 남의 글이 섞이는 앱에서는 말씀하신 이름만 되돌려 말한다 */
function called(e, said, priv) {
  const own = first(e).slice(0, 40), n = priv && flat(own) !== flat(said) ? said : own || '이름 없는', k = KIND[e.role];
  return k ? (n.endsWith(k) ? n : `${n} ${k}`) : `${josa(n, '이라는/라는')} 글자`;
}
/** 읽을 수 없는 까닭과 다음에 하실 일. 읽을 것이 있으면 null */
function shut(s, io) {
  if (s.blocked || s.none || s.noshot && !s.items?.some((e) => e.label)) return `이 앱은 화면 읽기를 막아 두었어요. ${io.reader ? '닫기를 누르신 뒤 톡백으로 들어 주세요.' : '톡백으로는 들으실 수 있어요.'}`;
  return s.items?.some((e) => e.label) ? null : '화면에서 읽을 글을 찾지 못했어요. 화면이 다 열린 뒤에 화면 읽기 버튼을 다시 눌러 주세요.';
}
/** 그 자리로 가서 누르시는 법 */
function reach(s, e, io) {
  if (e.role === '이미지 글자') return ' 이 화면은 이름표가 없어서, 톡백으로는 찾기 어려울 수 있어요.';
  if (e.x == null) { const n = s.items.filter((x) => x.label).indexOf(e) + 1; return io.reader ? ` 닫기를 누르신 뒤 화면 맨 위에서 오른쪽으로 쓸어 넘기시면 ${n}번째쯤에 나와요.` : ' 닫기를 누르신 뒤 찾아서 누르시면 돼요.'; }
  if (!e.tap) return io.reader ? ' 닫기를 누르신 뒤 그 자리를 손가락으로 짚으면 톡백이 읽어요.' : '';
  if (e.drawn || !e.label || aim.may(e)) return io.reader ? ' 닫기를 누르신 뒤 그 자리를 손가락으로 짚으면 톡백이 버튼이라고만 읽을 수 있어요. 두 번 탭하면 눌러져요.' : ' 닫기를 누르신 뒤 그 자리를 누르시면 돼요.';
  return io.reader ? ' 닫기를 누르신 뒤 그 자리를 손가락으로 짚으면 톡백이 읽고, 두 번 탭하면 눌러져요.' : ' 닫기를 누르신 뒤 그 자리를 누르시면 돼요.';
}
const NTH = ['첫 번째는', '두 번째는', '세 번째는', '네 번째는'], at = (e) => aim.place(e) || '이 화면';
/** 찾은 것이 어디쯤인지. 같은 이름이 여럿이면 차례로, 돈이 나가는 버튼이면 금액도 말한다 */
function spots(s, l, how, w, io, priv) {
  const e = l.find((x) => !x.disabled) ?? l[0], names = l.map((x) => called(x, w.name, priv && how !== 'edge')), n = names[l.indexOf(e)], go = reach(s, e, io), won = l.length < 2 && how !== 'weak' && aim.BUY.test(`${n} ${w.name}`) ? aim.money(aim.price(s.items, e)) : '';
  if (l.length > 1 && names.some((x) => x !== n)) return `이름에 ${josa(w.name, '이/가')} 들어간 것이 ${l.length}개예요. ${l.slice(0, 4).map((x, i) => `${josa(names[i], '은/는')} ${at(x)}`).join(', ')}에 있어요.${go}`;
  if (l.length > 1 && l.every((x) => aim.place(x))) {
    const few = l.slice(0, 4), side = priv ? [] : few.map((x) => beside(s, x)), tells = side.every(Boolean) && new Set(side).size === few.length, one = new Set(few.map(at)).size === 1;
    return `${josa(n, '이/가')} ${l.length}개예요. ${tells ? (one ? `차례로 ${side.map((x) => `${x} 옆`).join(', ')}이고, ${at(e)}에 있어요.` : `${few.map((x, i) => `${side[i]} 옆은 ${at(x)}`).join(', ')}에 있어요.`) : one ? `모두 ${at(e)}에 있어요.` : `${few.map((x, i) => `${NTH[i]} ${at(x)}`).join(', ')}에 있어요.`}${go}`;
  }
  if (l.length > 1) return `${josa(n, '이/가')} ${l.length}개예요.${go}`; // 자리를 알려 주지 않는 앱이다
  const it = how === 'place' ? `이름표가 없는 작은 버튼이 ${at(e)}에 있어요. 자리로 보아 ${josa(w.name, '일/일')} 수 있어요.` : how === 'edge' ? `지금 화면 ${w.name}에는 ${e.label ? josa(n, '이/가') : '이름표 없는 버튼이'} 있어요.` : e.drawn && how !== 'same' ? `이름표가 없는 버튼인데, 그림에 ${josa(first(e), '이라고/라고')} 적혀 있어요. ${at(e)}에 있어요.` : how === 'guess' ? `이름표가 없는 버튼인데, 아마 ${josa(aim.may(e), '이에요/예요')}. ${at(e)}에 있어요.` : how === 'same' || how === 'weak' ? `${josa(w.name, '이라는/라는')} 버튼은 ${how === 'weak' ? '보이지 않고' : '없고'}, ${josa(n, '이/가')} ${at(e)}에 있어요.` : `${josa(n, '은/는')} ${at(e)}에 있어요.`;
  const set = e.checked == null ? '' : e.role === '스위치' ? ` 지금은 ${e.checked ? '켜져' : '꺼져'} 있어요.` : e.checked ? ' 지금은 골라져 있어요.' : /체크|라디오/.test(e.role) ? ' 지금은 골라져 있지 않아요.' : '';
  return `${it}${set}${won ? ` ${won}` : ''}${e.disabled ? ' 그런데 지금은 누를 수 없게 되어 있어요. 먼저 채우거나 고르실 것이 있는지 화면을 들어 보세요.' : go}`;
}
/** 이름표가 없는 버튼 */
const blank = (e) => e.tap && !e.label && !e.password && e.role !== '입력칸';
/** 바로 옆이나 위에 적힌 글. 이름이 같은 버튼들을 가려 준다 */
function beside(s, e) {
  const i = s.items.indexOf(e), won = (x) => /^[\d,.\s]+(원|개|%)?$/.test(x.label), l = s.items.filter((x) => x.label && !x.tap && x.y != null && x.label.length < 40), row = l.filter((x) => Math.abs(x.y - e.y) <= 3).sort((a, b) => won(a) - won(b) || Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];
  return first(row ?? l.filter((x) => s.items.indexOf(x) < i && e.y - x.y > 0 && e.y - x.y <= 14 && !won(x)).at(-1) ?? {});
}
/** 말씀하신 것 찾기. 고르는 눈은 '버튼에 대 놓기'와 같다. 초점을 옮겨 드릴 수 없으니 자리와 가는 법을 말로 알려 드린다 */
async function find(s, w, io, priv, see) {
  const n = flat(w.name), press = w.do === 'press', act = press ? '제가 대신 누르지는 못해요. ' : w.go && io.reader ? '톡백을 제가 옮겨 드리지는 못해요. ' : '', details = press && io.platform.phone ? ['다른 앱 대신 쓰기 켜 줘라고 하시면, 다음부터는 제가 대신 눌러 드릴 수 있어요.'] : [];
  const hit = w.edge ? aim.edge(s.items, w.edge) : aim.seek(s.items, w.name, w.noun) ?? (w.noun ? aim.seek(s.items, w.name) : null);
  const weak = hit && !w.edge && aim.soso(hit, w.name, w.noun); // 결제 버튼을 찾으시는데 보이는 것은 결제수단 변경뿐이다. 전체판은 내려가며 더 찾지만, 여기서는 넘겨 드릴 수 없다
  if (hit) return { summary: act + spots(s, [...(hit.picks ?? hit.twins ?? [hit.e])].sort((a, b) => s.items.indexOf(a) - s.items.indexOf(b)), weak ? 'weak' : hit.how, w, io, priv) + (weak && s.more ? ` ${josa(`${w.name} 버튼`, '은/는')} 화면을 아래로 넘기시면 나올 수도 있어요.` : ''), details, ...(w.edge ? { private: priv } : {}) }; // 맨 아래에 있는 것의 이름은 모르고 물으셨으니, 대화 앱이면 소리 내기 전에 여쭙는다
  if (w.edge) return { summary: `${act}이 화면에서 누를 버튼을 찾지 못했어요.` };
  // 누를 수 있다고 적혀 있지 않아도, 그 글이 어디쯤인지는 알려 드린다. 웹에서는 버튼이 그냥 글로 오기도 한다
  const text = s.items.filter((e) => e.label && !e.tap), same = text.filter((e) => [flat(e.label), flat(first(e))].some((x) => x === n || x === n + flat(w.noun))), l = same.length || n.length < 2 || aim.BUY.test(w.name) ? same : text.filter((e) => flat(e.label).includes(n)); // 결제 버튼을 찾으시는데 '총 결제금액'의 자리를 답하지 않는다
  if (l.length) return { summary: act + spots(s, l, '', w, io, priv), details };
  if (see) { const more = await see().catch(() => null); if (more) return find(more, w, io, priv); } // 이름표 없는 버튼은 그림에 글자가 적혀 있기도 하다
  if (press && BODY.test(w.name)) return { summary: HARD }; if (w.sure === false || aim.REAL.test(w.name)) return false; // 화면에 없는 이름이면 화면 이야기가 아니거나, 진짜 버튼 이야기다
  if (w.name === '뒤로') return { summary: press ? '제가 대신 뒤로 가지는 못해요. 닫기를 누르신 뒤 휴대폰의 뒤로 가기를 쓰세요.' : '이 화면에는 뒤로 버튼이 없어요. 닫기를 누르신 뒤 휴대폰의 뒤로 가기를 쓰세요.' };
  const box = w.noun && /칸|란|창/.test(w.noun) ? s.items.filter((e) => e.role === '입력칸') : [], near = priv ? [] : aim.near(s.items, w.name);
  if (box.length === 1) return { summary: `${w.name} 칸이라고 적힌 것은 없고, 이 화면의 입력칸은 하나예요. ${spots(s, box, '', w, io, priv)}` };
  return { summary: `${act}이 화면에서 ${josa(`${w.name}${w.noun ? ` ${w.noun}` : ''}`, '을/를')} 찾지 못했어요. ${near.length ? `비슷한 것은 ${josa(near.join(', '), '이에요/예요')}. ` : ''}${w.popup ? '휴대폰의 뒤로 가기를 쓰시면 닫힐 수 있어요.' : `${s.more ? '화면을 아래로 넘기시면 나올 수도 있어요. ' : ''}${HELP}`}`, details };
}
/** 톡백이 "버튼"이라고만 읽을 때: 부르시기 직전에 톡백이 있던 자리가 무엇인지. 화면을 다시 받으면 톡백이 말로의 판에 와 있으니 그것부터 본다 */
async function here(io) {
  const P = io.platform.peek, f = await P.focused().catch(() => null); if (f) return aim.what({ focused: async () => f });
  const s = await P.look(); if (s.off) return permit(io); const no = shut(s, io); if (no) return { summary: no };
  return { summary: io.reader ? `톡백이 어느 버튼에 있었는지 알 수 없어요. 그 버튼에 가신 다음 ${by(await P.ready())[1]} 저를 부르고 다시 물어봐 주세요. 그래도 안 되면 이름 없는 버튼 알려 줘라고 하세요.` : `어느 버튼인지 알 수 없어요. ${HELP}` };
}
const HELP = '누를 수 있는 것 알려 줘라고 하시면 이 화면의 버튼 이름을 읽어 드려요.';
/** 화면을 넘기신 뒤 다시 읽으시면, 아까 읽은 것은 빼고 새로 나온 글만 읽는다. 같은 글이 함께 움직였으면 넘기신 것이다 */
function rest(was, s) {
  if (!was || was.app !== s.app || Date.now() - was.at > 180000) return null; let up = 0;
  for (const e of s.items) { const o = e.label && e.y != null && was.items.find((x) => x.label === e.label && x.role === e.role && x.y != null); if (o && Math.abs(o.y - e.y) > 3) up++; }
  const now = up > 1 ? screen.fresh(was, s) : []; return now.length ? now : null;
}

async function look(w, io) {
  if (w.home) return { summary: '제가 대신 홈 화면으로 가지는 못해요. 평소처럼 홈으로 가시면 말로도 함께 닫혀요.' };
  if (w.do === 'move') return { summary: w.back ? '제가 대신 뒤로 가지는 못해요. 닫기를 누르신 뒤 휴대폰의 뒤로 가기를 쓰세요.' : `제가 대신 화면을 넘기지는 못해요. ${io.reader ? `이 판 아래쪽을 두 손가락으로 ${{ up: '아래로', left: '오른쪽으로', right: '왼쪽으로' }[w.dir] ?? '위로'} 쓸면 화면이 넘어가요.` : '이 판 아래쪽을 손가락으로 쓸어 넘기세요.'} 그다음 화면 읽기 버튼을 누르시면 새로 나온 글을 읽어 드려요.` };
  if (w.do === 'write') return { summary: `제가 대신 적지는 못해요. 닫기를 누르신 뒤 그 칸을 ${io.reader ? '두 번 탭하시면' : '누르시면'} 키보드가 열려요. 키보드의 음성 입력으로 말씀하셔도 돼요.` };
  if (w.do === 'press' && !w.name) return { summary: `제가 대신 누르지는 못해요. 버튼 이름을 말씀하시면 어디 있는지 알려 드려요. ${HELP}` };
  if (w.do === 'this') return here(io);
  const P = io.platform.peek, raw = await (w.do === 'see' ? P.see() : P.look()), s = tidy(raw);
  if (s.off) return permit(io);
  const no = shut(s, io); if (no) return { summary: w.tail ? `${no} ${w.tail}` : no };
  if (w.do === 'scam' && s.home) return { summary: `지금은 홈 화면이에요. 그 문자를 여신 뒤 말로를 다시 부르시고, 이 문자 사기야라고 물어보세요. ${w.tail}` };
  if (w.do === 'scam') { const l = s.items.filter((e) => e.label && e.role !== '입력칸'), pic = (e) => e.role === '이미지 글자'; return { summary: verdict([...l.filter((e) => !pic(e)).map((e) => e.label), l.filter(pic).map((e) => e.label).join(' ')], null, `${s.title || '지금'} 화면의 글`), details: s.more ? ['아래에 글이 더 있어요. 화면을 아래로 넘기신 뒤 다시 물어보시면 그 글도 볼게요.'] : [] }; } // "이 문자 사기야?" 내용은 소리 내지 않고 의심되는 점만 말한다. 그림의 글은 줄마다 끊겨 오니 이어서 본다
  const say = { seen: UNNAMED, line: tell }, all = screen.describe(s, say), priv = all.private || TALK.test(s.app ?? '');
  if (w.mail && !MAIL.test(s.app ?? '')) return false; // 메일 앱이 아니면, 받은 메일을 읽어 달라는 말씀이다
  if (w.all && w.sure === false && io.more() && io.memo.last?.app === s.app && !screen.fresh(io.memo.last, s).length) return false;
  if (w.do === 'where') return screen.where({ look: async () => s });
  if (w.do === 'nameless') { const all = raw.items.some(blank) && !raw.seen && !raw.looked ? await P.see().catch(() => raw) : raw; return aim.nameless({ look: async () => ({ ...all, items: all.items.map((e) => (e.drawn ? { ...e, label: '', pic: e.label } : e)) }) }, { still: true }); }
  if (w.do === 'boxes') return raw.items.some((e) => e.role === '입력칸') ? screen.boxes({ look: async () => raw }, w, { pc: false }) : { summary: '이 화면에서 글을 쓸 칸을 찾지 못했어요.' };
  if (w.do === 'taps') {
    const l = [...new Set(s.items.filter((e) => e.tap && e.label && e.role !== '이미지 글자').map(tell))];
    if (!l.length) return { summary: s.seen ? '이 화면은 이름표가 없어서 어느 것이 버튼인지 알 수 없어요. 화면 읽어 줘라고 하시면 보이는 글자를 읽어 드려요.' : '누를 수 있는 것을 찾지 못했어요. 화면 읽어 줘라고 하시면 글을 읽어 드려요.' };
    const g = screen.pack(l, 60); return { summary: `누를 수 있는 것은 ${l.length}개예요. ${g[0]}`, details: [...g.slice(1), '자리가 궁금하시면 이름을 넣어서, 확인 버튼 어디 있어처럼 말씀하세요.'], private: priv };
  }
  if (w.do === 'find' || w.do === 'press') return find(s, w, io, priv, s.seen || s.looked || !s.items.some(blank) ? null : async () => tidy(await P.see()));
  if (w.do === 'letters' && !TALK.test(s.app ?? '')) return { summary: `지금 화면은 ${josa(s.title, '이에요/예요')}. 카카오톡이나 문자에서 읽고 싶은 대화방을 여신 뒤, 말로를 다시 불러 주세요.` };
  if (w.at && s.items.some((e) => e.y != null)) {
    const [name, from, to] = w.at, l = s.items.filter((e) => e.y != null && e.y >= from && e.y <= to), d = screen.describe(s, { ...say, only: l });
    return l.some((e) => e.label) ? { ...d, summary: `화면 ${name}에 있는 글이에요. ${d.summary}`, private: priv, details: [...(d.details ?? []), ...(s.more && to > 62 ? [MORE] : [])] } : { summary: `화면 ${name}에는 읽을 글이 없어요. 화면 읽어 줘라고 하시면 전부 읽어 드려요.` };
  }
  const now = rest(io.memo.last, s), d = now ? screen.describe(s, { ...say, only: now }) : all; io.memo.last = { app: s.app, items: s.items, at: Date.now() };
  return { ...d, summary: `${now ? '넘기신 뒤 새로 나온 글이에요. ' : ''}${d.summary}`, private: priv, details: [...(w.part ? [`${w.part === 'art' ? '사진과 그림까지 설명' : '말씀하신 것만 골라서'} 들으시려면 AI를 연결해야 해요. AI 연결해 줘라고 하세요.`] : []), ...(d.details ?? []), ...(s.more ? [MORE] : [])], ...(w.all ? { all: true } : {}) };
}
const MORE = '아래에 더 있어요. 화면을 아래로 넘기신 뒤 화면 읽기 버튼을 누르시면 새로 나온 글을 읽어 드려요.';

// ── 켜기와 부르는 법 ─────────────────────────────
/** 켜져 있는지. 안드로이드 12보다 낮으면 골라 두는 것으로 끝이고, 부르면 말로 화면이 열린다 */
export const isOn = (s) => !!(s?.can ? s.on : s?.role);
const galaxy = (s) => s.maker === 'samsung';
/** 이 휴대폰에서 부르시는 동작. 갤럭시는 안드로이드 15부터 측면 버튼 길게 누르기로 어시스턴트를 부른다 */
const by = (s) => (galaxy(s) && s.sdk < 35 && s.can ? ['화면 아래 모서리에서 가운데로 쓸어 올리시면', '화면 아래 모서리에서 가운데로 쓸어 올려'] : s.can ? [`${galaxy(s) ? '측면' : '전원'} 버튼을 길게 누르시면`, `${galaxy(s) ? '측면' : '전원'} 버튼을 길게 눌러`] : ['홈 버튼을 길게 누르시면', '홈 버튼을 길게 눌러']);
export const call = (s) => by(s)[0];
/** 그 동작으로 안 될 때 */
function fix(s) {
  if (!s.can) return [];
  if (galaxy(s)) return s.sdk >= 35 ? ['길게 눌러도 말로가 안 나오면, 휴대폰 설정에서 유용한 기능, 측면 버튼, 길게 누르기로 들어가 디지털 어시스턴트를 고르세요.', '휴대폰을 끄실 때는 측면 버튼과 음량 내리기 버튼을 함께 길게 누르시면 돼요.'] : ['쓸어 올리기가 어려우시면, 말로 앱을 측면 버튼 두 번 누르기에 넣으실 수도 있어요. 말로 빨리 부르는 법이라고 하시면 알려 드려요.'];
  return ['전원 메뉴가 나오면, 휴대폰 설정에서 시스템, 동작, 전원 버튼을 길게 누름으로 들어가 디지털 어시스턴트를 고르세요.'];
}
const TWICE = ['갤럭시에서는 헤이 구글을 그대로 두고 말로를 빨리 여실 수도 있어요. 휴대폰 설정에서 유용한 기능, 측면 버튼, 두 번 누르기로 들어가 말로 앱을 고르세요. 말로가 열리기만 하고, 쓰시던 앱의 화면은 읽지 못해요.', '그러면 두 번 눌러 카메라를 여는 것은 안 돼요. 다섯 번 누르면 긴급 전화로 이어질 수 있으니 두 번만 누르세요.'];
const cant = (s) => (s.sdk >= 31 ? '이 휴대폰에서는 쓰시던 앱의 화면까지 읽지는 못해요.' : '쓰시던 앱의 화면을 읽는 것은 안드로이드 12부터 돼요.');

async function way(io) {
  const s = await io.platform.peek.ready(), hands = !!io.platform.phone && await io.platform.phone.ready().catch(() => false), two = galaxy(s) && s.sdk >= 31 ? TWICE : [];
  if (isOn(s)) return { summary: `다른 앱을 쓰시다가 ${call(s)} ${s.can ? '제가 들어요.' : `말로가 열려요. ${cant(s)}`}`, details: [...(s.can ? ['화면 읽어 줘, 확인 버튼 어디 있어처럼 말씀하시면 그 화면을 읽어 드려요.'] : []), ...(hands ? ['접근성 버튼을 누르셔도 돼요.'] : []), ...(galaxy(s) && s.sdk < 35 ? two : fix(s)), '되돌리시려면 어디서든 부르기 꺼 줘라고 하세요.'] };
  return { summary: `${hands ? '다른 앱을 쓰시다가 접근성 버튼을 누르시면 제가 들어요. 다른 버튼으로도 부르시려면' : '다른 앱을 쓰시다가 말로를 부르시려면'} 어디서든 부르기 켜 줘라고 하세요.`, details: [`켜시면 ${by(s)[1]} 부르실 수 있어요. ${s.can ? '쓰시던 앱 위에서 제가 듣고, 그 화면도 읽어 드려요.' : cant(s)}`, ...two] };
}
/** 열릴 화면에서 하실 일. door: 0 바로 고르는 화면, 1 기본 앱 목록, 2 설정의 첫 화면 */
function steps(s, name) {
  const top = galaxy(s) ? '맨 위의 항목을' : '맨 위에 있는 기본 디지털 어시스턴트 앱을';
  return `${s.door === 2 ? '휴대폰 설정이 열려요. 앱, 기본 앱, 디지털 어시스턴트 앱 차례로 들어간 뒤, ' : s.door === 1 ? '기본 앱 화면이 열려요. 디지털 어시스턴트 앱을 누른 뒤, ' : '디지털 어시스턴트 앱 화면이 열려요. '}${top} 누르고, 목록에서 ${name} 고르세요.`;
}
const AGAIN = '말로가 골라져 있는데, 부르는 기능은 꺼져 있어요. 디지털 어시스턴트 앱에서 없음을 골랐다가 말로를 다시 고르시면 켜져요.';
/** 고르는 화면을 열고, 다 고르실 때까지 기다린다. 고르지 않고 말로로 돌아오셨으면 더 기다리지 않는다 */
async function picked(io, ok) {
  let away = false, back = 0, s = null; await io.settled(); if (await io.platform.peek.openSettings() === -1) return null;
  await io.until(async () => { s = await io.platform.peek.ready(); if (ok(s)) return true; if (!s.front) { away = true; back = 0; } return away && s.front && ++back > 2; }); return s ?? io.platform.peek.ready();
}
/** why: 켜시면 무엇이 되는지. 부탁하신 일에서 이어질 때 그 일로 말한다 */
export async function turnOn(io, why = '다른 앱을 쓰시다가 말로를 부르시려면,') {
  const P = io.platform.peek; let s = await P.ready();
  if (isOn(s)) { if (s.read < 1 && !(await allow(io, s))) return false; await io.present({ summary: `이미 켜져 있어요. 다른 앱을 쓰시다가 ${call(s)} ${s.can ? '제가 들어요' : '말로가 열려요'}.`, details: fix(s) }); return true; }
  const half = s.role && s.can;
  if (!(await io.confirm(`${half ? AGAIN : `${why} 말로를 디지털 어시스턴트로 골라야 해요. 그러면 헤이 구글과 제미나이가 안 될 수 있어요. 되돌리시려면 같은 화면에서 구글을 고르시면 돼요.${s.can ? '' : ` ${cant(s)}`}`} 설정을 열어 드릴까요?`))) { await io.say(`네, 그대로 둘게요.${galaxy(s) && s.sdk >= 31 && !half ? ' 헤이 구글을 그대로 두고 말로를 빨리 여는 방법도 있어요. 말로 빨리 부르는 법이라고 말씀하세요.' : ' 필요하실 때 어디서든 부르기 켜 줘라고 말씀하세요.'}`); return false; }
  await io.say(`${steps(s, half ? '없음을 고르신 뒤 말로를 다시' : '말로를')}${s.can ? ' 화면의 정보를 읽게 된다고 물으면 확인을 누르세요. 말로는 부르신 때의 화면만 이 휴대폰 안에서 읽어요.' : ''} 다 되면 제가 말씀드릴게요.`);
  s = await picked(io, isOn); if (!s) { await io.say('이 휴대폰에서는 설정 화면을 열지 못했어요. 휴대폰 설정에서 앱, 기본 앱, 디지털 어시스턴트 앱으로 들어가 말로를 골라 주세요.'); return false; }
  if (!isOn(s)) { await io.say(`${s.role && s.can ? AGAIN : '아직 켜지지 않았어요. 디지털 어시스턴트 앱에서 말로를 고르셔야 해요.'} 어디서든 부르기 켜 줘라고 하시면 다시 열어 드려요.`); return false; }
  await io.platform.store.set('on.peek', true); await home(io, s); if (s.read < 1 && !(await allow(io, s))) return false;
  await io.present({ summary: `잘 켜졌어요. 이제 다른 앱을 쓰시다가 ${call(s)} ${s.can ? '제가 들어요' : '말로가 열려요'}.`, details: [...(s.can ? ['그때 화면 읽어 줘, 확인 버튼 어디 있어처럼 말씀해 보세요.'] : []), ...fix(s)] }); return true;
}
/** 말로 화면에 보여 드릴 것이 있다. 다른 앱 위에서 부르셨으면 말로를 앞으로 부른다. 그대로 두면 그 앱의 버튼을 누르시게 된다 */
export async function front(platform) {
  const P = platform.peek, here = async () => !!(await P.ready().catch(() => null))?.front; if (await here()) return;
  await P.front(); for (let i = 0; i < 25; i++) { await wait(100); if (await here()) return void await wait(300); }
}
/** 말로가 어시스턴트면 "구글 어시스턴트에게 물어보세요"는 안 되는 길일 수 있다. 빅스비가 없는 휴대폰에는 다른 길을 말한다 */
export async function instead(platform, k, reader) {
  if (!/^(where|torch)$/.test(k)) return null; const s = await platform.peek.ready().catch(() => null); if (!s || !isOn(s)) return null; const bixby = galaxy(s);
  if (k === 'torch') return { say: `손전등은 제가 켜거나 끄지 못해요. ${bixby ? '빅스비에게 손전등 켜 줘라고 하시면 돼요.' : `알림창을 여시면 맨 위쪽 버튼 가운데 손전등이 있어요.${reader ? ' 알림창은 한 손가락을 오른쪽으로 쓸고, 떼지 않은 채 아래로 쓸면 열려요.' : ''}`}` };
  return { say: `저는 계신 곳을 알지 못해요. ${bixby ? '빅스비에게 여기가 어디야라고 물어보세요.' : '가까운 정류장 어디야라고 하시면, 근처를 들으실 수 있는 홈페이지를 열어 드려요.'} 길을 잃으셨으면, 1 1 9 불러 줘라고 말씀하세요.` };
}
/** 다 고르셨으면 말로 화면으로 모셔 온다 */
async function home(io, s) { if (!s.front) { await io.platform.peek.front(); await io.until(async () => (await io.platform.peek.ready()).front, 4); } }
/** 안드로이드 17부터는 어시스턴트가 화면을 읽는 허용을 따로 받는다 */
async function allow(io, s) {
  if (s.read === 0) { await io.say('하나가 더 있어요. 말로가 화면을 읽어도 되는지 휴대폰이 물어봐요. 허용을 눌러 주세요.'); await io.settled(); if (await io.platform.peek.allow() > 0) return true; }
  await io.say('말로를 부르실 수는 있는데, 화면 읽기는 아직 꺼져 있어요. 휴대폰 설정에서 앱, 기본 앱, 디지털 어시스턴트 앱으로 들어가 화면 및 앱 데이터 사용을 켜 주세요.'); return false;
}
/** 부르셨는데 휴대폰 설정에서 화면 읽기를 꺼 두셨다 */
async function permit(io) {
  const s = await io.platform.peek.ready(), name = s.sdk >= 37 ? '화면 및 앱 데이터 사용을' : galaxy(s) ? '화면 텍스트 분석과 화면 이미지 분석을' : '화면의 텍스트 사용과 스크린샷 사용을';
  if (!(await io.confirm('화면 읽기 허용이 꺼져 있어서 이 화면을 읽을 수 없어요. 켜는 설정을 열어 드릴까요?'))) { await io.say('네, 그대로 둘게요.'); return undefined; }
  await io.say(`디지털 어시스턴트 앱 화면이 열려요. ${name} 켜 주세요. 그다음 쓰시던 앱에서 말로를 다시 불러 주세요.`); await io.settled(); await io.platform.peek.openSettings(); return undefined;
}
async function turnOff(w, io) {
  const s = await io.platform.peek.ready(); if (!isOn(s) && !s.role) { if (w.maybe) return false; await io.say('어디서든 부르기는 꺼져 있어요.'); return true; }
  if (!(await io.confirm(`${w.maybe ? '말로를 디지털 어시스턴트로 골라 두셔서 그럴 수 있어요. ' : ''}디지털 어시스턴트 앱에서 구글을 고르시면 되돌아가요. 그러면 쓰시던 앱 위에서 말로를 부르실 수 없어요. 설정을 열어 드릴까요?`))) { await io.say('네, 그대로 둘게요.'); return true; }
  await io.platform.store.set('on.peek', null); await io.say(`${steps(s, '구글을')} 다 되면 제가 말씀드릴게요.`);
  const e = await picked(io, (x) => !isOn(x) && !x.role); if (!e || isOn(e) || e.role) { await io.say('아직 말로가 골라져 있어요. 어디서든 부르기 꺼 줘라고 하시면 다시 열어 드려요.'); return true; }
  await home(io, e); await io.say('바꾸셨어요. 말로는 이제 홈 화면에서 열어 주세요.'); return true;
}
/** 예전 판에서 말로를 골라 두셨으면 골라져 있기만 하고 부르는 기능은 꺼져 있다. 한 번만 알려 드린다 */
export async function half(platform, say) {
  const s = await platform.peek.ready().catch(() => null); if (!s?.can || !s.role || s.on || await platform.store.get('peek.told')) return;
  await platform.store.set('peek.told', true); await say('이제 말로를 부르시면 쓰시던 앱의 화면도 읽어 드려요. 어디서든 부르기 켜 줘라고 하시면 켜는 법을 알려 드려요.');
}
/** 지금 켜진 것. 도와주는 가족이 보는 설정의 목록과 같다 */
async function status(io) {
  const p = io.platform, l = [], add = async (name, f, turn) => l.push({ name, turn, on: !!(await Promise.resolve().then(f).catch(() => false)) });
  if (p.mic) await add('마이크', () => p.mic()); if (p.notice) await add('알림', () => p.notice.allowed());
  if (p.phone) await add('다른 앱 대신 쓰기', () => p.phone.ready(), '다른 앱 대신 쓰기 켜 줘'); if (p.messages) await add('카카오톡과 문자 읽기', () => p.messages.ready(), '카카오톡과 문자 읽기 켜 줘');
  await add('어디서든 부르기', async () => isOn(await p.peek.ready()), '어디서든 부르기 켜 줘'); await add('AI 연결', () => io.ai, 'AI 연결해 줘');
  const on = l.filter((x) => x.on).map((x) => x.name), off = l.filter((x) => !x.on), t = off.find((x) => x.turn)?.turn;
  return { summary: on.length ? `지금 켜진 것은 ${josa(on.join(', '), '이에요/예요')}.` : '지금 켜진 것이 없어요.', details: off.length ? [`꺼져 있는 것은 ${josa(off.map((x) => x.name).join(', '), '이에요/예요')}.${t ? ` ${josa(t, '이라고/라고')} 하시면 도와드려요.` : ''}`] : [] };
}
/** 말로 화면에서 다른 앱의 화면을 부탁하셨다. 그 앱에서 부르시는 법을, 안 켜져 있으면 켜는 법을 알려 드린다 */
async function away(w, io) {
  const s = await io.platform.peek.ready(), act = w.do === 'press' ? '제가 대신 누르지는 못해요. ' : w.do === 'where' ? '지금은 말로 화면이에요. ' : '', btn = `${w.name === '검색' && w.noun === '칸' ? '검색창' : `${w.name || '확인'}${/버튼$/.test(w.name ?? '') ? '' : ` ${w.noun || '버튼'}`}`} 어디 있어`;
  const [say, get] = w.edge ? [`${w.name} 버튼 뭐야`, '무슨 버튼인지 알려 드려요'] : { find: [btn, '어디 있는지 알려 드려요'], press: [btn, '어디 있는지 알려 드려요'], taps: ['누를 수 있는 것 알려 줘', '버튼 이름을 읽어 드려요'], this: ['이 버튼 뭐야', '무슨 버튼인지 알려 드려요'], nameless: ['이름 없는 버튼 알려 줘', '아는 대로 알려 드려요'], boxes: [w.empty ? '빈칸 어디 있어' : '입력칸 뭐 있어', '입력칸을 읽어 드려요'], photo: ['사진 설명해 줘', '설명해 드려요'], scam: ['이 문자 사기야', '의심되는 점을 말씀드려요'] }[w.do] ?? ['화면 읽어 줘', '그 화면을 읽어 드려요'], full = w.do === 'letters' ? '온 메시지를 바로 읽고 답장하는 것은 말로 전체판에서 돼요. ' : '';
  if (/^(photo|scam)$/.test(w.do) && (!isOn(s) || !s.can || s.read < 1)) return false; // 공유 버튼에서 말로를 고르시는 길이 설정을 바꾸는 것보다 쉽다
  const it = `그 ${/칸|란|창/.test(w.noun ?? '') ? '칸' : '버튼'}이 있는 앱`, at = { letters: '카카오톡이나 문자의 대화방', this: '그 버튼', find: it, press: it, nameless: it, photo: '그 사진이 있는 앱', scam: '그 문자' }[w.do] ?? '쓰시던 앱';
  if (!s.can) return { summary: `${act}말로 기본판으로는 이 휴대폰에서 다른 앱의 화면을 읽지 못해요. ${full.trim() || '말로 전체판에서는 할 수 있어요.'}` };
  if (!isOn(s) || s.read < 1) { await turnOn(io, `${act}${full}${at}에서 말로를 부르시면 ${get}. 그러려면`); return undefined; }
  return { summary: `${act}${full}${w.do === 'this' ? '톡백으로 그 버튼에 가신' : `${josa(at, '을/를')} 여신`} 뒤 ${call(s)} 제가 들어요. 그때 ${josa(say, '이라고/라고')} 하시면 ${get}.${w.tail ? ` ${w.tail}` : ''}` };
}

/**
 * @param io {platform, ai, reader, memo, more, say, present, confirm, until, settled}. more: 방금 읽어 드린 것이 아직 남아 있는지
 * @returns 들려드릴 답, 이미 말씀드렸으면 undefined, 이 부탁이 아니면 false
 */
export async function run(w, io) {
  if (w.do === 'way') return way(io); if (w.do === 'status') return status(io);
  if (w.do === 'on') { await turnOn(io); return undefined; } if (w.do === 'off') return (await turnOff(w, io)) ? undefined : false;
  if (!io.platform.peek.up()) return !aim.REAL.test(w.name) ? away(w, io) : w.do === 'press' && BODY.test(w.name) ? { summary: HARD } : false; // "전원 버튼 어디 있어"는 휴대폰 몸통의 버튼 이야기다
  if (w.do === 'shut') return void await io.platform.peek.hide();
  try { return await look(w, io); }
  catch (e) { if (e?.message === 'cancelled') throw e; io.platform.log?.(String(e)); return { summary: /막아/.test(e?.message) ? shut({ blocked: true }, io) : '화면을 받지 못했어요. 화면 읽기 버튼을 한 번 더 눌러 주세요. 그래도 안 되면 닫았다가 말로를 다시 불러 주세요.' }; }
}
