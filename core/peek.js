// 어디서든 부르기: 말로를 휴대폰의 디지털 어시스턴트로 고르면, 다른 앱을 쓰시다가 측면 버튼으로 부르실 수 있다.
// 접근성 권한이 없어도 부르신 때의 화면을 한 장 받아 휴대폰 안에서 읽고, 누를 것이 어디쯤인지 알려 드린다. 대신 누르지는 못한다.
import { josa } from './text.js';
import * as screen from './screen.js';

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
const SHUT = re(`(?:(?:말로|이|판|창) ?)*(?:을|를)?${HOW} ?(?:닫아|닫기|닫을래|닫고 ?싶어)${GIVE}`);
const NOUN = `${BTN}|입력 ?(?:칸|란|창)|칸|링크|탭|메뉴|스위치|체크 ?(?:박스|상자)|아이콘`, FIELD = /^(.*?(?:검색|주소|아이디|비밀번호|댓글|메모|채팅|인증 ?번호)) ?(?:란|창)$/;
const AT = '(?:어디|어느 ?쪽|어느 ?쯤)(?: ?쯤)?(?:에|에서)?', ON_IT = '(?:(?:여기|이 ?화면|지금 ?화면|화면)(?:에|에서|서)? ?)?';
const FIND = [re(`${ON_IT}([^.?!]{1,24}?)(?: ?(${NOUN}))?(?: ?(?:위치|자리))?(?:이|가|은|는|을|를)?${HOW} ?${AT} ?(?:있|야|예요|에요|지|인지|냐|나와 ?있|붙어 ?있)${SAID}(?: ?(?:알려|말해|찾아)${GIVE})?`), re(`${ON_IT}([^.?!]{1,24}?) ?(${NOUN})(?:을|를|의)?${HOW} ?(?:찾아|(?:위치|자리)(?:를|을)? ?(?:알려|말해|찾아))${GIVE}`), re(`${ON_IT}([^.?!]{1,24}?) ?(${BTN})(?:을|를)?${HOW} ?알려${GIVE}`)];
const PRESS = re(`([^.?!]{1,24}?)(?: ?(?:${NOUN}))?(?:을|를)?(?: ?(?:좀|한번|한 번|빨리|대신|찾아서|찾아))* ?(?:눌러|클릭해|터치해)${GIVE}`), TAP = re(`${HOW} ?(?:눌러|클릭해|터치해)${GIVE}`);
const NOWHERE = new RegExp(`^(?:여기|거기|저기|이거|이것|그거|그것|나|내|너|네|지금|말로|우리|집|우리 ?집|누구|뭐|무엇|어떤|무슨|이|그|저|이런|그런|아무|모든|대신|${BTN}|누를 ?수 ?있는|(?:이|지금|현재|여기) ?(?:화면|앱|창|페이지)(?:에|에 ?있는)?)$`);
/** 말로 화면에서 물으셔도 다른 앱의 버튼 이야기인 이름. "엘리베이터 버튼 어디 있어"는 화면 이야기가 아니다 */
const KNOWN = /^(확인|취소|다음|이전|완료|저장|검색|조회|로그인|로그아웃|회원 ?가입|동의|허용|거부|닫기|보내기|전송|공유|삭제|수정|추가|등록|신청|제출|결제|구매|바로 ?구매|주문|장바구니|담기|예매|예약|발권|인증|재생|통화|메뉴|더 ?보기|좋아요|구독|댓글|글쓰기)(?: ?하기)?$/;
const REAL = /^(전원|음량|볼륨|소리|홈|측면|옆|사이드|빅스비|뒤로 ?가기|엘리베이터|승강기|호출|비상|초인종|벨|신호등)$/; // 화면에 없으면 진짜 버튼 이야기다
const TAKE = { read: 'read', menu: 'read', see: 'see', where: 'where', taps: 'taps' }, MOVE = { scroll: 'move', back: 'move', type: 'write', dictate: 'write' };

/**
 * over: 측면 버튼으로 불려 다른 앱 위에 떠 있는지. 아니면 켜는 말과, 버튼이라고 콕 집어 어디 있는지 묻는 말만 받는다.
 * bare: 접근성이 없는 기본판. 다른 앱의 화면을 읽어 달라는 말도 여기서 받아, 그 앱에서 부르시는 법을 알려 드린다
 */
export function wants(text, over = false, bare = false) {
  const t = text.trim().replace(/[.!?~…]+$/, '').replace(/\s+/g, ' ').replace(LEAD, ''); if (!t || t.length > 60) return null;
  const is = (l) => l.some((r) => r.test(t));
  if (is(OFF)) return { do: 'off', maybe: /구글|제미나이/.test(t) && !/어시|비서|부르기/.test(t) };
  if (is(WAY)) return { do: 'way' };
  if (is(ON)) return { do: 'on' };
  if (is(STATUS)) return { do: 'status' };
  if (/어떻게|방법|\s법|지 ?마|말고/.test(t)) return null;
  for (const r of FIND) { const m = t.match(r); if (!m || !over && !m[2]) continue; const box = m[1].trim().match(FIELD), name = (box?.[1] ?? m[1]).trim(); if (!NOWHERE.test(name)) return { do: 'find', name, noun: box ? '칸' : m[2]?.replace(/단추/, '버튼') ?? '', sure: !!m[2] || !!box }; }
  if (over) {
    if (TAP.test(t)) return { do: 'press', name: '' };
    const p = t.match(PRESS); if (p) return { do: 'press', name: NOWHERE.test(p[1].trim()) ? '' : p[1].trim() };
    if (is(READ)) return { do: 'read' }; if (SHUT.test(t)) return { do: 'shut' };
  }
  const w = over || bare ? screen.wants(text, over) : null; if (w && TAKE[w.do]) return { do: TAKE[w.do] }; if (!over) return null;
  const x = screen.wants(text, false); return x && MOVE[x.do] ? { do: MOVE[x.do], back: x.do === 'back', dir: x.dir } : null;
}

// ── 읽기 ─────────────────────────────
const flat = (x) => (x ?? '').replace(/[\s.…:*()[\]]/g, '').toLowerCase(), first = (e) => (e.label ?? '').split(', ')[0];
const TALK = /^(com\.kakao\.talk|com\.samsung\.android\.messaging|com\.google\.android\.apps\.messaging|com\.android\.mms)$/;
const UNNAMED = '이 화면은 이름표가 없는 곳이 있어서, 휴대폰 안에서 화면을 찍어 글자를 읽었어요. 몇 글자는 틀릴 수 있어요';
const KIND = { 버튼: '버튼', 링크: '링크', 입력칸: '입력칸', 탭: '탭', 스위치: '스위치', 체크: '체크박스', 라디오: '라디오 버튼' };
/** 손가락으로 짚어 찾으실 수 있게, 화면 어디쯤인지 */
export function spot(e) {
  if (e?.x == null || e.y == null) return '';
  const v = e.y < 14 ? '맨 위' : e.y < 38 ? '위쪽' : e.y <= 62 ? '가운데' : e.y <= 86 ? '아래쪽' : '맨 아래'; if (e.wide) return `화면 ${v}에 가로로 길게`;
  const h = e.x < 34 ? '왼쪽' : e.x > 66 ? '오른쪽' : '가운데'; return v !== '가운데' ? `화면 ${v} ${h}에` : h === '가운데' ? '화면 한가운데에' : `화면 가운데 ${h}에`;
}
/** 항목 하나를 들려드릴 말로. 켜져 있는지는 아는 것만 말한다 */
function tell(e) {
  const k = KIND[e.role] ?? '', on = e.checked == null ? '' : e.role === '스위치' ? (e.checked ? ', 켜짐' : ', 꺼짐') : e.checked ? ', 선택됨' : /체크|라디오/.test(e.role) ? ', 선택 안 됨' : '';
  return `${e.label}${k && !e.label.endsWith(k) ? ` ${k}` : ''}${e.role === '입력칸' && e.value ? `, ${e.value}` : ''}${on}${e.disabled ? ', 지금은 못 눌러요' : ''}`;
}
/** 이름 없는 칸도 있다고 알려 드리고, 비밀번호 칸은 이름만 남긴다 */
const tidy = (s) => ({ ...s, items: s.items.map((e) => (e.password ? { ...e, password: false, value: undefined, label: e.label || '비밀번호' } : e.role === '입력칸' && !e.label ? { ...e, label: '이름 없는' } : e)) });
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
/** 찾는 이름에 맞는 것들. 이름이 꼭 같은 것이 먼저고, 버튼이나 칸이라고 하셨으면 누를 수 있는 것에서 다 찾아본 뒤에 글을 본다 */
function hits(s, w) {
  const all = s.items.filter((e) => e.label), box = /칸|란|창/.test(w.noun ?? ''), taps = all.filter((e) => e.tap && e.role !== '이미지 글자' && (!box || e.role === '입력칸')), rest = all.filter((e) => !taps.includes(e)), n = flat(w.name), full = n + flat(w.noun);
  const same = (l) => { for (const t of [full, n]) { const x = l.filter((e) => flat(first(e)) === t || flat(e.label) === t); if (x.length) return x; } return []; }, some = (l) => (n.length < 2 ? [] : l.filter((e) => flat(e.label).includes(n)));
  for (const f of w.noun ? [() => same(taps), () => some(taps), () => same(rest), () => some(rest)] : [() => same(taps), () => same(rest), () => some(taps), () => some(rest)]) { const l = f(); if (l.length) return l; } return [];
}
/** 그 자리로 가서 누르시는 법 */
function reach(s, e, io) {
  if (io.hands) return e.tap ? ` ${first(e)} 눌러 줘라고 하시면 제가 눌러 드려요.` : '';
  if (e.role === '이미지 글자') return ' 이 화면은 이름표가 없어서, 톡백으로는 찾기 어려울 수 있어요.';
  if (e.x == null) { const n = s.items.filter((x) => x.label).indexOf(e) + 1; return io.reader ? ` 닫기를 누르신 뒤 화면 맨 위에서 오른쪽으로 쓸어 넘기시면 ${n}번째쯤에 나와요.` : ' 닫기를 누르신 뒤 찾아서 누르시면 돼요.'; }
  if (e.role === '글') return io.reader ? ' 닫기를 누르신 뒤 그 자리를 손가락으로 짚으면 톡백이 읽어요.' : '';
  return io.reader ? ' 닫기를 누르신 뒤 그 자리를 손가락으로 짚으면 톡백이 읽고, 두 번 탭하면 눌러져요.' : ' 닫기를 누르신 뒤 그 자리를 누르시면 돼요.';
}
const NTH = ['첫 번째는', '두 번째는', '세 번째는', '네 번째는'];
function place(s, l, w, io, priv) {
  const e = l.find((x) => !x.disabled) ?? l[0], n = called(e, w.name, priv), at = spot(e), names = l.map((x) => called(x, w.name, priv));
  if (l.length > 1 && names.some((x) => x !== n)) return `이름에 ${josa(w.name, '이/가')} 들어간 것이 ${l.length}개예요. ${l.slice(0, 4).map((x, i) => `${josa(names[i], '은/는')} ${spot(x) || '이 화면에'}`).join(', ')} 있어요.${reach(s, e, io)}`;
  if (l.length > 1 && l.every(spot)) return `${josa(n, '이/가')} ${l.length}개예요. ${l.slice(0, 4).map((x, i) => `${NTH[i]} ${spot(x)}`).join(', ')} 있어요.${reach(s, e, io)}`;
  return `${josa(n, '은/는')} ${at || '이 화면에'} 있어요.${e.disabled ? ' 그런데 지금은 누를 수 없게 되어 있어요. 먼저 채우거나 고르실 것이 있는지 화면을 들어 보세요.' : reach(s, e, io)}`;
}
const HELP = '누를 수 있는 것 알려 줘라고 하시면 이 화면의 버튼 이름을 읽어 드려요.';
/** 화면을 넘기신 뒤 다시 읽으시면, 아까 읽은 것은 빼고 새로 나온 글만 읽는다. 같은 글이 함께 움직였으면 넘기신 것이다 */
function rest(was, s) {
  if (!was || was.app !== s.app || Date.now() - was.at > 180000) return null; let up = 0;
  for (const e of s.items) { const o = e.label && e.y != null && was.items.find((x) => x.label === e.label && x.role === e.role && x.y != null); if (o && Math.abs(o.y - e.y) > 3) up++; }
  const now = up > 1 ? screen.fresh(was, s) : []; return now.length ? now : null;
}

async function look(w, io) {
  if (w.do === 'move') return { summary: w.back ? '제가 대신 뒤로 가지는 못해요. 닫기를 누르신 뒤 휴대폰의 뒤로 가기를 쓰세요.' : `제가 대신 화면을 넘기지는 못해요. ${io.reader ? `이 판 아래쪽을 두 손가락으로 ${{ up: '아래로', left: '오른쪽으로', right: '왼쪽으로' }[w.dir] ?? '위로'} 쓸면 화면이 넘어가요.` : '이 판 아래쪽을 손가락으로 쓸어 넘기세요.'} 그다음 화면 읽기 버튼을 누르시면 새로 나온 글을 읽어 드려요.` };
  if (w.do === 'write') return { summary: `제가 대신 적지는 못해요. 닫기를 누르신 뒤 그 칸을 ${io.reader ? '두 번 탭하시면' : '누르시면'} 키보드가 열려요. 키보드의 음성 입력으로 말씀하셔도 돼요.` };
  if (['find', 'press'].includes(w.do) && !w.name) return { summary: `어느 버튼인지 이름을 말씀해 주세요. ${HELP}` };
  const P = io.hands ? io.platform.phone : io.platform.peek, s = tidy(await (w.do === 'see' ? P.see() : P.look()));
  if (io.hands && s.self) return { summary: '지금은 말로 화면이에요. 찾으시는 앱을 여시고, 그 화면에서 접근성 버튼을 누른 뒤 다시 말씀해 주세요.' };
  if (s.off) return permit(io);
  const no = shut(s, io); if (no) return { summary: no };
  const say = { seen: UNNAMED, line: tell }, all = screen.describe(s, say), priv = all.private || TALK.test(s.app ?? '');
  if (w.do === 'where') return screen.where({ look: async () => s });
  if (w.do === 'taps') {
    const l = [...new Set(s.items.filter((e) => e.tap && e.label && e.role !== '이미지 글자').map(tell))];
    if (!l.length) return { summary: s.seen ? '이 화면은 이름표가 없어서 어느 것이 버튼인지 알 수 없어요. 화면 읽어 줘라고 하시면 보이는 글자를 읽어 드려요.' : '누를 수 있는 것을 찾지 못했어요. 화면 읽어 줘라고 하시면 글을 읽어 드려요.' };
    const g = screen.pack(l, 60); return { summary: `누를 수 있는 것은 ${l.length}개예요. ${g[0]}`, details: [...g.slice(1), '자리가 궁금하시면 이름을 넣어서, 확인 버튼 어디 있어처럼 말씀하세요.'], private: priv };
  }
  if (w.do === 'find' || w.do === 'press') {
    const l = hits(s, w), box = s.items.filter((e) => e.role === '입력칸'), act = w.do === 'press' ? '제가 대신 누르지는 못해요. ' : '', more = act && io.platform.phone ? ['다른 앱 대신 쓰기 켜 줘라고 하시면, 다음부터는 제가 대신 눌러 드릴 수 있어요.'] : [];
    if (l.length) return { summary: act + place(s, l, w, io, priv), details: more };
    if (w.sure === false || REAL.test(w.name)) return false;
    if (w.noun === '칸' && box.length === 1) return { summary: `${w.name} 칸이라고 적힌 것은 없고, 이 화면의 입력칸은 하나예요. ${place(s, box, w, io, priv)}` };
    return { summary: `이 화면에서 ${josa(`${w.name}${w.noun ? ` ${w.noun}` : ''}`, '을/를')} 찾지 못했어요. ${s.more ? '화면을 아래로 넘기시면 나올 수도 있어요. ' : ''}${HELP}` };
  }
  if (w.do === 'letters' && !TALK.test(s.app ?? '')) return { summary: `지금 화면은 ${josa(s.title, '이에요/예요')}. 카카오톡이나 문자에서 읽고 싶은 대화방을 여신 뒤, 말로를 다시 불러 주세요.` };
  const now = rest(io.memo.last, s), d = now ? screen.describe(s, { ...say, only: now }) : all; io.memo.last = { app: s.app, items: s.items, at: Date.now() };
  return { ...d, summary: `${now ? '넘기신 뒤 새로 나온 글이에요. ' : ''}${d.summary}`, private: priv, details: [...(w.part ? ['말씀하신 것만 골라서 들으시려면 AI를 연결해야 해요. AI 연결해 줘라고 하세요.'] : []), ...(d.details ?? []), ...(s.more ? ['아래에 더 있어요. 화면을 아래로 넘기신 뒤 화면 읽기 버튼을 누르시면 새로 나온 글을 읽어 드려요.'] : [])] };
}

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
  const s = await io.platform.peek.ready(), act = w.do === 'press' ? '제가 대신 누르지는 못해요. ' : w.do === 'where' ? '지금은 말로 화면이에요. ' : '', btn = `${w.name || '확인'}${/버튼$/.test(w.name ?? '') ? '' : ` ${w.noun || '버튼'}`} 어디 있어`;
  const [say, get] = { find: [btn, '어디 있는지 알려 드려요'], press: [btn, '어디 있는지 알려 드려요'], taps: ['누를 수 있는 것 알려 줘', '이름을 읽어 드려요'], photo: ['사진 설명해 줘', '설명해 드려요'] }[w.do] ?? ['화면 읽어 줘', '읽어 드려요'], full = w.do === 'letters' ? ' 온 메시지를 바로 읽고 답장하는 것은 말로 전체판에서 돼요.' : '';
  if (!s.can) return { summary: `${act}말로 기본판으로는 이 휴대폰에서 다른 앱의 화면을 읽지 못해요.${full || ' 말로 전체판에서는 할 수 있어요.'}` };
  if (!isOn(s) || s.read < 1) { await turnOn(io, `${act}${w.do === 'letters' ? '카카오톡 대화방은 그 방을' : '다른 앱의 화면은 그 앱을'} 여신 뒤 말로를 부르시면 ${get}.${full} 그러려면`); return undefined; }
  return { summary: `${act}${w.do === 'letters' ? '카카오톡 대화방을' : '그 앱을'} 여신 뒤 ${call(s)} 제가 들어요. 그때 ${josa(say, '이라고/라고')} 하시면 ${get}.${full}` };
}

/**
 * @param io {platform, ai, reader, hands, memo, say, present, confirm, until, settled}. hands: 접근성이 켜져 있어 대신 누를 수도 있는 판
 * @returns 들려드릴 답, 이미 말씀드렸으면 undefined, 이 부탁이 아니면 false
 */
export async function run(w, io) {
  if (w.do === 'way') return way(io); if (w.do === 'status') return status(io);
  if (w.do === 'on') { await turnOn(io); return undefined; } if (w.do === 'off') return (await turnOff(w, io)) ? undefined : false;
  if (!io.hands && !io.platform.peek.up()) return w.do === 'find' && !KNOWN.test(w.name) ? false : away(w, io);
  if (w.do === 'shut') return void await io.platform.peek.hide();
  try { return await look(w, io); }
  catch (e) { if (e?.message === 'cancelled') throw e; io.platform.log?.(String(e)); return { summary: /막아/.test(e?.message) ? shut({ blocked: true }, io) : '화면을 받지 못했어요. 화면 읽기 버튼을 한 번 더 눌러 주세요. 그래도 안 되면 닫았다가 말로를 다시 불러 주세요.' }; }
}
