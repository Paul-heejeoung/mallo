// 버튼에 대 놓기: 누르지 않고, 화면 낭독기의 초점만 그 버튼으로 옮긴다
import test from 'node:test'; import assert from 'node:assert/strict';
import * as aim from '../core/aim.js'; import { MAYBE } from '../core/names.js';
const B = (id, label, o = {}) => ({ id, role: '버튼', label, tap: true, x: 50, y: 95, ...o }), T = (id, label) => ({ id, role: '글', label });
const S = (items, o = {}) => ({ app: 'shop', title: '주문서', items, ...o });
test('버튼을 찾아 달라는 말을 알아듣는다', () => {
  for (const [t, name] of [['결제 버튼 어디 있어?', '결제'], ['보내기 버튼 찾아 줘', '보내기'], ['로그인 버튼으로 가 줘', '로그인'], ['톡백을 장바구니로 옮겨 줘', '장바구니'], ['이 화면에서 다음 단계 버튼 어디야', '다음 단계'], ['받는 사람 칸 찾아 줘', '받는 사람']]) { const w = aim.wants(t); assert.equal(w?.do, 'aim', t); assert.equal(w.name, name, t); assert.notEqual(w.sure, false, t); }
  for (const t of ['이 버튼 뭐야', '버튼이라고만 읽어', '이거 무슨 버튼이야']) assert.equal(aim.wants(t)?.do, 'this', t);
  assert.equal(aim.wants('이름 없는 버튼 뭐 있어')?.do, 'nameless'); assert.equal(aim.wants('결제하기 어디 있어')?.sure, false);
  for (const t of ['세탁기 표준 버튼 어디 있어', '지금 어디야', '여기 어디야', '커서 어디 있어', '결제 버튼 누르지 마', '버튼 누르는 방법 알려 줘', '엄마한테 어디냐고 물어봐 줘']) assert.equal(aim.wants(t), null, t);
});
test('이름이 달라도 뜻이 같으면 찾고, 짐작한 것은 짐작이라고 한다', () => {
  const l = [B(1, `${MAYBE}장바구니`), B(2, '쿠폰 적용'), B(3, '주문하기')]; assert.deepEqual([aim.seek(l, '결제').e.id, aim.seek(l, '결제').how], [3, 'same']); assert.deepEqual([aim.seek(l, '장바구니').e.id, aim.seek(l, '장바구니').how], [1, 'guess']);
  assert.equal(aim.seek([B(1, '13,900원 결제하기')], '결제').how, 'part'); assert.equal(aim.seek(l, '환불'), null);
});
test('안 보이면 내려서 찾고, 금액을 말하고, 누르지 않는다', async () => {
  const log = [], pages = [S([T(1, '상품 1'), B(2, '쿠폰 적용')]), S([T(1, '총 결제 금액'), T(2, '13,900원'), B(3, '결제하기')])]; let at = 0;
  const dev = { look: async () => pages[at], scroll: async () => { log.push('scroll'); at = 1; return pages[1]; }, tap: async () => log.push('tap') };
  const r = await aim.run(dev, aim.wants('결제 버튼 어디 있어'), { reader: true }); assert.equal(r.aim.id, 3); assert.match(r.summary, /내려서 찾았어요\. 결제하기 버튼이 있어요\. 모두 13,900원이에요\. 톡백을 거기로 옮길게요\. 맞으면 두 번 탭하세요/); assert.deepEqual(log, ['scroll']);
  at = 0; const none = await aim.run(dev, { do: 'aim', name: '환불', noun: '버튼' }, { reader: true }); assert.match(none.summary, /찾지 못했어요/); assert.equal(none.aim, undefined);
  at = 0; assert.equal(await aim.run(dev, { do: 'aim', name: '화장실', sure: false }), null); // 화면에 없는 이름이면 화면 이야기가 아니다
});
test('말로 화면이면 앱을 먼저 열라고 하고, 못 옮기면 자리를 말한다', async () => {
  assert.match((await aim.run({ look: async () => ({ self: true, items: [] }) }, { do: 'aim', name: '결제' })).summary, /앱을 먼저 여시고/);
  assert.equal(await aim.go({ aim: async () => ({ ok: true }) }, { id: 1, name: '결제하기', at: '화면 맨 아래' }), null); assert.match(await aim.go({ aim: async () => ({ ok: false }) }, { id: 1, name: '결제하기 버튼', at: '화면 맨 아래' }), /결제하기 버튼은 화면 맨 아래에 있어요/);
});
