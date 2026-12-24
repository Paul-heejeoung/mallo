import test from 'node:test'; import assert from 'node:assert/strict';
import { wants, order, cut, hint, real, read, pieces } from '../core/eyes.js'; import { fake, boot, until } from './fake.mjs';
const L = (t, x, y, o = {}) => ({ t, x, y, w: 0.3, h: 0.04, a: 0, c: 0.9, ...o });
test('종이를 읽어 달라는 말만 알아듣는다', () => { for (const t of ['카메라로 읽어 줘', '약 봉투 읽어 줘', '이거 뭐라고 써 있어', '이거 읽어 줘', '우편물 좀 읽어 줘', '유통기한 알려 줘', '사진 찍어서 읽어 줘']) assert.ok(wants(t), t); for (const t of ['화면 읽어 줘', '카톡 읽어 줘', '다시 읽어 줘', '뉴스 읽어 줘', '카메라 열어 줘', '다음', '책 주문해 줘', '가린 것 읽어 줘']) assert.ok(!wants(t), t); });
test('읽는 차례: 위에서 아래, 같은 줄은 왼쪽부터', () => assert.deepEqual(order([L('3일분', 0.6, 0.201), L('홍길동 님', 0.1, 0.1), L('내복약', 0.1, 0.2), L('식후 30분', 0.1, 0.3)]), ['홍길동 님', '내복약, 3일분', '식후 30분']));
test('잘린 쪽을 알고, 종이가 돌아가 있어도 휴대폰 기준으로 말한다', () => { assert.deepEqual(cut([L('가', 0.71, 0.3)]), ['오른']); assert.match(hint(['오른'], 0), /오른쪽으로/); assert.match(hint(['오른'], 180), /왼쪽으로/); assert.equal(real('위', 90), '왼'); assert.match(hint(['왼', '오른'], 0), /멀리/); });
const eyes = (frames) => { let i = 0; const log = []; return { log, open: async () => (log.push('open'), { flash: true }), frame: async (t) => { log.push(t); const f = frames[Math.min(i++, frames.length - 1)]; return typeof f === 'function' ? f(t) : f; }, light: async (on) => { log.push(`light ${on}`); }, close: async () => { log.push('close'); } }; };
const F = (...lines) => ({ light: 120, lines }); const run = (e, o = {}) => { const said = []; return read({ eyes: e, say: (t) => said.push(t), tick() {}, stopped: () => false, gap: 1, ...o }).then((r) => ({ r, said })); };
test('두 번 똑같이 보이면 스스로 읽고 카메라를 끈다', async () => { const e = eyes([F(), F(L('내복약 3일분', 0.2, 0.2))]); const { r } = await run(e); assert.deepEqual(r, { lines: ['내복약 3일분'], cut: false }); assert.equal(e.log.at(-1), 'close'); });
test('거꾸로 놓인 종이는 돌려 읽는다', async () => { const e = eyes([(t) => F(L('관리비 고지서', 0.2, 0.2, { a: t === 180 ? 0 : 180 }))]); const { r } = await run(e); assert.deepEqual(r.lines, ['관리비 고지서']); assert.ok(e.log.includes(180)); });
test('어두우면 불을 켜고, 글이 없으면 없다고 한다', async () => { const e = eyes([{ light: 10, lines: [] }, F()]); const { r } = await run(e, { limit: 60 }); assert.equal(r, null); assert.ok(e.log.includes('light true')); assert.equal(e.log.at(-1), 'close'); });
test('긴 글은 덩어리로', () => assert.equal(pieces(Array(10).fill('가나다라마바사아자차카타파하'), 50).length, 4));
test('앱: 약 봉투를 읽을 때 이름은 확인 뒤에 말하고, 약은 다시 확인하라고 한다', async () => {
  const p = fake({ kind: 'android', eyes: eyes([F(L('아침 식후 30분 복용', 0.2, 0.2), L('전화 010-2345-6789', 0.2, 0.3))]) }); const m = await boot(p); m.autoListen = false;
  const h = m.hear('약 봉투 읽어 줘'); await until(() => m.pending); assert.doesNotMatch(p.all(), /2345/); await m.hear('다른 분이 있어요'); await h; assert.match(p.all(), /식후 30분/); assert.doesNotMatch(p.all(), /2345/); assert.match(p.all(), /약국에/); assert.equal(p.eyes.log.at(-1), 'close');
});
