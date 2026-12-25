import test from 'node:test'; import assert from 'node:assert/strict';
import { wants, order, cut, hint, real, read, pieces } from '../core/eyes.js'; import { fake, boot, until } from './fake.mjs';
const L = (t, x, y, o = {}) => ({ t, x, y, w: 0.3, h: 0.04, a: 0, c: 0.9, ...o });
test('종이를 읽어 달라는 말만 알아듣는다', () => { for (const t of ['카메라로 읽어 줘', '약 봉투 읽어 줘', '이거 뭐라고 써 있어', '이거 읽어 줘', '우편물 좀 읽어 줘', '고지서 언제까지 내야 해', '사진 찍어서 읽어 줘']) assert.ok(wants(t), t); for (const t of ['화면 읽어 줘', '카톡 읽어 줘', '다시 읽어 줘', '뉴스 읽어 줘', '카메라 열어 줘', '다음', '책 주문해 줘', '책 추천해 알려 줘', '종이접기 방법 알려 줘', '신발 상자 어디서 사는지 알려 줘', '카메라 앱 열어 봐', '가린 것 읽어 줘']) assert.ok(!wants(t), t); });
test('읽는 차례: 위에서 아래, 같은 줄은 왼쪽부터', () => assert.deepEqual(order([L('3일분', 0.6, 0.201), L('홍길동 님', 0.1, 0.1), L('내복약', 0.1, 0.2), L('식후 30분', 0.1, 0.3)]), ['홍길동 님', '내복약, 3일분', '식후 30분']));
test('잘린 쪽을 알고, 종이가 돌아가 있어도 휴대폰 기준으로 말한다', () => { assert.deepEqual(cut([L('가', 0.71, 0.3)]), ['오른']); assert.match(hint(['오른'], 0), /오른쪽으로/); assert.match(hint(['오른'], 180), /왼쪽으로/); assert.equal(real('위', 90), '왼'); assert.match(hint(['왼', '오른'], 0), /멀리/); });
const eyes = (frames) => { let i = 0; const log = []; return { log, open: async () => (log.push('open'), { flash: true }), frame: async (t) => { log.push(t); const f = frames[Math.min(i++, frames.length - 1)]; return typeof f === 'function' ? f(t) : f; }, light: async (on) => { log.push(`light ${on}`); }, close: async () => { log.push('close'); } }; };
const F = (...lines) => ({ light: 120, lines }); const run = (e, o = {}) => { const said = []; return read({ eyes: e, say: (t) => said.push(t), tick() {}, stopped: () => false, gap: 1, ...o }).then((r) => ({ r, said })); };
test('두 번 똑같이 보이면 스스로 읽고 카메라를 끈다', async () => { const e = eyes([F(), F(L('내복약 3일분', 0.2, 0.2))]); const { r } = await run(e); assert.deepEqual(r, { lines: ['내복약 3일분'], cut: false, doubt: [] }); assert.equal(e.log.at(-1), 'close'); });
test('거꾸로 놓인 종이는 돌려 읽는다', async () => { const e = eyes([(t) => F(L('관리비 고지서', 0.2, 0.2, { a: t === 180 ? 0 : 180 }))]); const { r } = await run(e); assert.deepEqual(r.lines, ['관리비 고지서']); assert.ok(e.log.includes(180)); });
test('어두우면 불을 켜고, 글이 없으면 없다고 한다', async () => { const e = eyes([{ light: 10, lines: [] }, F()]); const { r } = await run(e, { limit: 60 }); assert.equal(r, null); assert.ok(e.log.includes('light true')); assert.equal(e.log.at(-1), 'close'); });
test('긴 글은 덩어리로', () => assert.equal(pieces(Array(10).fill('가나다라마바사아자차카타파하'), 50).length, 4));
test('앱: 약 봉투를 읽을 때 이름은 확인 뒤에 말하고, 약은 다시 확인하라고 한다', async () => {
  const p = fake({ kind: 'android', eyes: eyes([F(L('아침 식후 30분 복용', 0.2, 0.2), L('전화 010-2345-6789', 0.2, 0.3))]) }); const m = await boot(p); m.autoListen = false;
  const h = m.hear('약 봉투 읽어 줘'); await until(() => m.pending); assert.doesNotMatch(p.all(), /2345/); await m.hear('다른 분이 있어요'); await h; assert.match(p.all(), /식후 30분/); assert.doesNotMatch(p.all(), /2345/); assert.match(p.all(), /약국에/); assert.equal(p.eyes.log.at(-1), 'close');
});
import { expiry, bill, billSay, wantsDate, dates } from '../core/eyes.js'; import { guess, named } from '../core/names.js'; import { suspect } from '../core/messages.js';
const NOW = new Date(2026, 11, 24, 15).getTime();
test('소비기한: 며칠 남았는지, 지났는지, 모르면 모른다고', () => {
  assert.match(expiry(['소비기한 2026.12.31까지'], NOW), /12월 31일, 7일 남았어요/); assert.match(expiry(['유통기한: 26.12.20'], NOW), /4일 지났어요/); assert.match(expiry(['제조 2026.11.01', '2027.05.01'], NOW), /2027년 5월 1일/);
  assert.match(expiry(['20261101'], NOW), /만든 날인지는/); assert.equal(expiry(['100g 당 32.5kcal'], NOW), null); assert.equal(dates('2026.13.45').length, 0); assert.ok(wantsDate('소비기한 찾아 줘')); assert.ok(wantsDate('이거 먹어도 돼')); assert.ok(!wantsDate('오늘 며칠이야'));
});
test('고지서: 금액과 내는 날을 먼저', () => {
  const b = bill(['12월 관리비 고지서', '납부하실 금액, 132,500원', '납부기한, 2027년 1월 5일']); assert.equal(b.amount, 132500); assert.equal(b.due.getMonth(), 0); assert.match(billSay(b), /132,500원, 내는 날은 2027년 1월 5일까지예요/); assert.equal(bill(['내복약', '1일 3회']), null); assert.equal(bill(['영수증', '합계 5,000원']), null);
});
test('앱: 고지서의 내는 날을 물어보고 달력에 넣는다', async () => {
  const add = []; const p = fake({ kind: 'android', calendar: { list: async () => [], add: async (e) => { add.push(e); } }, eyes: eyes([F(L('관리비 고지서', 0.2, 0.1), L('납부금액 52,000원', 0.2, 0.2), L('납부기한 2027.01.05', 0.2, 0.3))]) }); const m = await boot(p, { now: () => NOW }); m.autoListen = false; await m.gate.confirm('alone', p.route);
  const h = m.hear('고지서 읽어 줘'); await until(() => /달력에 넣어/.test(p.all()) && m.pending); assert.match(p.all(), /52,000원/); await m.hear('네'); await h; assert.deepEqual(add, [{ title: '고지서 내는 날', start: '2027-01-05T09:00' }]);
});
test('앱: 소비기한을 찾을 때까지 본다', async () => { const p = fake({ kind: 'android', eyes: eyes([F(L('맛있는 우유 900밀리리터', 0.2, 0.2)), F(L('소비기한 2026.12.26', 0.2, 0.2))]) }); const m = await boot(p, { now: () => NOW }); m.autoListen = false; await m.hear('이거 소비기한 알려 줘'); assert.match(p.all(), /2일 남았어요/); assert.equal(p.eyes.log.at(-1), 'close'); });
test('이름 없는 버튼은 짐작이라고 밝힌다', () => { assert.equal(guess('btn_send'), '보내기'); assert.equal(guess('ivSearch'), '검색'); assert.equal(guess('resend_code'), null); assert.equal(guess('x'), null); assert.equal(named({ items: [{ tap: true, label: '', hint: 'btn_close', role: '버튼' }] }).items[0].label, '이름 없는 버튼, 아마 닫기'); });
test('수상한 글은 조심하라고 하고, 보통 글은 그냥 둔다', () => { assert.match(suspect('[국세청] 환급금 확인 https://a.xyz/1'), /조심하세요/); assert.match(suspect('엄마 나 폰 액정 깨졌어 이 계좌로 송금 좀'), /조심하세요/); assert.match(suspect('사진 여기 https://photos.example.com'), /열지 않았어요/); assert.equal(suspect('저녁 먹었니?'), null); assert.equal(suspect('내일 3.5도래'), null); });
test('기본판: 읽지 못한다고 말하고, 보내기는 카카오톡 화면까지 연다', async () => {
  const sent = []; const p = fake({ kind: 'android', full: false, share: async (...a) => { sent.push(a); return true; } }); const m = await boot(p); m.autoListen = false; const q = m.hear('카톡 읽어 줘'); await until(() => m.pending); assert.match(p.all(), /기본판이라 온 카카오톡을 대신 읽지 못해요.*카카오톡을 열어 드릴까요/); await m.hear('아니요'); await q; assert.deepEqual(sent, []); p.clear();
  const h = m.hear('엄마한테 지금 간다고 카톡 보내 줘'); await until(() => m.pending); await m.hear('네'); await h; assert.deepEqual(sent, [['com.kakao.talk', '지금 간다']]); assert.match(p.all(), /엄마를 찾아 고르고/);
});
import { wantsCheck, numbers, differ } from '../core/eyes.js';
test('다시 봐 달라는 말', () => { for (const t of ['맞는지 다시 봐 줘', '숫자 맞는지 확인해 줘', '한 번 더 확인해 줘', '다시 봐 줘', '금액이 맞는지 봐 줘']) assert.ok(wantsCheck(t), t); for (const t of ['다시 말해 줘', '다시', '날씨 다시 알려 줘', '일정 확인해 줘', '맞아']) assert.ok(!wantsCheck(t), t); });
test('숫자는 여러 번 읽어 맞춰 보고, 흔들리면 그렇다고 말한다', async () => {
  assert.deepEqual(numbers(['132,500원 3일']), ['132500']); assert.deepEqual(differ(['52,000원', '2027'], ['62,000원 2027']), ['52000']);
  const good = await run(eyes([F(L('납부금액 52,000원', 0.2, 0.2))])); assert.deepEqual(good.r.doubt, []);
  const bad = await run(eyes([F(L('납부금액 52,000원', 0.2, 0.2)), F(L('납부금액 52,000원', 0.2, 0.2)), F(L('납부금액 62,000원', 0.2, 0.2))])); assert.deepEqual(bad.r.doubt, ['52000']);
});
test('앱: 다시 봐 달라고 하면 다르게 읽힌 숫자를 말한다', async () => {
  let amt = '52,000'; const p = fake({ kind: 'android', eyes: { open: async () => ({}), close: async () => {}, light: async () => {}, frame: async () => F(L(`납부금액 ${amt}원`, 0.2, 0.2), L('고객번호 7788', 0.2, 0.3)) } });
  const m = await boot(p, { now: () => NOW }); m.autoListen = false; await m.gate.confirm('alone', p.route); await m.hear('종이 읽어 줘'); assert.match(p.all(), /숫자가 같았어요/);
  p.clear(); await m.hear('맞는지 다시 봐 줘'); assert.match(p.all(), /모두 같아요/); p.clear(); amt = '62,000'; await m.hear('맞는지 다시 봐 줘'); assert.match(p.all(), /1개가 다르게/); assert.match(p.all(), /5 ?2 ?0 ?0 ?0/);
});
import { wantsToss } from '../core/eyes.js';
test('버려도 되는지 물으시면 읽어 드리고, 고지서면 버리지 마시라고 먼저 말한다', async () => {
  for (const t of ['이거 버려도 돼?', '이 고지서 버려도 돼', '이 종이 버려도 되는 거야', '이거 그냥 버려도 될까요', '이 우편물 버려도 되는 종이인지 봐 줘']) assert.ok(wantsToss(t) || /인지/.test(t), t); for (const t of ['이거 버려 줘', '쓰레기 버려도 돼', '김치 버려도 돼', '이거 읽어도 돼']) assert.ok(!wantsToss(t), t);
  const mk = async (...l) => { const p = fake({ kind: 'android', eyes: eyes([F(...l)]) }), m = await boot(p, { now: () => new Date(2026, 11, 26, 14).getTime() }); m.autoListen = false; await m.gate.confirm('alone', p.route); return { p, m }; };
  const x = await mk(L('관리비 고지서', 0.2, 0.1), L('납부금액 52,000원', 0.2, 0.2), L('납부기한 2027.01.05', 0.2, 0.3)); await x.m.hear('이거 버려도 돼?'); assert.match(x.p.all(), /돈을 내는 고지서예요\. 내신 것이 확실할 때만 버리세요\. .*52,000원/); assert.doesNotMatch(x.p.all(), /찢어/);
  const y = await mk(L('겨울 대할인 행사', 0.2, 0.1), L('전 품목 반값', 0.2, 0.2)); await y.m.hear('이 종이 버려도 돼'); assert.match(y.p.all(), /겨울 대할인 행사/); assert.match(y.p.all(), /버리실 때는 이름과 주소가 적힌 곳을 찢어 주세요/); assert.doesNotMatch(y.p.all(), /버려도 돼요|버리셔도/, '버려도 된다고 정해 드리지 않는다');
});
