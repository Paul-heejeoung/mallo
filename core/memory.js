// 말로 기억시키기. 설정의 "말로가 알아 두면 좋은 것"과 같은 곳에 한 줄에 하나씩 적는다.
import { Vault } from './privacy.js';
const end = '(요)?[.!?]?$';
export const lines = (t) => (t ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
/** @returns {{do:'list'|'clear'|'add'|'drop', text?:string}|null} */
export function wants(t) {
  if (/(편지|답장|카톡|문자|메시지|메일|한테|에게|(?<!함)께)/.test(t) && /(적어|메모해)\s?(줘|주세요)[.!?]?$/.test(t)) return null; // 글을 써 달라는 말이다
  t = t.trim().replace(/\s?(외워|(?<=고\s?)적어|(?<=고\s?)메모해)\s?(둬|놔|두세요|주세요|줘)([.!?]?)$/, ' 기억해 줘$3').replace(/\s?(적어|메모해)\s?(둬|놔|두세요|놓아)([.!?]?)$/, ' 기억해 줘$3').replace(/\s?(까먹지\s?마|잊지\s?마|잊어버리지\s?마|잊지\s?않게\s?해\s?줘)(세요)?([.!?]?)$/, ' 기억해 줘$3');
  if (/기억(해|하고)\s?(놓은|둔|놨던|뒀던)\s?(거|것|게)?\s?(뭐|무엇|있|알려|말해|읽어)|뭐(라고|를)?\s?기억해\s?(달라|뒀|놨|둔)/.test(t)) return { do: 'list' };
  if (new RegExp(`^(나에\\s?대해\\s?|내가\\s?말한\\s?거\\s?|뭘?\\s?)?(기억(한|하는|해\\s?둔|하고\\s?있는)\\s?(것|거|게)?|기억)\\s?(을|를|들)?\\s?(좀\\s?)?(다\\s?|모두\\s?|전부\\s?)?(알려\\s?줘|말해\\s?줘|읽어\\s?줘|뭐야|뭐\\s?있어|뭐가\\s?있어|들려\\s?줘)${end}`).test(t) || new RegExp(`^(나에\\s?대해\\s?)?(뭘|무엇을|뭐)\\s?기억(해|하고\\s?있어)${end}`).test(t)) return { do: 'list' };
  if (new RegExp(`^(기억(한|하는|해\\s?둔|하고\\s?있는)\\s?(것|거)?|기억)\\s?(을|를|들)?\\s?(다\\s?|모두\\s?|전부\\s?)?(지워|잊어|없애|삭제해)\\s?(줘|버려)?${end}`).test(t)) return { do: 'clear' };
  if (/^기억해\s?(둔|뒀|놓은|놨|봐)/.test(t)) return /(지워|잊어|없애|삭제)/.test(t) ? null : { do: 'list' };
  let m = t.match(new RegExp(`^(.{2,120}?)\\s?기억(?:(?:한|해\\s?(?:둔|놓은))\\s?(?:거|것|걸))?(?:은|을)?\\s?(지워|잊어|없애|삭제해)\\s?(줘|버려)?${end}`)); if (m) return { do: 'drop', text: m[1].replace(/(은|는|이라는|라는|에\s?대한)$/, '').trim() };
  m = t.match(new RegExp(`^(.{2,160}?)[,.]?\\s?(이라고|라고|다고|는\\s?거|는\\s?것을?|을|를|이거|이걸)?\\s?(꼭\\s?|잘\\s?)?기억해\\s?(줘|둬|두어|놔|줄래|주세요|두세요)?${end}`));
  if (m && !m[4] && !/(라고|다고|이거|이걸)$/.test(m[2] ?? '') && !/(야|이야|요|다|어|해)$/.test(m[1])) return null; // "내 생일 기억해?"는 묻는 말이다
  if (m && /^(이|그|저|방금|아까)\s?(온\s?)?(카톡|문자|메시지|번호|주소|말|내용|화면|사진|뉴스|사람|약|날짜)(은|는|도)?$/.test(m[1])) return { do: 'what' };
  if (m && !/^(이거|그거|방금|지금|이걸|그걸|저거)$/.test(m[1])) return { do: 'add', text: tidy(m[1], m[2]) };
  m = t.match(/^기억해\s?(줘|둬|주세요)?[,.:]?\s+(.{2,160})$/); if (m) return { do: 'add', text: m[2].trim() };
  return null;
}
const tidy = (s, tail) => (/^다고/.test(tail ?? '') ? `${s}다` : /^는/.test(tail ?? '') ? `${s}는 것` : tail === '라고' && /으$/.test(s) ? `${s}라고` : s).replace(/^(앞으로|내가|나는|난|나)\s/, (x) => (x.startsWith('앞') ? '늘 ' : '')).trim();
/** 번호나 주소처럼 새면 안 되는 것은 적어 두지 않는다 */
export const secret = (t) => new Vault().redact(t) !== t || /비밀\s?번호|비번|인증\s?번호|주민|계좌|카드\s?번호/.test(t) || /번호/.test(t) && /\d{3,}|[공영일이삼사오육칠팔구]{3,}/.test(t);
/** "내일 병원 간다"를 그대로 적으면 모레에는 틀린 말이 된다. 날짜로 바꿔 적는다 */
export const dated = (t, now) => t.replace(/(^|\s)(오늘|내일|모레|글피)(?=\s|에|은|는|도|이|$)/g, (_, a, w) => { const d = new Date(now); d.setDate(d.getDate() + { 오늘: 0, 내일: 1, 모레: 2, 글피: 3 }[w]); return `${a}${d.getMonth() + 1}월 ${d.getDate()}일`; });
