// 때맞춰 알려 드리기. "매일 아침 8시에 날씨 알려 줘", "10분 뒤에 약 먹으라고 알려 줘". AI 없이 기기 안에서 알아듣는다.
import { josa, clock } from './text.js';

const NUM = { 한: 1, 하나: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12 };
const SINO = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const sino = (t) => { if (/^\d+$/.test(t)) return Number(t); const m = t.match(/^(?:([일이삼사오육칠팔구])?(십))?([일이삼사오육칠팔구])?$/); return m && t ? (m[2] ? (SINO[m[1]] ?? 1) * 10 : 0) + (SINO[m[3]] ?? 0) : null; };
const HOUR = '(\\d{1,2}|열한|열두|열|한|두|세|네|다섯|여섯|일곱|여덟|아홉)', MIN = '(\\d{1,2}|[일이삼사오육칠팔구십]{1,3})';
const DAYS = '일월화수목금토', H = 3600000;
const ASK = /(알려|말해|읽어|들려|깨워|얘기해|이야기해)\s?(줘|줘요|주세요|줄래|줄래요)[.!?]?$|(알람|알림)\s?(을|를|좀)?\s?(맞춰|해|설정해|울려)\s?(줘|줘요|주세요)?[.!?]?$/;

/** @returns {{at:number, every:null|'day'|'weekday'|'weekend'|number, run?:string, say?:string}|null} */
export function parse(text, now) {
  let t = text.trim(); if (!ASK.test(t) || t.length > 90) return null;
  let every = null, day = null, m;
  const eat = (re) => { const x = t.match(re); if (x) t = t.slice(x[0].length).trim(); return x; };
  if ((m = eat(/^(지금부터\s?)?(앞으로\s?)?(\d{1,3}|[일이삼사오육칠팔구십]{1,3}|한|두|세|네|다섯|여섯|반)\s?(분|시간)(\s?(반|\d{1,2}분))?\s?(뒤에|후에|있다가|이따가|뒤|후)\s?/))) {
    const n = m[3] === '반' ? 0.5 : NUM[m[3]] ?? sino(m[3]); if (!n || m[3] === '반' && m[4] === '분') return null;
    const ms = n * (m[4] === '분' ? 60000 : H) + (m[6] === '반' ? H / 2 : m[6] ? parseInt(m[6], 10) * 60000 : 0);
    return ms > 0 && ms < 30 * 24 * H ? body(t, { at: now + ms, every: null }) : null;
  }
  if (eat(/^(매일|날마다|하루에\s?한\s?번)\s?/)) every = 'day'; else if (eat(/^평일(마다|에는|에)?\s?/)) every = 'weekday'; else if (eat(/^주말(마다|에는|에)?\s?/)) every = 'weekend';
  else if ((m = eat(/^매주\s?([일월화수목금토])요일(마다|에는|에)?\s?/) ?? eat(/^([일월화수목금토])요일마다\s?/))) every = DAYS.indexOf(m[1]);
  else if ((m = eat(/^(오늘|내일|모레)\s?/))) day = { 오늘: 0, 내일: 1, 모레: 2 }[m[1]];
  else if ((m = eat(/^(이번\s?주\s?)?([일월화수목금토])요일(에)?\s?/))) day = (DAYS.indexOf(m[2]) - new Date(now).getDay() + 7) % 7;
  const part = eat(/^(아침|새벽|오전|낮|점심|오후|저녁|밤)(에는|에|마다)?\s?/)?.[1];
  if (part && every == null && day == null && /^(마다)/.test(text.slice(part.length))) every = 'day';
  if (!(m = eat(new RegExp(`^${HOUR}\\s?시\\s?(?:(반)|${MIN}\\s?분)?\\s?(정각)?\\s?(에는|에|마다|쯤에|쯤)?\\s?`)))) return null;
  if (/^마다/.test(m[5] ?? '') && every == null && day == null) every = 'day';
  let h = NUM[m[1]] ?? Number(m[1]); const mi = m[2] ? 30 : m[3] ? sino(m[3]) : 0; if (h > 24 || mi == null || mi > 59) return null;
  const late = /오후|저녁|밤|낮|점심/.test(part ?? ''), early = /아침|새벽|오전/.test(part ?? '');
  if (h === 24) h = 0;
  if (late && h < 12 && !(part === '밤' && h < 5) && !(/낮|점심/.test(part) && h >= 10)) h += 12; else if (early && h === 12) h = 0; else if (part === '밤' && h === 12) { h = 0; if (day != null) day += 1; }
  const vague = !part && h >= 1 && h <= 12, at = (dd, hh) => { const d = new Date(now); d.setDate(d.getDate() + dd); d.setHours(hh, mi, 0, 0); return d.getTime(); };
  if (vague) {
    // 아침인지 저녁인지 안 하셨으면: 되풀이는 6시부터 11시까지를 오전으로, 한 번은 가장 먼저 오는 때로
    if (h === 12) { /* 낮 12시 */ } else if (every != null || day > 0) h += h >= 6 ? 0 : 12; else if (at(0, h) <= now) h += 12;
  }
  let when;
  if (every != null) when = next(at(0, h) , every, now);
  else { when = at(day ?? 0, h); if (when <= now) { if (day === 0 && !/요일/.test(text)) return null; when += (day == null ? 1 : 7) * 24 * H; } }
  return body(t, { at: when, every });
}
/** 되풀이하는 것의 다음 때 */
export function next(at, every, now) {
  const d = new Date(at), ok = (x) => every === 'day' || (every === 'weekday' ? x > 0 && x < 6 : every === 'weekend' ? x === 0 || x === 6 : x === every);
  for (let i = 0; i < 400 && (d.getTime() <= now || !ok(d.getDay())); i++) d.setDate(d.getDate() + 1);
  return d.getTime();
}
function body(t, o) {
  if (/^(출발|도착|시작|끝나|열리|여는|하는|있는|가는|오는|떠나|기차|버스|비행기|표)/.test(t) && !/라고|다고/.test(t)) return null; // "8시에 하는 방송 알려 줘"는 찾아 달라는 말이다
  const wake = /깨워/.test(t), s = t.replace(ASK, '').replace(/\s?(좀|꼭|한번)\s?$/, '').replace(/\s?(을|를)$/, '').trim();
  if (/^(오늘\s?|내일\s?)?([가-힣]{2,3}\s)?날씨$/.test(s)) return { ...o, run: /내일|오늘/.test(s) ? s : `오늘 ${s}` };
  if (/^(오늘\s?)?(주요\s?)?뉴스$/.test(s)) return { ...o, run: '뉴스 읽어 줘' };
  if (/^(오늘\s?|내일\s?)?일정$/.test(s)) return { ...o, run: `${/내일/.test(s) ? '내일' : '오늘'} 일정 알려 줘` };
  if (/^(온\s?|새\s?|안\s?읽은\s?)?(카톡|카카오톡|문자|메시지)(\s?온\s?것)?$/.test(s)) return { ...o, run: '카카오톡 읽어 줘' };
  if (wake) return { ...o, say: '일어나실 시간이에요.' };
  if (!s) return { ...o, say: '' };
  return { ...o, say: /(라고|다고|자고)$/.test(s) ? `${s} 하셨어요.` : `${s}${/[.!?]$/.test(s) ? '' : '.'}` };
}
export function when(a, now) {
  const d = new Date(a.at), n = new Date(now), c = clock(d.getHours(), d.getMinutes()).replace(/^오전 12시/, '밤 12시').replace(/^오후 12시/, '낮 12시');
  if (a.every != null) return `${a.every === 'day' ? '매일' : a.every === 'weekday' ? '평일마다' : a.every === 'weekend' ? '주말마다' : `매주 ${DAYS[a.every]}요일`} ${c}`;
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - n.setHours(0, 0, 0, 0)) / 864e5);
  return `${['오늘', '내일', '모레'][diff] ?? `${d.getMonth() + 1}월 ${d.getDate()}일`} ${c}`;
}
export const what = (a) => (a.run ? a.run.replace(/\s?(읽어|알려)\s?줘$/, '') : a.say.replace(/\s?하셨어요\.$/, '').replace(/\.$/, '') || '알림');
/** 맞춰 둔 것 듣기, 지우기 */
export function wants(t) {
  if (/^(내가\s?)?(맞춰\s?(둔|놓은)|예약(한|해\s?둔)|설정한)\s?(알람|알림|것|거)?\s?(을|를|은|이|들)?\s?(다\s?|모두\s?)?(뭐|무엇|알려|말해|읽어|있어|보여|목록)/.test(t) || /^알람\s?(목록|뭐|있어|알려)/.test(t)) return { do: 'list' };
  const m = t.match(/^(.{0,40}?)\s?(맞춰\s?(?:둔|놓은)\s?)?(알람|알림|예약)\s?(을|를|은)?\s?(다\s?|모두\s?|전부\s?)?(지워|없애|취소해|꺼|삭제해|그만\s?해)\s?(줘|줘요|주세요)?[.!?]?$/);
  return m && (m[2] || m[3] === '알람' || m[1]) ? { do: 'drop', all: !!m[5], text: m[1].trim() } : null;
}
export const label = (a, now) => `${when(a, now)}에 ${a.run ? josa(what(a), '을/를') : /(라고|다고|자고)$/.test(what(a)) ? what(a) : `${what(a)},`}`;
