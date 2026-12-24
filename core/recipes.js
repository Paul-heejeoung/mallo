// 한 번 해낸 길 외워 두기. 같은 부탁을 다시 하시면 앱을 열고 찾아가는 데까지는 AI 없이 바로 가고, 마지막 확인은 AI가 한다.
// 켜고 끄는 것처럼 다시 누르면 반대로 되는 버튼, 위험한 버튼, 글 쓰기는 외운 대로 누르지 않는다.
import { checkTap } from './guard.js';

const MAX = 30;
export const keyOf = (t) => t.replace(/[\s.,!?~]/g, '').replace(/^(말로야?|저기|자|그럼|이제)/, '').replace(/좀/g, '').replace(/(줘요|주세요|줄래요?|주실래요|달라고해?|줘봐요?|줘)$/, '줘');
/** 다시 누르면 반대로 될 수 있는 것 */
const flips = (e) => e.checked != null || /스위치|체크/.test(e.role ?? '') || /전원|켜기|끄기|켬|꺼짐|켜짐|시작|정지|멈춤|재생|좋아요|찜|담기|추가|빼기|올리|내리|높이|낮추|\bon\b|\boff\b|[+\-−]$/i.test(e.label ?? '');
/** 이 누르기를 외워도 되는지 */
export const safe = (e, title) => !!e.label && !/^이름 없는/.test(e.label) && !flips(e) && checkTap(e, title) === 'ok';

export class Recipes {
  constructor(store) { this.store = store; this.list = []; }
  async load() { const v = await this.store.get('recipes'); this.list = Array.isArray(v) ? v : []; }
  find(text) { const k = keyOf(text); return this.list.find((r) => r.k === k) ?? null; }
  async learn(text, steps) {
    if (!steps?.length || steps[0].do !== 'open' || steps.length > 12) return;
    const k = keyOf(text); this.list = [{ k, steps }, ...this.list.filter((r) => r.k !== k)].slice(0, MAX); await this.store.set('recipes', this.list);
  }
  async forget(text) { const k = text == null ? null : keyOf(text); this.list = k == null ? [] : this.list.filter((r) => r.k !== k); await this.store.set('recipes', this.list); }
}
/** 새 화면에서 같은 이름, 같은 종류가 꼭 하나일 때만 그것이라고 본다 */
export const same = (items, w) => { const l = items.filter((e) => e.label === w.label && e.role === w.role && !e.disabled); return l.length === 1 ? l[0] : null; };
