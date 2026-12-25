// 때맞춰 알려 드리기. "매일 아침 8시에 날씨 알려 줘", "10분 뒤에 약 먹으라고 알려 줘". AI 없이 기기 안에서 알아듣는다.
import { josa, clock } from './text.js';

const NUM = { 스무: 20, 한: 1, 하나: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12 };
const SINO = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const sino = (t) => { if (/^\d+$/.test(t)) return Number(t); const m = t.match(/^(?:([일이삼사오육칠팔구])?(십))?([일이삼사오육칠팔구])?$/); return m && t ? (m[2] ? (SINO[m[1]] ?? 1) * 10 : 0) + (SINO[m[3]] ?? 0) : null; };
const HOUR = '(\\d{1,2}|열한|열두|열|한|두|세|네|다섯|여섯|일곱|여덟|아홉)', MIN = '(\\d{1,2}|[일이삼사오육칠팔구십]{1,3})', PART = '(아침|새벽|오전|낮|점심|오후|저녁|밤)';
const DAYS = '일월화수목금토', H = 3600000, DAY = 24 * H;
// 말끝은 사람마다 다르다. 사투리와 짧은 말도 받는다
const TAIL = '\\s?(줘|줘요|줘요이|줘라|주라|줘봐|주세요|주이소|주소|줄래|줄래요|줄\\s?수\\s?있어|줄\\s?수\\s?있어요|주면\\s?좋겠어|주면\\s?좋겠어요|주면\\s?돼|주시겠어요|주시면\\s?(고맙겠어요|좋겠어요|돼요)|줘잉|줘유|주셔유|주랑께|달라고|달라고요|도|다오|요)?[.!?]?$';
const VERB = new RegExp(`(알려|말해|읽어|들려|깨워|얘기해|이야기해|챙겨)${TAIL}`), NOUN = new RegExp(`(알람|알림|타이머|모닝콜)\\s?(을|를|좀|도|로|하나)?\\s?(맞춰|해|설정해|울려|걸어|켜|예약해|부탁해)?${TAIL}`);
const ASK = { test: (t) => VERB.test(t) || NOUN.test(t) }, bare = (t) => t.replace(NOUN, '').replace(VERB, '').trim();
const REL = new RegExp(`(^|\\s)(지금부터\\s?|앞으로\\s?|한\\s)?(\\d{1,3}|[일이삼사오육칠팔구십]{1,3}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열한|열두|열|스무|반|하루|이틀|사흘|나흘)\\s?(초|분|시간|일)?(\\s?(반|(?:\\d{1,2}|[일이삼사오육칠팔구십]{1,3})\\s?분))?\\s?(뒤에|후에|있다가|이따가|있다|지나서|지나면|뒤|후)(?=\\s|$)\\s?`);
const CLOCK = new RegExp(`(^|\\s)(?:${PART}(에는|에|마다)?\\s?)?${HOUR}\\s?시(?!\\s?간|\\s?즈|\\s?작|\\s?장)\\s?(?:(반)|${MIN}\\s?분)?\\s?(정각)?\\s?(쯤에|쯤|경에|에는|에|마다)?(?=[\\s가-힣,]|$)\\s?`);
const MORE = new RegExp(`^(하고|와|과|이랑|랑|그리고|및|,)?\\s?${PART}?(에)?\\s?${HOUR}\\s?시(?!\\s?간)`);
const tell = (say) => ({ do: 'tell', say }), PARTS = PART.slice(1, -1);
/** 때를 뜻하는데 아직 알아듣지 못하는 말. 내용에 섞어 넣고 한 번만 맞추면 약을 거르시게 된다 */
const HARD = new RegExp(`매주|매달|매월|매년|격일|격주|걸러|마다|요일|(^|\\s)(평일|주말|매일|날마다)|(하루|이틀|사흘|나흘|일주일|한\\s?(주|달)|\\d+\\s?(일|주|달))에\\s?(한|두|세|네|\\d)\\s?번|하루\\s?(한|두|세|네|\\d)\\s?번|(하루|이틀|사흘|나흘|닷새|엿새|이레|일주일|열흘|보름|며칠|[주달일])\\s?동안|(이틀|사흘|나흘|닷새|열흘|보름|주|달|\\d\\s?일|[이삼사오육칠팔구십]일)간(\\s|$)|(일주일|며칠)\\s?간(\\s|$)|당분간|건너|내후일|글피\\s?다음|(^|\\s)주\\s?(\\d|한|두|세|네|다섯|[일이삼사오육])\\s?(회|번)|(\\d|[이삼사오육칠])\\s?일에\\s?(한|두|\\d)\\s?번|(오늘|내일|모레|\\d\\s?일|[주달월])부터|빼고|빼놓고|제외하고|(^|\\s)[월화수목금토일](,?\\s[월화수목금토일])+(\\s|$)|(^|\\s)(두|세|네|[2-9])\\s?번(에|씩)?(\\s|$)|(첫|둘|셋|넷|마지막)\\S*\\s?주(\\s|$)|(^|\\s)(${PART.slice(1, -1)})(하고|이랑|랑|과|와|,|에|이나)?\\s?(${PART.slice(1, -1)})(으로|에|에도|\\s|$)|(다음|담|이번)\\s?(주|달)(\\s|에|$)|(일주일|[일이삼사]\\s?주|보름|한\\s?달|\\d+\\s?(주|달|개월))\\s?(뒤|후|있다|지나)`);
const CLOCKS = new RegExp(`(^|\\s)${HOUR}\\s?시(?!\\s?간|\\s?즈|\\s?작|\\s?장)`), UNIT = /(\d|[일이삼사오육칠팔구십]|한|두|세|반)\s?(초|분|시간|일)$/;
const DAYSAY = tell('그 되풀이나 날짜는 제가 아직 맞추지 못해요. 매일, 평일, 주말, 또는 월요일마다 아침 8시에처럼, 요일과 시각을 하나씩 말씀해 주세요.'), ONE = tell('시각이 둘로 들려서 맞추지 않았어요. 알려 드릴 시각을 하나만 넣어서 다시 말씀해 주세요.');
/** 무엇을 못 알아들었는지 그 말을 짚어 드린다. 같은 말을 되풀이하시게 하지 않는다 */
const stuck = (s) => { const m = s.match(HARD), a = m ? s.lastIndexOf(' ', m.index + (/^\s/.test(m[0]) ? 0 : -1)) + 1 : 0, b = m ? m.index + m[0].trimEnd().length : 0, e = s.indexOf(' ', b), w = m ? s.slice(a, e < 0 ? s.length : e).trim() : ''; if (w === '매일') return tell('매일 알려 드릴지 한 번만 알려 드릴지 헷갈려요. 매일 아침 8시에, 또는 오늘 저녁 8시에처럼, 시각 바로 앞에 말씀해 주세요.'); if (/^(매주|평일|주말|.요일)$/.test(w)) return tell('요일은 한 번에 하나씩, 또는 평일이나 주말로 말씀해 주세요. 월요일마다 오후 2시에 알려 줘처럼요.'); return w && w.length < 14 ? tell(`${w}, 이 말은 제가 아직 맞추지 못해요. 매일, 평일, 주말, 또는 월요일마다 아침 8시에처럼, 요일과 시각을 하나씩 말씀해 주세요.`) : DAYSAY; };
const AMPM = tell('오전인지 오후인지 알아듣지 못했어요. 오후 3시에처럼, 시각 바로 앞에 오전이나 오후를 붙여 주세요.');
/** 때가 이미 정해졌으면, 시각 뒤의 "월요일 약", "다음 주 예약", "매일 먹는 약", "두 번 넣으라고"는 할 일의 내용이다 */
const soft = (s) => (/요일\S*\s\S*요일/.test(s) ? s : ` ${s}`.replace(/\s(다음|담|이번)\s?(주|달)(의)?(?=\s\S)/g, ' ').replace(/\s[일월화수목금토]요일(의|치)?(?=\s\S)/g, ' ').replace(/\s매일(?=\s\S+는\s)/g, ' ').replace(/\s(한|두|세|네|\d)\s?번(씩)?(?=\s\S)/g, ' '));
/** 다른 분께 전해 달라는 말인지. "엄마한테 전화하라고 알려 줘"는 내가 할 일이다 */
const forOther = (t) => { const m = t.match(/[가-힣]+(한테|에게|(?<!함)께|더러|보고)(는|도)?\s(.*)$/), by = t.match(/(^|\s)(?:문자|카톡|카카오톡|톡|메시지|전화)(?:으)?로\s(.*)$/); return /(단톡방?|톡방|카톡방|대화방|(가족|모임|동창|친구|회사|교회)들?\s?방)에(다|다가)?\s/.test(t) || !!by && !(!m && /(물어|여쭤|보내|답장|답하|부르|불러|예약|주문|신청|접수|확인|연락|전화|취소|문의)\S{0,4}\s?(하|보)?(라고|야\s?(한다고|해|돼|된다고))/.test(by[2])) || !!m && !(m[1] !== '더러' && m[1] !== '보고' && /^가라고|(먹이|받아|받으|갚|맡기|데려|전화|연락|문자|카톡|답장|편지|메일|인사|안부|말|얘기|이야기|부탁|물어|여쭤|보내|갖다|가져다|드리|주|사다|챙겨|돌려|통화).{0,8}(라고|야\s?(한다고|해|돼|된다고))/.test(m[3])); };

/** @returns {{at:number, every:null|'day'|'weekday'|'weekend'|number, run?:string, say?:string, wake?:boolean}|{do:'tell', say:string}|null} */
export function parse(text, now) {
  const keep = remind(text.trim()); if (keep !== text.trim()) { if (CLOCK.test(keep) || REL.test(keep)) return parse(keep, now); return /약|인슐린|주사/.test(keep) ? tell('몇 시에 알려 드릴까요? 매일 아침 8시에 약 먹으라고 알려 줘처럼, 시각을 넣어서 말씀해 주세요.') : null; }
  let t = ` ${text.trim()}`.replace(/^(\s+(말로야|저기요?|있잖아요?|야|음+|어+|그|나|저|나한테|저한테|좀))+[,.]?\s+/, ' ').trim().replace(/(^|\s)낼(?=\s|$)/, '$1내일').replace(/내일\s?모레/, '모레');
  t = t.replace(/(^|\s)정오(에|마다)?(?=\s|$)/, '$1낮 12시$2').replace(/(^|\s)자정(에|마다)?(?=\s|$)/, '$1밤 12시$2').replace(/(^|\s)(\d{1,2}):([0-5]\d)(?!\d)/g, (_, a, h, m) => `${a}${h}시${+m ? ` ${+m}분` : ''}`);
  t = t.replace(/(^|\s)([일이삼사오육칠팔구십]{1,3})일\s?(뒤|후)(?=에?(\s|$))/g, (all, a, n, w) => (sino(n) ? `${a}${sino(n)}일 ${w}` : all));
  t = t.replace(/(^|\s)(매일\s?매일|날마다|(매일\s|하루에?\s?)한\s?번(씩)?|하루도\s?빠짐없이|매일)(?=\s|$)/g, '$1매일').replace(/매일(\s매일)+/g, '매일');
  // 토씨가 붙거나 받아쓰기에서 붙어 버린 날. "내일은 오후 3시", "내일오후 3시", "매일아침 8시"
  t = t.replace(/\s(나|저)(를|도)?(\s?좀)?\s(?=깨워)/, ' ').replace(/^(.*?)모닝콜\s(.*?시(?:\s?반|\s?\d{1,2}\s?분)?)(?:에|로|으로)?\s?(?:맞춰|해|부탁해|걸어)\s?(?:줘|줘요|주세요)?[.!?]?$/, '$1$2에 깨워 줘');
  t = t.replace(/(으라|라)고\s?(좀\s?)?해\s?(줘|주세요|줘요)[.!?]?$/, '$1고 알려 줘').replace(/약\s?먹는\s?(거|것|걸)(\s?(잊지\s?않게|안\s?잊게|잊어버리지\s?않게|까먹지\s?않게))?(\s?좀)?(?=\s?(알려|챙겨))/, '약 먹으라고')
    .replace(/^(\S*약)(?:\s?먹(?:는|을))?\s?(?:알람|알림|시간)\s?(?:을|를|은)?\s(.*시(?:\s?반|\s?\d{1,2}\s?분)?)(?:으로|로|에)?\s?(?:맞춰|해|설정해|걸어)\s?(?:줘|줘요|주세요)[.!?]?$/, '$2에 $1 먹으라고 알려 줘')
    .replace(/(매일|평일|주말|요일)\s?마다/g, (a, w) => (w === '매일' ? w : `${w}마다`)).replace(/(^|\s)(이번|다음|담)\s?주\s?([일월화수목금토])요일\s?/g, '$1$2 주 $3요일 ').replace(/(^|\s)이번\s?달\s(?=\d{1,2}\s?일)/, '$1').replace(/(^|\s)(내일\s?)?모래(?=\s?(아침|새벽|오전|낮|점심|오후|저녁|밤|\S{1,2}\s?시))/, '$1모레')
    .replace(/(분|시간|반)만(?=\s)/, '$1').replace(/(분|시간|반)\s(자게|잘게|잘\s?테니까?|자고|누워\s?있게)\s(?=.*깨워)/, '$1 뒤에 ').replace(/^(?:\S+\s)?타이머\s(\S+\s?시간\s반|\S+\s?분)\s?(?=맞춰|해|켜)/, '$1 뒤에 알람 ').replace(/(시간\s반)\s?타이머/, '$1 뒤에 알람');
  const T = `(?=(?:${PARTS})|${HOUR}\\s?시(?!\\s?간))`;
  t = t.replace(/(^|\s)(오늘|내일|모레)\s?말고\s(?=오늘|내일|모레|글피)/, '$1').replace(/(^|\s)(맨날(\s?맨날)?|항상|늘|언제나|매일같이)(?=\s)(?!\s\S+는\s)/, '$1매일').replace(/(^|\s)주중(에는|엔|에)?(?=\s)/, '$1평일')
    .replace(/(^|\s)(오늘|내일|모레|글피)(은|는|도|만|에는|엔|에)(?=\s)/g, '$1$2').replace(new RegExp(`(^|\\s)(오늘|내일|모레|글피|매일|평일|주말|[${DAYS}]요일)(?:은|는|날|에는|엔|에)?\\s?${T}`, 'g'), '$1$2 ')
    .replace(/(^|\s)([일이삼사오유육칠팔구시십]{1,2})월\s?([일이삼사오육칠팔구십]{1,3})일(?=\S?\s)/, (all, a, mo, d) => { const x = { 유: 6, 시: 10 }[mo] ?? sino(mo), y = sino(d); return x && y ? `${a}${x}월 ${y}일` : all; })
    .replace(/(^|\s)([이삼]?십[일이삼사오육칠팔구]?)일(?=(에|은|날)?\s(?!뒤|후|동안|간|치))/, (all, a, d) => (sino(d) ? `${a}${sino(d)}일` : all));
  t = t.replace(/(^|\s)(이번|오는|돌아오는)\s(?=[일월화수목금토]요일)/g, '$1');
  let from = 0; t = t.replace(/(^|\s)(오늘부터|이제부터|지금부터|내일부터|모레부터|앞으로)(는|도)?\s(계속\s)?(?=매일|평일|주말|매주|[월화수목금토일]요일마다)/, (_, a, w) => { from = { 내: 1, 모: 2 }[w[0]] ?? 0; return a; });
  if (t.length > 90 || /(앱|어플)\s?(을|를)?\s?(열어|켜)/.test(t)) return null;
  // "알람 7시로 해 줘", "타이머 3분", "30분 타이머 맞춰 줘"
  let m = t.match(/^(알람|알림|타이머|모닝콜)\s?(을|를|좀)?\s?(.*(?:시|분|시간|초|반))(으로|로|에|뒤에|후에|만)?\s?(맞춰|해|설정해|걸어|켜|재)?\s?(줘|줘요|주세요|주라|주이소)?[.!?]?$/);
  if (m) t = `${m[3]}${/시(간)?$|초$|분$/.test(m[3]) && !/\d\s?시(\s|$|\s?(반|\d))|[가-힣]\s시(\s|$)/.test(m[3]) && !/시\s?\d|시\s?[일이삼사오육칠팔구십]/.test(m[3]) && (m[1] === '타이머' || /분$|시간$|초$/.test(m[3])) ? ' 뒤에' : '에'} 알람 맞춰 줘`;
  else t = t.replace(/^(.*?)(\d{1,3}|[일이삼사오육칠팔구십]{1,3}|한|두|세|반)\s?(초|분|시간)\s?(짜리\s?)?타이머/, '$1$2$3 뒤에 알람');
  t = t.replace(/^(?:(?:라면|계란|달걀|국수|시간|찜질|팩|양치|운동)\s?(?:을|를|은)?\s?)?([^\s시]{1,3}\s?(?:분|시간|초)(?:\s?반)?)\s?(?:(?:만|동안|좀)\s?)*(?:재|세|맞춰)\s?(?:줘|줘요|주세요|줄래|봐)[.!?]?$/, '$1 뒤에 알람 맞춰 줘'); // "라면 3분 재 줘"
  t = t.replace(/(^|\s)(나|저|우리)(한테|에게)(는|도|만)?(?=\s)/g, ' ').replace(/(^|\s)(내게|제게)(?=\s)/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/(^|\s)(일주일|한\s?주|이\s?주일?|두\s?주|보름|열흘|닷새|엿새|이레|여드레|아흐레|[1-4]\s?주일?)\s?(뒤|후|있다가)(에)?(?=\s)/, (_, a, b) => `${a}${b === '열흘' ? 10 : { 닷새: 5, 엿새: 6, 이레: 7, 여드레: 8, 아흐레: 9 }[b] ? { 닷새: 5, 엿새: 6, 이레: 7, 여드레: 8, 아흐레: 9 }[b] : /일주일|한|^1/.test(b) ? 7 : /보름/.test(b) ? 15 : /^\d/.test(b) ? parseInt(b, 10) * 7 : 14}일 뒤에`);
  t = t.replace(/(으라|라)\s?(캐라|캐\s?줘|해라|해\s?줘)[.!?]?$/, '$1고 알려 줘');
  if (!ASK.test(t)) return null;
  if (/(알려|읽어|들려|틀어|켜|꺼|봐|보여|열어)\s?(주고|주시고|줘\s?그리고)\s/.test(t) && (CLOCK.test(t) || REL.test(t))) return tell('부탁이 두 가지로 들려요. 하나씩 말씀해 주세요. 알림은 아직 맞추지 않았어요.');
  const said = /(라고|다고|자고|라꼬|캐라)(\s|$)/.test(bare(t)), wake = /깨워|모닝콜/.test(t), noun = NOUN.test(t) && !VERB.test(t), sure = said || wake || noun;
  if (/(시간|분)\s?(마다|에\s?한\s?번|간격)/.test(t) && /(는지|은지|을지|한지)(\s?좀)?\s?(알려|말해)/.test(t)) return null; // 버스가 몇 분마다 오는지 묻는 말이다
  const told = text.trim(), who = told.split(/한테|에게|(?<!함)께|더러|보고/)[0]; // "딸한테 아홉 시에 연락하라고 해 줘"는 딸에게 보내는 말이다
  if (forOther(t) || /^(\S+\s)?\S+(한테|에게|(?<!함)께|더러|보고)(는|도)?\s.*(라고|다고|자고)\s?(좀\s?)?해\s?(줘|주세요|줘요)[.!?]?$/.test(told) && !/^(나|저|우리)(한테|에게)/.test(told) && !new RegExp(CLOCK.source).test(who)) return null;
  const hard = (s) => HARD.test(s), wish = sure || /약|매일|매주|마다/.test(t);

  if (/(시간|분)\s?(마다|에\s?한\s?번|간격)/.test(t) && !/하루에\s?한\s?번/.test(t)) return tell('몇 시간마다 알려 드리는 것은 아직 못 해요. 매일 아침 8시에 약 먹으라고 알려 줘처럼, 시각을 하나씩 말씀해 주세요.');
  // "주말 빼고"에서 주말만 알아들으면 거꾸로 맞추게 된다. 낱말을 떼어 내기 전에 먼저 본다
  if (/(주말|평일|요일|공휴일|휴일|명절|날)(은|는|만|들|에는|에)?\s?(빼|말고|제외)/.test(t) && (CLOCK.test(t) || sure)) return tell('빼고 알려 드리는 것은 제가 아직 못 해요. 매일, 평일, 주말, 또는 월요일마다 아침 8시에처럼, 알려 드릴 날로 말씀해 주세요.');
  if (/(\d|[이삼사오육칠])\s?일에\s?(한|두|\d)\s?번|(^|\s)주\s?(\d|한|두|세|네|다섯|[일이삼사오육])\s?(회|번)/.test(t) && (CLOCK.test(t) || sure)) return wish ? stuck(t) : null;
  let ahead = null; // '사흘 뒤 아침 8시'의 사흘
  if ((m = t.match(REL)) && (m[4] || /하루|이틀|사흘|나흘/.test(m[3]))) {
    const u = m[4] ?? '일', n = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4 }[m[3]] ?? (m[3] === '반' ? 0.5 : NUM[m[3]] ?? sino(m[3]));
    const pre = t.slice(0, m.index).trim(), post = t.slice(m.index + m[0].length), left = `${pre} ${bare(post)}`;
    if (hard(u === '일' ? left : `${pre} ${soft(bare(post))}`) || UNIT.test(pre)) return wish ? (UNIT.test(pre) ? tell('얼마 뒤인지 정확히 알아듣지 못했어요. 90분 뒤에 알려 줘처럼 하나로 말씀해 주세요.') : stuck(left)) : null;
    if (u !== '일' && wish) { // "내일 아침 8시 식후 30분 뒤", "저녁 먹고 30분 뒤": 지금부터 30분이 아니다
      const c = post.match(CLOCK); if (CLOCKS.test(pre) || c && c.index === 0 && c[9]) return ONE;
      if (/(^|\s)(내일|모레|글피)(\s|$)/.test(pre) || new RegExp(`(^|\\s)(${PARTS})(을|에)?\\s?(먹|밥|식사|식후|드시|드신)`).test(pre)) return tell('몇 시에 알려 드릴까요? 저녁 8시에 약 먹으라고 알려 줘처럼, 시각으로 말씀해 주세요.');
    }
    if (u === '일') {
      if (!(n >= 1 && n <= 60)) return null;
      if (!CLOCK.test(`${pre} ${post}`)) return sure || !bare(post) && !pre ? tell('그날 몇 시에 알려 드릴까요? 사흘 뒤 아침 8시에 병원 가라고 알려 줘처럼, 시각을 넣어서 다시 말씀해 주세요.') : null;
      ahead = n; t = `${pre} ${post}`.trim();
    } else if (n && !(m[3] === '반' && u !== '시간')) {
      const ms = n * { 초: 1000, 분: 60000, 시간: H, 일: DAY }[u] + (m[6] === '반' ? { 분: 30000, 시간: H / 2 }[u] ?? 0 : m[6] ? sino(m[6].replace(/\s?분$/, '')) * 60000 : 0);
      return ms > 0 && ms < 30 * DAY ? body(t.slice(0, m.index), t.slice(m.index + m[0].length), { at: now + ms, every: null, wake }, true, sure) : null;
    }
  }
  if (!(m = t.match(CLOCK))) {
    // 때를 말씀하셨는데 몇 시인지가 없다. 짐작하지 않고 여쭌다
    if (/(인지|는지|은지|을지)(\s?좀)?\s?(알려|말해)/.test(t)) return null;
    if (/하루에?\s?(두|세|네|\d)\s?번|아침\s?점심\s?저녁/.test(t)) return tell('알림은 한 번에 하나씩 맞출 수 있어요. 매일 아침 8시에 약 먹으라고 알려 줘처럼, 시각을 하나씩 말씀해 주세요.');
    return sure && new RegExp(`(^|\\s)(${PART.slice(1, -1)}|이따가?|조금\\s?있다가?|좀\\s?있다가?|나중에|내일|모레|매일|\\d{1,2}\\s?일|[월화수목금토일]요일)(에|마다)?(\\s|$)`).test(t) || sure && hard(t) ? tell('몇 시에 알려 드릴까요? 아침 8시에 약 먹으라고 알려 줘처럼, 시각을 넣어서 다시 말씀해 주세요.') : null;
  }
  let pre = t.slice(0, m.index).trim(), post = bare(t.slice(m.index + m[0].length)), every = null, day = ahead, x; let [, , part, tick, hh, half, min, , mark] = m, dow = null, nd = new Date(now);
  const eat = (re) => { const y = pre.match(re); if (y) pre = `${pre.slice(0, y.index)} ${pre.slice(y.index + y[0].length)}`.trim(); return y; };
  if (/(^|\s)[일월화수목금토]{2,6}(\s|$)|요일(이랑|하고|과|,)\s?[일월화수목금토]요일/.test(pre) && !/(^|\s)(매일|오일|일일|수일|토일)(\s|$)/.test(pre)) return tell('요일은 한 번에 하나씩, 또는 평일이나 주말로 말씀해 주세요. 월요일마다 오후 2시에 알려 줘처럼요.');
  if ((x = pre.match(/(^|\s)(?:\d{1,2}\s?월\s?)?\d{1,2}\s?일\s?([일월화수목금토])요일(에)?(?=\s|$)/))) { dow = DAYS.indexOf(x[2]); pre = pre.replace(/(일)\s?[일월화수목금토]요일(에)?(?=\s|$)/, '$1'); x = null; } // "1월 5일 월요일"은 날짜를 쓴다
  if (eat(/(^|\s)(매일|날마다|하루에\s?한\s?번)(?=\s|$)/)) every = 'day'; else if (eat(/(^|\s)평일(마다|에는|에)?(?=\s|$)/)) every = 'weekday'; else if (eat(/(^|\s)주말(마다|에는|에)?(?=\s|$)/)) every = 'weekend';
  else if ((x = eat(/(^|\s)매주\s?([일월화수목금토])요일(마다|에는|에)?(?=\s|$)/) ?? eat(/(^|\s)([일월화수목금토])요일마다(?=\s|$)/))) every = DAYS.indexOf(x[2]);
  else if ((x = eat(/(^|\s)(오늘|내일|모레|글피)(?=\s|$)/))) day = { 오늘: 0, 내일: 1, 모레: 2, 글피: 3 }[x[2]];
  else if ((x = eat(/(^|\s)(이번\s?주|다음\s?주|담\s?주)\s?([일월화수목금토])요일(에)?(?=\s|$)/))) { const w = (i) => (i + 6) % 7; day = w(DAYS.indexOf(x[3])) - w(nd.getDay()) + (/이번/.test(x[2]) ? 0 : 7); }
  else if ((x = eat(/(^|\s)([일월화수목금토])요일(에)?(?=\s|$)/))) day = (DAYS.indexOf(x[2]) - nd.getDay() + 7) % 7;
  else if ((x = eat(/(^|\s)(?:(\d{1,2})\s?월\s?)?(\d{1,2})\s?일(에|날|은|는)?(?=\s|$)/))) {
    const go = new Date(nd.getFullYear(), x[2] ? x[2] - 1 : nd.getMonth(), +x[3]), today = new Date(nd).setHours(0, 0, 0, 0);
    if (go.getDate() !== +x[3] || x[2] > 12) return null; if (go.getTime() < today) x[2] ? go.setFullYear(go.getFullYear() + 1) : go.setMonth(go.getMonth() + 1); day = Math.round((go.getTime() - today) / DAY);
    if (dow != null && go.getDay() !== dow) return tell(`${go.getMonth() + 1}월 ${go.getDate()}일은 ${DAYS[go.getDay()]}요일이에요. 날짜와 요일이 달라서 맞추지 않았어요. 날짜만, 또는 요일만 넣어서 다시 말씀해 주세요.`);
  }
  const dated = !!x && !/오늘|내일|모레|글피/.test(x[0]); eat(/(^|\s)이따가?(?=\s|$)/);
  const ticks = tick === '마다' || mark === '마다';
  if (every == null && day != null && ticks) { if (!/^\s*[일월화수목금토]요일(에)?$/.test(x?.[0] ?? '')) return wish ? DAYSAY : null; every = DAYS.indexOf(x[2]); day = null; } // "월요일 아침마다"
  if (every == null && day == null) { // "아침 7시에 매일 깨워 줘", "8시에 약 먹으라고 매일 알려 줘"
    if ((x = post.match(/(^|\s)(매일|평일마다|주말마다|(?:매주\s?)?[일월화수목금토]요일마다|매주\s?[일월화수목금토]요일)$/) ?? post.match(/^()(매일|평일마다|주말마다|[일월화수목금토]요일마다)\s(?!\S+는\s)/))) { every = /매일/.test(x[2]) ? 'day' : /평일/.test(x[2]) ? 'weekday' : /주말/.test(x[2]) ? 'weekend' : DAYS.indexOf(x[2].match(/(.)요일/)[1]); post = post.replace(x[0], ' ').trim(); x = null; }
    else if (ticks) every = 'day';
  }
  let before = false; if (min && !mark && /^전(에)?(\s|$)/.test(post)) { before = true; post = post.replace(/^전(에)?\s?/, ''); } // 8시 10분 전
  // "10시에 병원 간다고 한 시간 전에 알려 줘"는 9시다. 10시에 울리면 이미 늦는다
  let off = null, y; const E = /(^|\s)(?:(?:되기|하기|가기|나가기|출발하기|시작하기)\s)?(?:(\d{1,3}|[일이삼사오육칠팔구십]{1,3}|한|두|세|네|다섯|반)\s?(분|시간)(\s?반)?\s?전|(하루\s?전날?|전날|이틀\s?전))(에|쯤에|쯤)?(?=\s|$)/;
  const meal = (q, e) => (e && /(식사|밥|먹기|드시기|자기|취침)\s*$/.test(q.slice(0, e.index)) ? null : e); // "식사 30분 전에 약 먹으라고"는 할 일이다
  if ((y = meal(post, post.match(E)) ?? meal(pre, pre.match(E)))) {
    const n = y[2] === '반' ? 0.5 : NUM[y[2]] ?? (y[2] ? sino(y[2]) : 0); if (y[5] ? every != null : !n) return wish ? tell('몇 시에 알려 드릴지 시각으로 말씀해 주세요. 내일 아침 9시에 병원 가라고 알려 줘처럼요.') : null;
    off = y[5] ? { days: /이틀/.test(y[5]) ? 2 : 1 } : { ms: n * (y[3] === '분' ? 60000 : H) + (y[4] ? H / 2 : 0) }; post = post.replace(E, ' ').trim(); pre = pre.replace(E, ' ').trim();
  }
  if (MORE.test(post) || new RegExp(`(^|\\s)(${PARTS})(하고|이랑|랑|과|와|,|에도?)?$`).test(pre) && part) return tell('알림은 한 번에 하나씩 맞출 수 있어요. 시각을 하나만 넣어서 다시 말씀해 주세요.');
  if (CLOCKS.test(` ${post}`) || CLOCKS.test(pre)) return wish ? ONE : null;
  if (/\S까지(\s|$)|(^|\s)\S*내내(\s|$)/.test(pre) || /내내(\s|$)/.test(post)) return wish ? tell('언제까지 알려 드릴지는 제가 아직 맞추지 못해요. 까지라는 말을 빼고, 매일 아침 8시에 약 먹으라고 알려 줘처럼 말씀해 주세요. 다 드시면 알림 지워 줘라고 하시면 돼요.') : null;
  if (/(^|\s)(오늘|내일|모레|글피)(하고|이랑|랑|과|와|,)?(\s|$)|(^|\s)(설날|설|추석|새해|명절|크리스마스|성탄절|음력|내달|말일|월말|생일날|제삿날|장날|이번|다음|담)(에)?(\s|$)|(^|\s)\d{1,2}$|(^|\s)\d{1,2}\s?(월|일)(?!\s?(치|분|차))/.test(pre)) return wish ? DAYSAY : null; // 날이 하나 더 남았다
  const set = every != null || day != null, late2 = set ? soft(post) : post;
  if (hard(pre) || hard(late2)) return wish ? stuck(hard(pre) ? pre : late2) : null;
  if (set && /(^|\s)(\d{1,2}|[이삼사오육칠팔구십]{1,3})\s?일(에)?(?=\s|$)/.test(pre)) return wish ? DAYSAY : null; // 알아듣지 못한 때가 남았으면 맞추지 않는다
  if (ahead != null && (every != null || day !== ahead)) return DAYSAY;
  if (/^(전(에|쯤)?(\s|$)|부터|까지|이후|이전|이?\s?넘|이?\s?지나|사이)/.test(post)) return sure ? tell('언제 알려 드릴지 몇 시 몇 분으로 말씀해 주세요. 8시 10분에 약 먹으라고 알려 줘처럼요.') : null;
  let h = NUM[hh] ?? Number(hh), mi = half ? 30 : min ? sino(min) : 0; if (h > 24 || mi == null || mi > 59) return null; if (before) mi = -mi;
  if (h === 24) h = 0;
  if (!part && h >= 1 && h <= 12) { // "매일 저녁 약 8시에": 떨어져 있어도 저녁이다
    const FAR = new RegExp(`(^|\\s)(${PARTS}|자기\\s?전|잠자기\\s?전)(에|마다)?(?=\\s|$|약|밥|식사|식후|기도|예배|미사|먹)`), next1 = !FAR.test(pre) && new RegExp(`(^|\\s)(내일|모레|다음\\s?날)\\s?(${PARTS})`).test(post);
    if (next1 && (every != null || day > 0)) return AMPM; // "9시에 내일 아침 약 챙기라고"의 아침은 알려 드릴 때가 아니다
    const far = next1 ? null : (pre.match(FAR) ?? post.match(FAR)), w = far && (/자기/.test(far[2]) ? '밤' : far[2]);
    if (w) { const fit = { 아침: [5, 11], 새벽: [1, 6], 오전: [1, 11], 낮: [11, 5], 점심: [11, 4], 오후: [1, 11], 저녁: [4, 11], 밤: [7, 12] }[w]; if (fit[0] <= fit[1] ? h < fit[0] || h > fit[1] : h < fit[0] && h > fit[1]) return wish ? AMPM : null; part = w; }
  }
  const late = /오후|저녁|밤|낮|점심/.test(part ?? ''), early = /아침|새벽|오전/.test(part ?? '');
  if (late && h < 12 && !(part === '밤' && h < 5) && !(/낮|점심/.test(part) && h >= 10)) h += 12; else if (early && h === 12) h = 0; else if (part === '밤' && h === 12) { h = 0; if (day != null) day += 1; }
  if (!part && h >= 7 && h <= 12 && /(^|\s)(자라고|자야|주무|취침|잠자리)/.test(post)) { part = '밤'; if (h < 12) h += 12; else { h = 0; if (day != null) day += 1; } }
  const vague = !part && h >= 1 && h <= 12, at = (dd, hr) => { const g = new Date(now); g.setDate(g.getDate() + dd); g.setHours(hr, mi, 0, 0); return g.getTime(); };
  if (vague && h < 12) {
    // 아침인지 저녁인지 안 하셨으면: 되풀이와 다른 날은 6시부터 11시까지를 오전으로, 오늘은 가장 먼저 오는 때로. 깨워 달라는 말은 아침이다
    if (every != null || day > 0 || wake && h >= 4) h += h >= (wake ? 4 : 6) ? 0 : 12; else if (at(0, h) <= now && !(dated && day === 0 && h >= 8) && (day === 0 || h < 6 || at(0, h + 12) > now)) h += 12;
  }
  let when;
  if (every != null) when = next(at(from, h), every, now);
  else { when = at(day ?? 0, h); if (when <= now) { if (day != null && !(dated && /요일/.test(x[0]))) return sure || !post || /^약/.test(post) ? tell('그 시각은 이미 지났어요. 언제 알려 드릴지 다시 말씀해 주세요.') : null; when = at((day ?? 0) + (day == null ? 1 : 7), h); if (when <= now) return null; } }
  if (!off) return body(pre, post, { at: when, every, wake }, !!mark, sure);
  const real = when, g = new Date(when); if (off.days) g.setDate(g.getDate() - off.days); else g.setTime(when - off.ms); when = g.getTime();
  if (every != null && g.getDate() !== new Date(real).getDate()) return tell('몇 시에 알려 드릴지 시각으로 말씀해 주세요. 매일 밤 11시에 약 먹으라고 알려 줘처럼요.');
  if (every != null) when = next(when - 7 * DAY, every, now); else if (when <= now) return tell('그 시각은 이미 지났어요. 언제 알려 드릴지 다시 말씀해 주세요.');
  const o = body(pre, post, { at: when, every, wake }, !!mark, true), r = new Date(real), c = clock(r.getHours(), r.getMinutes());
  return o?.say != null && !o.wake ? { ...o, say: `${off.days ? `${r.getMonth() + 1}월 ${r.getDate()}일 ` : ''}${c} ${o.say || '알림이에요.'}` } : o;
}
/** 때맞춰 알려 달라는 말 같은데 알아듣지 못한 것. "기차 시간 알려 줘"는 물음이다 */
export const about = (t) => !forOther(t) && !THEIRS.test(t) && /알람|^알림\s?(을|를|좀|하나)?\s?(맞춰|맞추|설정)|타이머|모닝콜|깨워\s?(줘|주|달)|((분|시간|초)(\s?반)?\s?(쯤|정도|만)?\s?(뒤|후|있다가?)에?|이따가?)\s?(다시\s?|꼭\s?|좀\s?|나\s?|저\s?|.{0,20}(라고|다고)\s?)*(알려|말해|불러)/.test(t) && !/(앱|어플|톡백|소리|진동)/.test(t);
/** 시각 없이 하신 알림 부탁. asked: 시각만 답하시면 거기에 끼워 넣을 말. "약 먹는 시간 알려 줘"는 물음이고, "카톡 알림"은 다른 앱의 알림이다 */
export function untimed(text) {
  const t = text.trim().replace(/[.!?~]+$/, '').replace(/^((말로야|저기요?|있잖아요?|야|음+|그럼|이제|나|저|나한테|저한테)[,.]?\s+)+/, '').replace(/\s+/g, ' '), PLEASE = '\\s?(?:줘|줘요|주세요|주라|주이소|줄래|줄래요|줘라)';
  const ask = (asked, say = '몇 시에 알려 드릴까요? 아침 8시처럼 시각만 말씀하셔도 돼요.') => ({ ...tell(say), asked });
  if (t.length > 40 || CLOCK.test(t) || REL.test(t) || forOther(t) || /(한테|에게|더러|보고)\s|주고\s|(?<!되|돼)면\s|음력|설날|추석|명절|보름|초하루|말일|생일날|제삿날|장날|성탄절|크리스마스/.test(t)) return null; // 제가 모르는 날은 AI가 알아듣는다
  if (new RegExp(`^타이머\\s?(?:을|를|좀|하나)?\\s?(?:맞춰|해|켜|설정해|부탁해)(?:${PLEASE})?$`).test(t)) return ask('타이머', '몇 분 뒤에 알려 드릴까요? 3분처럼 시간만 말씀하셔도 돼요.');
  if (new RegExp(`^(?:좀\\s?|일찍\\s?)*(?:깨워${PLEASE}|모닝콜\\s?(?:을|좀)?\\s?(?:맞춰|해|부탁해|걸어|울려)(?:${PLEASE})?)$`).test(t)) return ask('깨워 줘', '몇 시에 깨워 드릴까요? 아침 7시처럼 시각만 말씀하셔도 돼요.');
  let m = t.match(new RegExp(`^(.{0,16}?)\\s?(?:먹을\\s?(?:시간|때)\\s?(?:이|가)?\\s?되면|먹는\\s?(?:거|것|걸)|드실\\s?때\\s?되면)?\\s?(?:을|를|도|좀|꼭|\\s)*(알려|말해|챙겨)${PLEASE}$`));
  if (m && MEDS.test(m[1]) && !OTHERS.test(m[1]) && (m[2] === '챙겨' || /먹|드실/.test(t))) return ask(`${m[1].trim()} ${/인슐린|주사/.test(m[1]) ? '맞으라고' : '먹으라고'} 알려 줘`);
  m = t.match(new RegExp(`^(.{0,16}?)\\s?(알람|알림)\\s?(?:을|를|도|좀|하나|한\\s?개|\\s)*(맞춰|해|부탁해|걸어|켜|울려|만들어|추가해|예약해|설정해)(?:${PLEASE})?$`));
  if (m && !(m[2] === '알림' && (m[3] === '설정해' && !MEDS.test(m[1]) || m[3] === '켜' && !m[1])) && !OTHERS.test(m[1]) && !/(는|은|던|서|고|데|게)$|\s\S+\s\S+\s/.test(m[1])) {
    if (/^((오늘|내일)\s?)?(날씨|뉴스|일정)$/.test(m[1])) return ask(`매일 ${m[1].match(/날씨|뉴스|일정/)[0]} 알려 줘`, `몇 시에 ${josa(m[1].match(/날씨|뉴스|일정/)[0], '을/를')} 알려 드릴까요? 아침 8시처럼 시각만 말씀하셔도 돼요.`);
    return ask(`${m[1]} ${m[2]} 맞춰 줘`.trim());
  }
  if (/오늘|내일|모레|글피|요일|\d\s?일(\s|에)|(다음|이번)\s?주/.test(t) && /(날인|야\s?[하되]|[하있])는?데/.test(t) && due(t) !== t) return ask(due(t)); // "내일 병원 가는 날인데 알려 줘"
  // "병원 가라고 알려 줘". "영희라고 알려 줘"는 이름이다
  m = t.match(new RegExp(`^(.{0,24}?(?:으|하|가|오|나|사|내|끄|켜|자|보|타|주|기|시|리|우|그|빼|쉬|두|걸|들|열|놓|널|풀)라고)\\s?(?:(?:좀|꼭|잘|나중에|잊지\\s?않게)\\s?)*(알려|말해|얘기해|이야기해|해)${PLEASE}$`));
  if (m && !/뭐라고|어떻게|누가|왜\s|방법|는\s?(데|곳|법)/.test(m[1]) && (m[2] !== '해' || /약|먹|드시|챙기|마시|맞으/.test(m[1]))) return ask(`${m[1]} 알려 줘`);
  return null;
}
const MEDS = /(약|인슐린|영양제|비타민|유산균|오메가|홍삼|주사)$/, OTHERS = /카톡|카카오|문자|메시지|메일|은행|뱅크|뱅킹|카드|증권|주식|토스|쿠팡|배민|배달|택배|배송|유튜브|인스타|페이스북|네이버|당근|쇼핑|광고|푸시|앱|어플|소리|진동|무음|잠금|방해|톡백|전화|재난|입금|결제|패스|게임|업데이트|버전|새\s?글|댓글|티비|라디오|예약$|계약$|요약$/;
/** "카톡 알람 맞춰 줘"는 다른 앱의 알림이다. 언제 알려 드릴지 여쭙지 않는다 */
const THEIRS = new RegExp(`(?:${OTHERS.source.replace('전화|', '')})\\s?(?:의\\s?)?(?:알람|알림)`);
/** 약인데 어느 날인지 안 하셨다. 한 번만 울리면 다음 날부터 거르시게 된다 */
export const pill = (t) => /약|인슐린|영양제|비타민|유산균|오메가|홍삼|주사/.test(t) && !/예약|계약|요약/.test(t) && !/오늘|내일|모레|글피|매일|날마다|평일|주말|요일|\d\s?일|뒤에/.test(t);
/** AI가 알아들은 때. 'YYYY-MM-DD HH:mm' */
export function made({ time, every = 'once', what: w = '' }, now) {
  const m = String(time).match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})/); if (!m) return null;
  const at = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime(), e = every === 'once' || every == null ? null : /^[0-6]$/.test(every) ? Number(every) : ['day', 'weekday', 'weekend'].includes(every) ? every : undefined;
  if (e === undefined || !at || e == null && (at <= now || at > now + 400 * DAY)) return null;
  const s = String(w).trim().slice(0, 80); return { at: e == null ? at : next(at, e, now), every: e, ...phrase(s, /일어나|깨/.test(s)) };
}
/** 되풀이하는 것의 다음 때 */
export function next(at, every, now) {
  const d = new Date(at), ok = (x) => every === 'day' || (every === 'weekday' ? x > 0 && x < 6 : every === 'weekend' ? x === 0 || x === 6 : x === every);
  for (let i = 0; i < 400 && (d.getTime() <= now || !ok(d.getDay())); i++) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** 무엇을 알려 드릴지. pre: 때보다 앞에 하신 말, post: 뒤에 하신 말 */
function body(pre, post, { wake, ...o }, marked, sure) {
  const rest = bare(post).replace(/\s?(좀|꼭|한번)\s?$/, '').replace(/^(나|저)(한테|에게)?\s/, '').trim().replace(/^((?:새\s?|온\s?|안\s?읽은\s?)*(?:카톡|카카오톡|문자|메시지))(?:이|가)?\s?(?:온\s?(?:것|거|걸|게)(?:\s?있는지)?|왔는지|있는지)$/, (a, b) => (o.every != null ? b : a)), p = pre.trim();
  if (o.every != null && /(비|눈|우산).{0,6}(는지|을지|나|냐고|까)$|(춥|덥).{0,3}(지|나|냐고)$/.test(rest)) return { ...o, run: '오늘 날씨' };
  if (/(^|\s)(출발|도착|시작|끝나|열리|여는|하는|있는|가는|오는|떠나|기차|버스|비행기|표|거|것|꺼|차)/.test(rest) && !sure) return null; // "8시에 하는 방송 알려 줘"는 찾아 달라는 말이다
  if (!sure && /(이름|번호|약국|병원|식당|가게|곳|데)$/.test(rest) && /(는|은|한)\s/.test(rest)) return null; // 찾아 달라는 말이다
  if (/(는지|은지|을지|뭔지|누군지|어딘지|냐고|은가|는가|나|까)$/.test(rest) && !/니까$/.test(rest)) return null; // 묻는 말이다
  if (o.every == null && /^온\s?(문자|카톡|카카오톡|메시지)/.test(rest)) return null; // 이미 온 것을 읽어 달라는 말이다
  let s = [p, rest].filter(Boolean).join(' ').replace(/\s?(을|를|은|는)$/, '').trim();
  const r = phrase(s, wake);
  if (o.every == null && !marked && r.run) return null; // "내일 아침 8시 날씨 알려 줘"는 지금 알고 싶으신 것이다
  if (!r.run && !sure && o.every == null && !(marked && !p) && s && !/약$|먹|드실|되니까$/.test(s) && !(p && !rest)) return null;
  return { ...o, ...r };
}
export function phrase(s, wake) {
  s = s.replace(/(어야|아야|해야|야)\s?(되|하|돼|된)(니까|서|거든|는데|다고)$/, '$1 한다고').replace(/라\s?캐라$|라꼬$/, '라고').replace(/먹게$/, '먹으라고').replace(/(가|하|나가|사|챙기)게$/, '$1라고').replace(/(먹을|드실)\s?시간(이라고)?$/, '');
  if (/^(오늘\s?|내일\s?)?([가-힣]{2,3}\s)?날씨$/.test(s)) return { run: /내일|오늘/.test(s) ? s : `오늘 ${s}` };
  if (/^(오늘\s?)?(주요\s?)?뉴스$/.test(s)) return { run: '뉴스 읽어 줘' };
  if (/^(오늘\s?|내일\s?)?일정$/.test(s)) return { run: `${/내일/.test(s) ? '내일' : '오늘'} 일정 알려 줘` };
  const l = s.match(/^(온\s?|새\s?|안\s?읽은\s?)?(카톡|카카오톡|문자|메시지)(\s?온\s?(것|거|걸))?$/); if (l) return { run: `${{ 문자: '문자', 메시지: '메시지' }[l[2]] ?? '카카오톡'} 읽어 줘` };
  s = s.replace(/\s?(이?인데|이?있는데|이?있으니까|이?있어서|이?니까)$/, '');
  if (wake) return { say: '일어나실 시간이에요.', wake: true };
  s = s.trim(); if (!s) return { say: '' };
  if (/(^|\s|[가-힣])약$/.test(s) && !/예약|계약|절약|요약$/.test(s)) return { say: `${s} 드실 시간이에요.` };
  return { say: /(라고|다고|자고)$/.test(s) ? `${s} 하셨어요.` : /[.!?]$/.test(s) ? s : /(요|다|야|까|지|자|줘)$/.test(s) ? `${s}.` : `${s} 알림이에요.` };
}
export function when(a, now) {
  const d = new Date(a.at), n = new Date(now), c = clock(d.getHours(), d.getMinutes());
  if (a.every != null) return `${a.every === 'day' ? '매일' : a.every === 'weekday' ? '평일마다' : a.every === 'weekend' ? '주말마다' : `매주 ${DAYS[a.every]}요일`} ${c}`;
  const e = new Date(d); if (!d.getHours()) e.setDate(e.getDate() - 1); // 밤 12시는 그 전날 밤으로 부른다. 내일 0시는 "오늘 밤 12시"다
  const diff = Math.round((e.setHours(0, 0, 0, 0) - n.setHours(0, 0, 0, 0)) / 864e5);
  return `${diff < 0 ? '이따' : ['오늘', '내일', '모레'][diff] ?? `${e.getMonth() + 1}월 ${e.getDate()}일`} ${c}`;
}
export const what = (a) => (a.wake || /^일어나실 시간/.test(a.say) ? '일어나시라고' : a.run ? a.run.replace(/\s?(읽어|알려)\s?줘$/, '') : a.say.replace(/\s?하셨어요\.$/, '').replace(/ 드실 시간이에요\.$/, ' 드시라고').replace(/ 알림이에요\.$/, '').replace(/\.$/, '') || '알림');
export const label = (a, now) => `${when(a, now)}에${a.run ? ` ${josa(what(a), '을/를')}` : !a.say ? '' : ` ${/(라고|다고|자고)$/.test(what(a)) ? what(a) : josa(what(a), '이라고/라고')}`}`;
/** 알림 말에서 할 일만. "약 드실 시간이에요"와 "약 먹으라고 하셨어요"는 같은 약이다 */
export const core = (s) => String(s ?? '').replace(/(\s?(을|를))?\s?(드실 시간이에요|(먹|드시|챙기)\S*라고 하셨어요|하셨어요|알림이에요)\.$/, '').trim();
/** 기다리던 알림 부탁 o를 AI가 맞추려던 r이 대신하는지. 때만 같고 다른 일이면 아니다. 약이 말없이 빠지면 안 된다 */
export function twin(o, r, asked) {
  const a = core(o?.say), b = core(r.say), same = a === b || !!a && !!b && (a.includes(b) || b.includes(a)), time = !!o?.at && Math.abs(o.at - r.at) < 60000 && String(o.every ?? null) === String(r.every ?? null);
  return asked ? same || time && !/약|인슐린/.test(a) : same && time;
}
export const ONEDAY = tell('하루만 바꾸는 것은 아직 못 해요. 약 알림 9시로 바꿔 줘라고 하시면 앞으로 계속 9시에 알려 드려요.');
/** 맞춰 둔 것 듣기, 지우기 */
export function wants(t) {
  const lock = t.match(/^(휴대폰이\s?|화면이\s?)?잠겨\s?(있어도|있을\s?때도?|있으면)\s?알림\s?(내용)?\s?(은|을|도|까지)?\s?(다\s?)?(읽지|읽어|말해|말하지)\s?(줘|주세요|마|말아\s?줘)?/); if (lock) return { do: 'loud', on: !/지$/.test(lock[6]) };
  if (/^((내가|내|제|지금|오늘|내일)\s?)?((맞춰\s?(둔|놓은)|맞춘|예약(한|해\s?둔)|설정한|걸어\s?둔)\s?(알람|알림|것|거)?|알람)\s?(을|를|은|는|이|들|에)?\s?(다\s?|모두\s?)?(목록|뭐|무엇|몇\s?시|몇\s?개|언제|있어|있나|알려|말해|읽어|확인|보여)/.test(t)) return { do: 'list' };
  if (!/카톡|카카오|문자|메시지|소리|알림음|앱/.test(t)) {
    if (/(알람|알림)\s?(은|이|을)?\s?(몇\s?시|언제\s?울|맞춰져|목록)/.test(t) && !/(맞춰|해)\s?(줘|주세요)[.!?]?$/.test(t)) return { do: 'list' };
    const mv = t.match(/^(.{0,40}?)\s?(?:알람|알림)\s?(?:시간|시각)?\s?(?:을|를|은)?\s(.+?)\s?(?:으로|로|만|만큼)?\s?(바꿔|옮겨|변경해|늦춰|미뤄|당겨|앞당겨)\s?(?:줘|줘요|주세요|줄래)[.!?]*$/);
    if (mv && /(^|\s)(오늘|내일|모레|하루)만(\s|$)|(^|\s)(오늘|내일)은(\s|$)/.test(`${mv[1]} ${mv[2]}`)) return ONEDAY;
    if (mv) return { do: 'move', dated: /(^|\s)(오늘|내일)(\s|$)/.test(`${mv[1]} ${mv[2]}`), text: mv[1].replace(/^(내|제)\s/, '').trim(), to: mv[2], shift: /늦춰|미뤄/.test(mv[3]) ? 1 : /당겨/.test(mv[3]) ? -1 : 0 };
  }
  const m = t.match(/^(.{0,40}?)\s?(맞춰\s?(?:둔|놓은)\s?|맞춘\s?|설정한\s?)?(알람|알림\s?예약|알림|타이머|예약|시\s?거|시\s?것|분\s?거)\s?(을|를|은)?\s?(다\s?|모두\s?|전부\s?)?(지워|없애|취소해|취소|꺼|끄기|해제해|해제|삭제해|삭제|그만\s?해|그만)\s?(줘|줘요|주세요|주라|주이소|줄래)?[.!?]?$/);
  if (!m || m[3] === '예약' && !m[2]) return null; // "기차 예약 취소해 줘"는 다른 일이다
  if (/(^|\s)(오늘|내일|모레|이번\s?(주|달)|하루)만(\s|$)|(^|\s)(오늘|내일)은(\s|$)/.test(m[1])) return tell('하루만 쉬는 것은 아직 못 해요. 지우면 다음 날부터도 울리지 않아요. 아주 지우시려면 약 알림 지워 줘처럼 말씀해 주세요.');
  const text = `${m[1]}${/^(시|분)/.test(m[3]) ? m[3][0] : ''}`.trim();
  return { do: 'drop', all: !!m[5] && !text || /^(모든|전체|전부|다)$/.test(text), text, maybe: /은행|카드|결제|밥솥|세탁기|건조기|전기장판|장판|가스|보일러|에어컨|선풍기|청소기|텔레비전|티비|업데이트|새\s?버전|새\s?판|카톡|카카오|문자|메시지|톡백|유튜브|인스타|쇼핑|광고|푸시|전화|\s?앱|방\s?$/.test(text) }; // 다른 앱의 알림일 수도 있다
}
/** 지우라고 하신 것이 어느 알림인지. 때는 숫자로, 내용은 낱말로 견준다: "아침 8시"와 "오전 8시", "먹으라는"과 "먹으라고"는 같다 */
export function hits(l, r, now) {
  if (r.all || !r.text) return l;
  const m = r.text.match(CLOCK), h = m ? NUM[m[4]] ?? Number(m[4]) : 0, mi = m ? m[5] ? 30 : m[6] ? sino(m[6]) : null : 0;
  let rest = ` ${m ? r.text.replace(CLOCK, ' ') : r.text} `, day = null, part = m?.[2] ?? null;
  rest = rest.replace(/\s(매일|날마다|평일|주말|내일|오늘|모레)(에|마다|의)?(?=\s)/g, (_, w) => { day ??= w; return ' '; }).replace(/\s매주(?=\s)/g, ' ').replace(/\s([월화수목금토일])요일(에|마다)?(?=\s)/, (_, w) => { day ??= w; return ' '; });
  if (!part) rest = rest.replace(new RegExp(`\\s(${PARTS})(에)?(?=\\s)`), (_, w) => { part = w; return ' '; });
  const words = rest.trim().split(/\s+/).map((w) => w.replace(/(이라는|라는|라고|으라고|다고|자고|에|을|를|은|는)$/, '').replace(/^(깨우|깨워|기상|모닝콜)\S*$/, '일어나')).filter((w) => w && !/^(먹\S*|드시\S*|드실|마시\S*|하|한|할|가|갈|울리|오|있|알려\S*|말한|맞\S*|둔|놓은|시간|그|저|이|내|거|것)$/.test(w));
  return l.filter((a) => {
    const d = new Date(a.at), hr = d.getHours(), text = `${when(a, now)} ${what(a)} ${a.say ?? ''}`;
    if (m && (hr % 12 !== h % 12 || mi != null && d.getMinutes() !== mi)) return false;
    if (part && !(m ? /오후|저녁|밤|낮|점심/.test(part) === hr >= 12 : { 아침: hr >= 5 && hr < 11, 새벽: hr < 6, 오전: hr < 12, 낮: hr >= 11 && hr < 17, 점심: hr >= 11 && hr < 15, 오후: hr >= 12, 저녁: hr >= 17 && hr < 22, 밤: hr >= 19 || hr < 4 }[part])) return false;
    if (day && !(day === '매일' || day === '날마다' ? a.every === 'day' : day === '평일' ? a.every === 'weekday' : day === '주말' ? a.every === 'weekend' : day.length === 1 ? a.every === DAYS.indexOf(day) || a.every == null && d.getDay() === DAYS.indexOf(day) : when(a, now).startsWith(day))) return false;
    return words.every((w) => (w.length > 1 ? text.replace(/\s/g, '').includes(w) : new RegExp(`(^|[^예계절요])${w}(?=\\s|$|[을를도은는이])`).test(text)));
  });
}
/** 알림에 다른 부탁이 이어진 말을 [알림, 다른 부탁]으로 나눈다. 아니면 null. "내일 7시에 깨워 주고 뉴스 틀어 줘" */
export function split(text, now) {
  const t = text.trim(), timed = (x) => CLOCK.test(x) || REL.test(x);
  const w = t.match(/^(.{2,60}?(?:알려|읽어|들려|틀어|켜|꺼|봐|보여|열어))\s?(?:주고|주시고|줘\s?그리고)\s+(.{3,80})$/); // "날씨 알려 주고 7시에 깨워 줘"
  if (w && !timed(w[1])) { const p = parse(w[2], now); return p && !p.do ? [w[2], `${w[1]} 줘`] : null; }
  const m = t.match(/^(.{3,60}?(?:깨워|알려|맞춰|울려))\s?(?:주고|주시고|줘\s?그리고|주고\s?나서)\s+(.{2,80}(?:줘|줘요|주세요|줄래|줄래요|봐)[.!?]?)$/); if (!m) return null;
  const a = `${m[1]} 줘`, p = parse(a, now); if (!p || p.do) return null;
  let b = m[2]; const c = a.match(CLOCK), d = b.match(CLOCK), h = (x) => NUM[x[4]] ?? +x[4];
  if (b.match(REL)?.[4]) return null; // 앞 알림부터 30분 뒤인지, 지금부터인지 알 수 없다
  if (d && !c) return null;
  if (d && !/오늘|내일|모레|글피|매일|평일|주말|요일|\d\s?일/.test(b)) { // 같은 날의 알림이다. 오전인지 오후인지 분명하지 않으면 나누지 않고 여쭌다
    if (c[2] && !d[2] && !(h(d) > h(c) && h(d) < 12)) return null;
    const pre = a.slice(0, c.index).trim(); if (/(라고|다고)(\s|$)/.test(pre)) return null;
    b = `${pre} ${c[2] && !d[2] ? `${c[2]} ` : ''}${b}`.trim();
  }
  return [a, b];
}
/** "약 먹는 거 잊지 않게 해 줘"는 적어 둘 말이 아니라 알림 부탁이다 */
/** "열 시에 드라마 하는데 알려 줘"는 그렇게 한다고 알려 달라는 말이다. "약국 있는데 알려 줘"는 곳을 묻는 말이라, 때가 있는 일일 때만 듣는다 */
const EVENT = '약속|모임|예약|수업|회의|행사|잔치|생일|시험|면접|검사|진료|상담|교육|강의|예배|미사|법회|제사|결혼식|장례식|치료|재활|경기|축구|야구|공연|방송|드라마|연속극';
const DUE = new RegExp(`(야\\s?(?:하|되)|(?:${EVENT})(?:이|가|을|를|도)?\\s?(?:하|있)|\\S\\s(?:가|오)|날인)는?데(?:요)?[,.]?\\s?(?:(?:꼭|좀|잘|미리|나한테|나|저한테)\\s)*(?:알려|말해)\\s?(줘|줘요|주세요)[.!?]?$`);
const due = (t) => (/몇|언제|누가|누구|어디|얼마|무슨|무엇|뭐|뭘|어떻게|어떤|왜|날씨|뉴스|(는|은|인|한|될|할)지(\s|$)|(한테|에게)\s/.test(t) ? t : t.replace(DUE, (_, v, p) => (v === '날인' ? `날이라고 알려 ${p}` : `${v.slice(0, -1)}${{ 하: '한', 있: '있', 가: '간', 오: '온', 되: '된' }[v.at(-1)]}다고 알려 ${p}`)));
const remind = (t) => due(t).replace(/(먹|맞|넣|끄|잠그|가|내|타|챙기|마시)는\s?(거|것|걸|일)\s?(을|를)?\s?(좀\s?|꼭\s?)?(까먹지|잊지|잊어버리지)\s?(마|마요|마세요|말아\s?줘|않게\s?해\s?(줘|주세요))[.!?]?$/, (_, v) => `${v}${/[먹맞넣]/.test(v) ? '으' : ''}라고 알려 줘`);
/** "몇 시에 알려 드릴까요?"에 시각만 답하신 말을 앞의 부탁에 끼운다. 시각만이 아니면 null */
export function fill(asked, text) {
  const s = text.trim().replace(/^(음+|어+|네|응|그럼)[,.]?\s+/, ''), far = s.match(/^(?:지금부터\s?)?((?:\d{1,3}|[일이삼사오육칠팔구십]{1,3}|한|두|세|네|다섯|열|스무|반)\s?(?:분|시간)(?:\s?반|\s?(?:\d{1,2}|[일이삼사오육칠팔구십]{1,3})\s?분)?)\s?(뒤|후|있다가|이따가)?(?:에)?(?:요|이요|이에요|예요)?(?:\s?(?:알려|깨워|해|맞춰)\s?(?:줘|주세요))?[.!?]?$/);
  if (far && (asked === '타이머' || far[2])) return `${far[1]} 뒤에 ${asked === '타이머' ? '알려 줘' : remind(asked.trim())}`; if (asked === '타이머') return null;
  const m = s.match(new RegExp(`^((?:(?:매일|오늘|내일|모레)\\s?)?(?:${PARTS})?\\s?${HOUR}\\s?시(?:\\s?반|\\s?${MIN}\\s?분)?)\\s?(?:쯤|정각)?(?:에|로)?(?:요|이요|에요|이에요|예요)?(?:\\s?(?:알려|깨워|해)\\s?(?:줘|주세요))?[.!?]?$`)); if (!m) return null;
  const a = remind(asked.trim()), b = a.replace(/(알려|말해|깨워|알람|알림|해)(?=\s?(맞춰\s?)?(줘|주세요)[.!?]?$)/, `${m[1]}에 $1`); return b === a ? null : b;
}
/** 맞춰 둔 알림 a를 말씀하신 때로 옮긴 때. 알아듣지 못했으면 null. 오전·오후를 안 하셨으면 전과 같은 쪽으로 본다 */
export function moved(a, { to, shift }, now, set = false) {
  if (shift) to = to.replace(/^더\s/, '').replace(/\s?(더|뒤|앞)$/, '');
  const on = a.every == null ? to.match(/^(오늘|내일|모레)\s+(?=\S)/) : null; if (on) to = to.slice(on[0].length);
  const d = new Date(a.at), was = d.getHours(), len = to.match(new RegExp(`^${HOUR.replace('|열한', '|반|열한')}\\s?(시간|분)(\\s?반)?$`)) ?? to.match(/^([일이삼사오육칠팔구십]{1,3})\s?(분)$/); let h, mi;
  if (shift && len) {
    const n = len[1] === '반' ? 0.5 : NUM[len[1]] ?? sino(len[1]), day = d.getDate(); if (!n) return null;
    d.setMinutes(d.getMinutes() + shift * (n * (len[2] === '분' ? 1 : 60) + (len[3] ? 30 : 0))); if (a.every != null && a.every !== 'day' && d.getDate() !== day) return null; // 요일이 바뀐다
    h = d.getHours(); mi = d.getMinutes();
  } else {
    const m = to.match(CLOCK); if (!m || to.replace(CLOCK, ' ').trim()) return null;
    h = NUM[m[4]] ?? Number(m[4]); mi = m[5] ? 30 : m[6] ? sino(m[6]) : 0; if (h > 24 || mi == null || mi > 59) return null;
    if (m[2]) { const p = parse(`내일 ${to.trim()}에 알람 맞춰 줘`, now); if (!p || p.do) return null; const x = new Date(p.at); h = x.getHours(); mi = x.getMinutes(); if (h < 5 && m[2] === '밤' && a.every !== 'day') return null; } // 어느 날 밤인지 헷갈린다
    else if (h >= 1 && h <= 12) { const far = (x) => Math.min(Math.abs(x - was), 24 - Math.abs(x - was)) + (x < 5 && !(was < 5 || was >= 21 && (a.every == null || a.every === 'day')) ? 24 : 0); h %= 12; if (far(h + 12) < far(h)) h += 12; } // 원래 시각에서 가까운 쪽. 낮 알림이 한밤으로 가지 않는다
    else h %= 24;
  }
  const o = new Date(a.at); if (on) { o.setTime(now); o.setDate(o.getDate() + { 오늘: 0, 내일: 1, 모레: 2 }[on[1]]); }
  else if (a.every == null || a.every === 'day') o.setDate(o.getDate() + (h < 5 && was >= 17 ? 1 : h >= 17 && was < 5 ? -1 : 0)); // 밤 11시와 0시 반은 같은 밤이다
  o.setHours(h, mi, 0, 0);
  if (a.every == null) { if (!on && !(shift && len) && o.getTime() <= now) o.setTime(next(o.getTime(), 'day', now)); return { at: o.getTime(), every: null }; }
  if (set) return { at: next(o.getTime(), a.every, now), every: a.every, left: o.getTime() <= now }; // 맞춰 둔 것은 그 차례를 옮긴다. 이미 울린 날 또 울리지 않고, 오늘 것이 빠지면 left로 알린다
  const g = new Date(now); g.setHours(h, mi, 0, 0); return { at: next(g.getTime(), a.every, now), every: a.every };
}
