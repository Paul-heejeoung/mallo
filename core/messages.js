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
  return tidy(m[2].endsWith('라고') ? m[1] : m[1] + m[2][0]) || null;
}

/** "지금 간다고 해", "늦는다고 보내 줘"처럼 시키는 말이 붙었으면 보낼 말만 남긴다 */
export function told(s) {
  const m = tidy(s).match(/^(.+(?:라고|다고|자고|냐고))\s*(?:좀\s*)?(?:해|말해|전해|보내|써|적어|답해|답장해)\s?(?:줘|줘요|주세요|줄래)?(?:요)?[.!]?$/s);
  return (m && words(m[1])) || tidy(s);
}
/** 메시지에 대한 부탁이면 무엇을 할지, 아니면 null */
/** 남에게 말로를 알려 줄 때 보내는 글. 설치가 막힌 휴대폰과 아이폰에서도 되는 체험판을 보낸다 */
export const INVITE = '화면을 안 봐도 쓰는 무료 AI 비서 말로예요. 설치 없이 해 볼 수 있어요. https://paul-heejeoung.github.io/mallo/try/';
export function parse(text) {
  const inv = text.trim().match(/^(.{1,20}?)\s?(?:한테|에게|께)\s?(?:이\s?앱(?:\s?(?:주소|링크))?|말로\s?앱(?:\s?(?:주소|링크))?|말로를|말로\s?(?:주소|링크))\s?(?:을|를)?\s?(?:좀\s?)?(?:알려|소개|추천|보내|공유)\s?(?:해\s?)?(?:줘|줘요|주세요|줄래|줄래요)[.!?]*$/);
  if (inv) return { do: 'send', who: tidy(inv[1]), text: INVITE, app: null };
  if (/톡백|코레일\s?톡|카카오\s?(맵|택시|뱅크|페이|티)|지워|지우|삭제|차단|글자|크게|작게|어떻게|방법|설정/.test(text) && !/라고|다고|자고|냐고/.test(text)) return null;
  const t = text.trim().replace(/[.!?~]+$/, '').replace(/^(음|저기|말로야|그럼|그러면|이제)\s+/, '');
  let m = t.match(new RegExp(`^(?:(${APP})(?:으로|로|에서)?\\s+)?(.{1,20}?)\\s?${TO}\\s+(?:(${APP})(?:으로|로|을|를)?\\s+)?(.+(?:라고|다고|자고|냐고))\\s*(?:(${APP})(?:으로|로|을|를)?\\s*)?(?:${SEND}|(?:물어봐|말해|얘기해|해)\\s?(?:줘|줘요|주세요|줄래)(?:요)?)$`, 's'));
  if (m) { const w = words(m[4]); if (w && !/^(뭐|뭐라|무엇)$/.test(w)) return { do: 'send', who: tidy(m[2]), text: w, app: kind(m[1] ?? m[3] ?? m[5]) }; }
  m = t.match(new RegExp(`^(?:(${APP})(?:으로|로|에서)?\\s+)?(.{1,20}?)\\s?${TO}\\s+(?:(${APP})(?:으로|로|을|를)?\\s*)?(?:좀\\s*)?${SEND}$`));
  if (m && (m[1] || m[3] || /답장|답해|톡|문자|메시지/.test(t))) return { do: 'send', who: tidy(m[2]), text: null, app: kind(m[1] ?? m[3] ?? (t.match(/카톡|톡|문자/) ?? [])[0]) };
  m = t.match(/^(.+(?:라고|다고|자고|냐고))\s*(?:답장|답)(?:을|를)?\s*(?:좀\s*)?(?:해|보내)\s?(?:줘|줘요|주세요|줄래)?$/s);
  if (m && words(m[1])) return { do: 'reply', text: words(m[1]) };
  if (/^(?:(?:카카오톡|카톡|문자|메시지)(?:에|으로|로)?\s+)?(답장|답)(을|를)?\s*(좀\s*)?(하고\s?싶어|할래|할게|해|보내)\s?(줘|줘요|주세요|줄래)?(요)?$/.test(t)) return { do: 'reply', text: null };
  if (new RegExp(`^(${APP})(?:을|를)?\\s*(?:좀\\s*|하나\\s*)*(보내|보낼|쓸|쓰고)\\s?(줘|줘요|주세요|줄래|줄래요|래|래요|게|게요|고\\s?싶어|고\\s?싶어요|싶어|싶어요)?$`).test(t)) return { do: 'send', who: null, text: null, app: kind(t) };
  m = t.match(/^(.{1,12}?)(?:한테서|에게서|한테|에게)\s?(?:뭐|뭐가|연락|새로|혹시)?\s?(?:온\s?(?:거|것|게)?\s?)?(?:좀\s?)?(?:왔어|왔니|왔나|왔는지|있어|있나|있니)(?:요)?$/);
  if (m && !/^(나|내|누구|저)$/.test(m[1].trim())) return { do: 'read', who: tidy(m[1]), app: null };
  if (/인증\s?번호/.test(t) && /(읽|뭐|왔|알려|불러|찾)/.test(t)) return { do: 'read', who: null, app: null, find: 'code' };
  const app = t.match(new RegExp(APP));
  if (app && /(읽|왔|온\s?(거|것|게)|확인|있어|있나|있니|뭐래|안\s?본|안\s?읽은|들려|알려)/.test(t) && !/(보내|오면|올\s?때|열어|켜)/.test(t)) {
    const w = t.match(/^(.{1,20}?)\s?(?:한테서|에게서|한테|에게|께|이|가)\s?(?:온|보낸|왔)/);
    const v = !w && t.match(new RegExp(`^(.{1,20}?)(?:에서\\s?온|에서|의)?\\s(?:${APP})(?:이|가|을|를)?\\s?(?:온\\s?(?:거|것)\\s?)?(?:좀\\s)?(?:읽|봐|왔|확인|있|뭐래)`));
    if (v && !/(새|새로|온|읽은|본|방금|아까|오늘|어제|마지막|최근|혹시|나|내|는지|전부|다|모든|밀린)$/.test(v[1])) return { do: 'read', who: tidy(v[1]), app: kind(app[0]), maybe: true };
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
  return same.length ? same : w.length < 2 ? [] : list.filter((x) => bare(name(x)).includes(w));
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
  if (link && (ask || lure) || ask && lure) return '조심하세요. 돈이나 정보를 노리는 글일 수 있어요. 주소를 누르거나 돈을 보내기 전에, 원래 알던 번호로 직접 전화해서 확인하세요. 1 1 8번에 물어보셔도 돼요.';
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
