// 글을 귀로 듣기 좋은 말로 바꾼다.
/** 1577, 1588처럼 지역 번호 없이 거는 대표 번호의 앞자리 */
export const CARE = '1(?:5(?:22|33|44|55|66|77|88|99)|6(?:00|44|60|61|66|68|70|88)|8(?:00|11|22|33|44|55|66|77|88|99))';
const CALL = new RegExp(`(?<![\\d-])(${CARE})-(\\d{4})(?![\\d-]|\\s?년)`, 'g');
export function speakable(input) {
  let s = String(input ?? '');
  s = s.replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '인터넷 주소')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '').replace(/^\s*(?:[-*•▪◦]|\d+[.)])\s+/gm, '')
    .replace(/\*\*|__|`|~~/g, '').replace(/^\s*\|?[-:| ]{5,}\|?\s*$/gm, '').replace(/\s*\|\s*/g, ', ');
  s = s.replace(/[\p{Extended_Pictographic}\u200d\ufe0f★☆■□▶◀→←↑↓※✓✔]/gu, ' ');
  s = s.replace(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/g, (_, y, m, d) => `${y}년 ${+m}월 ${+d}일`);
  s = s.replace(/(?<!\d)(\d{1,2}):(\d{2})(?::\d{2})?(?!\d)/g, (_, h, m) => clock(+h, +m));
  s = s.replace(/(\d)\s?~\s?(\d)/g, '$1에서 $2').replace(/℃|°C/g, '도').replace(/(\d)\s?%/g, '$1퍼센트')
    .replace(/(\d)\s?km\b/gi, '$1킬로미터').replace(/(\d)\s?㎍\/㎥/g, '$1마이크로그램');
  s = s.replace(/(?<![\d-])(\d{2,4})-(\d{3,4})-(\d{4})(?!\d)/g, (_, a, b, c) => [a, b, c].map((x) => [...x].join(' ')).join(', '));
  s = s.replace(CALL, (all, a, b) => (+b > +a && b - a < 100 ? all : [a, b].map((x) => [...x].join(' ')).join(', '))); // 1811-1822처럼 해를 적은 것은 그대로
  return s.replace(/[ \t]+/g, ' ').replace(/ *\n+ */g, '\n').replace(/ ([,.?!])/g, '$1').trim();
}
export function clock(h, m) {
  if (h > 24 || m > 59) return `${h}:${m}`;
  const ap = h % 24 === 0 ? '밤' : h === 12 ? '낮' : h < 12 ? '오전' : '오후'; // 오전 12시와 오후 12시는 헷갈린다
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${hh}시${m ? ` ${m}분` : ''}`;
}
/** 은/는, 이/가, 을/를, 으로/로 */
export function josa(word, pair) {
  const [a, b] = pair.split('/');
  const unit = word.match(/\d\s?(kg|g|mg|ml|l|cm|mm|m|km|gb|mb|kb|kcal|wh|w|v|%)$/i)?.[1].toLowerCase(), last = unit ? (/^(?:kg|g|mg)$/.test(unit) ? '램' : unit === 'kcal' ? 'l' : '터') : [...word.trim()].pop() ?? ''; // "사과 1kg"는 킬로그램으로 읽는다
  const c = last.charCodeAt(0) - 0xac00;
  let batchim, rieul = false;
  if (c >= 0 && c < 11172) { batchim = c % 28 > 0; rieul = c % 28 === 8; }
  else { batchim = /[0136780lmnLMN]/.test(last); rieul = /[178lL]/.test(last); }
  if (a === '으로') return word + (batchim && !rieul ? a : b);
  return word + (batchim ? a : b);
}
/** 화면에 적힌 글을 옮길 때: '5,960원'이라고, '예약할까요?'라고 */
export const quoted = (t) => `'${t}'${josa(t.replace(/[^가-힣\da-z]+$/i, ''), '이라고/라고').match(/이?라고$/)[0]}`;
/** 길면 문장 단위로 나눈다 */
export function chunks(text, max = 180) {
  const out = [];
  let cur = '';
  for (const s of text.split(/(?<=[.?!。])\s+|\n+/)) {
    if (!s.trim()) continue;
    if ((cur + ' ' + s).length > max && cur) { out.push(cur); cur = s.trim(); } else cur = cur ? `${cur} ${s.trim()}` : s.trim();
  }
  if (cur) out.push(cur);
  return out;
}
