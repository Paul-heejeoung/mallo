// 개인정보 찾기, 가리기, AI로 보내기 전 바꿔치기. 외부로 아무것도 보내지 않는다.
// level 2: 습관만으로는 절대 읽지 않는 것. level 1: 확인이 있으면 읽는 것.
import { josa } from './text.js';

const RULES = [
  { kind: '주민등록번호', level: 2, re: /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?-?\s?[1-8]\d{6}(?!\d)/g },
  { kind: '카드번호', level: 2, re: /(?<!\d)(?:\d{4}[ -]){3}\d{4}(?!\d)|(?<!\d)[3-6]\d{15}(?!\d)/g },
  { kind: '인증번호', level: 2, re: /(?:인증\s?(?:번호|코드)|확인\s?코드|보안\s?코드|OTP|verification code)[^\d\n]{0,12}(\d{4,8})(?!\d)/gi, group: 1 },
  { kind: '인증번호', level: 2, re: /(?<!\d|\d[ .-])(\d{4,8})(?!\d)[^\d\n]{0,8}(?:인증\s?번호|인증\s?코드|verification code)/gi, group: 1 },
  { kind: '비밀번호', level: 2, re: /(?<!\[가림:)(?:비밀\s?번호|비번|패스워드|password|PIN)\s*(?:는|은|:|：|=|is)?\s*([A-Za-z0-9!@#$%^&*_-]*\d[A-Za-z0-9!@#$%^&*_-]*)/gi, group: 1 },
  { kind: 'API 키', level: 2, re: /\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{30,}|gh[pousr]_[A-Za-z0-9]{30,})/g },
  { kind: '여권번호', level: 2, re: /(?:여권[^\n]{0,10}?)([MSRODG]\d{3}[A-Z0-9]\d{4})(?![A-Z0-9])/g, group: 1 },
  { kind: '운전면허번호', level: 2, re: /(?<!\d)\d{2}-\d{2}-\d{6}-\d{2}(?!\d)/g },
  { kind: '계좌번호', level: 1, re: /(?:계좌|은행|뱅크|농협|신협|수협|새마을금고|우체국|입금처)[^\n]{0,20}?(\d{2,6}-\d{2,6}-\d{2,8}(?:-\d{1,6})?|(?<!\d)\d{10,14}(?!\d))/g, group: 1 },
  { kind: '계좌번호', level: 1, re: /(?<![\d-])(?!0\d{1,2}-|050\d-\d{3,4}-\d{4}(?![\d-]))\d{3,6}-\d{2,6}-\d{4,8}(?:-\d{1,3})?(?![\d-])/g },
  { kind: '번호', level: 1, re: /(?:고객|회원|환자|환자\s?등록|계약자?|증권|가입자|납부자|전자\s?납부|수용가|명세서)\s?(?:관리\s?)?번호[^\d\n가-힣]{0,6}(\d[\d -]{3,20}\d)(?!\d)/g, group: 1 },
  { kind: '전화번호', level: 1, re: /(?<!\d)01[016789][ .-]?\d{3,4}[ .-]?\d{4}(?!\d)/g },
  { kind: '전화번호', level: 1, shop: true, re: /(?<![\d-])050\d?[ .-]?\d{3,4}[ .-]?\d{4}(?![\d-])/g }, // 안심번호. 택배 문자와 주문서에서는 사람의 번호고, 누구나 보는 글에서는 가게 번호다
  { kind: '이메일 주소', level: 1, re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g },
  { kind: '집 주소', level: 1, re: /[가-힣0-9]{1,12}(?:로|길)\s?\d{1,4}(?:-\d{1,4})?(?:번지)?,?\s?(?:[가-힣A-Za-z0-9]{1,14}\s?)?\d{1,4}\s?동\s?\d{1,5}\s?호/g },
  { kind: '집 주소', level: 1, re: /(?<![\d-])\d{1,4}\s?동\s?\d{2,5}\s?호/g },
  { kind: '생년월일', level: 1, re: /(?:생년월일|생일)[^\d\n]{0,8}((?:19|20)?\d{2}[.\-/년 ]{1,2}\d{1,2}[.\-/월 ]{1,2}\d{1,2}일?)/g, group: 1 },
];

const AMOUNT = /\d[\d,]*(?:\.\d+)?\s?(?:억|만|천)?\s?(?:\d[\d,]*\s?(?:만|천)?\s?)?원/g;
const MONEY_CONTEXT = /잔액|잔고|입금|출금|이체|송금|급여|월급|연금|대출|카드값|카드\s?대금|보험금|통장|청구\s?금액|결제\s?내역|승인|수급|체납|벌금/;
/** 누구나 보는 글에서도 이 말 곁의 금액은 본인 것일 때가 많다. "연금은 월 34만 원까지"는 안내지만 "잔액 34만 원"은 아니다 */
const OWN_MONEY = /잔액|잔고|출금|승인|카드값|카드\s?대금|청구\s?금액|(?:결제|거래|입금|이체|송금|납부)\s?내역|(?:결제|이체|송금|납부|청구|입금|미납|체납)(?:이|을|를|은|는)?\s?(?:됐|되었|된|했|한\s|하셨|하신)|(?:체납|미납)\s?(?:액|금)|들어왔|빠져나갔|나갔/;
const OWN_HEALTH = /병명|검사\s?결과|수치가|진료\s?기록|(?:처방|진단)(?:을|를)?\s?받(?:으셨|으신|았)/;
const HEALTH = /진단|처방|병명|검사\s?결과|투약|복용|수치가|양성|음성\s?판정|장애\s?등급|장애\s?정도|진료\s?기록|우울|당뇨|고혈압|암\s?(?:검사|진단|판정)/;

/** open: 누구나 보는 글이라 안내에 적힌 금액과 가게 번호는 개인 것으로 보지 않는다. 다른 번호와, 잔액이나 결제처럼 본인 것에 붙는 말 곁의 금액은 그래도 가린다 */
export function detect(text, open = false) {
  const spans = [];
  for (const r of RULES) {
    if (r.shop && open) continue; r.re.lastIndex = 0;
    for (const m of text.matchAll(r.re)) {
      const v = r.group ? m[r.group] : m[0];
      if (!v) continue;
      const start = r.group ? m.index + m[0].lastIndexOf(v) : m.index;
      add(spans, { start, end: start + v.length, kind: r.kind, level: r.level });
    }
  }
  for (const m of text.matchAll(AMOUNT)) {
    const around = text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30);
    if ((open ? OWN_MONEY : MONEY_CONTEXT).test(around)) add(spans, { start: m.index, end: m.index + m[0].length, kind: '금액', level: 1 });
  }
  return spans.sort((a, b) => a.start - b.start);
}

const NEXT = [ // 앞에 적힌 이름, 그 뒤에 따로 적힌 값
  ['인증번호', /인증\s?(번호|코드)|확인\s?코드|보안\s?코드|OTP|\d\s?자리\s?숫자|숫자\s?\d\s?자리/i, /^\d[\d\s-]{2,9}$/],
  ['비밀번호', /비밀\s?번호|비번|패스워드|password|\bPIN\b/i, /^(?=\S*\d)[\x21-\x7e]{4,24}$/],
  ['주민등록번호', /주민\s?(등록)?\s?번호/, /^\d{6}(\s?-?\s?[\d*•●]{0,7})?$|^[1-8]\d{6}$/],
  ['여권번호', /여권/, /^[A-Z]{1,2}\s?\d{3}[A-Z0-9]?\d{4,5}$/i],
  ['운전면허번호', /면허/, /^[\d\s-]{10,16}$/],
  ['카드번호', /카드\s?번호/, /^\d{4}([\s-]?\d{4}){0,3}$|^\d{15,16}$/],
  ['계좌번호', /계좌|은행|뱅크|농협|신협|수협|새마을금고|우체국|입금처/, /^\d[\d\s-]{8,18}\d$/],
  ['생년월일', /생년월일|생일/, /^(19|20)?\d{2}\s?[.\-/년]?\s?\d{1,2}\s?[.\-/월]?\s?\d{1,2}\s?[.일]?$/],
];
/** 괄호와 '입니다' 같은 꼬리를 뗀 번호 */
const bareNo = (t) => String(t ?? '').trim().replace(/^[\s[(【「<:：="']+/, '').replace(/[\])】」>.,!"'\s]*(입니다|이에요|예요|이다|이야|임)?[\])】」>.,!"'\s]*$/, '');
/** 앞의 글이 번호의 이름이고 이 글이 그 번호면, 무슨 번호인지. 화면과 종이에서는 이름과 번호가 줄이나 칸으로 갈라져 있다 */
export function kindAfter(before, text) {
  const t = bareNo(text); if (!/\d/.test(t) || t.length > 26) return null;
  const near = before.filter((b) => b && String(b).length < 40), own = String(near.at(-1) ?? '').trim();
  // 바로 앞 이름과 값의 모양이 둘 다 번호가 아닐 때만 그대로 둔다. 이름만 믿으면 진짜 번호가 샌다
  if ([[/(금액|가격)$/, /^(\d{1,3}(,\d{3})+|[1-9]\d{0,6}00)\s?원?$/], [/우편\s?번호$/, /^\d{5}$/], [/시간$/, /^\d{1,2}:\d{2}(:\d{2})?$/], [/날짜$/, /^(20)?\d{2}[./-]\s?\d{1,2}[./-]\s?\d{1,2}\.?$/]].some(([name, value]) => name.test(own) && value.test(t))) return null;
  const hit = NEXT.find(([k, name, value]) => (value.test(t) || k === '인증번호' && /^\d{4,8}(?!\d|\s?원|,\d|\s?년)/.test(t)) && (k === '카드번호' ? near.slice(-5) : near.slice(-2)).some((b) => name.test(b)));
  return hit?.[0] ?? null;
}

function add(spans, s) {
  if (spans.some((o) => s.start < o.end && o.start < s.end)) return;
  spans.push(s);
}

export const isHealth = (text, open = false) => (open ? OWN_HEALTH : HEALTH).test(text);

/** 번호를 가리면 뒤에 붙은 토씨도 바뀐다. "5678이라고"는 "가린 전화번호라고"가 된다 */
const TAIL = [['이에요/예요'], ['이었/였'], ['이라/라'], ['이랑/랑'], ['으로/로'], ['이야/야', 1], ['이나/나', 1], ['은/는', 1], ['이/가', 1], ['을/를', 1], ['과/와', 1]]; // 1: 낱말이 거기서 끝날 때만 토씨다. "이체", "가입"의 첫 글자는 아니다
function fit(word, rest) {
  for (const [pair, end] of TAIL) for (const x of pair.split('/')) if (rest.startsWith(x) && !(end && /^[가-힣]/.test(rest.slice(x.length)))) return [josa(word, pair), x.length];
  return [word, 0];
}
/** 말하기용 가리기: "잔액은 가린 금액이에요" */
export function mask(text, open = false) {
  const spans = detect(text, open);
  let out = '', at = 0;
  for (const s of spans) { const [word, n] = fit(`가린 ${s.kind}`, text.slice(s.end)); out += text.slice(at, s.start) + word; at = s.end + n; }
  return { text: out + text.slice(at), spans };
}

/** 무엇이 들어 있는지 이름만. */
export const kindsOf = (spans) => [...new Set(spans.map((s) => s.kind))];

/** AI에게 보낼 때 번호를 이름표로 바꾸고, 돌아온 이름표를 기기 안에서만 되돌린다. */
export class Vault {
  #byValue = new Map();
  #byToken = new Map();
  #count = {};
  /** open: 누구나 보는 홈페이지의 글이라 가게 번호를 그대로 둔다 */
  redact(text, open = false) {
    const s = String(text ?? '');
    let out = '', at = 0;
    for (const p of detect(s, open)) {
      if (p.kind === '금액') continue; // 금액은 일을 하는 데 필요하고 누구인지 드러내지 않는다
      out += s.slice(at, p.start) + this.#token(p.kind, s.slice(p.start, p.end));
      at = p.end;
    }
    return out + s.slice(at);
  }
  /** 차례로 놓인 글들. 앞 글이 이름이고 다음 글이 번호여도 가린다 */
  redactAll(list, open = false) { return list.map((t, i) => { const k = kindAfter(list.slice(Math.max(0, i - 10), i), t); if (!k) return this.redact(t, open); const b = bareNo(t), v = k === '인증번호' && !/^\d[\d\s-]{2,9}$/.test(b) ? b.match(/^\d{4,8}/)[0] : b; /* 뒤에 붙은 남은 시간까지 번호로 삼지 않는다 */ return String(t).trim().replace(v, () => this.#token(k, v)); }); }
  hides(list) { const out = this.redactAll(list); return list.map((t, i) => out[i] !== String(t ?? '')); }
  #token(kind, value) {
    const key = value.replace(/[\s-]/g, '');
    if (!this.#byValue.has(key)) {
      const n = (this.#count[kind] = (this.#count[kind] ?? 0) + 1);
      const t = `[가림:${kind.replace(/\s/g, '')}${n}]`;
      this.#byValue.set(key, t);
      this.#byToken.set(t, { value, kind });
    }
    return this.#byValue.get(key);
  }
  restore(text) {
    return String(text ?? '').replace(/\[가림:[^\]]+\]/g, (t) => this.#byToken.get(t)?.value ?? '가린 정보');
  }
  kindsIn(text) {
    return [...String(text ?? '').matchAll(/\[가림:[^\]]+\]/g)].map((m) => this.#byToken.get(m[0])?.kind ?? '가린 정보');
  }
}
