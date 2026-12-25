// 말로가 직접 못 하는 일을, 휴대폰이 이미 가진 화면(전화, 문자, 연락처, 시계, 길 안내)으로 이어 준다.
// 걸고 보내는 마지막 버튼은 언제나 본인이 누르신다. 번호와 고르신 이름은 AI에 보내지 않고, 어디에도 적어 두지 않는다.
import { josa } from './text.js';
import { PEOPLE } from './names.js';
import { parse, told } from './messages.js';
import * as alarms from './alarms.js';
import { cityIn } from './skills.js';
import { wait } from './speaker.js';
import { Cancelled } from './agent.js';

// ── 번호 ─────────────────────────────────
const DIGIT = { 공: 0, 영: 0, 빵: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
const RUN = '(?:\\+82[\\s-]?)?[\\d공영빵일이삼사오육륙칠팔구](?:[\\s.\\-)(]{0,3}(?:에\\s|다시\\s)?[\\d공영빵일이삼사오육륙칠팔구]){2,13}';
/** 말 속의 전화번호. 숫자로 적혔거나 "공일공 일이삼사"처럼 불러 주신 것. {num, bad, at, len} */
export function number(t) {
  const m = t.match(new RegExp(`(?<![\\d가-힣-])${RUN}(?![\\d-])`)) ?? t.match(new RegExp(`(?<![\\d가-힣-])${RUN}`)); if (!m) return null;
  let raw = m[0]; if (!/\d/.test(raw)) { // 우리말로만 부르신 것은 말끝의 "이", "일"까지 숫자로 듣지 않게, 번호가 되는 데서 끊는다
    const w = t.slice(m.index + raw.length); if (/^[가-힣]/.test(w) && !/^(으로|로|번|에|한테|의)/.test(w)) return null;
  }
  const num = raw.replace(/^\+82[\s-]?/, '0').replace(/[^\d공영빵일이삼사오육륙칠팔구]/g, '').replace(/[^\d]/g, (c) => DIGIT[c]);
  return { num, bad: !good(num), at: m.index, len: raw.length };
}
/** 걸 수 있는 번호의 모양인지. 하나 빠졌거나 더 들어간 번호로 남에게 걸지 않게 한다 */
export const good = (n) => /^(010\d{8}|01[16789]\d{7,8}|02\d{7,8}|0[3-6][1-5]\d{7,8}|070\d{8}|080\d{7}|050\d{8,9}|0[36]0\d{7,8}|1[3-9]\d{6}|1\d{2}|[2-9]\d{6,7})$/.test(n);
/** 귀로 듣기 좋게 띄운 번호. 휴대폰 번호는 소리 내지 않는다 */
export function spell(n) {
  if (/^01/.test(n)) return null;
  const p = /^02/.test(n) ? [2, n.length - 6 > 0 ? n.length - 4 : n.length] : /^0/.test(n) ? [3, n.length - 4] : n.length > 4 ? [n.length - 4] : [];
  return [0, ...p].map((a, i, l) => [...n.slice(a, l[i + 1])].join(' ')).filter(Boolean).join(', ');
}

// ── 콜택시. 공식 쪽에서 확인한 번호만 적는다 ──
export const BOK = { num: '16004477', where: '서울', name: '시각장애인 복지콜' }, GG = { num: '16660420', where: '경기도', name: '교통약자 콜택시' };
const GYEONGGI = /경기|수원|성남|분당|판교|고양|일산|용인|부천|안산|안양|평택|의정부|파주|김포|화성|동탄|남양주|양평|구리|하남|광명|시흥|군포|오산|이천|안성|의왕|여주|양주|동두천|과천|가평|연천|포천/;
export const taxi = (city) => (/서울/.test(city) ? BOK : GYEONGGI.test(city) ? GG : null);
/** 그 밖의 도와 시군. 콜택시 번호는 모르지만 지역 이름인 것은 안다 */
const PLACES = /충청[남북]?도|전라[남북]?도|경상[남북]?도|강원|충북|충남|전북|전남|경북|경남|동해|태백|삼척|홍천|횡성|영월|평창|정선|철원|화천|양구|인제|고성|양양|제천|보은|옥천|영동|증평|진천|괴산|음성|단양|공주|보령|서산|논산|계룡|당진|금산|부여|서천|청양|홍성|예산|태안|정읍|남원|김제|완주|진안|무주|장수|임실|순창|고창|부안|나주|광양|담양|곡성|구례|고흥|보성|화순|장흥|강진|해남|영암|무안|함평|영광|장성|완도|진도|신안|김천|영주|영천|상주|문경|경산|의성|청송|영양|영덕|청도|고령|성주|칠곡|예천|봉화|울진|울릉|군위|통영|사천|밀양|의령|함안|창녕|남해|하동|산청|함양|거창|합천/;
/** 말에 든 지역 이름. "경기도 광주"를 전라도 광주로 듣지 않는다 */
const area = (s) => { const c = cityIn(s); return /경기/.test(s) && !(c && taxi(c)) ? '경기도' : c ?? s.match(GYEONGGI)?.[0] ?? s.match(PLACES)?.[0] ?? null; };
const placed = (w) => /^경기(도|권)?$/.test(w) || [w, w.replace(/(특별자치시|특별자치도|특별시|광역시|시|군|도)$/, '')].some((x) => [cityIn(x), x.match(GYEONGGI)?.[0], x.match(PLACES)?.[0]].includes(x)); // 낱말 하나가 통째로 지역 이름인지

// ── 길동무: 화면 낭독기로 듣게 만든 길 안내 홈페이지. 가입도 키도 없다 ──
const GIL = 'https://gildongmu.dodoplanet.space/ko';
export const gil = (to) => (to ? `${GIL}?q=${encodeURIComponent(to)}` : `${GIL}?panel=nearby`);

const GO = '(?:줄\\s?수\\s?있(?:어|나|니|을까)|주실\\s?수\\s?있(?:어|나|으세)|주시겠어|주겠니|줘|줘요|주세요|주실래요|주십시오|줄래|줄래요|주라|주이소|봐|봐요|봐\\s?줘|다오|드려)?(?:요)?';
const SOFT = '(?:(?:좀|한\\s?통|한\\s?번|한번|빨리|얼른|지금|바로|당장|다시|직접|제발)\\s?)*';
/** 시키시는 말만. "전화하지 마", "전화했어"는 아니다 */
const DIAL = `(?:걸어|걸|해|연결해|연결|연결시켜|시켜|넣어|때려|부탁해|부탁)\\s?${GO}|(?:할|걸)(?:래|게|란다)(?:요)?|하자|걸자|(?:하|걸)고\\s?싶(?:어|은데|네|다)(?:요)?|해야\\s?(?:돼|되는데|하는데|해|겠어|겠다|겠는데|됩니다|합니다)(?:요)?`; // "전화해야 되나"는 묻는 말이다
const CALL = new RegExp(`^(.*?)\\s?(영상\\s?)?(?:전화|통화)(?:를|을|로|좀)?\\s?${SOFT}(${DIAL})?$`);
const TO = '(?:한테로|에게로|한테다|한테|에게다|에게|께|쪽으로|으로|로|에다|에|이랑|랑|하고|와|과)';
/** 때맞춰 해 달라는 말. 걸어 드리지는 못하지만 그때 알려 드릴 수는 있다 */
const LATER = /(\d{1,2}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두)\s?시(\s|에|쯤|반|$)|오전|오후|내일|모레|글피|이따|나중에|매일|날마다|저녁에|아침에|점심에|밤에|요일|(\d+|한|두|세|반|십|이십|삼십)\s?(분|시간)\s?(뒤|후|있다|이따)|(끝나|도착하|오|가|되)면\s/;
const OPEN = /^((말로|말로야|저기|저기요|음|어|아|아이고|그럼|그러면|이제|그냥|혹시|있잖아|미안한데|아니|응|네|야|자)[,.]?\s+)+/, NOW = /^((지금\s?바로|지금|바로|빨리|얼른|당장|오늘|좀|제발)\s+)+/;
const clean = (t) => t.trim().replace(/[.!?~…]+$/, '').trim().replace(OPEN, '').replace(NOW, '');

/** 전화와 문자를 받으실 분의 이름으로 쓸 수 있는 말인지 */
const THAT = /^(그|이|저|방금|아까|거기|여기|저기|그쪽|그\s?사람|그분|누구|누군가|아무나|아무|마지막|최근|부재중|모르는)(\s|$|번호|쪽|분|곳)|(온|왔던|걸려\s?온|했던|찾은|알려\s?준|말한)\s?(번호|전화|데|곳|사람|분)?$/;
const person = (s) => s.trim().replace(/\s?(핸드폰|휴대폰|휴대\s?전화|전화|폰|집\s?전화)?\s?(번호)?$/, '').trim();

/** 이 기기에 그 화면이 있는지. 웹 버전(tel)은 누르시면 걸리는 버튼만 드릴 수 있다 */
const can = (w, pf) => { const o = pf.outside; return !o ? false : w.do === 'sms' ? !!o.sms : w.do === 'light' ? !!(o.light || pf.eyes?.snap) : w.do === 'near' || w.do === 'way' ? !!(pf.openUrl || pf.link) : !!(o.dial || o.tel); };
/**
 * 휴대폰의 다른 화면으로 이을 부탁인지. 말 전체가 그 부탁일 때만 받는다. pf를 주면 그 기기에서 되는 것만 받는다.
 * @returns {null | {do:'call'|'sms'|'taxi'|'near'|'way'|'light', who?:string|null, num?:string|null, text?:string|null, bad?:boolean}}
 */
export function wants(text, pf = null) {
  const t = clean(text); if (!t || t.length > 60 || /\n/.test(t)) return null;
  const w = taxiOf(t) ?? smsOf(t) ?? callOf(t) ?? lightOf(t, text) ?? wayOf(t);
  return w && (!pf || can(w, pf)) ? w : null;
}
function callOf(t) {
  if (!/전화|통화/.test(t) || /(라고|다고|자고|냐고)(\s|$)/.test(t)) return null;
  const back = t.match(new RegExp(`^(전화|통화)(?:를|좀)?\\s?${SOFT}(?:${DIAL})\\s+(.{1,16}?)\\s?(한테|에게|께|에|로|으로)$`)); if (back) t = `${back[2]}${back[3]} 전화해 줘`; // "전화해 줘 엄마한테"
  const m = t.match(CALL); if (!m) return null;
  const talk = /(카톡|카카오톡)(으로|로)?(\s|$)/, more = m[2] ? { other: '영상 통화' } : talk.test(m[1]) ? { other: '카카오톡 전화' } : {}, did = !!m[3], left = m[1].replace(talk, ' ').replace(new RegExp(`\\s?${SOFT}$`), '').replace(/\s+/g, ' ').trim();
  if (!left) return did ? { do: 'call', who: null, num: null, ...more } : null; // "전화"라고만 하시면 무슨 뜻인지 모른다
  if (LATER.test(`${left} `)) return did ? { do: 'call', later: left } : null;
  const n = number(left);
  if (n) { const head = left.slice(0, n.at).trim(), rest = left.slice(n.at + n.len).trim(); return !new RegExp(`^(번호|번)?\\s?${TO}?$`).test(rest) || head && !/^(번호|전화번호|이\s?번호)?$/.test(head) && !new RegExp(`(번호|인|은|는)$`).test(head) ? null : { do: 'call', who: null, num: n.num, bad: n.bad, ...more }; }
  const p = left.match(new RegExp(`^(.{1,20}?)\\s?(${TO})$`)), bare = !p && did && new RegExp(`^((우리|내|큰|작은|막내|둘째|셋째|첫째)\\s?)*(${PEOPLE})(님)?$`).test(left) ? left : null; if (!p && !bare) return null;
  let who = person((p ? p[1] : bare).replace(NOW, ''));
  if (!who || /(고|서|면|가|이|은|는|을|를|지|줘|요)\s|\d/.test(`${who} `) && !/^(엄마|아빠|우리|내|큰|작은)\s/.test(who) || /^(내|제|나|저)(가)?$|(^|\s)(안|못)$|때문|왜|언제|어떻게/.test(who)) return null;
  if (p && /^(에|로|으로)$/.test(p[2]) && /(^(말|손|이걸|무료|공짜|직접|영어|블루투스|이어폰|유선|인터넷|보이스톡|페이스톡)|스피커|스피커폰|목소리)$/.test(who)) return null; // "스피커폰으로 전화해 줘"의 스피커폰은 받는 분이 아니다
  return { do: 'call', who: THAT.test(who) ? null : who, num: null, ...(THAT.test(who) ? { that: true } : {}), ...more };
}
/** 번호로 보내는 문자, 문자 쓰기. 이름으로 보내는 것은 messages.js가 알아듣는다 */
function smsOf(t) {
  if (!/문자|메시지|메세지|보내|카톡/.test(t)) return null;
  const n = number(t);
  if (n && !/(라고|다고|자고|냐고).*$/.test(t.slice(0, n.at))) {
    const rest = t.slice(n.at + n.len).replace(/^\s?(번호|번)?\s?(으로|로|에다|에|한테|에게|께)?\s?/, ''), head = t.slice(0, n.at).trim(); if (head && !/^((문자|메시지|메세지|카톡|카카오톡)(를|을|으로|로)?|번호)$/.test(head)) return null;
    const p = parse(`${head ? `${head} ` : ''}받는분한테 ${rest.replace(/(쓰고\s?싶어|써|쓸래|쓸게|작성해)(\s?(줘|주세요|줄래))?(요)?$/, '보내 줘')}`);
    return p?.do === 'send' && p.who === '받는분' ? { do: 'sms', who: null, num: n.num, bad: n.bad, text: p.text, ...(p.app === 'kakao' ? { kakao: true } : {}) } : null;
  }
  const w = t.match(new RegExp(`^(?:(.{1,16}?)(?:한테|에게|께)\\s)?(?:새\\s?)?(?:문자|메시지|메세지)(?:를|을)?\\s?(?:좀\\s?|하나\\s?)*(?:써|쓰기|쓸래|쓸게|쓰자|쓰고\\s?싶어|작성해|작성하기)\\s?${GO}$`)); // "엄마한테 문자 써 줘"
  return w ? { do: 'sms', who: w[1] ? person(w[1].replace(NOW, '')) : null, num: null, text: null } : null;
}
// 콜택시 앞에 붙이시는 말. 지역은 번호를 고르는 데 쓰고, 가실 곳은 전화를 받는 분께 직접 말씀하신다
const CAB = '(?=(?:시각|장애인|교통|복지|생활|이동|장콜|콜|택시))', HERE = new RegExp(`^(?:여기|우리\\s?동네|이\\s?동네|(?:이|집)?\\s?근처)(?:에서|에|로|으로)?\\s+${CAB}`);
const BOUND = new RegExp(`^(.{1,20}?)(?:(?:까지|으로|로|에)|(?:까지|으로|로|에)?\\s?(?:갈|가는|가게|가려고|가려는데|가야\\s?(?:돼|해|되는데|하는데|되니까|하니까|돼서|해서)))(?:요)?\\s+${CAB}`), ELSE = /주말|새벽|낮|때$|다음|이번|카카오|카톡|티맵|티머니|우버|타다|앱|어플/;
function taxiOf(t) {
  const l = t.split(/\s+/); let n = 0; while (placed((l[n] ?? '').replace(/(에서|의)$/, ''))) n++;
  const x = l.slice(n).join(' '), b = x.match(HERE) ?? x.match(BOUND); if (b && (LATER.test(`${b[1] ?? ''} ${b[0]}`) || ELSE.test(b[1] ?? ''))) return null;
  const w = cabOf(b ? x.slice(b[0].length) : x); return w && { ...w, ...(b && /복지\s?콜/.test(b[0]) ? { bok: true } : {}), ...(n ? { city: area(l.slice(0, n).join(' ')) } : {}) };
}
function cabOf(t) {
  const m = t.match(new RegExp(`^(?:(?:서울\\s?)?(?:시각\\s?장애인\\s?|장애인\\s?)?)(복지\\s?콜|장콜|콜\\s?택시|택시|생활\\s?이동\\s?(?:지원\\s?)?(?:차량|센터|차)?|(?:교통\\s?약자\\s?)?이동\\s?지원\\s?(?:센터|차량|차))(?:를|을|에|로|한테)?\\s?(?:한\\s?대\\s?)?${SOFT}(?:(?:전화|콜)(?:를|로)?\\s?${SOFT})?(불러|불르|부르고\\s?싶(?:어|은데|다)|부를래|부를게|부르자|부르기|불러야\\s?(?:돼|되|해|하는데)\\S{0,2}|잡아|호출해|호출|해|걸어|연결해|타고\\s?싶(?:어|은데)|필요해)\\s?${GO}(?:\\s\\S{1,8}?(?:로|으로|까지|에)(?:\\s?가게|\\s?갈\\s?거야)?)?$`));
  if (m && !(/^(해|걸어|연결해)/.test(m[2]) && !/전화|콜/.test(t.slice(m[1].length)))) return { do: 'taxi', ...(/복지/.test(m[1]) ? { bok: true } : {}) };
  if (/^(서울\s?)?(시각\s?장애인\s?|장애인\s?)?(복지\s?콜|장콜|콜\s?택시)\s?(전화\s?)?(번호)(가|는|를|좀)?\s?(뭐야|뭐예요|뭐지|몇\s?번이야|알려\s?줘|알려\s?주세요|불러\s?줘|말해\s?줘)?(요)?$/.test(t)) return { do: 'taxi', tell: true, ...(/복지/.test(t) ? { bok: true } : {}) };
  return null;
}
/** "불 켜져 있어?", "방이 어두워?". "불 꺼 줘", "화면이 어두워"는 아니다 */
const ROOM = '(?:(?:지금|여기|이|우리|내|제|아직|혹시)\\s?)*(?:(?:방|거실|부엌|주방|안방|화장실|욕실|현관|사무실|집|작은방|큰방)(?:\\s?안)?(?:에|은|는|이|가|의)?\\s?)?(?:(?:지금|아직|혹시)\\s?)?';
const LIGHT = new RegExp(`^${ROOM}(?:불|전등|형광등|조명|전깃불)(?:이|은|는|가|을|를)?\\s?(?:(?:지금|아직|다|혹시|잘)\\s?)*(?:(?:켜져|꺼져|켜|꺼|들어와)\\s?(?:있어|있나|있니|있는지|있을까|있냐)|(?:켜졌|꺼졌|켰|껐|들어왔)(?:어|나|니|는지|을까|지))(?:요)?(?:\\s?(?:좀\\s?)?(?:봐|알려|확인해|말해|궁금해|모르겠어)\\s?${GO})?$`);
const DARK = new RegExp(`^${ROOM}(?:많이\\s?|좀\\s?)?(?:어두워|어둡나|어둡니|어두운가|어두운지|밝아|밝나|밝니|밝은가|밝은지|환해|환한가|환한지|캄캄해|깜깜해)(?:요)?(?:\\s?(?:좀\\s?)?(?:봐|알려|확인해|말해)\\s?${GO})?$`);
function lightOf(t, raw) {
  if (LIGHT.test(t)) return { do: 'light' };
  return DARK.test(t) && (/방|거실|부엌|주방|화장실|욕실|현관|사무실|집|여기/.test(t) || /(^|\s)지금\s|\?\s*$/.test(raw)) ? { do: 'light' } : null; // "어두워"라고만 하시면 화면 이야기일 수도 있다
}
/** 도시와 도시 사이는 길동무가 아니라 기차와 고속버스의 일이다 */
const CITY = /^(서울|부산|대구|인천|광주|대전|울산|세종|수원|춘천|원주|강릉|속초|청주|충주|천안|전주|익산|군산|목포|여수|순천|포항|경주|구미|안동|창원|김해|진주|거제|제주|서귀포|강원도?|경기도?|충청도?|전라도?|경상도?|제주도|독도|울릉도|미국|일본|중국|유럽|베트남|태국|필리핀|대만|홍콩|호주|캐나다|영국|독일|프랑스|파리|뉴욕|도쿄|오사카|하와이)(시)?$/;
/** 갈 곳 이름만 남긴다. "비 오는데 강남역", "혼자 병원 가야 하는데"에서 앞뒤의 사정을 뗀다 */
/** 갈 곳 뒤에 붙이신 탈것과 형편. "강남역까지 지하철 타고", "강남역 제일 빠른"에서 갈 곳만 남긴다 */
const RIDING = '(?:(?:마을\\s?)?버스|지하철|전철|택시|대중교통|자전거|차)(?:를|을)?\\s?', HOWGO = new RegExp(`(?:^|(?:까지|으로|로|에)?\\s+)(?:(?:${RIDING}(?:타고|으로|로)?|걸어서?|혼자서?|제일|가장|빨리|빠르게|안전하게|쉽게|편하게|빠른|쉬운|편한|안전한|짧은)(?:\\s+|$))+$`), RIDEON = new RegExp(`^(?:${RIDING}(?:타고|으로|로)\\s+)+`);
const spot = (s) => s.replace(/\s?(에|까지|으로|로)?\s?(가야\s?(하는데|되는데|돼|해|하거든|되거든)|가려고(\s?(하는데|해))?|가고\s?싶(은데|어)|갈\s?(건데|거야|거예요|거거든)|가는데)(요)?$/, '').replace(/^.*(는데|은데|한데|인데|니까|아서|어서)\s+(?=\S)/, '').replace(/^((혼자서?|나|나는|저|저는|내가|제가|오늘|내일|모레|이따가?|급하게|급히|처음으로?|걸어서|버스로|지하철로)\s+)+/, '').replace(NOW, '').replace(/^(여기서|지금\s?여기서)\s/, '').trim();
/** "딸이 보낸 주소", "약속 장소"는 이름이 아니다. 어디인지 찾는 것은 AI가 한다 */
const OURS = new RegExp(`^(?:(?:우리|내|저희)\\s?)*((?:집|회사|직장|학교|사무실|친정|시댁|처가|본가)|(?:${PEOPLE})(?:님)?(?:네|의)?\\s?(?:집|댁)|(?:${PEOPLE})네)$`); // 어디인지 저는 모르는 곳. 여쭌다
const UNNAMED = /(^|\s)\S*(보낸|보내\s?준|알려\s?준|말한|말해\s?준|적힌|적은|받은|찍은|찾은|예약한|약속한|사는|다니는|일하는|있는|하는|가던|갔던)\s|(주소|장소|위치|번호|곳|데|마다|부터)$/;
function wayOf(t) {
  if (/고속|시외|공항|관광|기차|케이티엑스|KTX|비행기|배편|표|예매|예약|요금|얼마|분실|두고|막차|첫차/i.test(t)) return null;
  const RIDE = '(?:(?:여기|이|다음|우리\\s?집\\s?앞|집\\s?앞|이번|근처|가까운)\\s?)*(?:정류장(?:에|으로)?\\s?)?(?:[\\w가-힣\\d-]{1,8}\\s?번\\s?)?(?:마을\\s?)?(?:버스|지하철|전철)(?:가|이|는|은)?';
  if (new RegExp(`^${RIDE}\\s?(?:(?:지금|다음|이제|곧)\\s?)*(?:언제\\s?(?:쯤\\s?)?(?:와|오나|오니|올까|온대|도착해|오는지|오지)|몇\\s?분\\s?(?:뒤에|후에|있다가|이따|이따가|있으면)?\\s?(?:남았어|남았나|와|오나|도착해|걸려)|어디(?:쯤)?\\s?(?:왔어|와|오고\\s?있어|왔나)|도착\\s?(?:정보|시간|시각|예정)?(?:을|를|이|은)?(?:\\s?(?:언제야|알려|봐|찾아|확인해|몇\\s?분이야)\\s?${GO})?)(?:요)?(?:\\s?(?:알려|봐|찾아|확인해)\\s?${GO})?(?:\\s정류장에)?$`).test(t)) return { do: 'near' };
  if (new RegExp(`^(?:(?:여기서|제일|가장|이|내)\\s?)*(?:근처|가까운|주변)?\\s?(?:에\\s?|의\\s?)?(?:제일\\s?|가장\\s?)?(?:가까운\\s?)?(?:버스\\s?정류장|정류장|버스\\s?정거장|정거장|지하철\\s?역|전철\\s?역)(?:이|은|는|을|를)?\\s?(?:좀\\s?)?(?:어디(?:에\\s?)?(?:야|있어|예요|에요|있어요|있나|지)|(?:찾아|알려)\\s?${GO})$`).test(t)) return { do: 'near' };
  // "근처 버스 알려 줘", "지금 오는 버스 뭐야", "무슨 버스 와"
  const BUS = '(?:마을\\s?)?(?:버스|지하철|전철)';
  if (new RegExp(`^(?:(?:여기|지금|이제|곧|내|우리|집)\\s?)*(?:(?:근처|주변|가까운|앞|정류장)(?:에|의|에서)?\\s?|(?:오는|도착하는|다니는|서는)\\s?)+${BUS}(?:가|이|는|은|를|을)?\\s?(?:(?:도착\\s?)?(?:정보|시간|번호)(?:를|을|가)?\\s?)?(?:좀\\s?)?(?:(?:알려|찾아|봐|말해|확인해)\\s?${GO}|(?:뭐|뭐가|어떤\\s?게|어디(?:에)?)\\s?(?:있어|있나|와|오나|야|예요)|있어|있나|와|오나)(?:요)?$`).test(t)) return { do: 'near' };
  if (new RegExp(`^(?:(?:여기|지금|이제|곧|다음에|근처|정류장)(?:는|에)?\\s?)*(?:무슨|어떤|몇\\s?번)\\s?${BUS}(?:가|이)?\\s?(?:와|오나|오니|오는지|있어|있나|다녀|서|지나가)(?:요)?(?:\\s?(?:알려|봐|말해)\\s?${GO})?$`).test(t)) return { do: 'near' };
  if (/^(가는\s?)?길(을|를|이|은)?\s?(좀\s?)?(알려|가르쳐)\s?(줘|줘요|주세요|줄래)?(요)?$/.test(t)) return /^가는/.test(t) ? { do: 'way', to: null } : { do: 'near', ask: true };
  if (/^((나|내)\s?)?(길\s?안내|길\s?찾기|길\s?찾아|길동무)(를|을)?\s?(좀\s?)?(해|시작|켜|열어|부탁해)?\s?(줘|줘요|주세요)?(요)?$/.test(t)) return { do: 'near', ask: true };
  const HOW = `(?:(?:돌아\\s?)?(?:가는|가려면)\\s?(?:길|법|방법)(?:을|를|이|은)?\\s?(?:좀\\s?)?(?:(?:알려|찾아|안내해|가르쳐|말해|봐)\\s?${GO}|뭐야|어떻게\\s?(?:돼|가)|궁금해)?|(?:가려면\\s?)?어떻게\\s?(?:가|가면\\s?돼|가야\\s?(?:돼|해|하나|되나)|가지|가나)(?:요)?|(?:가는\\s?)?길\\s?(?:을|를)?\\s?(?:좀\\s?)?(?:안내해|안내|찾아|알려)\\s?${GO}|가는\\s?(?:마을\\s?)?(?:버스|지하철|전철)(?:가|이|는|은|를|을)?\\s?(?:좀\\s?)?(?:알려\\s?${GO}|찾아\\s?${GO}|언제\\s?와|있어|있나|뭐야|몇\\s?번이야|몇\\s?번)(?:요)?)`;
  const m = t.match(new RegExp(`^(.{1,20}?)(?:(?:까지는|까지|으로|로|에|은|는)\\s?|\\s|(?<=역|동|구청|시청|병원|공원|센터|시장|마트|학교|은행|터미널|백화점))(?:걸어서\\s?|버스로\\s?|지하철로\\s?|걸어\\s?|버스\\s?타고\\s?)?${HOW}$`)); if (!m) return null;
  const at = m[1].replace(HOWGO, ''); if (!at) return { do: 'way', to: null }; const to = spot(at.replace(RIDEON, '')); if (/^(지하철\s?역|전철\s?역|(버스\s?)?(정류장|정거장))$/.test(to.replace(/^((제일|가장|근처|주변|가까운|여기)\s?)+/, ''))) return { do: 'near' };
  if (!to || CITY.test(to) || UNNAMED.test(to) || /[이가]$/.test(to) && !/(\d|로[일이삼사오육칠])\s?가$/.test(to) && /어떻게/.test(t) || /에서(\s|$)|(고|면|서)\s|^(이|그|저|거기|저기|여기|어디|천국|하늘|그쪽|화장실|출구|입구|계단|엘리베이터|에스컬레이터|안내\s?데스크|매표소|다음|이전|처음|홈)$|(설정|메뉴|화면|목록|앱|페이지|창|탭|버튼)$|방법|\d\s?시/.test(to)) return null;
  const mine = to.match(OURS)?.[1]; return { do: 'way', to: mine ? null : to, ...(mine ? { mine } : {}) };
}

/** 밝기를 말로. 조도 센서(럭스)가 먼저이고, 없으면 카메라로 본 밝기(0~255). 낮에는 햇빛과 전등을 가르지 못한다 */
export function bright({ lux = null, light = null }, now) {
  const h = new Date(now).getHours(), day = h >= 7 && h < 18, v = lux != null ? (lux < 5 ? 0 : lux < 40 ? 1 : 2) : light < 20 ? 0 : light < 45 ? 1 : 2;
  if (v === 2) return `지금 계신 곳은 밝아요. ${day ? '낮이라 햇빛일 수도 있어서, 불이 켜져 있는지는 확실하지 않아요.' : '불이 켜져 있는 것 같아요.'}`;
  if (v === 1) return `지금 계신 곳은 조금 어두워요. ${day ? '불은 꺼져 있는 것 같아요.' : '다른 방의 불빛이나 작은 등일 수도 있어요.'}`;
  return `지금 계신 곳은 어두워요. 불은 꺼져 있는 것 같아요. 휴대폰을 ${lux != null ? '손이나 덮개로' : '손으로'} 가리지 않았는지도 확인해 주세요.`;
}

/** 못 찾은 앱과 비슷한 이름. "은행"처럼 갈래를 부르신 말이면 그 갈래의 앱을 모은다 */
const KIND = [[/^(은행|뱅킹|통장)$/, /뱅크|뱅킹|은행|bank|슈퍼\s?sol|신한|우리\s?won|하나원큐|카카오뱅크|토스/i], [/^(라디오|에프엠|fm|에프엠라디오|fm라디오|라디오방송)$/, /라디오|radio|kbs\s?(콩|kong)|mbc\s?(미니|mini)|고릴라/i], [/^(음악|노래)$/, /멜론|지니|벅스|플로|바이브|뮤직|music|spotify/i], [/^(지도|길찾기|내비|네비|내비게이션|네비게이션)$/, /지도|맵|내비|map|navi/i], [/^(병원|진료)$/, /병원|굿닥|똑닥/], [/^(버스|지하철)$/, /버스|지하철|교통|metro|subway/i], [/^(배달|음식)$/, /배달|요기요|쿠팡이츠/], [/^(택시)$/, /택시|카카오\s?t|우버|uber/i], [/^(쇼핑|장보기)$/, /쿠팡|마켓|11번가|쇼핑|g마켓|지마켓|이마트|ssg|옥션/i], [/^(인터넷|웹)$/, /인터넷|크롬|chrome|internet|웨일/i], [/^(책|독서|전자책)$/, /도서|북|책|book|리디|밀리/i], [/^(녹음|녹음기)$/, /녹음|recorder/i], [/^(계산|계산기)$/, /계산|calculator/i]];
const flat = (s) => s.toLowerCase().replace(/[\s.·\-()]/g, '');
export function near(name, list, max = 3) {
  const w = flat(name).replace(/(앱|어플)$/, ''); if (w.length < 2) return [];
  const kind = KIND.find(([k]) => k.test(w))?.[1]; if (kind) return list.filter((x) => kind.test(x)).slice(0, max);
  const bank = w.match(/^(.{2,})(은행|뱅크|뱅킹)$/)?.[1]; if (bank && list.some((x) => flat(x).includes(bank))) return list.filter((x) => flat(x).includes(bank)).slice(0, max);
  const two = (s) => { const x = new Set(); for (let i = 0; i < s.length - 1; i++) x.add(s.slice(i, i + 2)); return x; }, a = two(w);
  return list.map((x) => { const b = two(flat(x)); let n = 0; for (const g of a) if (b.has(g)) n++; const far = 1 - steps(w.normalize('NFD'), flat(x).normalize('NFD')) / Math.max(w.normalize('NFD').length, flat(x).normalize('NFD').length); return { x, s: Math.max((2 * n) / (a.size + b.size || 1), far >= 0.7 ? far : 0), n }; }).filter((r) => r.s >= 0.34 || r.n >= 2).sort((p, q) => q.s - p.s).slice(0, max).map((r) => r.x);
}
/** 몇 글자를 고치면 같아지는지. "유투브"와 "유튜브"처럼 소리 하나만 다른 이름을 찾는다 */
function steps(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }
/** 앱이 아니라 방송을 부르신 말. 앱을 못 찾았다고만 하면 길이 끊긴다 */
export const RADIO = /^(라디오|(에프엠|FM|fm)(\s?라디오)?|라디오\s?방송)$/;
/** 앱 이름이 아니라 갈래를 부르신 말. 어느 은행인지 짐작해서 열지 않는다 */
export const vague = (name) => /^(은행|뱅킹|통장)$/.test(flat(name).replace(/(앱|어플)$/, '')) || RADIO.test(name.trim());
const NTH = [/^(첫|첫째|1|일|하나|맨\s?앞|맨\s?처음)/, /^(두|둘째|2|이\s?번|가운데|중간)/, /^(세|셋째|3|삼|마지막|맨\s?뒤)/];
/** 이름 그대로는 없을 때 깔려 있는 것 가운데 비슷한 이름을 권한다. 연 앱의 이름을 돌려주고, 열지 않았으면 까닭을 말한 뒤 null */
export async function alike(c, name) {
  const pf = c.pf, radio = RADIO.test(name.trim()), l = near(name, ((await pf.apps().catch(() => null)) ?? []).map((a) => a.name ?? a)), no = async (t) => { await c.tell(t); return null; }, go = async (n) => (await pf.openApp(n)) ?? no(`${josa(n, '을/를')} 열지 못했어요.`);
  const miss = radio ? '라디오를 들려주는 앱을 찾지 못했어요.' : vague(name) ? '은행 앱을 찾지 못했어요.' : `${josa(name, '이라는/라는')} 앱을 찾지 못했어요.`, lead = vague(name) ? '' : `${josa(name, '이라는/라는')} 앱은 없어요. `;
  if (!l.length) return no(`${miss} 휴대폰에 다른 이름으로 있을 수 있으니, ${radio ? '들으시는 방송국 앱의' : '앱'} 이름을 그대로 말씀해 주세요.`);
  if (l.length === 1) return (await c.confirm(`${lead}${lead ? '비슷한 이름으로 ' : ''}${josa(l[0], '이/가')} 있어요. 열까요?`)) ? go(l[0]) : no('네, 열지 않았어요.');
  const a = clean(await c.ask(`${lead}${lead ? '비슷한 앱은' : radio ? '라디오를 들을 만한 앱은' : '은행 앱은'} ${josa(l.join(', '), '이에요/예요')}. 어느 것을 열까요?`, { hint: l.join(', ') })).replace(/\s?(으로|로|을|를)?\s?(좀\s?)?(열어|켜|틀어)?\s?(줘|줘요|주세요)?(요)?$/, '');
  if (NO.test(a) || /^(모두|다)?\s?(아니|없)/.test(a)) return no('네, 열지 않았어요.');
  const b = flat(a), i = NTH.findIndex((r) => r.test(a)), hit = l.find((x) => b.length > 1 && (flat(x).includes(b) || b.includes(flat(x)))) ?? (i >= 0 ? l[/^(마지막|맨\s?뒤)/.test(a) ? l.length - 1 : i] : near(a, l, 1)[0]);
  return hit ? go(hit) : (await pf.openApp(a)) ?? no(`${josa(a, '이라는/라는')} 앱을 찾지 못했어요.`);
}

// ── 하는 일. c: 말하기(say는 다 들으실 때까지 기다리고, tell은 기다리지 않는다)와 여쭙기를 app.js가 넘겨준다 ──
const NO = /^(아니|아냐|싫어|됐어|안\s?(할래|할게|해|보낼래|걸래)|취소|취소해\s?줘|그만|그만둘래|나중에(\s?할게)?|관둬)(요)?$/;
/** "누구에게"에 하신 대답: {num} {who} {no} {other: 다른 부탁} */
function whom(a) {
  const t = clean(a).replace(/(이에요|예요|이요|요)$/, '').trim(), n = number(t), w = callOf(t) ?? smsOf(t);
  if (!t || NO.test(t)) return { no: true }; if (n && (/\d/.test(t) || !n.bad)) return { num: n.num };
  if (w?.num || w?.who) return { num: w.num, who: w.who }; if (/(줘|주세요|줄래|뭐야|어때|몇\s?시야?)$/.test(t)) return { other: true };
  return { who: person(t.replace(new RegExp(`\\s?${TO}$`), '')) || null };
}
/** 받으실 분이나 번호가 정해질 때까지 여쭌다. 하나 빠진 번호로 모르는 분께 걸지 않는다. 그만두시면 null */
async function target(c, { who, num, that }, first, only = false) {
  for (let n = 0; num ? !good(num) : only || !who; n++) {
    if (n === 3) { await c.tell('번호를 알아듣지 못했어요. 휴대폰의 전화 앱에서 해 주세요.'); return null; }
    const a = await c.ask(num ? '번호가 모자라거나 더 있어요. 처음부터 다시 말씀해 주세요.' : n ? '이름이나 번호를 말씀해 주세요. 그만두시려면 그만이라고 하세요.' : that ? '어느 번호인지 제가 몰라요. 이름이나 번호를 말씀해 주세요.' : first), r = whom(a);
    if (r.no) { await c.tell('네, 하지 않을게요.'); return null; } if (r.other) { c.later(a); return null; }
    num = r.num ?? null; who = r.who ?? (num ? null : who);
  }
  return { who, num };
}
/** 연락처에서 한 분을 고르시게 한다. 연락처를 통째로 보는 권한은 쓰지 않으므로, 고르신 분의 번호만 안다 */
async function choose(c, who, lead = '') {
  const st = c.pf.store, first = !(await st.get('out.pick')); if (first) await st.set('out.pick', true);
  await c.say(`${lead}${first ? '저는 연락처를 볼 수 없어서, 받는 분은 직접 고르셔야 해요. ' : ''}연락처가 열리면 ${josa(who, '을/를')} 찾아 고르세요.`);
  const p = await c.pf.outside.pick(), num = String(p?.num ?? '').replace(/^\+82/, '0').replace(/\D/g, '');
  if (p === false) { await c.tell('연락처를 열지 못했어요. 번호를 말씀하시면 그 번호로 해 드려요.'); return null; }
  return num ? { num, name: p.name || who } : {};
}
const at = (num) => (spell(num) ? `${spell(num)}번으로` : '말씀하신 번호로');
const PRESS = '통화 버튼을 누르시면 걸려요.', PLACE = /(병원|의원|한의원|치과|약국|은행|시청|구청|군청|주민센터|행정복지센터|보건소|우체국|경찰서|학교|도서관|복지관|센터|식당|가게|마트|미용실|관리사무소|호텔|교회|성당|회사|공단|상담소)$/;
async function call(c, w, text) {
  const O = c.pf.outside; if (w.that && c.ai) return c.task(text); // 방금 찾아 드린 번호일 수 있다
  if (w.later) { // 때맞춰 거는 일은 못 한다. 그때 알려 드리는 일로 바꾼다
    const no = '시간에 맞춰 전화를 걸어 드리지는 못해요.', ask = `${w.later} 전화하라고 알려 줘`; let r = c.pf.alarms ? alarms.parse(ask, c.now()) : null;
    if (r?.do) { const x = alarms.fill(ask, await c.ask(`${no} 대신 그때 알려 드릴 수 있어요. 몇 시에 알려 드릴까요?`)), y = x && alarms.parse(x, c.now()); if (!y || y.do) return c.tell('네, 하지 않을게요. 저녁 7시에 엄마한테 전화하라고 알려 줘처럼 말씀하셔도 돼요.'); return c.alarms(y); }
    return r ? c.alarms({ ...r, lead: `${no} 대신 ` }) : c.tell(`${no} 전화하실 때 다시 말씀해 주세요.`);
  }
  const lead = w.other ? `${josa(w.other, '은/는')} 제가 열지 못해서, 보통 전화로 할게요. ` : '';
  const web = !O.dial, x = await target(c, w, `${lead}누구에게 전화할까요? 이름이나 번호를 말씀해 주세요.`); if (!x) return undefined;
  if (web) { // 웹 버전은 연락처를 볼 수 없다. 번호를 받아 누르시면 걸리는 버튼을 드린다
    const y = x.num ? x : await target(c, { num: null, who: null }, '여기서는 연락처를 볼 수 없어요. 전화할 번호를 말씀해 주세요.', true); if (!y) return undefined;
    c.link('전화 걸기', `tel:${y.num}`); await c.tell('화면의 전화 걸기 버튼을 누르시면 걸려요.'); return 'open';
  }
  let { num } = x, how = `${w.who || !w.num ? '' : lead}${num ? at(num) : ''}`;
  if (!num) {
    const p = await choose(c, x.who, w.who ? lead : ''); if (!p) return undefined;
    if (!p.num) return c.ai && PLACE.test(x.who) && (await c.confirm(`고르지 않으셨어요. 인터넷에서 ${x.who} 전화번호를 찾아볼까요?`)) ? c.task(`${x.who} 전화번호 찾아 줘`) : c.tell('고르지 않으셔서 전화 화면은 열지 않았어요. 번호를 아시면 번호를 말씀하셔도 돼요.');
    num = p.num; how = `${josa(p.name, '을/를')} 고르셨어요.`;
  }
  await c.say(`${how} 전화 화면을 열게요. ${PRESS}`);
  return (await O.dial(num)) ? 'open' : c.tell('전화 화면을 열지 못했어요. 휴대폰의 전화 앱에서 걸어 주세요.');
}
async function sms(c, w) {
  if (w.kakao && !(await c.confirm('카카오톡은 전화번호로 보낼 수 없어요. 문자로 보낼까요?'))) return c.tell('네, 보내지 않았어요.');
  const x = await target(c, w, '누구에게 문자를 보낼까요? 이름이나 번호를 말씀해 주세요.'); if (!x) return undefined;
  const heard = w.text ?? (await c.ask(`${x.who ? `${x.who}에게` : '그 번호로'} 뭐라고 보낼까요? 보낼 말만 그대로 말씀해 주세요.`)); if (!w.text && NO.test(clean(heard))) return c.tell('네, 보내지 않았어요.');
  const body = w.text ?? told(heard); let { num } = x, how = `${body}, 이렇게 써서 ${num ? at(num) : ''}`;
  if (!num) {
    const p = await choose(c, x.who, `${body}, 이렇게 써 둘게요. `); if (!p) return undefined;
    if (!p.num) return c.tell('고르지 않으셔서 문자 화면은 열지 않았어요. 아무것도 보내지 않았어요.'); num = p.num; how = `${josa(p.name, '을/를')} 고르셨어요.`;
  }
  await c.say(`${how} 문자 화면을 열게요. 보내기 버튼을 누르셔야 보내져요.`);
  return (await c.pf.outside.sms(num, body)) ? 'open' : c.tell('문자 화면을 열지 못했어요. 보내지 않았어요.');
}
async function cab(c, w) {
  const { pf } = c, st = pf.store; let p = w.bok && (w.city ?? '서울') === '서울' ? BOK : null, city = p ? '서울' : w.city ?? await st.get('city');
  for (let n = 0; !city; n++) {
    const a = await c.ask(n ? '서울, 수원, 부산처럼 도시 이름만 말씀해 주세요.' : '콜택시 번호는 지역마다 달라요. 어디에 사세요? 도시 이름만 말씀해 주세요.'); if (NO.test(clean(a)) || n === 2) return c.tell('네, 다음에 다시 말씀해 주세요.');
    city = area(a); if (city && cityIn(a) === city) await st.set('city', city);
  }
  p ??= taxi(city); if (!p) return hunt(c, `${city} 장애인 콜택시 전화번호`, `${city}의 장애인 콜택시 번호는 제가 아직 몰라요.`);
  const first = !(await st.get('out.taxi')), about = `${p.where} ${josa(p.name, '은/는')} ${spell(p.num)}번이에요.${first || w.tell ? ' 먼저 등록하신 분만 부를 수 있어요.' : ''}`; if (first) await st.set('out.taxi', true);
  if (w.tell) return c.tell(`${about} 전화하시려면 ${p === BOK ? '복지콜' : '콜택시'} 불러 줘라고 하세요.`);
  if (!pf.outside.dial) { c.link(`${p.name}에 전화 걸기`, `tel:${p.num}`); return c.tell(`${about} 화면의 전화 걸기 버튼을 누르시면 걸려요.`); }
  await c.say(`${about} 전화 화면을 열게요. ${PRESS}`);
  return (await pf.outside.dial(p.num)) ? 'open' : c.tell(`전화 화면을 열지 못했어요. 휴대폰의 전화 앱에서 ${spell(p.num)}번을 누르세요.`);
}
async function net(c, url) { try { await c.pf.openUrl(url); return 'open'; } catch (e) { if (e instanceof Cancelled) throw e; c.pf.log?.(String(e)); return c.tell('인터넷 앱을 열지 못했어요.'); } }
/** 찾은 화면을 열어 드릴 수 있는 기기인지. 웹 버전은 누르실 버튼을 드린다(lite.js) */
export const hunts = (pf) => !!pf.openUrl && !pf.lite && !!(pf.outside?.dial || pf.pc);
/** "카카오택시 불러 줘": 부르신 택시 앱의 이름. 그냥 "택시 불러 줘"는 콜택시 번호를 찾는 말이다 */
const CABS = /^(카카오\s?(?:택시|티|T)|카택|우티|우버|타다|티맵\s?택시|아이엠\s?택시)(?:를|을|로|에서|으로)?\s?(?:택시(?:를)?\s?)?(?:(?:좀|한\s?대|빨리|얼른|지금)\s?)*(?:불러|잡아|호출해)\s?(?:줘|줘요|주세요|줄래|줄래요|봐)?(?:요)?$/i;
export const ride = (text, pf) => { const m = pf.openApp && pf.apps && !pf.pc && clean(text).match(CABS); return m ? m[1].replace(/\s/g, '').replace(/^카택$|^카카오(?:티|T)$/i, '카카오택시') : null; };
/** 모르는 번호는 지어내지 않고 찾는 길을 드린다. AI가 있으면 AI가 찾아 전화 화면까지 잇고, 없으면 찾은 화면을 연다. 웹에서는 AI도 찾지 못해서 누르실 버튼을 드린다 */
async function hunt(c, q, no) {
  const { pf } = c, url = `https://search.naver.com/search.naver?query=${encodeURIComponent(q)}`;
  if (!pf.outside.dial) { c.link(`네이버에서 ${q} 찾기`, url); return c.tell(`${no} 화면의 네이버에서 ${q} 찾기 버튼을 누르시면, 찾은 화면이 새로 열려요.`); }
  if (!(await c.confirm(`${no} ${c.ai ? '인터넷에서 찾아볼까요?' : '네이버에서 찾은 화면을 열어 드릴까요?'}`))) return c.tell('네, 하지 않을게요. 번호를 아시면 번호로 전화해 달라고 말씀하셔도 돼요.');
  if (c.ai) return c.task(`${q} 찾아서 전화 화면을 열어 줘`);
  await c.say('네이버 화면이 열려요. 번호를 들으신 뒤 말로로 돌아와 번호를 말씀하시면, 전화 화면에 채워 드려요.'); return net(c, url);
}
/** 버스와 지하철이 언제 오는지, 가는 길. 계신 곳을 그 홈페이지가 알게 되므로 처음 한 번은 여쭌다 */
async function road(c, w, text) {
  const { pf } = c, st = pf.store; let to = w.to ?? null;
  if (w.do === 'way' && !to) { const a = await c.ask(`${josa(w.mine ?? '가실 곳', '이/가')} 어디인지 제가 몰라요. 가까운 역이나 건물 이름을 말씀해 주세요.`), t = clean(a).replace(/(이에요|예요|이요|요)$/, '').trim(); if (!t || NO.test(t)) return c.tell('네, 하지 않을게요.'); to = wayOf(t)?.to ?? t; }
  if (!(await st.get('gil.ok'))) { if (!(await c.confirm('길동무라는 길 안내 홈페이지에서 들으실 수 있어요. 계신 곳의 위치와 찾으시는 곳 이름이 그 홈페이지로 가요. 열어 드릴까요?'))) return c.tell('네, 열지 않을게요.'); await st.set('gil.ok', true); }
  const how = to ? `위치를 물으면 허용을 누르세요. 목록에서 ${josa(to, '을/를')} 고르고, 여기까지 길찾기 버튼을 누르면 가는 길이 나와요.` : `위치를 물으면 허용을 누르고, 내 주변 ${/지하철|전철/.test(text ?? '') ? '지하철' : '버스'} 도착 정보 버튼을 누르세요.`;
  if (pf.link) { c.link('길동무 열기', gil(to)); await c.tell(`화면의 길동무 열기 버튼을 누르세요. ${how}`); return 'open'; }
  await c.say(`길동무를 열게요. ${how} 말로로 돌아오시려면 뒤로 가세요.`);
  return net(c, gil(to));
}
async function lamp(c) {
  const { pf } = c, E = pf.eyes, st = pf.store;
  const first = !(await st.get('out.light')); if (first) await st.set('out.light', true);
  if (pf.outside.light) { if (first) await c.say('휴대폰 화면이 위를 보게 들어 주세요.'); c.state('밝기를 재고 있어요'); const lux = await pf.outside.light().catch(() => null); if (lux != null) return c.tell(bright({ lux }, c.now())); }
  if (!E?.snap) return c.tell('이 휴대폰에서는 밝기를 잴 수 없어요.');
  await c.say('카메라로 밝기를 볼게요. 휴대폰 뒷면이 방 쪽을 향하게 들어 주세요.'); c.state('카메라로 보고 있어요'); let light = null;
  try { await E.open(); await wait(c.snapMs ?? 900); ({ light } = await E.snap()); } catch (e) { return c.tell(/권한/.test(e.message) ? '카메라 권한이 필요해요. 다시 말씀하시면 권한을 묻는 창이 나와요. 허용을 눌러 주세요.' : '카메라를 켜지 못했어요. 다른 앱이 카메라를 쓰고 있으면 닫고 다시 말씀해 주세요.'); } finally { await E.close().catch(() => {}); }
  return c.tell(bright({ light }, c.now()));
}

// ── 깨우는 알람은 휴대폰 시계 앱의 몫이다. 끄실 때까지 울린다. 말로 알림은 소리가 한 번 나고, 무엇을 하실 때인지 읽어 드린다 ──
const WEEK = { day: [1, 2, 3, 4, 5, 6, 7], weekday: [2, 3, 4, 5, 6], weekend: [1, 7] }, MIN = 60000; // 안드로이드의 요일은 일요일이 1이다
/** 시계 앱에 맞출 것인지: true, false, 또는 'far'(시계 앱으로는 안 되는 먼 날). r.bell은 "알람 맞춰 줘"처럼 알람이라고 하신 것 */
export function bell(r, now, pf) {
  if (!pf.outside?.clock || r.plain || !(r.wake || r.bell && !r.say && !r.run) || r.at - now < 3 * MIN) return false;
  if (r.every == null) return r.at - now <= 24 * 60 * MIN || 'far';
  const d = new Date(now), a = new Date(r.at); d.setHours(a.getHours(), a.getMinutes(), 0, 0); return r.at === alarms.next(d.getTime(), r.every, now) || 'far'; // "다음 주부터 매일"은 시계 앱에 없는 일이다
}
export const FAR = '시계 앱에는 하루 안에 시작하는 알람만 맞출 수 있어요. 대신 말로 알림으로, ', MISS = '시계 앱에 알람을 맞추지 못했어요. 대신 말로 알림으로, ';
/** 시계 앱에 맞추고, 정말 맞춰졌는지 휴대폰에게 다시 묻는다. 들려드릴 말을 돌려주고, 못 맞췄으면 null */
export async function ring(pf, r, now, tick = 250) {
  const O = pf.outside, d = new Date(r.at), t = alarms.when(r, now), is = (x) => x != null && Math.abs(x - r.at) < MIN, next = () => O.nextAlarm().catch(() => null), had = await next();
  if (is(had) && r.every == null) return `시계 앱에 ${t} 알람이 이미 맞춰져 있어요.`;
  if (!(await O.clock({ hour: d.getHours(), minute: d.getMinutes(), days: r.every == null ? null : WEEK[r.every] ?? [r.every + 1] }).catch(() => false))) return null;
  let x = null; for (let i = 0; i < 16; i++) { await wait(tick); x = await next(); if (is(x) || x != null && x < r.at && i > 3) break; }
  if (is(x) && !is(had)) { const first = !(await pf.store.get('out.clock')); if (first) await pf.store.set('out.clock', true); return `맞췄어요. ${t}에 휴대폰 시계 앱 알람이 울려요.${first ? ' 끄거나 지우는 것은 시계 앱에서 하시면 돼요.' : ''}`; }
  return is(x) || x != null && x < r.at ? `시계 앱에 ${t} 알람을 맞춰 달라고 했어요. 그런데 ${is(x) ? '같은 시각의' : '그보다 먼저 울리는'} 알람이 있어서, 잘 맞춰졌는지는 확인하지 못했어요. 시계 앱 열어 줘라고 하시면 확인하실 수 있어요.` : null;
}
/** 시계 앱의 다음 알람. 휴대폰은 다음 것 하나만 알려 준다 */
export async function upcoming(pf, now) { const at = pf.outside?.nextAlarm ? await pf.outside.nextAlarm().catch(() => null) : null; return at ? `시계 앱의 다음 알람은 ${josa(alarms.when({ at, every: null }, now), '이에요/예요')}.` : ''; }
/** 시계 앱의 알람을 지우거나 바꿔 달라시면 그 앱을 연다. 대신 지우지 못한다 */
export async function clocks(c, verb, none, up) {
  const O = c.pf.outside, lead = none ? '말로에 맞춰 둔 알림은 없어요. ' : '';
  if (!up) return c.tell(`${lead}시계 앱에도 울릴 알람이 없어요.`);
  if (!(await c.confirm(`${lead}${up} 시계 앱의 알람은 제가 ${verb} 수 없어요. 시계 앱을 열어 드릴까요?`))) return c.tell('네, 그대로 둘게요.');
  await c.say(`시계 앱을 열게요. 목록에서 알람을 골라 ${verb === '지울' ? '끄거나 지우시면' : '시각을 바꾸시면'} 돼요.`);
  return (await O.showAlarms()) ? 'open' : c.tell('시계 앱을 열지 못했어요.');
}
/** 말로 알림이 그때 들릴지. 휴대폰이 무음이면 말로 알림도 조용하다 */
export const hushed = (m) => ({ silent: ' 그런데 지금 휴대폰이 무음이에요. 그때도 무음이면 소리도 진동도 없으니, 소리를 켜 두세요.', vibrate: ' 그런데 지금 휴대폰이 진동이에요. 그때도 진동이면 소리 없이 진동만 와요.', dnd: ' 그런데 지금 방해 금지가 켜져 있어요. 그때도 켜져 있으면 소리가 나지 않을 수 있어요.' })[m] ?? '';

export const go = (c, w, text) => ({ call, sms, taxi: cab, near: road, way: road, light: lamp })[w.do](c, w, text);

// ── AI가 이어 달라고 한 화면 (도구 open_outside) ──
/** 이 기기에서 AI가 열 수 있는 것. 앱을 여는 도구(phone_open)가 따로 있으면 앱은 그것으로 연다. 화면을 읽기만 하는 때에는 여기서 연다 */
export const opens = (pf) => ['call', 'sms', 'way', 'app'].filter((k) => (k === 'app' ? !!pf.outside?.dial && !!pf.openApp && !pf.phone?.open : can({ do: k }, pf)));
const END = '사용자는 이미 들었습니다. 다시 부르지 말고 finish로 끝내세요.';
/**
 * 번호와 글은 AI가 인터넷에서 읽은 것일 수 있다. 그래서 무엇을 여는지 그대로 말하고 여쭌 뒤에만 연다. 걸고 보내는 것은 그 뒤에도 본인이 누르신다.
 * permit: 여쭙고, 아니라고 하시면 AI에게 돌려줄 말을 준다. 연락처에서 고르신 분의 이름과 번호는 AI에게 돌려주지 않는다
 */
export async function asked(c, { what, to = '', who = '', text = '' }, permit) {
  const { pf } = c, O = pf.outside, call = what === 'call'; to = String(to).trim(); text = String(text).trim(); if (!(what === 'app' ? pf.openApp : opens(pf).includes(what))) return '여기서는 열 수 없습니다. 사용자에게 그렇게 말하세요.';
  const back = (r, t) => (r === 'open' ? t : `열지 않았습니다. ${END}`), n = /\d/.test(to) ? number(to) : null, num = n?.num ?? null;
  if (what === 'way') {
    const mine = to.match(OURS)?.[1]; // 어디인지 모르니 road가 여쭌다. 길동무를 처음 여는 것도 road가 여쭌다
    if (!mine && await pf.store.get('gil.ok')) { const no = await permit(to ? `길동무에서 ${to} 가는 길을 열까요?` : '길동무에서 근처 버스와 지하철을 열까요?'); if (no) return no; }
    return back(await road(c, mine ? { do: 'way', to: null, mine } : { do: to ? 'way' : 'near', to: to || null }, text), pf.link ? `화면에 길 안내 버튼을 놓았습니다. ${END}` : '길 안내 홈페이지를 열었습니다. 가는 길을 지어내지 말고 finish로 끝내세요.');
  }
  if (/가린 정보/.test(to + text)) return '가린 글을 되돌리지 못했습니다. [가림:…]을 적힌 그대로 옮겨 쓰세요.'; if (!to) return '누구에게 할지, 무엇을 열지가 없습니다. to에 넣으세요.'; if (n?.bad) return '전화번호의 모양이 맞지 않습니다. 번호를 다시 확인하세요. 짐작으로 채우지 마세요.'; if (what === 'sms' && !text) return '보낼 글이 없습니다. text에 넣거나 ask_user로 물으세요.';
  if (what === 'app') { const no = await permit(`${josa(to, '을/를')} 열까요?`); if (no) return no; const got = (await pf.openApp(to)) ?? (await alike(c, to)); return got ? `${got} 앱을 열었습니다. 그 앱의 화면은 볼 수 없으니, 그 안에서 할 일은 사용자가 합니다. finish로 끝내세요.` : `열지 않았습니다. ${END}`; }
  const name = String(who).trim().replace(/.*\d.*/, ''), whom = num ? `${name ? `${name}, ` : ''}${spell(num) ? `${spell(num)}번으로` : '휴대폰 번호로'}` : `${to}에게`; // 휴대폰 번호는 소리 내지 않는다
  const no = await permit(`${whom} ${call ? '전화' : `${text}, 이렇게 써서 문자`} 화면을 열까요?${/^060/.test(num ?? '') ? ' 0 6 0으로 시작하는 번호는 통화료 말고 이용료가 더 나와요.' : ''}`); if (no) return no;
  const ok = call ? (O.dial ? '전화 화면을 열었습니다. 통화 버튼은 사용자가 누릅니다. 전화했다고 말하지 말고 finish로 끝내세요.' : `화면에 전화 걸기 버튼을 놓았습니다. ${END}`) : '문자 화면에 글을 써 두었습니다. 보내기 버튼은 사용자가 누릅니다. 보냈다고 말하지 말고 finish로 끝내세요.';
  if (!num) return back(await go(c, { do: what, who: to, num: null, text: text || null }, ''), ok);
  if (call && !O.dial) { c.link(`${name ? `${name}에 ` : ''}전화 걸기`, `tel:${num}`); await c.tell('화면의 전화 걸기 버튼을 누르시면 걸려요.'); return ok; }
  await c.say(call ? `전화 화면을 열게요. ${PRESS}` : '문자 화면을 열게요. 보내기 버튼을 누르셔야 보내져요.');
  return (await (call ? O.dial(num) : O.sms(num, text))) ? ok : `${call ? '전화' : '문자'} 화면을 열지 못했습니다. 사용자에게 그렇게 말하고 끝내세요.`;
}
