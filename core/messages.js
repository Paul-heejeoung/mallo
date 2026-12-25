// 카카오톡과 문자를 읽고 답한다. AI 없이 휴대폰 안에서만 한다.
// 읽기와 답장은 휴대폰에 온 알림으로, 먼저 보내기는 카카오톡의 공유 화면을 대신 눌러서 한다.
import { josa } from './text.js';
import { wait } from './speaker.js';
import { MAYBE } from './names.js';

const APP = '카카오톡|카톡|까톡|문자\\s?메시지|문자|메시지|메세지|(?<![가-힣])톡(?!백)';
const TO = '(?:한테|에게|께|(?<=방|톡방|단톡)에|(?<=방|톡방|단톡)에다)';
const SEND = '(?:답장|답|전송|카톡|톡|문자|메시지)?\\s*(?:을|를)?\\s*(?:좀\\s*)?(?:보내|전해|답장해|답해|카톡해|톡해|문자해|날려|남겨)\\s?(?:줘|줘요|주세요|줄래|줄래요|드려|드려줘|봐)?(?:요)?';
const kind = (s) => (!s ? null : /문자/.test(s) ? 'sms' : /카|까|^톡$/.test(s) ? 'kakao' : null);
const tidy = (s) => s.trim().replace(/^["'“‘]|["'”’]$/g, '').trim();
/** 옮긴 말을 보낼 말로: "늦는다고" → "늦는다", "도착했다고" → "도착했다", "집이라고" → "집" */
function words(s) {
  s = tidy(s);
  if (/더라고$/.test(s)) return s;
  const m = s.match(/^(.*?)["'”’]?\s*(이라고|라고|다고|자고|냐고)$/s); if (!m) return null;
  if (m[2] === '라고' && !/[요어아해줘와봐네지야게까니다마래려워돼예죠0-9A-Za-z"'”’?!.~…\s]$|[가-힣]자$|(취|장|업|주)소$|의$/.test(m[1])) return s; // "전화하라고", "와 달라고"를 "전화하"로 잘라 내지 않는다
  return tidy(m[2].endsWith('라고') ? m[1] : m[1] + m[2][0]) || null;
}

/** "지금 간다고 해", "늦는다고 보내 줘"처럼 시키는 말이 붙었으면 보낼 말만 남긴다 */
export function told(s) {
  const m = tidy(s).match(/^(.+(?:라고|다고|자고|냐고))\s*(?:좀\s*)?(?:해|말해|전해|보내|써|적어|답해|답장해)\s?(?:줘|줘요|주세요|줄래)?(?:요)?[.!]?$/s);
  return (m && words(m[1])) || tidy(s);
}
/** 이름 앞에 붙는 군말. "지금 엄마한테"의 받는 사람은 엄마다 */
const BEFORE = /^((아|야|저|그냥|혹시|빨리|얼른|지금\s?바로|지금|바로|꼭|좀|말로|말로야|있잖아|미안한데|아니|(카카오톡|카톡|톡|문자|메시지|답장)(으로|로|을|를|좀)?)[,.]?\s+)+/;
const person = (s) => tidy(s.replace(BEFORE, ''));
/** "노래방에 있다고"의 노래방은 단체방이 아니라 장소다 */
const PLACE = /(^|\s)(주|안|큰|작은|건넌|가|지|금|다|노래|찜질|빨래|만화|게임|피시|PC|책|공|옆|제|내|네|엄마|아빠)\s?방$/i;
/** 받는 분보다 먼저 말씀하신 보낼 것. "사진 엄마한테 보내 줘"의 받는 분은 엄마다. "노래 선생님"은 사람이다 */
export const STUFF = '(?:사진|동영상|영상|그림|파일|노래|음악|링크|위치|선물|기프티콘|이모티콘|용돈|돈|\\S{0,4}번호|주소|날씨|일정)(?:을|를|은|는|도|좀)?\\s(?!선생|쌤|강사|작가|학원|교실|동호회|모임|가게|친구|아저씨)';
/** 받는 분 앞에 붙은 다른 부탁. "민서 엄마"의 서는 아니다 */
const AHEAD = new RegExp(`(고|에|[아어여해가와려워져셔내켜꺼봐러춰에]서)\\s|내일|모레|오늘|이따|나중|\\d\\s?시|(^|\\s)${STUFF}`);
/** 메시지에 대한 부탁이면 무엇을 할지, 아니면 null */
/** 남에게 말로를 알려 줄 때 보내는 글. 설치가 막힌 휴대폰과 아이폰에서도 되는 체험판을 보낸다 */
export const INVITE = '화면을 안 봐도 쓰는 무료 AI 비서 말로예요. 설치 없이 해 볼 수 있어요. https://paul-heejeoung.github.io/mallo/try/';
export function parse(text) {
  const inv = text.trim().match(/^(.{1,20}?)\s?(?:한테|에게|께)\s?(?:이\s?앱(?:\s?(?:주소|링크))?|말로\s?앱(?:\s?(?:주소|링크))?|말로를|말로\s?(?:주소|링크))\s?(?:을|를)?\s?(?:좀\s?)?(?:알려|소개|추천|보내|공유)\s?(?:해\s?)?(?:줘|줘요|주세요|줄래|줄래요)[.!?]*$/);
  if (inv) return { do: 'send', who: tidy(inv[1]), text: INVITE, app: null };
  if (/톡백|코레일\s?톡|카카오\s?(맵|택시|뱅크|페이|티)|지워|지우|삭제|차단|글자|크게|작게|어떻게|방법|설정/.test(text) && !/라고|다고|자고|냐고/.test(text)) return null;
  const t = text.trim().replace(/[.!?~]+$/, '').replace(/^(음|저기|말로야|그럼|그러면|이제)\s+/, '').replace(/^(카카오톡|카톡|문자|메시지)\s?말고\s?/, '').replace(/(["”'’])\s?고(?=\s)/, '$1라고'); // 따옴표로 묶어 쓰신 글 뒤의 "고"
  let m = t.match(new RegExp(`^(?:(${APP})(?:으로|로|에서)?\\s+)?(.{1,20}?)\\s?${TO}\\s+(?:(${APP})(?:으로|로|을|를)?\\s+)?(.+(?:라고|다고|자고|냐고))\\s*(?:(${APP})(?:으로|로|을|를)?\\s*)?(?:${SEND}|(?:물어봐|말해|얘기해|알려|해)\\s?(?:줘|줘요|주세요|줄래)(?:요)?|물어봐(?:라)?|올려\\s?(?:줘|주세요))$`, 's'));
  if (m && PLACE.test(m[2]) && !/(한테|에게|께)\s/.test(t)) m = null;
  if (m && AHEAD.test(m[2])) return null; // 받는 사람 앞에 다른 부탁이 붙었다
  if (m && (/^말고\s/.test(m[4]) || /(라고|다고|자고|냐고)\s?(보내|전하|말하|하)(고|지\s?말고|\s?주고)\s/.test(m[4]))) return null; // 고쳐 말씀하셨거나 두 분께 보내는 말
  if (m) { let w = words(m[4]); if (m[3] && !new RegExp(`${m[3]}\\s?(으로|로)\\s`).test(t) && /^(좀\s|읽|보|봤|봐|받|왔|오|확인|못|안|잘|하|했|답|지우|지워|지웠|사기|소리|비밀|알림|주|달|켜|꺼|차단|언제|왜|누가|말고|몇)/.test(w ?? '')) w = `${m[3]} ${w}`; if (w && !/^(뭐|뭐라|무엇)$/.test(w)) return { do: 'send', who: person(m[2]), text: w, app: kind(m[5] ?? m[1] ?? m[3]) }; }
  m = t.match(new RegExp(`^(?:(${APP})(?:으로|로|에서)?\\s+)?(.{1,20}?)\\s?${TO}\\s+(?:(${APP})(?:으로|로|을|를)?\\s*)?(?:좀\\s*)?${SEND}$`));
  if (m && AHEAD.test(m[2]) && !/(라고|다고|자고|냐고)\s/.test(m[2])) return null; // "기차 시간 찾아서 딸한테 카톡 보내 줘"의 받는 분은 "기차 시간 찾아서 딸"이 아니다
  if (m && !/(라고|다고|자고|냐고)\s/.test(m[2]) && (m[1] || m[3] || /답장|답해|톡|문자|메시지/.test(t))) return { do: 'send', who: person(m[2]), text: null, app: kind(m[1] ?? m[3] ?? (t.match(/카톡|톡|문자/) ?? [])[0]) };
  m = t.match(new RegExp(`^(.+(?:라고|다고|자고|냐고))\\s+(\\S{1,12}?(?:\\s?\\S{1,6})?)\\s?${TO}\\s+(?:(${APP})(?:으로|로|을|를)?\\s*)?(?:좀\\s*)?${SEND}$`, 's')); // "도착했다고 딸한테 카톡 보내 줘"
  if (m && words(m[1]) && !/^(뭐|뭐라|무엇)$/.test(words(m[1])) && !new RegExp(TO).test(m[1])) return { do: 'send', who: person(m[2]), text: words(m[1]), app: kind(m[3] ?? m[2].match(/^(카카오톡|카톡|톡|문자)(?=(으로|로)?\s)/)?.[1]) };
  m = t.match(/^(\S{2,12})에\s+(.+(?:라고|다고|자고|냐고))\s*(?:답장|답)(?:을|를)?\s*(?:좀\s*)?(?:해|보내)\s?(?:줘|줘요|주세요|줄래)?$/s);
  if (m && words(m[2]) && /(병원|의원|치과|미용실|복지관|관리실|센터|단톡|톡방|족방|모임)$/.test(m[1]) && !/^(못\s|안\s|잘\s|막\s|방금\s|곧\s)?(있|없|왔|와|갔|가|간|도착|나왔|다녀|들렀|들러|탔|입원|자리)/.test(m[2])) return { do: 'send', who: tidy(m[1]), text: words(m[2]), app: null };
  m = t.match(/^(.+(?:라고|다고|자고|냐고))\s*(?:답장|답)(?:을|를)?\s*(?:좀\s*)?(?:해|보내)\s?(?:줘|줘요|주세요|줄래)?$/s);
  if (m && /(^|\s)(뭐|무엇이)라고$/.test(m[1])) return null;
  if (m && words(m[1])) return { do: 'reply', text: words(m[1]) };
  if (/^(?:(?:카카오톡|카톡|문자|메시지)(?:에|으로|로)?\s+)?(답장|답)(을|를)?\s*(좀\s*)?(하고\s?싶어|할래|할게|해|보내)\s?(줘|줘요|주세요|줄래)?(요)?$/.test(t)) return { do: 'reply', text: null };
  if (new RegExp(`^(${APP})(?:을|를)?\\s*(?:좀\\s*|하나\\s*)*(보내|보낼|쓸|쓰고)\\s?(줘|줘요|주세요|줄래|줄래요|래|래요|게|게요|고\\s?싶어|고\\s?싶어요|싶어|싶어요)?$`).test(t)) return { do: 'send', who: null, text: null, app: kind(t) };
  m = t.match(/^(.{1,12}?)(?:한테서|에게서|한테|에게)\s?(?:뭐|뭐가|연락|새로|혹시)?\s?(?:온\s?(?:거|것|게)?\s?)?(?:좀\s?)?(?:왔어|왔니|왔나|왔는지|있어|있나|있니)(?:요)?$/);
  if (m && !/^(나|내|누구|저)$/.test(m[1].trim())) return { do: 'read', who: tidy(m[1]), app: null };
  if (/읽지\s?(마|말)|그만|안\s?읽어|읽어\s?주지\s?(마|말)|는\s?(법|방법)|(도|면)\s?(안\s?)?(돼|되나|되지|될까)|어떡|왜\s|요금|비밀\s?번호/.test(t)) return null;
  if (/인증\s?번호/.test(t) && /(읽|뭐|왔|알려|불러|찾)/.test(t) && !/(알려|불러|보내|가르쳐|말해)\s?(달라|달래)/.test(t)) return { do: 'read', who: null, app: null, find: 'code' };
  const app = t.match(new RegExp(APP));
  if (app && /(읽|왔|온\s?(거|것|게)|확인|있어|있나|있니|뭐래|안\s?본|안\s?읽은|들려|알려)/.test(t) && !/(보내|오면|올\s?때|열어|켜)/.test(t)) {
    const w = t.match(/^(.{1,20}?)\s?(?:한테서|에게서|한테|에게|께|이|가)\s?(?:온|보낸|왔)/);
    const v = !w && t.match(new RegExp(`^(.{1,20}?)(?:에서\\s?온|에서|의)?\\s(?:${APP})(?:이|가|을|를)?\\s?(?:온\\s?(?:거|것)\\s?)?(?:좀\\s)?(?:읽|봐|왔|확인|있|뭐래)`));
    if (v && !/(새|새로|온|읽은|본|방금|아까|오늘|어제|마지막|최근|혹시|나|내|는지|전부|다|모든|밀린)$/.test(v[1])) { const n = v[1].replace(/\s?(한테서|에게서|한테|에게)$/, ''); return { do: 'read', who: /^(누구|누가|어디)$/.test(n.trim()) ? null : tidy(n), app: kind(app[0]), maybe: n === v[1] }; }
    return { do: 'read', who: w && !new RegExp(`^(새|새로|방금|아까|오늘|혹시|나|내)?\\s?(${APP})?$`).test(w[1]) ? tidy(w[1]) : null, app: kind(app[0]) };
  }
  m = t.match(/^(.{1,20}?)\s?(이|가|한테서|에게서|한테|에게)\s?(보낸|온)\s?(거|것|게|말|글)\s?(좀\s?)?(읽|봐|확인|알려|들려)/);
  if (m && !/^(새로|방금|아까|오늘)$/.test(m[1])) return { do: 'read', who: tidy(m[1]), app: null, soft: true };
  m = t.match(/^(.{1,20}?)(이|가)\s?(뭐래|뭐라고\s?(했어|보냈어|왔어|해))(요)?$/);
  if (m) return { do: 'read', who: tidy(m[1]), app: null, soft: true };
  return null;
}

const norm = (s) => (s ?? '').replace(/[\s.,()♥❤~!·]/g, '').replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').toLowerCase();
const bare = (s) => norm(s).replace(/(님|씨)$/, '');
/** 이름이 똑같은 것을 먼저, 없으면 이름을 품은 것 */
export function match(list, who, name = (x) => x.who) {
  const w = bare(who); if (!w) return [];
  const same = list.filter((x) => bare(name(x)) === w);
  if (same.length) return same; if (w.length < 2) return [];
  const has = list.filter((x) => bare(name(x)).includes(w)); const g = w.replace(/(단톡|톡)?방$/, ''); return has.length || g === w || g.length < 2 ? has : list.filter((x) => x.group && bare(name(x)).includes(g)); // "가족방"은 "우리 가족"을 찾는다
}
export const appName = (t) => (t.kind === 'kakao' ? '카카오톡' : t.kind === 'sms' ? '문자' : t.app);

/** 얼마 전인지 귀로 듣기 좋게 */
export function ago(ms, now) {
  const m = Math.floor((now - ms) / 60000);
  if (m < 1) return '방금'; if (m < 60) return `${m}분 전`; if (m < 1440) return `${Math.floor(m / 60)}시간 전`; return `${Math.floor(m / 1440)}일 전`;
}
/** 돈이나 링크로 꾀는 글처럼 보이면 조심하라는 말, 아니면 null. 안전하다는 말은 절대 하지 않는다. */
export function suspect(t) {
  const link = /https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|kr|me|ly|gl|xyz|top|shop|link|cc|info)(?:\/|\b)/i.test(t);
  const ask = /(송금|이체|입금|계좌|상품권|기프트\s?카드|돈\s?(좀|을)?\s?(보내|빌려)|인증\s?번호\s?(좀\s?)?(알려|보내|불러)|비밀\s?번호|신분증|앱\s?(을\s?)?(설치|깔))/.test(t);
  const lure = /(검찰|경찰|금융감독|국세청|법원|공단|정부\s?24|지원금|환급|미납|과태료|벌금|택배|배송|주소\s?(불명|오류|확인)|당첨|결제\s?(완료|승인)|해외\s?(결제|승인)|청첩장|부고|(폰|휴대폰|핸드폰|액정).{0,8}(고장|깨|파손|잃))/.test(t);
  const beg = /(기프트\s?카드|상품권).{0,15}(보내|사서|사다|번호)|인증\s?번호.{0,6}(알려|보내|불러)|(\d|[일이삼사오육칠팔구십백천])\s?만\s?원.{0,6}(보내|빌려|부쳐|이체|송금)|(폰|액정).{0,12}(고장|깨|파손|잃).{0,25}(번호|답장)|(검찰|경찰|금융감독).{0,25}(명의|범죄|연루|수사)/.test(t);
  if (beg || link && (ask || lure) || ask && lure) return '조심하세요. 돈이나 정보를 노리는 글일 수 있어요. 주소를 누르거나 돈을 보내기 전에, 원래 알던 번호로 직접 전화해서 확인하세요. 1 1 8번에 물어보셔도 돼요.';
  if (link) return '인터넷 주소가 들어 있어요. 저는 열지 않았어요. 아는 곳이 아니면 누르지 마세요.';
  return null;
}
/** 한 대화를 한 번에 들을 글로. 새 메시지만, 많으면 마지막 다섯 개. */
/** 휴대폰 설정 때문에 내용이 알림에 안 나오는 경우 */
export const hidden = (t) => t.items.length > 0 && t.items.filter((x) => x.from !== '나').every((x) => /메시지가\s?(도착|왔)|내용(이|을)?\s?숨|숨겨진|^새 메시지$/.test(x.text));
export function tell(t, since, now) {
  let l = t.items.filter((x) => x.from !== '나' && x.time > since); if (!l.length) l = t.items.filter((x) => x.from !== '나').slice(-1);
  const cut = l.length > 5 ? `앞의 ${l.length - 5}개는 건너뛰고, ` : ''; l = l.slice(-5);
  let last = null; const body = l.map((x) => { const head = t.group && x.from !== last ? `${josa(x.from, '이/가')}, ` : ''; last = x.from; return `${head}${x.text}`; }).join('. ');
  return `${t.group ? `${t.who} 방` : t.who}, ${ago(l.at(-1).time, now)}. ${cut}${body}${body.match(/[.?!]$/) ? '' : '.'}${suspect(l.map((x) => x.text).join(' ')) ? ` ${suspect(l.map((x) => x.text).join(' '))}` : ''}`;
}

const shown = (l) => (l ?? '').split(/[,\n]/)[0].trim();
/**
 * 카카오톡의 "공유할 친구 고르기" 화면을 대신 누른다. 사용자가 받는 사람과 내용을 확인한 뒤에만 부른다.
 * 이름이 정확히 하나로 정해지지 않으면 아무에게도 보내지 않는다.
 * @returns {Promise<{ok:boolean|null, why?:string, near?:string[]}>} ok가 null이면 보냈는지 알 수 없음
 */
export async function kakaoSend(dev, who, text, { check = () => {}, press = () => {} } = {}) {
  // 그만이라고 하시면 다음 손짓부터 하지 않는다
  const phone = { share: (...a) => { check(); return dev.share(...a); }, tap: (...a) => { check(); return dev.tap(...a); }, type: (...a) => { check(); return dev.type(...a); }, look: () => { check(); return dev.look(); } };
  let s = await phone.share('com.kakao.talk', text);
  if (!s) return { ok: false, why: 'noapp' };
  if (s.self) return { ok: false, why: 'screen' };
  const rows = () => s.items.filter((e) => e.tap && e.role !== '입력칸' && !e.password && shown(e.label));
  const exact = () => {
    const hit = rows().filter((e) => bare(shown(e.label)) === bare(who)); if (hit.length < 2) return hit;
    // 같은 이름이 친구와 채팅방에 함께 나오면 친구 쪽 하나만 고른다
    let part = ''; const friends = []; for (const e of s.items) { if (e.role === '글' && /^(친구|채팅|대화|즐겨찾기|최근)/.test(e.label)) part = e.label; else if (hit.includes(e) && /^친구/.test(part)) friends.push(e); }
    return friends.length === 1 ? friends : hit;
  };
  // 목록에 보이는 이름만으로는 같은 이름이 또 있는지 모르므로, 찾기 칸이 있으면 늘 이름으로 찾는다
  let box = s.items.find((e) => e.role === '입력칸' && !e.password);
  if (!box) { const b = rows().find((e) => /^(검색|찾기|통합검색|친구 검색)/.test(e.label.replace(MAYBE, ''))); if (b) { s = await phone.tap(b.id); box = s.items.find((e) => e.role === '입력칸' && !e.password); } }
  if (box) s = await phone.type(box.id, who);
  let hit = exact();
  for (let i = 0; i < 4 && !hit.length; i++) { await wait(500); s = await phone.look(); hit = exact(); } // 목록이 늦게 뜨는 휴대폰이 있다
  if (hit.length !== 1) return { ok: false, why: hit.length ? 'many' : 'none', near: hit.length ? [] : [...new Set(match(rows(), who, (e) => shown(e.label)).map((e) => shown(e.label)))].slice(0, 3) };
  s = await phone.tap(hit[0].id);
  let pressed = false;
  for (let i = 0; i < 2; i++) {
    const go = s.items.find((e) => e.tap && !e.disabled && /^(확인|전송|보내기|공유하기|공유)(\s|,|\(|\d|$)/.test((e.label ?? '').replace(MAYBE, ''))); if (!go || pressed && !/공유|고르기|선택/.test(s.items.map((e) => e.label).join(' '))) break;
    if (!norm(s.items.map((e) => `${e.label} ${e.value ?? ''}`).join(' ')).includes(bare(who))) return { ok: false, why: 'screen' };
    check(); press(); s = await dev.tap(go.id); pressed = true;
  }
  if (!pressed) return { ok: false, why: 'screen' };
  const head = norm(text).slice(0, 20);
  return { ok: s.items.some((e) => e.role !== '입력칸' && norm(e.label).includes(head)) ? true : null };
}
/** 번호를 알려 달라거나 링크를 누르라는 연락은 사기일 때가 많다. AI가 없어도 바로 막아 드린다 */
export function trap(text) {
  const t = text.trim(); if (parse(t)?.do === 'send') return null;
  if (/(라고|다고|자고|냐고)\s?.{0,20}(해|보내|전해|물어봐|말해|전화해|눌러)(\s?(줘|주세요))?[.!?]?$/.test(t)) return null; // 남에게 전해 달라는 말
  if (!/온\s?(거|것)|바꾸|바꿔|틀렸|몰라|없어|까먹|잊어|안\s?와|재전송|읽어/.test(t) && /(비밀\s?번호|비번|인증\s?번호|카드\s?번호|주민\s?(등록\s?)?번호|보안\s?카드|오티피|OTP)/i.test(t) && /달라|달래|(알려|불러|말해|보내|가르쳐)\s?(줘도|주면|드려도|도)|면\s?안\s?(돼|되)|도\s?(돼|되|괜찮)/.test(t)) return '아니요, 누구에게도 알려 주지 마세요. 은행과 경찰, 카카오톡은 비밀번호나 인증번호를 물어보지 않아요. 가족이 달라고 해도 그 가족에게 직접 전화해서 확인하세요. 이미 알려 주셨으면 바로 112에 전화하세요.';
  if (/(문자|카톡|카카오톡|메시지|링크|주소)/.test(t) && /사기|피싱|스미싱|(진짜|가짜|정말)\s?(야|인가|일까|이야|인지|맞|예요|인가요)|눌러도|누르면\s?안|눌러\s?봐도|열어도\s?(돼|되)/.test(t) && !/읽어\s?(줘|주세요|봐)[.!?]?$/.test(t)) return '잘 모르는 번호로 온 문자의 링크는 누르지 마세요. 택배, 벌금, 부고처럼 급해 보여도 사기일 때가 많아요. 진짜인지는 그 회사나 보낸 분께 직접 전화해서 확인하세요. 내용이 궁금하시면 문자 읽어 줘라고 말씀하세요.';
  return null;
}
/** 이미 보낸 것을 되돌려 달라는 말 */
export function undo(text) {
  return /^(방금|아까|좀\s?전에|잘못)?\s?(엄마|아빠|[가-힣]{1,8}(한테|에게))?\s?(내가\s?)?(보낸|잘못\s?보낸)\s?(거|것|카톡|카카오톡|톡|문자|메시지)\s?(을|를|좀)?\s?(다시\s?)?(취소|지워|삭제|회수|되돌려)\s?(해\s?)?(줘|주세요|줄래|돼|되나)?[.!?]?$|^(카톡|카카오톡|문자|메시지)\s?(보낸\s?거\s?|보내기\s?)?(취소|회수)\s?해?\s?(줘|주세요)?[.!?]?$/.test(text.trim()) ? '이미 보낸 메시지는 제가 되돌리지 못해요. 카카오톡은 보낸 지 오래되지 않았으면 직접 지우실 수 있어요. 대화방에서 그 메시지를 길게 누르고 삭제를 고른 다음, 모든 대화 상대에게서 삭제를 고르세요. 문자는 되돌릴 수 없어요.' : null;
}
