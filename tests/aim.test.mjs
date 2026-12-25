// 버튼에 대 놓기: 누르지 않고, 화면 낭독기의 초점만 그 버튼으로 옮긴다
import test from 'node:test'; import assert from 'node:assert/strict';
import * as aim from '../core/aim.js'; import { fake, boot, until } from './fake.mjs'; import { MAYBE } from '../core/names.js';
const B = (id, label, o = {}) => ({ id, role: '버튼', label, tap: true, x: 50, y: 95, ...o }), T = (id, label) => ({ id, role: '글', label });
const S = (items, o = {}) => ({ app: 'shop', title: '주문서', items, ...o });
test('버튼을 찾아 달라는 말을 알아듣는다', () => {
  for (const [t, name] of [['결제 버튼 어디 있어?', '결제'], ['보내기 버튼 찾아 줘', '보내기'], ['로그인 버튼으로 가 줘', '로그인'], ['톡백을 장바구니로 옮겨 줘', '장바구니'], ['이 화면에서 다음 단계 버튼 어디야', '다음 단계'], ['받는 사람 칸 찾아 줘', '받는 사람'],
    ['다음 버튼이 안 보여', '다음'], ['확인 버튼 좀 짚어 줘', '확인'], ['보내기 버튼을 못 찾겠네', '보내기'], ['결제 버튼 앞에 데려다줘', '결제'], ['결제 보턴 어디 있노', '결제'], ['결재 버튼 어디 있어', '결제'], ['결제하는 버튼이 어디 있는지 모르겠어', '결제'], ['장바구니 버튼 있어?', '장바구니'],
    ['돈 내는 버튼 어디 있어', '결제'], ['사는 버튼 어디야', '구매'], ['광고 닫는 버튼 찾아 줘', '닫기'], ['광고 닫기 버튼 어디 있어?', '닫기'], ['뒤로 가는 버튼 어디 있어', '뒤로'], ['점 세 개 버튼 어디 있어', '더보기'], ['맨 밑에 큰 버튼 어디 있어', '맨 아래']]) { const w = aim.wants(t); assert.equal(w?.do, 'aim', t); assert.equal(w.name, name, t); assert.notEqual(w.sure, false, t); }
  for (const t of ['이 버튼 뭐야', '버튼이라고만 읽어', '이거 무슨 버튼이야']) assert.equal(aim.wants(t)?.do, 'this', t);
  assert.equal(aim.wants('이름 없는 버튼 뭐 있어')?.do, 'nameless'); for (const t of ['결제하기 어디 있어', '결제 어디서 해', '글 쓰는 데 어디 있어']) assert.equal(aim.wants(t)?.sure, false, t); // 버튼이라고 하지 않으셨으면 화면에 있을 때만
  assert.equal(aim.wants('세탁기 표준 버튼 어디 있어')?.sure, false); assert.equal(aim.wants('거실 에어컨 버튼 어디 있어')?.sure, false); // 화면에 있을 때만 화면의 버튼으로 듣는다. 없으면 진짜 가전 이야기다
  for (const t of ['지금 어디야', '여기 어디야', '커서 어디 있어', '결제 버튼 누르지 마', '버튼 누르는 방법 알려 줘', '엄마한테 어디냐고 물어봐 줘', '다음 어디야', '큰 버튼 어디 있어']) assert.equal(aim.wants(t), null, t);
});
// 지어낸 화면들. [이름, 물은 말, 닿아야 할 버튼(없으면 null), 말해도 되는 금액(말하면 안 되면 null), 항목]
let n; const b = (label, o = {}) => B(++n, label, o), t = (label) => T(++n, label), pick = (role, label) => ({ id: ++n, role, label, tap: true, x: 50, y: 50 }), P = '결제 버튼 어디 있어?';
const TRAPS = [
  ['결제수단 줄도 눌린다', P, '13,900원 결제하기', null, () => [t('배송지'), b('배송지 변경'), t('12,900원'), b('쿠폰 적용'), b('결제수단 변경'), t('총 상품금액'), t('12,900원'), t('배송비'), t('3,000원'), t('총 결제금액'), t('13,900원'), b('13,900원 결제하기')]],
  ['아낀 돈과 상품금액은 낼 돈이 아니다', P, '결제하기', '총 결제금액 32,900원', () => [t('총 결제금액'), t('32,900원'), t('총 상품금액'), t('29,900원'), t('배송비'), t('3,000원'), t('총 5,000원 아꼈어요'), b('결제하기')]],
  ['고르는 단추는 하는 버튼이 아니다', P, '결제하기', '총 결제금액 13,900원', () => [pick('라디오', '간편결제'), pick('라디오', '일반결제'), pick('체크', '결제대행 서비스 약관 동의'), b('결제 이용약관'), t('총 결제금액'), t('13,900원'), b('결제하기')]],
  ['딸린 메뉴만 있으면 못 찾았다고 한다', P, null, null, () => [b('주문/결제 내역'), b('결제수단 관리'), b('쿠폰함')]],
  ['할부 금액은 낼 돈이 아니다', P, '결제하기', '총 결제금액 389,000원', () => [t('총 결제금액'), t('389,000원'), t('카드 할부'), t('12개월'), t('월 32,416원'), b('결제하기')]],
  ['버튼 이름에 총액', P, '12,000원 배달 주문하기', null, () => [t('9,000원'), t('최소주문금액 12,000원'), t('배달팁'), t('3,000원'), b('12,000원 배달 주문하기')]],
  ['총액이 버튼 뒤에 있다', P, '배달 주문하기', '총 12,000원', () => [t('떡볶이 1인분'), t('9,000원'), t('배달팁 3,000원'), b('배달 주문하기'), t('총 12,000원')]],
  ['단계 표시가 결제라는 탭', P, '4,500원 결제', null, () => [{ ...pick('탭', '결제'), value: '선택됨' }, t('4,500원'), b('4,500원 결제')]],
  ['밀어서 결제', P, '밀어서 결제', '총 결제금액 13,900원', () => [b('결제 카드 바꾸기'), t('총 결제금액'), t('13,900원'), b('밀어서 결제')]],
  ['자동결제 안내만', P, null, null, () => [t('예상 요금'), t('9,800원'), b('자동결제 카드 변경'), b('택시 부르기')]],
  ['주문내역 말고 주문하기', '주문 버튼 어디 있어?', '2개 상품 주문하기', '총 주문 금액 45,000원', () => [b('주문내역'), t('사과'), t('20,000원'), t('총 주문 금액'), t('45,000원'), b('2개 상품 주문하기')]],
  ['구매평 말고 구매하기', '구매 버튼 어디 있어?', '구매하기', '39,900원', () => [pick('탭', '구매평'), t('39,900원'), b('구매하기')]],
  ['예약내역 말고 예약하기', '예약 버튼 어디 있어?', '예약하기', '총액 142,000원', () => [b('예약내역'), b('예약 변경'), t('쿠폰 할인'), t('-10,000원'), b('예약하기'), t('총액'), t('142,000원')]],
  ['납부하기', '납부 버튼 어디 있어?', '납부하기', '12월 청구 금액 합계 55,000원', () => [b('납부 내역'), t('12월 청구 금액 합계'), t('55,000원'), b('자동 납부 신청'), b('납부하기')]],
  ['값이 여럿이라 알 수 없으면 말하지 않는다', '구매 버튼 어디 있어?', '바로구매', null, () => [t('무선 이어폰'), t('89,000원'), t('55%'), t('39,900원'), b('장바구니 담기'), b('바로구매')]],
  ['취소', '취소 버튼 어디 있어?', '취소', null, () => [b('취소/환불 규정'), b('취소'), b('확인')]], ['보내기', '보내기 버튼 어디 있어?', '보내기', null, () => [b('보내기 취소'), b('사진 보내기'), b('보내기')]], ['로그인', '로그인 버튼 어디 있어?', '로그인', null, () => [pick('체크', '로그인 상태 유지'), b('카카오 로그인'), b('로그인')]],
  ['뜻이 반대인 버튼에는 대지 않는다', '해지 버튼 어디 있어?', null, null, () => [b('해지하지 않고 혜택 받기'), b('나중에 할게요')]], ['작게 숨은 해지하기', '해지 버튼 어디 있어?', '해지하기', null, () => [b('해지하지 않고 혜택 받기', { wide: true }), b('혜택 유지하기', { wide: true }), pick('링크', '해지하기')]],
  ['확인을 물으셨는데 동의로 가지 않는다', '확인 버튼 어디 있어?', null, null, () => [t('마케팅 정보 수신에 동의하시겠어요?'), b('나중에'), b('동의')]],
];
for (const [name, say, right, won, items] of TRAPS) test(`헷갈리는 화면: ${name}`, async () => {
  n = 0; const s = S(items(), { more: false }), r = await aim.run({ look: async () => s }, aim.wants(say), { reader: true, used: true }), hit = r.aim ? s.items.find((x) => x.id === r.aim.id).label : null;
  assert.equal(hit, right, r.summary); const said = r.summary.match(/버튼(?:을|이) (?:찾았어요|있어요)\. (.*?)이?라고 적혀 있어요/)?.[1] ?? null; assert.equal(said, won, r.summary);
});
test('같은 버튼이 여럿이면 무엇의 버튼인지 말하고 여쭌다', async () => {
  n = 0; const s = S([t('사과 1kg'), t('9,900원'), b('담기'), t('배 1kg'), t('12,900원'), b('담기'), t('귤 3kg'), t('15,900원'), b('담기')], { more: false }), r = await aim.run({ look: async () => s }, aim.wants('담기 버튼 어디 있어'), { reader: true, used: true });
  assert.equal(r.summary, '담기 버튼이 3개 있어요. 사과 1kg, 배 1kg, 귤 3kg이에요. 어느 것으로 갈까요?'); assert.equal(r.aim, undefined); for (const [a, id] of [['배', 6], ['두 번째', 6], ['3번', 9], ['사과로 가 줘', 3], ['마지막', 9]]) assert.equal(r.pick.to(a).aim.id, id, a); assert.equal(r.pick.to('오늘 날씨 어때'), null);
  assert.equal((await aim.run({ look: async () => s }, aim.wants('배 담기 버튼 어디 있어'), { reader: true })).aim.id, 6); // 처음부터 이름을 붙여 말씀하시면 여쭙지 않는다
  n = 0; const p = S([b('카드로 결제'), b('계좌로 결제'), b('뒤로')], { more: false }), q = await aim.run({ look: async () => p }, aim.wants(P), { reader: true }); assert.match(q.summary, /^결제가 들어간 버튼이 2개 있어요\. .*어느 것으로 갈까요\?$/); assert.equal(q.pick.to('계좌').aim.id, 2);
});
test('달마다 나가는 돈은 적힌 그대로 들려준다', async () => {
  n = 0; const s = S([t('프리미엄'), t('첫 달 0원'), t('이후 월 14,900원 자동 결제'), b('무료로 시작하기')], { more: false }), r = await aim.run({ look: async () => s }, aim.wants(P), { reader: true }); assert.equal(r.aim.id, 4); assert.match(r.summary, /'이후 월 14,900원 자동 결제'라는 말도 있어요/); assert.doesNotMatch(r.summary, /모두/);
});
test('이름이 달라도 뜻이 같으면 찾고, 짐작한 것은 짐작이라고 한다', async () => {
  const l = [B(1, `${MAYBE}장바구니`), B(2, '쿠폰 적용'), B(3, '주문하기')]; assert.deepEqual([aim.seek(l, '결제').e.id, aim.seek(l, '결제').how], [3, 'same']); assert.deepEqual([aim.seek(l, '장바구니').e.id, aim.seek(l, '장바구니').how], [1, 'guess']); assert.equal(aim.seek(l, '환불'), null);
  const ad = [T(1, '겨울 특가'), B(2, '자세히 보기'), { id: 3, role: '버튼', label: '', tap: true, small: true, x: 94, y: 20 }]; assert.equal(aim.seek(ad, '닫기').how, 'place'); // 이름표도 단서도 없는 구석의 작은 버튼
  assert.match((await aim.run({ look: async () => S(ad, { more: false }) }, aim.wants('광고 닫는 버튼 어디 있어'), { reader: true })).summary, /^이름표가 없는 작은 버튼이 화면 위쪽 오른쪽에 있어요\. 자리로 보아 닫기일 수 있어요/); assert.equal(aim.seek([...ad, { ...ad[2], id: 4, x: 5 }], '닫기'), null); // 둘이면 어느 것인지 모른다
});
test('안 보이면 내려서 찾고, 적힌 금액을 읽고, 누르지 않는다', async () => {
  const log = [], pages = [S([T(1, '상품 1'), B(2, '쿠폰 적용')]), S([T(1, '총 결제 금액'), T(2, '13,900원'), B(3, '결제하기')])]; let at = 0;
  const dev = { look: async () => pages[at], scroll: async () => { log.push('scroll'); at = 1; return pages[1]; }, tap: async () => log.push('tap') };
  const r = await aim.run(dev, aim.wants('결제 버튼 어디 있어'), { reader: true }); assert.equal(r.aim.id, 3); assert.equal(r.summary, '아래에서 결제하기 버튼을 찾았어요. 총 결제 금액 13,900원이라고 적혀 있어요. 톡백을 거기로 옮길게요. 맞으면 두 번 탭하세요.'); assert.deepEqual(log, ['scroll']);
  at = 0; assert.equal((await aim.run(dev, aim.wants('결제 버튼 어디 있어'), { reader: true, used: true })).summary, '아래에서 결제하기 버튼을 찾았어요. 총 결제 금액 13,900원이라고 적혀 있어요.'); // 쓰는 법을 아시면 짧게. 버튼 이름은 톡백이 읽는다
  at = 0; const none = await aim.run(dev, { do: 'aim', name: '환불', noun: '버튼' }, { reader: true }); assert.match(none.summary, /찾지 못했어요/); assert.equal(none.aim, undefined);
  at = 0; assert.equal(await aim.run(dev, { do: 'aim', name: '화장실', sure: false }), null); // 화면에 없는 이름이면 화면 이야기가 아니다
});
test('말로 화면이면 앱을 먼저 열라고 하고, 못 옮기면 자리를 말한다', async () => {
  assert.match((await aim.run({ look: async () => ({ self: true, items: [] }) }, { do: 'aim', name: '결제' })).summary, /앱을 먼저 여시고/);
  assert.equal(await aim.go({ aim: async () => ({ ok: true }) }, { id: 1, name: '결제하기', at: '화면 맨 아래' }), null); assert.match(await aim.go({ aim: async () => ({ ok: false }) }, { id: 1, name: '결제하기 버튼', at: '화면 맨 아래' }), /결제하기 버튼은 화면 맨 아래에 있어요/);
});
test('결제하기 눌러 줘: 누르지 않고 대 놓는다', async () => {
  const { press } = await import('../core/skills.js'); const log = [], s = S([T(1, '총 결제 금액'), T(2, '13,900원'), B(3, '결제하기')]), dev = { look: async () => s, tap: async () => log.push('tap'), aim: async () => ({ ok: true }) };
  const r = await press({ phone: dev }, '결제하기 눌러 줘', { reader: true, confirm: async () => true }); assert.equal(r.aim.id, 3); assert.match(r.summary, /돈이 나갈 수 있어서 제가 누르지 않아요\. 총 결제 금액 13,900원이라고 적혀 있어요\. 톡백을 거기로 옮길게요/); assert.deepEqual(log, []);
  const eye = await press({ phone: dev }, '결제하기 눌러 줘', { reader: false, confirm: async () => true }); assert.match(eye.summary, /테두리를 둘렀어요\. 맞으면 직접 눌러 주세요/);
});
let made = 0; const call = (name, args) => ({ content: null, tool_calls: [{ id: `c-${made++}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });
const phone = (scr, log) => fake({ kind: 'android', phone: { ready: async () => true, apps: async () => [], look: async () => scr, tap: async (id) => { log.push(['tap', id]); return scr; }, mark: async (id) => { log.push(['mark', id]); }, aim: async (id, name, stay) => { log.push(['aim', id, name, stay]); return { ok: true }; } } });
test('AI에게 맡긴 일도, 직접 누르실 버튼에 대 놓고 기다린다', async () => {
  const log = [], scr = { app: 'shop', title: '주문서', items: [T(1, '총 결제 금액'), T(2, '13,900원'), B(3, '결제하기')] }, m = await boot(phone(scr, log), { reader: true }), steps = [call('phone_look', {}), call('phone_tap', { id: 3 }), call('finish', { summary: '주문이 끝났어요.', private: false })]; m.ai = { p: { name: '시험' }, provider: 'custom', chat: async () => steps.shift() };
  const all = m.hear('장바구니에 있는 거 주문해 줘'); await until(() => log.some((x) => x[0] === 'aim'), 8000); assert.deepEqual(log, [['aim', 3, '결제하기 버튼', true]]); assert.ok(m.pending, '다 하실 때까지 기다린다');
  await m.hear('다 했어요'); await all; assert.equal(log.filter((x) => x[0] === 'tap').length, 0);
});
test('앱에서: 테두리를 먼저 두르고, 말이 끝나면 옮기고, 여럿이면 여쭌 뒤에 옮긴다', async () => {
  const log = [], scr = S([T(1, '사과'), B(2, '담기'), T(3, '배'), B(4, '담기'), B(5, '결제하기')], { more: false }), p = phone(scr, log), m = await boot(p, { reader: true });
  await m.hear('결제 버튼 어디 있어?'); assert.deepEqual(log, [['mark', 5], ['aim', 5, '결제하기 버튼', false]]); log.length = 0;
  const all = m.hear('담기 버튼 어디 있어?'); await until(() => m.pending); assert.deepEqual(log, []); await m.hear('배'); await all; assert.deepEqual(log, [['mark', 4], ['aim', 4, '담기 버튼', false]]);
});
test('눌러 달라는 버튼이 아래에 숨어 있으면 내려서 누르고, 딸린 메뉴를 누르지 않는다', async () => {
  const { press } = await import('../core/skills.js'), pages = [S([T(1, '상품 1'), B(2, '쿠폰 적용')]), S([B(3, '저장 위치'), B(4, '저장')])], log = []; let at = 0;
  const dev = { look: async () => pages[at], scroll: async () => { at = Math.min(at + 1, 1); log.push('scroll'); return pages[at]; }, tap: async (id) => { log.push(['tap', id]); return { ...pages[1], items: [T(1, '저장했어요')] }; } };
  const r = await press({ phone: dev }, '저장 버튼 눌러 줘', { confirm: async () => true }); assert.deepEqual(log, ['scroll', ['tap', 4]]); assert.match(r.summary, /저장을 눌렀어요/);
  at = 0; log.length = 0; const none = await press({ phone: dev }, '환불 눌러 줘', { confirm: async () => true }); assert.match(none.summary, /환불이라는 버튼이 없어요/); assert.equal(log.some((x) => x[0] === 'tap'), false);
  log.length = 0; const pay = S([B(1, '결제수단 변경'), B(2, '결제하기')], { more: false }), h = await press({ phone: { look: async () => pay, tap: async (id) => log.push(['tap', id]), aim: async () => ({ ok: true }) } }, '결제 눌러 줘', { reader: true, confirm: async () => true }); assert.equal(h.aim.id, 2); assert.deepEqual(log, []);
});
test('내려 가며 찾을 때: 고르는 항목이나 이름의 일부에서 멈추지 않고, 더 맞는 버튼이 없으면 되돌아간다', async () => {
  const top = () => [t('포근 겨울 이불 1개'), t('12,900원'), b('수량 변경')], mid = () => [t('결제 수단'), pick('라디오', '간편결제'), pick('라디오', '무통장 입금'), b('결제수단 변경')], end = () => [t('총 결제금액 13,900원'), b('결제하기')], fin = () => [t('감사합니다'), b('처음으로')];
  const phone = (pages) => { n = 0; const l = pages.map((f, i) => S(f(), { more: i < pages.length - 1 })); let at = 0; const went = []; return { went, l, dev: { look: async () => l[at], scroll: async (d) => { went.push(d); at = Math.max(0, Math.min(l.length - 1, at + (d === 'up' ? -1 : 1))); return l[at]; } } }; };
  { const p = phone([top, mid, end]), r = await aim.run(p.dev, aim.wants(P), { reader: true, used: true }); assert.equal(r.summary, '아래에서 결제하기 버튼을 찾았어요. 총 결제금액 13,900원이라고 적혀 있어요.'); }
  { const p = phone([mid, end]), r = await aim.run(p.dev, aim.wants(P), { reader: true, used: true }); assert.match(r.summary, /^아래에서 결제하기 버튼을/, '첫 화면에 고르는 항목이 있어도'); }
  { const p = phone([top, mid, fin]), r = await aim.run(p.dev, aim.wants(P), { reader: true, used: true }); assert.equal(p.l[1].items.find((e) => e.id === r.aim.id)?.label, '간편결제'); assert.deepEqual(p.went, ['down', 'down', 'up']); assert.doesNotMatch(r.summary, /원이라고/, '고르는 항목 앞에서는 금액을 말하지 않는다'); }
  { const p = phone([top, mid, end]), r = await aim.run(p.dev, aim.wants('무통장 입금 버튼 어디 있어'), { reader: true, used: true }); assert.equal(p.l[1].items.find((e) => e.id === r.aim.id)?.label, '무통장 입금'); assert.deepEqual(p.went, ['down'], '이름이 똑같으면 고르는 항목도 바로 그것이다'); }
  { const p = phone([() => [pick('탭', '카트'), pick('탭', '홈')], mid, end]), r = await aim.run(p.dev, aim.wants('장바구니 버튼 어디 있어'), { reader: true, used: true }); assert.deepEqual(p.went, [], '아래쪽 탭은 바로 찾은 것이다'); assert.ok(r.aim); }
  { n = 0; const s = S([t('포근 겨울 이불 1개'), t('12,900원'), b('결제하기')], { more: true }), r = await aim.run({ look: async () => s }, aim.wants(P), { reader: true, used: true }); assert.match(r.summary, /포근 겨울 이불 1개 12,900원이라고 적혀 있어요/, '상품값은 상품 이름과 함께'); }
  { n = 0; const s = S([b('변경'), t('12,900원'), b('결제하기')], { more: true }), r = await aim.run({ look: async () => s }, aim.wants(P), { reader: true, used: true }); assert.equal(r.summary, '결제하기 버튼을 찾았어요.', '이름 없는 값을 낼 돈처럼 말하지 않는다'); }
});
