// 한 번 해낸 길 외워 두기. 같은 부탁을 다시 하시면 앱을 열고 찾아가는 데까지는 AI 없이 바로 가고, 마지막 확인은 AI가 한다.
// 켜고 끄는 것처럼 다시 누르면 반대로 되는 버튼, 위험한 버튼, 글 쓰기는 외운 대로 누르지 않는다.
import { checkTap } from './guard.js';
import { Vault } from './privacy.js';

const MAX = 30;
export const keyOf = (t) => t.replace(/[\s.,!?~]/g, '').replace(/^(말로야?|저기|자|그럼|이제)/, '').replace(/좀/g, '').replace(/(줘요|주세요|줄래요?|주실래요|달라고해?|줘봐요?|줘)$/, '줘');
/** 부탁하신 말에는 이름이나 병이 들어 있을 수 있다. 말 그대로 두지 않고 되돌릴 수 없는 표시로만 남긴다 */
const mark = (t) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of t) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); } return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${t.length}`; };
/** 다시 누르면 반대로 될 수 있는 것 */
const flips = (e) => e.checked != null || /스위치|체크/.test(e.role ?? '') || /전원|켜기|끄기|켬|꺼짐|켜짐|시작|정지|멈춤|재생|좋아요|찜|담기|추가|빼기|올리|내리|높이|낮추|\bon\b|\boff\b|[+\-−]$/i.test(e.label ?? '');
/** 되돌리기 어려운 말이 들어 있거나, 그날 그 화면에서만 맞는 이름(날짜, 시각, 개수) */
const RISKY = /예매|예약|구매|주문|결제|송금|이체|삭제|지우|탈퇴|해지|반환|환불|취소|보내|전송|발송|신청|제출|동의|인증|승인|허용|나가기|차단|전화|통화/;
const TODAY = /\d|오늘|내일|모레|어제|이번|다음\s?주|[월화수목금토일]요일/;
/** 이 누르기를 외워도 되는지 */
export const safe = (e, title, near) => !!e.label && !/^이름 없는/.test(e.label) && !flips(e) && !RISKY.test(e.label) && !TODAY.test(e.label) && new Vault().redact(e.label) === e.label && checkTap(e, title, near) === 'ok';

export class Recipes {
  constructor(store) { this.store = store; this.list = []; }
  async load() { const v = await this.store.get('recipes'); this.list = Array.isArray(v) ? v.filter((r) => /^[a-z0-9]+-[a-z0-9]+-\d+$/.test(r.k)) : []; }
  find(text) { const k = mark(keyOf(text)); return this.list.find((r) => r.k === k) ?? null; }
  async learn(text, steps) {
    if (!steps?.length || steps[0].do !== 'open' || steps.length > 12) return;
    if (TODAY.test(text)) steps = steps.slice(0, 1); // "내일 기차"의 내일은 날마다 다르다. 앱을 여는 데까지만
    const k = mark(keyOf(text)); this.list = [{ k, steps }, ...this.list.filter((r) => r.k !== k)].slice(0, MAX); await this.store.set('recipes', this.list);
  }
  async forget(text) { const k = text == null ? null : mark(keyOf(text)); this.list = k == null ? [] : this.list.filter((r) => r.k !== k); await this.store.set('recipes', this.list); }
}
/** 새 화면에서 같은 이름, 같은 종류가 꼭 하나일 때만 그것이라고 본다 */
export const same = (items, w) => { const l = items.filter((e) => e.label === w.label && e.role === w.role && !e.disabled); return l.length === 1 ? l[0] : null; };
