import test from 'node:test'; import assert from 'node:assert/strict';
import { detect, mask, Vault } from '../core/privacy.js';
import { PrivacyGate } from '../core/gate.js';
const kinds = (t) => detect(t).map((s) => s.kind);
const RRN = ['900101', '1234567'].join('-'); // 가짜 번호

test('민감한 값을 찾는다', () => {
  for (const [t, k] of [
    [`주민번호는 ${RRN}입니다`, '주민등록번호'], ['카드 4111-1111-1111-1111 승인', '카드번호'], ['카드번호 4111111111111111', '카드번호'], ['[코레일] 인증번호 482913 을 입력하세요', '인증번호'], ['482913 인증번호입니다', '인증번호'],
    ['인증번호는 [482913] 입니다', '인증번호'], ['비밀번호: abcd1234', '비밀번호'], ['비밀번호는 7788이에요', '비밀번호'], ['국민은행 123456-01-234567 홍길동', '계좌번호'], ['입금 계좌 110-234-567890', '계좌번호'], ['농협 3021234567891로 보내세요', '계좌번호'],
    ['연락처 010-1234-5678', '전화번호'], ['01012345678로 전화', '전화번호'], ['메일은 hong@example.com 이에요', '이메일 주소'], ['서울 마포구 월드컵로 123, 45동 678호', '집 주소'], ['생년월일 1970.03.02', '생년월일'],
    ['잔액은 1,234,000원입니다', '금액'], ['연금 53만 원이 입금됐어요', '금액'], ['키는 sk-' + 'ant-abcdefghijklmnopqrst', 'API 키'],
  ]) assert.ok(kinds(t).includes(k), `${t} → ${kinds(t)}`);
});
test('평범한 말은 가리지 않는다', () => {
  for (const t of ['KTX 101편은 오전 9시 30분에 떠나요', '부산까지 59,800원이에요', '대표 번호는 02-123-4567이에요', '문의는 1588-7788', '2026-12-24 오후 3시', '물티슈 100매 10팩 12,900원', '101동 앞에서 만나요', '기온은 영하 5도, 습도 45퍼센트', '1번 출구에서 200미터'])
    assert.deepEqual(kinds(t), [], t);
});
test('전화번호 뒤에 인증번호 이야기가 이어져도 앞자리가 새지 않는다', () => {
  assert.equal(mask('010-1234-5678로 인증번호를 보내시겠습니까?').text, '가린 전화번호로 인증번호를 보내시겠습니까?'); assert.equal(mask('카카오 [847201] 인증번호입니다').text, '카카오 [가린 인증번호] 인증번호입니다'); assert.equal(mask('847201 인증번호').text, '가린 인증번호 인증번호');
});
test('가리면 원래 값이 남지 않는다', () => {
  const m = mask(`잔액은 1,234,000원이고 계좌 110-234-567890, 주민번호 ${RRN}`);
  assert.ok(!/1,234|567890|1234567/.test(m.text)); assert.match(m.text, /가린 금액/);
});
test('AI에게는 이름표만 가고 기기에서만 되돌린다', () => {
  const v = new Vault(); const r = v.redact('010-1234-5678로 전화하고 01012345678 저장');
  assert.equal(r, '[가림:전화번호1]로 전화하고 [가림:전화번호1] 저장'); assert.match(v.restore(r), /010-1234-5678/); assert.equal(v.restore('[가림:카드번호9]'), '가린 정보');
});

const mk = (t0 = new Date(2026, 11, 1, 20).getTime()) => { const m = new Map(); const c = { t: t0 }; const g = new PrivacyGate({ store: { get: async (k) => m.get(k), set: async (k, v) => m.set(k, v) }, now: () => c.t }); return { g, c }; };
const H = 3600e3, buds = { headphones: true, name: '버즈' }, none = { headphones: false, name: '' };
test('처음엔 묻고, 다섯 시간 동안 다시 묻지 않는다', async () => {
  const { g, c } = mk(); assert.equal(g.decide(1, buds).action, 'ask'); await g.confirm('earphones', buds);
  c.t += 4.9 * H; assert.equal(g.decide(2, buds).action, 'full'); c.t += 0.2 * H; assert.equal(g.decide(1, buds).action, 'ask');
});
test('혼자라는 답은 두 시간까지만', async () => { const { g, c } = mk(); await g.setHours(24); await g.confirm('alone', none); c.t += 1.9 * H; assert.equal(g.decide(1, none).action, 'full'); c.t += 0.2 * H; assert.equal(g.decide(1, none).action, 'ask'); });
test('이어폰이 빠지거나 바뀌면 바로 처음으로', async () => {
  const { g } = mk(); await g.confirm('earphones', buds); assert.equal(g.decide(1, none).action, 'ask'); assert.equal(g.decide(1, { headphones: true, name: '남의 이어폰' }).action, 'ask');
  assert.equal(g.routeChanged(none), true); assert.equal(g.decide(1, buds).action, 'ask');
});
test('같이 있으면 가리고, 이어폰을 새로 끼면 다시 묻는다', async () => { const { g } = mk(); await g.confirm('company', none); assert.equal(g.decide(1, none).action, 'mask'); assert.equal(g.decide(1, buds).action, 'ask'); });
test('사흘 같은 시간, 같은 이어폰이면 기억한다. 아주 민감한 것은 예외', async () => {
  const { g, c } = mk(); for (let i = 0; i < 3; i++) { assert.equal(g.decide(1, buds).action, 'ask'); await g.confirm('earphones', buds); c.t += 24 * H; }
  assert.deepEqual(g.decide(1, buds), { action: 'full', habit: true }); assert.equal(g.decide(2, buds).action, 'ask');
  assert.equal(g.decide(1, { headphones: true, name: '다른 것' }).action, 'ask'); c.t += 6 * H; assert.equal(g.decide(1, buds).action, 'ask');
  c.t += 18 * H; await g.confirm('company', buds); g.forgetNow(); assert.equal(g.decide(1, buds).action, 'ask', '옆에 사람이 있었으면 습관을 지운다');
});
test('같은 날 여러 번은 하루로 센다', async () => { const { g } = mk(); for (let i = 0; i < 5; i++) await g.confirm('earphones', buds); g.forgetNow(); assert.equal(g.decide(1, buds).action, 'ask'); });
