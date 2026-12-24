// 눈으로 확인하실 수 없는 분께 가장 위험한 것: 거짓 성공, 여쭙지 않고 누르기, 멈췄는데 움직이기, 가린 번호가 새기
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Agent, Cancelled } from '../core/agent.js'; import { checkTap } from '../core/guard.js'; import { safe, Recipes } from '../core/recipes.js'; import { Vault } from '../core/privacy.js'; import { kakaoSend } from '../core/messages.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), btn = (id, label, more = {}) => ({ id, role: '버튼', label, tap: true, ...more }), txt = (id, label) => ({ id, role: '글', label });
const scr = (title, ...items) => ({ title, app: title, items });
/** plan: AI가 차례로 부를 도구 묶음. 함수면 그때까지의 대화를 받는다 */
function rig(first, plan, { after = {}, answer = true, ui = {}, services = null, ...phone } = {}) {
  const log = [], asked = [], seen = []; let now = first, n = 0;
  const dev = { open: async (x) => { log.push(`열기 ${x}`); return now; }, look: async () => now, tap: async (id) => { const e = now.items.find((x) => x.id === id); log.push(`누름 ${e.label}`); now = after[e.label] ?? now; return now; }, type: async (id, t) => { log.push(`쓰기 ${t}`); return now; }, ...phone };
  const ai = { chat: async (msgs) => { seen.push(JSON.stringify(msgs)); const p = plan[n++]; const l = typeof p === 'function' ? await p(msgs) : p; return { tool_calls: (l ?? [['finish', { summary: '끝.', private: false }]]).map(([name, a], i) => ({ id: `c${n}_${i}`, function: { name, arguments: JSON.stringify(a) } })) }; } };
  const agent = new Agent({ ai, platform: { phone: dev }, services, ui: { progress() {}, ask: async () => '네', confirm: async (q) => { asked.push(q); return typeof answer === 'function' ? answer(q) : answer; }, handoff: async () => {}, ...ui } });
  return { agent, log, asked, seen, dev, set: (s) => { now = s; } };
}
const open = ['phone_open', { name: '앱' }], fin = (summary) => ['finish', { summary, private: false }];

test('누르기와 함께 미리 적어 둔 "했어요"는 믿지 않는다', async () => {
  const r = rig(scr('코레일톡', btn(1, '예매하기')), [[open], [['phone_tap', { id: 1 }], fin('예매했어요.')], [fin('예매하지 않았어요.')]], { answer: false });
  assert.equal((await r.agent.run('예매해 줘')).summary, '예매하지 않았어요.'); assert.deepEqual(r.log, ['열기 앱']);
});

test('이름에 값, 개수, 다른 말이 붙어도 위험한 버튼을 알아본다', () => {
  for (const l of ['예매하기, 59,800원', '구매하기 59,800원', '주문하기 (2)', '선택 삭제', '전체삭제', '회원탈퇴', '승차권 반환', '반환하기', '대화방 나가기', '보내기 버튼', '삭제 버튼', '나가기', '예매', '3명 예약', '주문 취소']) assert.equal(checkTap({ label: l, role: '버튼' }), 'confirm', l);
  for (const l of ['결제하기, 할인 정보', '59,800원 결제하기', '결제하기 59,800원', '송금, 5만 원']) assert.equal(checkTap({ label: l, role: '버튼' }), 'handoff', l);
  for (const l of ['예매 내역', '승차권 예매', '결제 수단', '주문 조회', '취소', '조회', '7시 기차, 59,800원', '송금 내역', '다음', '부산 1', '엄마, 두부 사 와, 오후 3:20']) assert.equal(checkTap({ label: l, role: '버튼' }), 'ok', l);
});

test('위험하거나 그날만 맞는 버튼은 외우지 않는다', async () => {
  for (const l of ['예매하기, 59,800원', '26', '내일', '토요일', '8시 기차', '전화', '확인 후 보내기']) assert.equal(safe({ label: l, role: '버튼' }), false, l);
  assert.ok(safe({ label: '조회', role: '버튼' })); const kept = {}; const b = new Recipes({ get: async (k) => kept[k], set: async (k, v) => { kept[k] = v; } });
  const steps = [{ do: 'open', name: '코레일톡' }, { do: 'tap', label: '조회', role: '버튼', app: 'x' }];
  await b.learn('내일 부산 가는 기차 찾아 줘', steps); assert.equal(b.find('내일 부산 가는 기차 찾아 줘').steps.length, 1); await b.learn('세탁기 얼마나 남았는지 봐 줘', steps); assert.equal(b.find('세탁기 얼마나 남았는지 봐 줘').steps.length, 2);
  // 같은 이름이 여럿이던 것, 직접 하시라고 넘긴 뒤의 것
  const two = rig(scr('톡', txt(1, '엄마'), btn(2, '대화 열기'), txt(3, '김 과장'), btn(4, '대화 열기')), [[open], [['phone_tap', { id: 4 }]], [fin('됐어요.')]]); assert.equal((await two.agent.run('a')).path.length, 1);
  const hand = rig(scr('코', btn(1, '승차권'), btn(2, '조회')), [[open], [['phone_tap', { id: 1 }]], [['handoff', { what: '인증' }]], [['phone_tap', { id: 2 }]], [fin('됐어요.')]]); assert.deepEqual((await hand.agent.run('a')).path.map((x) => x.name ?? x.label), ['앱', '승차권']);
});

test('화면이 바뀐 뒤에는 옛 번호로 누르지 않는다', async () => {
  const a = scr('역', btn(1, '6시 기차'), btn(2, '7시 기차')), b = scr('역', btn(1, '7시 기차'), btn(2, '8시 기차'));
  const r = rig(a, [[open], async () => { r.set(b); return [['phone_look', {}], ['phone_tap', { id: 2 }]]; }, [fin('됐어요.')]]); await r.agent.run('7시 기차'); assert.deepEqual(r.log, ['열기 앱', '누름 7시 기차']);
  const s1 = scr('역', btn(1, '닫기'), txt(2, '7시'), btn(3, '예매'), txt(4, '8시'), btn(5, '예매')), s2 = scr('역', txt(1, '7시'), btn(2, '예매'), txt(3, '8시 매진'));
  const q = rig(s1, [[open], [['phone_tap', { id: 1 }], ['phone_tap', { id: 5, about: '8시 기차를 예매해요' }]], [fin('됐어요.')]], { after: { 닫기: s2 } }); await q.agent.run('8시 기차'); assert.deepEqual(q.log, ['열기 앱', '누름 닫기']); assert.equal(q.asked.length, 0);
});

test('예매를 여쭐 때 총액을 제대로 말한다', async () => {
  const ask = async (...rows) => { const r = rig(scr('역', ...rows.map((t, i) => txt(i + 1, t)), btn(99, '예매하기')), [[open], [['phone_tap', { id: 99 }]], [fin('됐어요.')]]); await r.agent.run('예매'); return r.asked[0]; };
  assert.match(await ask('총 5만 9,800원'), /총액은 5만9,800원/); assert.match(await ask('12만5,000원'), /금액은 12만5,000원/);
  assert.match(await ask('상품 45,000원', '쿠폰 3,000원', '적립 450원', '배송비 4,000원', '총 결제 금액', '46,000원'), /총액은 46,000원이에요/);
  assert.match(await ask('총 상품 금액 45,000원', '총 할인 금액 3,000원', '최종 결제 금액 42,000원'), /총액은 42,000원/);
  assert.match(await ask('어른 59,800원', '어린이 29,900원'), /금액이 2개 있어요\. 59,800원, 29,900원\. 어느 것이 총액인지는 알아보지 못했어요/);
});

test('이름과 번호가 다른 줄에 있어도 AI에게 보내지 않는다', async () => {
  const pairs = [['인증번호', '482913'], ['신한은행', '110123456789'], ['비밀번호', 'ab12cd!'], ['생년월일', '1974.03.02'], ['여권번호', 'M12345678'], ['주민등록번호', '740302'], ['카드번호', '1234']];
  const r = rig(scr('앱', ...pairs.flat().map((t, i) => txt(i + 1, t))), [[open], [fin('됐어요.')]]); await r.agent.run('봐 줘'); for (const [k, v] of pairs) assert.ok(!r.seen.at(-1).includes(v), `${k} ${v}`);
  const v = new Vault(), l = ['인증번호', '482913', '신한은행', '110-123-456789', '총 결제 금액', '46,000원', '열차', '101', '부산', '2026.12.26']; const out = v.redactAll(l); assert.equal(v.restore(out[1]), '482913'); assert.deepEqual(out.slice(4), l.slice(4)); assert.deepEqual(v.hides(l).slice(0, 4), [false, true, false, true]);
});

test('누르는 순간에 멈추면 이미 눌렀다고 알리고, 이어 할 때 두 번 누르지 않게 한다', async () => {
  const r = rig(scr('역', btn(1, '예매하기')), [[open], [['phone_tap', { id: 1 }]]], { tap: async () => { r.log.push('누름'); setTimeout(() => r.agent.cancel(), 5); await wait(60); return scr('역', txt(1, '예매 완료')); } });
  await assert.rejects(r.agent.run('예매해 줘'), Cancelled); assert.match(r.agent.soFar, /예매하기 버튼은 이미 눌렀어요\. 됐는지는 확인하지 못했어요/); await r.agent.run('이어서 해 줘', { resume: true }); assert.match(r.seen.at(-1), /이미 됐을 수 있습니다/);
});

test('바꿔 달라고 하신 말씀은 AI가 막혀도 남는다', async () => {
  const r = rig(scr('역'), [async () => { r.agent.addInstruction('아니 모레로 해 줘'); throw new Error('ai'); }, [fin('됐어요.')]]); await assert.rejects(r.agent.run('내일 기차 예매')); await r.agent.run('이어서 해 줘', { resume: true }); assert.match(r.seen.at(-1), /모레로/);
});

test('서비스로 보내기 전에 받는 사람과 내용을 묶음 속까지 읽어 드린다', async () => {
  const tool = { id: 'mail_send', name: 'send_email', title: '메일 보내기', service: '메일' }; const r = rig(scr('역'), [[['mail_send', { message: { subject: '사직', body: '그만둡니다' }, to: ['boss@x.kr'] }]], [fin('안 보냈어요.')]], { answer: false, services: { tools: () => [tool], call: async () => assert.fail('보내면 안 된다') } });
  await r.agent.run('메일 보내 줘'); assert.match(r.asked[0], /내용은 boss@x\.kr, 사직, 그만둡니다/);
});

test('카카오톡을 보내는 도중에 멈추면 전송을 누르지 않는다', async () => {
  let stopped = false; const log = [], pick = scr('공유', { id: 1, role: '입력칸', label: '검색' }, btn(2, '엄마')), dev = { share: async () => pick, type: async () => { log.push('쓰기'); return pick; }, look: async () => pick, tap: async (id) => { log.push(id === 2 ? '엄마' : '전송'); stopped = true; return scr('공유', txt(1, '엄마'), btn(3, '전송')); } };
  await assert.rejects(kakaoSend(dev, '엄마', '지금 가', { check: () => { if (stopped) throw new Cancelled(); } }), Cancelled); assert.deepEqual(log, ['쓰기', '엄마']);
});
