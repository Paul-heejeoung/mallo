// 지금 쓰시는 창(컴퓨터)이나 앱 화면(휴대폰)에 대한 짧은 부탁. AI 없이 기기 안에서 한다.
import { josa } from './text.js';
import { checkTap, checkType, checkKey, before } from './guard.js';
import { hand } from './aim.js';
import { MAYBE } from './names.js';

// ── 알아듣기 ─────────────────────────────
const LEAD = /^(?:(?:음|어|저기|자|그럼|그러면|이제|말로야|지금|방금|좀|혹시)\s+)+/;
const GIVE = '(?: ?(?:줘|줘요|주세요|줄래|줄래요|주라|봐|봐요|줘 봐))?';
const HOW = '(?: ?(?:좀|한번|다시|전부|다|쭉|빨리))*';
const THIS = '(?:(?:이|저|그|앞|맨 ?앞|현재|방금|새로|막|떠|보고|보이는|열려|열린|켜진|켜져|뜬|나온|있는|앞에|위에) ?)*';
const WIN = '(?:창|대화 ?상자|팝업(?: ?창)?|알림 ?창|메시지 ?(?:창|상자)|오류 ?(?:창|메시지)|에러 ?(?:창|메시지)?|경고 ?(?:창|문|메시지))';
const DOC = '(?:(?:이|현재|보고 있는|열린|열려 있는) ?(?:문서|페이지|사이트|홈페이지|파일|프로그램|앱|글)|문서|페이지|본문)';
const SAID = '(?:어|니|나|나요|어요|는데|는지|다|지|지요|냐|던데|는 거야)?';
const re = (s) => new RegExp(`^${s}$`);
const READ = [
  re(`(?:${THIS}${WIN}|${DOC})(?: ?(?:내용|글|글자))?(?:을|를|은|는|에|에는|이|가|도)?${HOW} ?(?:읽어|들려|낭독해)${GIVE}`),
  re(`(?:${THIS}${WIN}|${DOC})(?:에|에는|에서|이|가|은|는)? ?(?:뭐라고|뭐가|뭐|뭔|무엇이|무슨 ?(?:글|말|내용)이?)${HOW} ?(?:써 ?있|쓰여 ?있|적혀 ?있|나와 ?있|나와|나왔|떴|떠 ?있|있|해|하|그래)${SAID}(?: ?(?:알려|말해|읽어)${GIVE})?`),
  re(`(?:새로 ?|갑자기 ?|막 ?|화면에 ?)*(?:(?:뜬|나온) ?(?:게|거|것|건)(?:은|이)? ?(?:뭐야|뭐지|뭐예요|읽어${GIVE}|알려${GIVE})|(?:뭐가|뭔가|뭐|무슨 ?창이) ?(?:떴|떠 ?있|튀어 ?나왔)${SAID}(?: ?(?:읽어|알려)${GIVE})?)`),
];
/** 컴퓨터에서만: 휴대폰에서는 종이나 알림 이야기일 수 있는 말 */
const READ_PC = [
  re(`여기(?:에|에는|는)? ?(?:뭐라고|뭐가|뭐|무슨 ?(?:글|말)이?) ?(?:써 ?있|쓰여 ?있|적혀 ?있|나와 ?있|나와|나왔|떴|떠 ?있|있)${SAID}(?: ?(?:알려|말해|읽어)${GIVE})?`), re(`여기(?:를|에 ?있는 ?(?:거|것|글)(?:을|를)?)?${HOW} ?읽어${GIVE}`),
  re(`(?:뭐라고|무슨 ?말이|뭔가|뭐가|뭐) ?(?:떴|떠 ?있|나왔|나와|써 ?있|적혀 ?있|쓰여 ?있)${SAID}(?: ?(?:알려|말해|읽어)${GIVE})?`),
  re(`(?:에러|오류|경고|알림|메시지|팝업|창)(?: ?(?:창|메시지))?(?:가|이)?(?: ?(?:하나|또|자꾸|갑자기))* ?(?:떴|났|나왔|생겼|떠 ?있|튀어 ?나왔)${SAID}(?: ?(?:뭐야|뭐라는 ?거야|읽어${GIVE}|알려${GIVE}))?`),
  re(`(?:이|현재|지금|보고 ?있는|열려 ?있는|열린|방금 ?연) ?(?:메일|이메일|표|기사|공지|공지 ?사항|게시 ?글|게시 ?물|목록|엑셀|시트|한글 ?파일|워드 ?파일|피디에프|PDF|안내문|설명서)(?:을|를|에)?${HOW} ?(?:읽어|들려|낭독해)${GIVE}`),
];
const BACK = re(`(?:뒤로|(?:이전|앞) ?(?:화면|페이지|단계)(?:으로|로)?)${HOW} ?(?:돌아)?가${GIVE}`);
const END = re(`(?:(?:화면|페이지|문서|목록|글)(?:의|에서)? ?)?(?:맨|제일|가장) ?(위|처음|앞|아래|밑|끝|마지막)(?:쪽)?(?:으로|로)?${HOW} ?(?:올려|내려|가|이동해|넘겨)${GIVE}`);
const SPOT = [
  re(`(?:지금 ?)?(?:내 ?)?(?:커서|초점|포커스)(?:가|는|이|은)? ?(?:지금 ?)?(?:어디|뭐|무엇|무슨 ?(?:버튼|칸))(?:에|로)? ?(?:야|지|예요|에요|있|갔|가 ?있|와 ?있|인지)?${SAID}(?: ?(?:알려|말해|읽어)${GIVE})?`),
  re(`(?:이|지금|여기) ?(?:버튼|단추|칸|링크|자리|항목)(?: ?이름)?(?:이|은|는)? ?(?:뭐|무엇|무슨 ?(?:버튼|단추|칸))?(?:야|지|예요|에요|인지)?(?: ?(?:알려|말해|읽어)${GIVE})?`),
];
const TODAY = '오늘(?: ?하루)?(?:는|만|동안)? ?(?:안 ?보기|보지 ?않기|그만 ?보기|안 ?열기|안 ?볼래|안 ?보이게)(?:로|를|을)?';
const POPUP = [
  re(`(?:(?:이|저|그|지금|떠 ?있는|뜬|나온|광고|안내|방금) ?)*(?:팝업|광고|대화 ?상자|알림 ?창|안내 ?창|공지 ?창|메시지 ?창|오류 ?창|경고 ?창)(?: ?창)?(?:들)?(?:을|를)?${HOW} ?(?:닫아|꺼|없애|치워|지워)${GIVE}(?:[.,]? ?(${TODAY})(?: ?해)?${GIVE})?`),
  re(`(?:(?:이|저) ?(?:팝업|창|광고)(?:은|는)? ?)?(${TODAY}) ?(?:하고 ?)?(?:닫아|눌러|체크해|해)${GIVE}`),
];
/** 휴대폰의 "이 창 닫아 줘". 앱을 끄라는 말이 아니라 떠 있는 것을 닫으라는 말이다 */
const SHUTWIN = re(`(?:(?:이|저|그|지금|떠 ?있는|뜬) ?)*창(?:을|를)?${HOW} ?(?:닫아|없애|치워)${GIVE}`);
const BOX = '(?:입력 ?(?:칸|란|창)|검색 ?(?:칸|란|창)|주소 ?(?:칸|란|창)|채팅 ?(?:칸|란|창)|대화 ?(?:칸|란|창)|(?:글 ?)?쓰는 ?(?:칸|곳|데)|칸)';
const FOCUS = re(`(?:(?:초점|커서|포커스)(?:을|를)? ?)?(?:([^.?!]{1,16}?) ?)?(${BOX})(?:으로|로|에)(?: ?(?:초점|커서|포커스)(?:을|를)?)?${HOW} ?(?:이동해|이동|가|옮겨|데려다|데려가|보내|놔|놓아|둬)${GIVE}`);
const BOXES = re(`(?:여기(?:에|에서)? ?|이 ?(?:창|화면|페이지)(?:에|에서)? ?)?(?:내가 ?)?(?:입력 ?(?:칸|란)|(빈 ?칸|비어 ?있는 ?칸|안 ?(?:쓴|채운|적은) ?(?:칸|것|거)|빠진 ?(?:칸|것|거|데)|빼먹은 ?(?:칸|것|거|데)|빠뜨린 ?(?:칸|것|거|데)))(?:들)?(?:이|은|을|를|에)?${HOW} ?(?:뭐가?|어디에?|몇 ?개나?)? ?(?:야|지|뭐야|있|없|알려|읽어|말해|찾아)${SAID}(?: ?(?:알려|봐)${GIVE})?${GIVE}`);
const CHECK = re(`([^.?!]{1,24}?)(?:에|을|를|은|는)? ?체크(?: ?(?:박스|상자))?(?:를|을)?${HOW} ?(해제해|해제|빼|꺼|풀어|없애|지워|해|켜|넣어)${GIVE}`);
/** 설치할 때 딸려 오는 것처럼, 이름을 모르는 체크를 듣거나 빼 달라는 말 */
const CHECKS = re(`(?:여기(?:에|에서)? ?|이 ?(?:창|화면)(?:에|에서)? ?)?(?:체크 ?(?:박스|상자|표시)?(?:가|이|를|는)? ?(?:(?:된|한|되어 ?있는|돼 ?있는|표시된) ?(?:것|거|항목|게|곳|데)?|안 ?(?:된|한) ?(?:것|거|항목|게))|체크 ?(?:박스|상자|항목))(?:들)?(?:이|가|은|는|을|를)?${HOW} ?(?:뭐가?|어떤 ?(?:게|것이)|무엇이|몇 ?개나?)? ?(?:뭐야|있|돼|되|알려|읽어|말해|이야)${SAID}${GIVE}`);
const EXTRA = re(`(?:(?:혹시 ?)?(?:같이|함께|딸려|덤으로|몰래)?(?: ?(?:깔리|설치되|설치하|깔려 ?있|들어 ?있|묶인|묶여 ?있|체크되어 ?있|체크된))?(?:는|된)? ?)?(?:(?:다른|필요 ?없는|쓸데없는|불필요한|이상한|추가|광고|제휴|선택) ?)*(?:프로그램|것|거|게|항목|체크|상자|박스)?(?:들)?(?:이|가)? ?(?:체크되어 ?|깔리게 ?되어 ?|설치되게 ?되어 ?)?(?:있으면|있거든|있다면|보이면|나오면)(?: ?(?:전부|다|모두))? ?(?:체크(?: ?(?:박스|상자|표시))?(?:를|을)? ?)?(?:다 ?|전부 ?|모두 ?)?(?:해제해|빼|꺼|풀어|없애|지워)${GIVE}`);
const DESKTOP = [re(`(?:바탕 ?화면|데스크톱|데스크탑)(?:으로|로|을|를)?${HOW} ?(?:가|이동해|보여|나가|옮겨|열어)${GIVE}`), re(`(?:모든|열린|열려 ?있는|전체) ?(?:창|프로그램)(?:들)?(?:을|를)?${HOW} ?(?:내려|최소화해|숨겨|치워)${GIVE}`), re(`(?:창|프로그램)(?:들)?(?:을|를)? ?(?:다|모두|전부) ?(?:내려|최소화해|숨겨|치워)${GIVE}`)];
const COPYALL = re(`(?:(?:이|여기|지금) ?)?(?:글|문서|내용|본문|페이지)?(?:을|를)? ?(?:전체|전부|모두|다|통째로)(?:를|을)? ?(?:선택해서 ?)?복사(?:해|하기)${GIVE}`);
const SHUTS = re(`([^.?!]{1,20}?)(?:을|를|은|는)?(?: ?(창|프로그램|앱))?(?:을|를)?${HOW} ?(닫아|꺼|끝내|종료해)${GIVE}`);
const PRESS = re(`[^.?!]{1,24}?${HOW}(?: ?(?:찾아서|찾아))? ?(?:눌러|클릭해)${GIVE}`);
/** 뒷말을 하기 전에 붙이는 사정 이야기. "설치하다 멈췄어. 다음 단추 눌러 줘" */
const STORY = /(같은데|같아|인데|은데|니까|모르겠|안\s?(돼|되|보여|나와|들려|열려|눌러)|떴|났|나왔|멈췄|막혔|못\s?(찾|하|누르)|있|했|됐|눌렀|바꿨|열었|거든|는데)[가-힣\s]*[.?!~]*$/;
const LIST = [
  re(`(?:열려 ?있는|열린|켜져 ?있는|켜진|떠 ?있는|실행 ?(?:중인|되고 ?있는|된)) ?(?:창|프로그램|앱|것|거)(?:들)?(?:이|가|을|를|은|는)?${HOW} ?(?:뭐가?|무엇이|몇 ?개|어떤 ?(?:게|것이))? ?(?:뭐야|있|돼|되|알려|말해|이야|예요)${SAID}${GIVE}`),
  re(`(?:창|프로그램) ?(?:목록|리스트)(?:을|를)?${HOW}(?: ?(?:읽어|알려|말해|보여|들려))?${GIVE}`),
  re('(?:창|프로그램)(?:이|은)? ?(?:뭐가?|몇 ?개나?|무엇이) ?(?:열려|켜져|떠) ?있' + SAID),
];
const WHERE = re('(?:여기(?:가|는|이)? ?|이(?:건|게|거) ?)?(?:무슨|어떤|어느|뭔) ?(?:창|화면|프로그램|앱)(?:이|에)? ?(?:야|지|에요|예요|인지|니|냐|인가|인가요|고|있어|있지|있는지|떠 ?있어|열려 ?있어|떴어|켜져 ?있어)(?: ?(?:알려|말해)' + GIVE + ')?');
const TAPS = [
  re(`(?:여기(?:에|서|에서)? ?|이 ?(?:창|화면)(?:에|에서|에는)? ?)?(?:누를 ?수 ?있는 ?(?:것|거|버튼|게)|버튼|버튼 ?이름)(?:들)?(?:이|은|을|를|에는)?${HOW} ?(?:뭐가?|어떤 ?(?:게|것이)|몇 ?개나?|무엇이)? ?(?:뭐야|있|돼|되|알려|읽어|말해)${SAID}${GIVE}`),
  re(`(?:무슨|어떤) ?버튼(?:이|들이)? ?있${SAID}`), re(`버튼 ?(?:목록|이름)(?:을|를)?${HOW}(?: ?(?:읽어|알려|말해))?${GIVE}`),
];
const MENU = re(`(?:위쪽 ?|맨 ?위 ?)?(?:메뉴|도구 ?모음)(?: ?(?:이름|목록))?(?:을|를|에|에는|은|는|가)?${HOW} ?(?:뭐가?|무엇이|어떤 ?게)? ?(?:읽어|알려|말해|있|뭐야)${SAID}${GIVE}`);
const SEE = re(`(?:이 ?|저 ?)?(?:화면|창|그림|이미지|사진|문서|피디에프|PDF|스크린 ?샷)?(?:을|를|에|에서|으로|로|속에?|안에?)? ?(?:있는|적힌|나온)? ?(?:찍어서|캡[처쳐]해서|그림으로|이미지로|눈으로|오씨알로|OCR로)?${HOW} ?(?:글자|글씨|글)?(?:를|을|로)?${HOW} ?(?:인식해|인식|읽어)(?:서 ?(?:읽어|알려))?${GIVE}`);
const EYE = /찍어서|캡[처쳐]해서|그림으로|이미지로|눈으로|오씨알|OCR|인식|스크린 ?샷|글(자|씨)로 ?읽|(그림|이미지|사진|피디에프|PDF)(에|\s?속|\s?안|에\s?있는|에\s?적힌|에\s?나온|\s?글자|\s?글씨)/i;
const DIRS = { 아래: 'down', 밑: 'down', 위: 'up', 왼쪽: 'left', 오른쪽: 'right' };
const NTH = { 첫: 1, 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
/** 컴퓨터에서 자주 하는 일을 키로. 맥은 컨트롤 대신 커맨드다 */
const DO = [
  [/^(?:이 ?|현재 ?)?(?:문서|파일|이거|이것)?(?:를|을)? ?저장(?:해|하기|시켜)/, 'ctrl+s', '저장하기를'], [/^(?:이거|이것|이 ?(?:부분|글|문장|문단|줄|내용|주소|단어|번호)|선택한 ?(?:것|거|글|부분))?(?:를|을)? ?복사(?:해|하기)/, 'ctrl+c', '복사하기를'],
  [/^(?:여기(?:에|다|에다)? ?)?(?:복사한 ?(?:것|거|글)(?:을|를)? ?)?붙여 ?(?:넣어|넣기)/, 'ctrl+v', '붙여넣기를'], [/^(?:전체|전부|모두|다) ?선택(?:해|하기)/, 'ctrl+a', '모두 선택하기를'],
  [/^(?:(?:방금 ?)?(?:한|쓴|지운) ?(?:것|거)(?:을|를)? ?)?(?:실행 ?취소(?:해|하기)|되돌려|되돌리기)/, 'ctrl+z', '되돌리기를'], [/^(?:이거|이것|이 ?(?:문서|페이지))?(?:를|을)? ?(?:인쇄|프린트)(?:해|하기)/, 'ctrl+p', '인쇄하기를'],
  [/^(?:이 ?(?:페이지|홈페이지|화면) ?)?새로 ?고침(?:해|하기)/, 'ctrl+r', '새로 고침을'],
  [/^(?:새|새로운) ?(?:문서|파일|창|글)(?:을|를)?(?: ?(?:하나|좀))* ?(?:만들어|열어|띄워)/, 'ctrl+n', '새로 만들기를'], [/^(?:새|새로운) ?탭(?:을|를)?(?: ?(?:하나|좀))* ?(?:만들어|열어|띄워)/, 'ctrl+t', '새 탭 열기를'],
  [/^(?:이 ?|지금 ?|현재 ?)?탭(?:을|를|좀)? ?닫(?:아|기)/, 'ctrl+w', '탭 닫기를', true], [/^찾기(?: ?창)?(?:을|를)? ?(?:열어|띄워|해)/, 'ctrl+f', '찾기를'],
  [/^(?:이 ?|현재 ?|지금 ?)?(?:창|프로그램)(?:을|좀)? ?닫(?:아|기)/, 'close', '창 닫기를'],
].map(([r, keys, name, told]) => [new RegExp(`${r.source}${GIVE}$`), keys, name, told]);
const KEYS = { 엔터: 'enter', 앤터: 'enter', 이에스씨: 'esc', ESC: 'esc', esc: 'esc', 에스케이프: 'esc', 탭: 'tab', 스페이스: 'space', 스페이스바: 'space', '스페이스 바': 'space', 백스페이스: 'backspace', '페이지 다운': 'pagedown', '페이지 업': 'pageup' };
const KEY = new RegExp(`^(${Object.keys(KEYS).join('|')})(?: ?(?:키|글쇠))?(?:를|을)?${HOW} ?(?:눌러|쳐|입력해)${GIVE}$`);

/** @returns {{do:string}|null} pc: 컴퓨터에서만 되는 부탁까지 */
export function wants(text, pc = false) {
  const t = text.trim().replace(/[.!?~…]+$/, '').replace(/\s+/g, ' ').replace(LEAD, '');
  if (!t || t.length > 80 || /어떻게|방법|하는 ?법|말고|지 ?마|않(?! ?기)/.test(t)) return null;
  let m;
  if (pc && LIST.some((r) => r.test(t))) return { do: 'windows' };
  if (!pc && ((m = t.match(POPUP[0])) || SHUTWIN.test(t))) return { do: 'dismiss', today: !!m?.[1] };
  if (BACK.test(t)) return { do: 'back' };
  if ((m = t.match(END))) { const up = /위|처음|앞/.test(m[1]); return pc ? { do: 'key', keys: up ? 'ctrl+home' : 'ctrl+end', mac: up ? 'cmd+up' : 'cmd+down', name: '맨 끝으로 가기를', say: up ? '맨 위로 왔어요.' : '맨 아래로 왔어요.' } : { do: 'scroll', dir: up ? 'up' : 'down', all: true }; }
  if (pc) {
    for (const r of POPUP) if ((m = t.match(r))) return { do: 'dismiss', today: !!m[1] };
    if (SPOT.some((r) => r.test(t))) return { do: 'spot' };
    if ((m = t.match(BOXES))) return { do: 'boxes', empty: !!m[1] };
    if ((m = t.match(FOCUS)) && !/[.?!]/.test(m[1] ?? '')) { const k = m[2].replace(/ ?(칸|란|창|곳|데)$/, '').replace(/^(입력|채팅|대화|글 ?쓰는|쓰는)$/, ''), a = (m[1] ?? '').replace(/^(이|저|그|여기|지금|입력|글|글 ?쓰는|쓰는|채팅|대화)$/, ''); return { do: 'focus', box: [a, k].filter(Boolean).join(' ') }; }
    if (DESKTOP.some((r) => r.test(t))) return { do: 'desktop' };
    if (COPYALL.test(t)) return { do: 'copy' };
    if (READ_PC.some((r) => r.test(t))) return { do: 'read' };
  }
  if (WHERE.test(t)) return { do: 'where' };
  if (EYE.test(t) && SEE.test(t) && (pc || /화면|창/.test(t))) return { do: 'see' };
  if (READ.some((r) => r.test(t))) return { do: 'read' };
  if (MENU.test(t)) return { do: 'menu' };
  if (TAPS.some((r) => r.test(t))) return { do: 'taps' };
  m = t.match(re(`(?:(?:화면|페이지|스크롤|목록)(?:을|를|좀)? ?)?(?:(?:더 ?)?(아래|밑|위|왼쪽|오른쪽)(?:으로|로|쪽으로)?)?${HOW}(?: ?더)? ?(내려|올려|넘겨|이동해|스크롤해|스크롤)${GIVE}`));
  if (m && (m[1] || /화면|페이지|스크롤|목록/.test(t)) && !(m[1] === '위' && m[2] === '내려')) return { do: 'scroll', dir: m[1] ? DIRS[m[1]] : m[2] === '올려' ? 'up' : 'down' };
  if (re(`(?:화면|페이지)(?:의|에서)? ?(?:아래|밑|나머지|다음|뒷부분)(?:쪽)?(?:에|을|를|도|은|부분)?${HOW} ?(?:뭐가 ?있|읽어|알려)${SAID}${GIVE}`).test(t)) return { do: 'scroll', dir: 'down' };
  if (pc) {
    if ((m = t.match(KEY))) return { do: 'key', keys: KEYS[m[1]], name: m[1] };
    for (const [r, keys, name, told] of DO) if (r.test(t)) return keys === 'close' ? { do: 'close' } : { do: 'key', keys, name, ...(told ? { told } : {}) };
    if (re(`(?:원래|아까|이전|전|앞|하던|보던|쓰던)(?:의)? ?(?:창|프로그램|화면|데|곳)?(?:으로|로)? ?(?:돌아|돌려|되돌아)?(?:가|보내|놔)${GIVE}`).test(t) || re(`돌아가${GIVE}`).test(t)) return { do: 'go', back: true };
    if ((m = t.match(re(`(첫|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\\d+) ?번째? ?(?:창|프로그램|거|것)?(?:으로|로)? ?(?:이동해|가|바꿔|열어|넘어가)${GIVE}`)))) return { do: 'go', nth: NTH[m[1]] ?? +m[1] };
    if ((m = t.match(re(`([^.?!]{1,24}?) ?(창|프로그램|앱)?(?:으로|로)${HOW} ?(?:이동해|이동|가|바꿔|넘어가|옮겨|전환해)${GIVE}`)))) return { do: 'go', name: m[1].trim(), sure: !!m[2] };
    if (EXTRA.test(t)) return { do: 'extras' };
    if (CHECKS.test(t)) return { do: 'checks', off: /안 ?(된|한)/.test(t) };
    if ((m = t.match(CHECK)) && !/(으면|거든|다면)$/.test(m[1].trim())) return { do: 'check', name: m[1].trim(), on: !/해제|빼|꺼|풀어|없애|지워/.test(m[2]) };
    if ((m = t.match(SHUTS))) return { do: 'close', name: m[1].trim(), quit: m[3] !== '닫아', sure: false };
  }
  if (re(`(?:여기(?:에|다|에다)? ?)?(?:내가 ?(?:하는 ?)?말(?:하는)?(?:을|한 ?것|하는 ?것|하는 ?거)?(?:을|를)? ?)?(?:받아 ?(?:써|적어)|받아쓰기(?:해|하자)?|말로 ?(?:써|적어|입력해))${GIVE}`).test(t)) return { do: 'dictate' };
  const q = text.trim().replace(/\s+/g, ' ').replace(LEAD, '').match(/^(.{1,20}?)(?: ?(?:칸|란|입력 ?(?:칸|란|창)))?(?:에|에다|에다가) (.+?) ?(?:이라고|라고)(?: ?좀)? ?(?:써|적어|입력해|쳐|넣어)(?: ?(?:줘|줘요|주세요|줄래))?[.!]?$/);
  if (q && !/(한테|에게|께|방)$/.test(q[1])) return { do: 'type', into: /^(여기|이 ?칸|지금 ?칸|커서|이곳|거기)$/.test(q[1]) ? '' : q[1].trim().replace(/^(검색|주소) ?(창|칸|란)$/, '$1').replace(/^(입력|채팅|대화) ?(창|칸|란)$/, ''), text: q[2].replace(/^["'“‘]|["'”’]$/g, '') };
  // 사정을 먼저 말하고 부탁하셨으면, 끝의 부탁을 듣는다
  if (pc) { const l = text.trim().split(/(?<=[.?!])\s+|(?<=[가-힣](?:는데|은데|인데|던데|거든|거든요|니까|으니까)),?\s+/); if (l.length > 1 && l.length < 4 && STORY.test(l.slice(0, -1).join(' '))) { const last = l.at(-1).trim(), w = wants(last, pc); if (w && w.sure !== false) return w; if (!w && PRESS.test(last.replace(/[.!?~…]+$/, ''))) return { do: 'press', text: last }; } }
  return null;
}

// ── 읽기 ─────────────────────────────
const PRIVATE = /카카오톡|kakaotalk|메시지|문자|메일|mail|outlook|아웃룩|은행|뱅크|뱅킹|토스|페이|병원|건강|messag|bank|슬랙|slack|teams|텔레그램|telegram|라인$/i;
const BLOCK = '화면을 읽거나 찍지 못하게 막아 두었어요. 그래서 제가 읽어 드릴 수 없어요.';
/** 항목 하나를 들려드릴 말로 */
function line(e, pc) {
  const v = e.value ? String(e.value) : '';
  if (e.role === '버튼') return `${e.label} 버튼${e.disabled ? ', 지금은 못 눌러요' : ''}`;
  if (e.role === '입력칸') return `${e.label} 입력칸${v ? `, ${v}` : ''}`;
  if (!pc) return e.label;
  if (e.role === '스위치') return `${e.label}, ${e.checked ? '켜짐' : '꺼짐'}`;
  if (e.role === '체크') return `${e.label} 체크 상자, ${e.checked ? '선택됨' : '선택 안 됨'}`;
  if (e.role === '라디오' || e.role === '탭') return `${e.label}${e.role === '탭' ? ' 탭' : ''}${e.checked ? ', 선택됨' : ''}`;
  if (e.role === '선택 상자') return `${e.label} 콤보 상자${v ? `, ${v}` : ''}`;
  if (e.role === '링크') return `${e.label} 링크`;
  return e.label;
}
/** 말로 읽을 줄들. 메뉴와 도구 모음은 내용 뒤로 뺀다 */
function lines(items, pc, say = line) {
  const l = []; for (const e of items) { if (!e.label || e.password) continue; const t = say(e, pc); if (l.at(-1) !== t) l.push(t); } return l;
}
/** 짧은 줄은 한 덩어리로 묶는다 */
export function pack(l, max = 90) { const g = []; for (const t of l) { if (g.length && g.at(-1).length + t.length < max) g[g.length - 1] = `${g.at(-1).replace(/[.\s]+$/, '')}${/[?!…]$/.test(g.at(-1)) ? '' : '.'} ${t}`; else g.push(t); } return g; }
/** 읽을 것이 없을 때, 까닭을 말한다 */
function empty(s, pc) {
  if (s.busy) return `${josa(s.title || '그 프로그램', '이/가')} 아직 바빠서 화면을 읽지 못했어요. 잠시 뒤에 다시 말씀해 주세요.`;
  if (s.none) return pc ? '지금 열려 있는 창이 없어요. 읽고 싶은 프로그램을 먼저 여세요.' : '화면에서 읽을 글을 찾지 못했어요.';
  if (s.locked) return `${josa(s.title || '이 프로그램', '은/는')} 관리자 권한으로 켜져 있어서 말로가 읽을 수 없어요.`;
  if (s.noshot) return `${josa(s.title || '이 앱', '은/는')} ${BLOCK}`;
  return s.blind ? `${josa(s.title || '이 창', '은/는')} 이름표가 없어서 그냥은 읽을 수 없어요. 화면 찍어서 읽어 줘라고 하시면 글자를 찍어서 읽어 볼게요.` : '화면에서 읽을 글을 찾지 못했어요.';
}
/** seen: 찍어서 읽었을 때 덧붙일 말, line: 항목을 말로 바꾸는 법. 누를 수 없는 판(peek.js)은 할 수 있는 일이 달라 따로 준다 */
export function describe(s, { pc = false, only = null, seen = '', line: say } = {}) {
  const main = s.items.filter((e) => !e.bar), bar = s.items.filter((e) => e.bar), use = main.some((e) => e.label && !e.password) ? main : s.items;
  const l = lines(only ?? use, pc, say); if (!l.length) return { summary: empty(s, pc) };
  if (pc) { const p = use.filter((e) => e.password).length; if (p && !only) l.push('비밀번호 칸이 있어요. 비밀번호는 읽지 않아요'); }
  if (s.seen) l.push(seen || (pc ? '이름표가 없는 곳은 이 컴퓨터 안에서 화면을 찍어 글자를 읽었어요. 몇 글자는 틀릴 수 있어요' : '이 화면은 이름표가 없는 곳이 있어서, 휴대폰 안에서 화면을 찍어 글자를 읽었어요. 몇 글자는 틀릴 수 있어요. 읽은 글자 이름으로 눌러 줘라고 하시면 그 자리를 눌러 드려요'));
  const no = s.items.filter((e) => e.tap && !e.label && !e.password && e.role !== '입력칸').length; if (no && !only) l.push(`이름을 알 수 없는 버튼이 ${no}개 더 있어요`);
  const g = pack(l);
  if (pc && s.more && !only) g.push('아래에 더 있어요. 아래로 내려 줘라고 하시면 이어서 읽어요.');
  if (pc && !only && use === main && bar.some((e) => e.label)) g.push(`위쪽 메뉴와 도구는 빼고 읽었어요. 들으시려면 메뉴 읽어 줘라고 하세요.`);
  return { summary: `${s.title && !only ? `${josa(s.title, '이에요/예요')}. ` : ''}${g[0]}`, details: g.slice(1), private: PRIVATE.test(s.title ?? '') };
}
/** 앞 화면에 없던 글만 */
export function fresh(before, after) {
  const old = before.items.map((x) => x.value ?? x.label);
  return after.items.filter((x) => { if (x.password) return false; const t = x.value ?? x.label, i = old.indexOf(t); if (i >= 0) old.splice(i, 1); return t && i < 0; });
}
/** 무엇을 한 뒤, 무엇이 바뀌었는지 */
export function told(did, s, r, { pc = false } = {}) {
  if (!r?.items || r.self) return { summary: did };
  if (r.busy) return { summary: `${did} 그런데 ${josa(r.title || (pc ? '그 프로그램' : '그 앱'), '이/가')} 아직 바빠서 화면을 읽지 못했어요. 한 번 더 누르지 마시고, 잠시 뒤에 지금 화면 읽어 줘라고 해 보세요.` };
  if (r.none && !s.none) return { summary: `${did} 창이 닫혔어요.` };
  // 새 창이 떴으면 화면 낭독기가 그 창을 스스로 읽는다. 말로가 끼어들어 초점을 빼앗지 않는다
  if (r.app !== s.app) return { summary: `${did} ${josa(r.title || (pc ? '다른 프로그램' : '다른 앱'), '이/가')} 열렸어요.`, private: true, moved: true };
  if (pc && r.wid != null && r.wid !== s.wid) return { summary: `${did} ${r.window ? `${josa(r.window, '이라는/라는')} 창이` : '새 창이'} 나왔어요.`, details: pack(lines(r.items.filter((e) => !e.bar), pc)), private: true, moved: true };
  const now = fresh(s, r).map((x) => (pc ? line({ ...x, label: x.label || x.value }, pc) : x.value ?? x.label));
  if (!now.length) return { summary: `${did} 화면에서 바뀐 글은 없어요.` };
  return now.length <= 3 ? { summary: `${did} 이제 화면에 ${josa(now.join(', '), '이라고/라고')} 나와요.`, private: true } : { summary: `${did} 화면이 바뀌었어요. 화면 읽어 줘라고 하시면 읽어 드려요.` };
}

// ── 하기 ─────────────────────────────
const flat = (x) => (x ?? '').replace(/[\s.…:*()[\]]/g, '').toLowerCase();
/** 말씀하신 이름의 버튼 찾기 */
export function find(items, want) {
  const w = flat(want), nth = want.match(/^(첫|두|세|네|다섯)\s?번째/), taps = items.filter((e) => e.tap && !e.password);
  if (nth) return taps.filter((e) => !e.bar)[NTH[nth[1]] - 1] ?? taps[NTH[nth[1]] - 1];
  if (!w) return undefined;
  const hit = (f) => taps.filter((e) => e.label && f(flat(e.label))).sort((a, b) => !!a.disabled - !!b.disabled || !!a.bar - !!b.bar || a.label.length - b.label.length)[0];
  return hit((x) => x === w) ?? hit((x) => x.replace(/\(.\)|[a-z]$/, '') === w) ?? (w.length > 1 ? hit((x) => x.includes(w)) : undefined);
}
/** 한 번 넘기고, 새로 나온 글만 읽는다 */
export async function scroll(dev, w, { pc = false } = {}) {
  let s = await dev.look(), r = await dev.scroll(w.dir, null), now = fresh(s, r);
  if (w.all && now.length) { for (let i = 0; i < 14 && now.length; i++) { s = r; r = await dev.scroll(w.dir, null); now = fresh(s, r); } const d = describe(r, { pc }); return { ...d, summary: `${w.dir === 'up' ? '맨 위로 왔어요.' : '맨 아래로 왔어요.'} ${d.summary}` }; }
  if (!now.length) return { summary: { down: '더 내려갈 곳이 없어요. 맨 아래예요.', up: '더 올라갈 곳이 없어요. 맨 위예요.', left: '왼쪽으로 더 넘길 것이 없어요.', right: '오른쪽으로 더 넘길 것이 없어요.' }[w.dir] };
  return describe(r, { pc, only: now });
}
export async function where(dev, { pc = false } = {}) {
  const s = await dev.look(); if (s.none) return { summary: empty(s, pc) };
  if (s.self) return { summary: '지금은 말로 화면이에요.' };
  const f = s.items.find((e) => e.focus);
  return { summary: `${josa(s.title || '이름을 알 수 없는 창', '이에요/예요')}.${f?.label && !f.password ? ` 지금 자리는 ${line(f, pc)}${josa(line(f, pc), '이에요/예요').slice(line(f, pc).length)}.` : f?.password ? ' 지금 자리는 비밀번호 칸이에요.' : ''}` };
}
/** 커서가 지금 어디에 있는지. 자리부터 말한다 */
export async function spot(dev, { pc = true } = {}) {
  const s = await dev.look(); if (s.none || s.locked || s.busy) return { summary: empty(s, pc) };
  const f = s.items.find((e) => e.focus), at = `${josa(s.title || '이름을 알 수 없는 창', '이에요/예요')}.`;
  if (!f) return { summary: `지금 커서가 어느 버튼이나 칸에 있는지 알 수 없어요. 열려 있는 창은 ${at} 버튼 이름 알려 줘나 입력칸 읽어 줘라고 하시면 있는 것을 읽어 드려요.` };
  const n = f.password ? '비밀번호 칸' : f.label || f.value ? line({ ...f, label: f.label || `이름 없는 ${f.role}` }, pc) : `이름이 없는 ${f.role}`;
  return { summary: `지금 자리는 ${josa(n, '이에요/예요')}. 창은 ${at}`, private: !!f.value };
}
const boxesOf = (s) => { const l = s.items.filter((e) => ['입력칸', '선택 상자'].includes(e.role)), main = l.filter((e) => !e.bar); return main.length ? main : l; };
/** 입력칸과 거기 써 있는 것. 신청서에서 무엇을 빼먹었는지 알 수 있게 */
export async function boxes(dev, w, { pc = true } = {}) {
  const s = await dev.look(); if (s.none || s.locked || s.busy) return { summary: empty(s, pc) };
  const all = boxesOf(s), secret = all.filter((e) => e.password).length, l = w.empty ? all.filter((e) => !e.password && !e.value) : all; if (!all.length) return { summary: '이 창에서 글을 쓸 칸을 찾지 못했어요.' };
  const pw = secret && w.empty ? ' 비밀번호 칸은 비어 있는지 제가 알 수 없어요.' : ''; if (!l.length) return { summary: `비어 있는 칸은 없어요.${pw}` };
  const g = pack(l.map((e) => (w.empty ? e.label || '이름 없는 칸' : `${e.label || '이름 없는 칸'}, ${e.password ? '비밀번호 칸이라 읽지 않아요' : e.value || '비어 있음'}`)), 70);
  return { summary: `${w.empty ? '비어 있는 칸은' : '입력칸은'} ${l.length}개예요. ${g[0]}.${pw}`, details: g.slice(1), private: l.some((e) => e.value) };
}
/** 말씀하신 칸으로 커서를 옮긴다 */
export async function focus(dev, w, { pc = true } = {}) {
  const s = await dev.look(); if (s.none || s.locked || s.busy) return { summary: empty(s, pc) };
  const at = flat(w.box), l = boxesOf(s).filter((e) => !e.disabled), all = s.items.filter((e) => e.role === '입력칸' && !e.disabled), name = (e) => flat(e.label);
  const e = at ? l.find((x) => name(x) === at) ?? l.filter((x) => name(x).includes(at)).sort((a, b) => a.label.length - b.label.length)[0] ?? all.find((x) => name(x).includes(at)) ?? (/검색|주소/.test(at) ? all.find((x) => /검색|주소|search|address|find/i.test(x.label)) : null) : l.find((x) => !x.value && !x.password) ?? l[0];
  if (!e) return { summary: at ? `${w.box} 칸을 찾지 못했어요. 입력칸 읽어 줘라고 하시면 있는 칸을 알려 드려요.` : '이 창에서 글을 쓸 칸을 찾지 못했어요.' };
  await dev.tap(e.id); return { summary: `${e.password ? '비밀번호 칸으로' : e.label ? `${e.label} 칸으로` : '이름 없는 칸으로'} 옮겼어요. 이제 쓰시면 돼요.`, moved: true };
}
/** 체크 상자를 켜고 끈다. 이미 그렇게 되어 있으면 누르지 않는다 */
export async function check(dev, w, ui, { pc = true } = {}) {
  const s = await dev.look(); if (s.none || s.locked || s.busy) return { summary: empty(s, pc) };
  const at = flat(w.name), l = s.items.filter((e) => ['체크', '스위치', '라디오'].includes(e.role)), named = l.filter((e) => e.label), here = /^(이거|이것|이|여기|지금)$/.test(at);
  const e = here ? l.find((x) => x.focus) ?? (l.length === 1 ? l[0] : null) : named.find((x) => flat(x.label) === at) ?? (at.length > 1 ? named.filter((x) => flat(x.label).includes(at)).sort((a, b) => a.label.length - b.label.length)[0] : null);
  if (!e) return { summary: `${here ? '지금 자리에' : josa(w.name, '이라는/라는')} 체크 상자${here ? '가 없어요' : '를 찾지 못했어요'}.${named.length ? ` 지금 창에 있는 것은 ${josa(named.slice(0, 5).map((x) => x.label).join(', '), '이에요/예요')}.` : ''}` };
  const n = e.label || '이름 없는 체크 상자'; if (e.disabled) return { summary: `${josa(n, '은/는')} 지금은 바꿀 수 없어요.` };
  if (e.checked === w.on) return { summary: `${josa(n, '은/는')} 이미 ${w.on ? '선택되어 있어요' : '선택이 풀려 있어요'}.` };
  if (checkTap(e, s.title) !== 'ok' && !(await ui.confirm(`${josa(n, '을/를')} ${w.on ? '선택할까요' : '선택에서 뺄까요'}?`))) return { summary: '네, 그대로 둘게요.' };
  const r = await dev.tap(e.id); if (r?.wid !== s.wid || r?.busy) return told(`${josa(n, '을/를')} 눌렀어요.`, s, r, { pc });
  const x = r.items.find((y) => y.role === e.role && y.label === e.label);
  return { summary: x && x.checked === w.on ? `${n}, ${w.on ? '선택했어요' : '선택을 풀었어요'}.` : `${josa(n, '을/를')} 눌렀는데, 바뀌었는지 확인하지 못했어요. 지금 창 읽어 줘라고 해 보세요.` };
}
const ticks = (s) => { const l = s.items.filter((e) => ['체크', '스위치'].includes(e.role) && e.label), main = l.filter((e) => !e.bar); return main.length ? main : l; };
/** 체크 상자마다 켜졌는지. 체크된 것부터 */
export async function checks(dev, w, { pc = true } = {}) {
  const s = await dev.look(); if (s.none || s.locked || s.busy) return { summary: empty(s, pc) };
  const l = ticks(s), on = l.filter((e) => e.checked), off = l.filter((e) => !e.checked); if (!l.length) return { summary: '이 창에는 체크 상자가 없어요.' };
  const [a, b, x, y] = w.off ? [off, on, '체크 안 된', '체크된'] : [on, off, '체크된', '체크 안 된'], names = (k) => pack(k.map((e) => e.label), 70);
  if (!a.length) return { summary: `${x} 것은 없어요. ${y} 것은 ${b.length}개예요. ${names(b)[0]}.`, details: names(b).slice(1) };
  return { summary: `${x} 것은 ${a.length}개예요. ${names(a)[0]}.`, details: [...names(a).slice(1), ...(b.length ? names(b).map((t, i) => (i ? t : `${y} 것은 ${b.length}개예요. ${t}`)) : []), `바꾸시려면 ${a[0].label} 체크 ${w.off ? '해' : '빼'} 줘처럼 말씀하세요.`] };
}
const MUST = /필수|이용 ?약관|사용권|라이[선센]스|license|(?<!un)agree|동의함/i;
/** 설치할 때 딸려 오는 것 빼기. 무엇이 딸려 온 것인지는 말로가 정하지 않고 하나씩 여쭌다 */
export async function extras(dev, w, ui, { pc = true } = {}) {
  const s = await dev.look(); if (s.none || s.locked || s.busy) return { summary: empty(s, pc) };
  const all = ticks(s).filter((e) => e.checked && !e.disabled), l = all.filter((e) => !MUST.test(e.label)); if (!all.length) return { summary: ticks(s).length ? '체크된 것이 없어요. 그대로 두셔도 돼요.' : '이 창에는 체크 상자가 없어요.' };
  if (!l.length) return { summary: `체크된 것은 ${all.map((e) => e.label).join(', ')}뿐이에요. 꼭 필요한 것으로 보여서 그대로 두었어요.` };
  const out = [], kept = [], sad = [];
  for (const e of l.slice(0, 8)) {
    if (!(await ui.confirm(`${josa(e.label, '이/가')} 체크되어 있어요. 뺄까요?`))) { kept.push(e.label); continue; }
    const now = await dev.look(), x = ticks(now).find((y) => y.label === e.label); if (!x) { sad.push(e.label); break; } if (!x.checked) { out.push(e.label); continue; }
    const r = await dev.tap(x.id), y = r?.wid === s.wid && !r.busy ? ticks(r).find((z) => z.label === e.label) : null; (y && !y.checked ? out : sad).push(e.label);
  }
  const say = [out.length ? `${josa(out.join(', '), '을/를')} 뺐어요.` : '뺀 것은 없어요.', kept.length ? `${josa(kept.join(', '), '은/는')} 그대로 두었어요.` : '', sad.length ? `${josa(sad.join(', '), '은/는')} 뺐는지 확인하지 못했어요. 지금 창 읽어 줘라고 해 보세요.` : ''];
  return { summary: say.filter(Boolean).join(' '), ...(s.more ? { details: ['아래에 더 있을 수 있어요. 아래로 내려 달라고 하신 뒤에 한 번 더 말씀해 주세요.'] } : {}) };
}
const SHUT = [/^(닫기|닫음|창닫기|팝업닫기|레이어닫기|광고닫기|광고건너뛰기|알림닫기|닫기버튼|팝업창닫기|close|x|×|✕|✖|dismiss)$/i, /^(나중에|나중에하기|다음에|다음에하기|건너뛰기|괜찮습니다|관심없음|notnow|skip)$/i, /^(취소|아니요|아니오|cancel|no)$/i];
const TODAYS = /오늘.*(안보|보지않|그만보|열지않|안열|보이지않)|(하루|일주일|7일).*(안보|보지않|열지않)|다시보지않|다시열지않/;
/** 팝업이나 대화 상자 닫기. 창 전체를 닫는 버튼은 누르지 않는다 */
export async function dismiss(dev, w, { pc = true, ui = null } = {}) {
  let s = await dev.look(); if (s.none || s.locked || s.busy) return { summary: empty(s, pc) };
  const first = s, main = (x) => x.items.filter((e) => !e.bar && e.label && !e.password), hit = (r) => main(s).find((e) => e.tap && !e.disabled && r.test(flat(e.label)) && checkTap(e, s.title) === 'ok');
  const shut = (r) => r.none || r.wid !== first.wid || main(first).filter((e) => !main(r).some((y) => y.label === e.label)).length > 0;
  const end = (r) => ({ summary: r.busy ? '닫기를 눌렀는데, 프로그램이 아직 바빠서 닫혔는지 확인하지 못했어요.' : `닫았어요.${r.none || r.wid === first.wid ? '' : ` 지금은 ${josa(r.title, '이에요/예요')}.`}`, moved: !r.none && !r.busy });
  if (w.today) { const t = hit(TODAYS); if (t) { const r = await dev.tap(t.id); if (r.none || r.wid !== s.wid || !main(r).some((e) => e.label === t.label)) return end(r); s = r; } }
  const small = main(s).length < 14 && !main(s).some((e) => e.role === '링크'), x = hit(SHUT[0]) ?? hit(SHUT[1]) ?? (small ? hit(SHUT[2]) : null); if (!x && !pc) return maybe(dev, s, ui, end, shut);
  const r = x ? await dev.tap(x.id) : await dev.key('esc');
  return shut(r) ? end(r) : { summary: '닫을 팝업을 찾지 못했어요. 버튼 이름 알려 줘라고 하시면 있는 버튼을 읽어 드려요. 창 전체를 닫으시려면 이 창 닫아 줘라고 하세요.' };
}
/** 휴대폰: 이름이 닫기인 버튼이 없을 때. 이름표 없는 버튼과 뒤로 가기는 여쭙고 나서만 누른다. 팝업이 아니면 보시던 화면을 나가게 된다 */
async function maybe(dev, s, ui, end, shut) {
  const g = s.items.filter((e) => e.tap && !e.disabled && !e.password && (e.label ?? '') === `${MAYBE}닫기`), e = g.length === 1 ? g[0] : null, no = { summary: '네, 누르지 않았어요. 닫기 버튼 어디 있어라고 하시면, 누르지 않고 찾아만 드려요.' };
  if (!(await ui.confirm(e ? '이름표가 없는 버튼인데, 아마 닫기예요. 누를까요?' : '닫기 버튼을 찾지 못했어요. 뒤로 가기를 누르면 닫힐 수 있어요. 팝업이 아니면 보시던 화면에서 나가게 돼요. 누를까요?'))) return no;
  const r = e ? await dev.tap(e.id) : await dev.back(); return shut(r) ? end(r) : { summary: `${e ? '그 버튼을' : '뒤로 가기를'} 눌렀는데 화면이 그대로예요. 화면 읽어 줘라고 하시면 무엇이 있는지 읽어 드려요.` };
}
export async function back(dev, { pc = false, mac = false } = {}) {
  const s = await dev.look(); if (s.none) return { summary: empty(s, pc) };
  return told('뒤로 갔어요.', s, pc ? await dev.key(mac ? 'cmd+[' : 'alt+left') : await dev.back(), { pc });
}
/** 창에 있는 글을 모두 복사한다. 정말 복사됐는지 본다 */
export async function copy(dev, w, ui, { mac = false, all = true } = {}) {
  const s = await dev.look(); if (s.none || s.locked || s.busy) return { summary: empty(s, true) };
  if (s.items.find((e) => e.focus)?.password) return { summary: '비밀번호 칸은 복사하지 않아요.' };
  const c = mac ? 'cmd+' : 'ctrl+', was = await ui.clip?.().catch(() => ''); if (all) await dev.key(`${c}a`); await dev.key(`${c}c`);
  let now = ''; for (let i = 0; i < 6; i++) { now = await ui.clip?.().catch(() => ''); if (now && now !== was) break; await new Promise((r) => setTimeout(r, ui.ms ?? 120)); }
  const pick = '글을 선택하고 다시 말씀해 주세요. 글 전체 복사해 줘라고 하셔도 돼요.';
  return { summary: now && now !== was ? `복사했어요. 모두 ${now.length}글자예요.` : now ? `복사하기를 눌렀는데, 복사해 둔 글이 아까와 같아요.${all ? '' : ` 다른 글을 복사하시려면 ${pick}`}` : `복사된 글이 없어요. ${pick}` };
}
export async function taps(dev, menu, { pc = false } = {}) {
  const s = await dev.look(); if (s.none || s.locked) return { summary: empty(s, pc) };
  const l = [...new Set(s.items.filter((e) => e.label && !e.password && (menu ? e.role === '메뉴' || e.bar && e.tap : e.tap && !e.bar && ['버튼', '스위치', '체크', '탭', '선택 상자'].includes(e.role))).map((e) => e.label + (e.disabled ? ', 지금은 못 눌러요' : '')))];
  if (!l.length) return { summary: menu ? '메뉴를 찾지 못했어요.' : '이름 있는 버튼을 찾지 못했어요.' };
  const g = pack(l, 60); return { summary: `${menu ? '메뉴는' : '버튼은'} ${l.length}개예요. ${g[0]}`, details: g.slice(1) };
}
/** 칸을 찾아 쓴다. 없으면 null을 돌려주어 다른 길로 가게 한다 */
export async function type(dev, w, ui, { pc = false } = {}) {
  const s = await dev.look(), boxes = s.items.filter((e) => e.role === '입력칸' || e.role === '선택 상자'), at = flat(w.into);
  const e = at ? boxes.find((x) => flat(x.label) === at) ?? boxes.filter((x) => flat(x.label).includes(at)).sort((a, b) => a.label.length - b.label.length)[0] ?? (flat(s.title).includes(at) ? boxes.find((x) => x.focus) ?? (boxes.length === 1 ? boxes[0] : null) : null) : boxes.find((x) => x.focus) ?? (boxes.length === 1 ? boxes[0] : null);
  if (!e) return at ? null : { summary: '글을 쓸 칸을 찾지 못했어요. 쓰실 칸에 커서를 두고 다시 말씀해 주세요.' };
  if (checkType(e, w.text) === 'handoff') return { summary: `${e.password ? '비밀번호는' : `${josa(e.label, '은/는')}`} 제가 대신 쓰지 않아요. 직접 넣어 주세요.` };
  const r = await dev.type(e.id, w.text, false), x = r?.items?.find((y) => y.role === e.role && y.label === e.label);
  const where1 = e.label ? `${e.label} 칸에` : '커서가 있는 칸에';
  if (e.role === '선택 상자') return { summary: `${where1} ${josa(x?.value || w.text, '을/를')} 골랐어요.` };
  return { summary: x && x.value != null && !x.value.includes(w.text.slice(0, 60)) ? `${where1} 썼는데, 들어간 글이 달라요. 지금은 ${josa(x.value || '빈 칸', '이라고/라고')} 되어 있어요.` : `${where1} ${josa(w.text, '이라고/라고')} 썼어요.`, private: false };
}
/** 키 누르기. 보내기나 닫기처럼 되돌리기 어려운 것은 여쭌다 */
export async function key(dev, w, ui, { pc = true, mac = false } = {}) {
  const s = await dev.look(); if (s.none) return { summary: empty(s, pc) };
  const keys = mac ? w.mac ?? w.keys.replace('ctrl', 'cmd') : w.keys, at = s.items.find((e) => e.focus), v = w.told ? 'ok' : checkKey(keys, at, s.title, before(s.items, at));
  if (/\+c$/.test(keys) && ui.clip) return copy(dev, w, ui, { mac, all: false });
  if (v === 'handoff') return at ? hand(s, at, { pc, reader: ui.reader }) : { summary: '돈이 나갈 수 있는 버튼이라 직접 눌러 주세요.' };
  if (v === 'confirm' && !(await ui.confirm(`${s.title} 창에서 ${w.name}${/[을를]$/.test(w.name) ? '' : ' 키를'} 누를까요?`))) return { summary: '네, 누르지 않았어요.' };
  const r = await dev.key(keys); if (w.say && r?.wid === s.wid && !r.busy && !fresh(s, r).length) return { summary: w.say };
  return told(w.say ?? (/[을를]$/.test(w.name) ? `${w.name} 눌렀어요.` : `${w.name} 키를 눌렀어요.`), s, r, { pc });
}
/** 창 닫기. 저장하지 않은 것이 있으면 그 프로그램이 스스로 여쭙는다 */
export async function close(dev, w = {}, { mac = false } = {}, names = async (x) => [x]) {
  if (w.name) { // "크롬 꺼 줘". 그런 창이 없으면 다른 부탁이다
    const known = await names(w.name), n = known.map(flat).filter((x) => x.length > 1), l = await dev.windows(), to = l.find((x) => n.includes(flat(x.title))) ?? l.find((x) => n.includes(flat(x.window)) || n.includes(flat((x.window ?? '').split(/\s[-–—|]\s/).at(-1))));
    if (!to) return known.length > 1 ? { summary: `${josa(w.name, '은/는')} 열려 있지 않아요.` } : null; await dev.go(to.wid);
  }
  const s = await dev.look(); if (s.none) return { summary: empty(s, true) };
  const r = await dev.key(mac ? (w.quit ? 'cmd+q' : 'cmd+w') : 'alt+f4');
  if (r.wid === s.wid) return { summary: `${josa(s.window || s.title, '은/는')} 닫히지 않았어요. 화면 읽어 줘라고 하시면 까닭이 나와 있는지 읽어 드려요.` };
  if (!r.none && r.app === s.app && r.items.length < 14 && r.items.some((e) => e.role === '버튼')) return { ...told('닫으려고 했더니,', s, r, { pc: true }) };
  return { summary: `${s.window || s.title} 창을 닫았어요.${r.none ? '' : ` 지금은 ${josa(r.title, '이에요/예요')}.`}`, moved: !r.none };
}
export async function windows(dev) {
  const l = await dev.windows(); if (!l.length) return { summary: '열려 있는 창이 없어요.' };
  const name = (w) => (w.window && w.window !== w.title ? (w.window.includes(w.title) ? w.window : `${w.title}, ${w.window}`) : w.title || '이름 없는 창');
  return { summary: `창이 ${l.length}개 열려 있어요. 첫 번째, ${name(l[0])}.`, details: l.slice(1).map((w) => `${name(w)}.`), first: true };
}
/** 말씀하신 창으로 옮긴다. 그런 창이 없고 창이라고 하시지도 않았으면 null */
export async function go(dev, w, names = (x) => [x]) {
  const l = await dev.windows(); let to;
  if (w.back && dev.back && await dev.back()) return { summary: '쓰시던 창으로 돌아갔어요.', moved: true };
  if (w.back) to = l.find((x) => !x.front) ?? l[0];
  else if (w.nth) { to = l[w.nth - 1]; if (!to) return { summary: `창은 ${l.length}개뿐이에요.` }; }
  else { const n = (await names(w.name)).map(flat).filter((x) => x.length > 1); to = l.find((x) => n.includes(flat(x.title))) ?? l.find((x) => n.some((y) => flat(x.title).includes(y) || flat(x.window).includes(y))); }
  if (!to) return w.back ? { summary: '돌아갈 창이 없어요.' } : w.sure ? { summary: `${josa(w.name, '이라는/라는')} 창은 열려 있지 않아요. ${w.name} 열어 줘라고 하시면 열어 볼게요.` } : null;
  await dev.go(to.wid);
  return { summary: `${to.title || to.window} 창으로 옮겼어요.`, moved: true };
}
/** 도우미나 앱이 못 한 까닭을 쉬운 말로 */
export function sorry(e, { pc = false, did = false } = {}) {
  const m = String(e?.message ?? e);
  if (/잠겨/.test(m)) return pc ? '컴퓨터 화면이 잠겨 있어요. 잠금을 푸신 뒤에 다시 말씀해 주세요.' : '화면이 잠겨 있어요. 잠금을 푸신 뒤에 다시 말씀해 주세요.';
  if (/대답하지/.test(m)) return `그 ${pc ? '프로그램이' : '앱이'} 대답하지 않아요. ${did ? '됐는지 아직 알 수 없어요. 한 번 더 하시기 전에 지금 화면 읽어 줘라고 해 보세요.' : '잠시 뒤에 다시 말씀해 주세요.'}`;
  if (/막아/.test(m)) return `이 ${pc ? '창은' : '앱은'} 화면을 찍지 못하게 막아 두었어요. 그래서 읽어 드릴 수 없어요.`;
  if (/비밀번호/.test(m)) return '비밀번호는 제가 대신 쓰지 않아요. 직접 넣어 주세요.';
  if (/바뀌었|없어/.test(m)) return '그사이에 화면이 바뀌었어요. 한 번 더 말씀해 주세요.';
  if (/누를 수 없/.test(m)) return '지금은 누를 수 없는 버튼이에요.';
  if (/고를 수 있는 것/.test(m)) return m.replace(/습니다/g, '어요').replace(/없어요\./, '없어요.');
  return `${pc ? '창을' : '화면을'} 살펴보다가 잘 안 됐어요. 한 번 더 말씀해 주세요.`;
}
