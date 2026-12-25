// 눈으로 확인하실 수 없는 분께 가장 위험한 것: 거짓 성공, 여쭙지 않고 누르기, 멈췄는데 움직이기, 가린 번호가 새기
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Agent, Cancelled } from '../core/agent.js'; import { checkTap } from '../core/guard.js'; import { safe, Recipes } from '../core/recipes.js'; import { Vault } from '../core/privacy.js'; import { kakaoSend } from '../core/messages.js'; import * as alarms from '../core/alarms.js'; import * as skills from '../core/skills.js'; import * as memory from '../core/memory.js'; import { fake, boot, until } from './fake.mjs';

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
const SKY = JSON.stringify({ current: { temperature_2m: 3, weather_code: 0 }, daily: { time: ['2026-12-25'], temperature_2m_max: Array(11).fill(0).map((_, i) => i), temperature_2m_min: Array(11).fill(-1), precipitation_probability_max: Array(11).fill(0), weather_code: Array(11).fill(0) } });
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
  assert.match(await ask('상품 45,000원', '쿠폰 3,000원', '적립 450원', '배송비 4,000원', '총 결제 금액', '46,000원'), /총액은 46,000원이라고 적혀 있어요/);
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

test('때를 다 알아듣지 못했으면 맞추지 않고 다시 여쭌다. 약을 거르시게 하지 않는다', () => {
  const at = new Date(2026, 11, 25, 14, 0).getTime();
  for (const t of ['매주 월 수 금 아침 8시에 약 먹으라고 알려 줘', '격일로 아침 8시에 약 먹으라고 알려 줘', '이틀에 한 번 아침 8시에 약 먹으라고 알려 줘', '월요일부터 금요일까지 아침 8시에 약 먹으라고 알려 줘', '매주 월요일 목요일 아침 8시에 약 먹으라고 알려 줘', '매일 아침 8시에 약 먹고 저녁 8시에 약 먹으라고 알려 줘', '일주일 동안 매일 8시에 약 먹으라고 알려 줘', '목요일 빼고 매일 8시에 약 먹으라고 알려 줘', '첫째 주 월요일 8시에 약 먹으라고 알려 줘', '한 달 뒤 8시에 병원 가라고 알려 줘', '매달 25일 9시에 월세 내라고 알려 줘', '3시 회의 있다고 2시에 알려 줘', '매일 두 번 8시에 약 먹으라고 알려 줘', '아침 저녁으로 8시에 약 먹으라고 알려 줘', '사흘 뒤에 병원 가라고 알려 줘', '저녁 약속 있다고 3시에 알려 줘']) assert.equal(alarms.parse(t, at)?.do, 'tell', t);
  for (const [t, w, x] of [['3일 뒤 아침 8시에 병원 가라고 알려 줘', '12월 28일 오전 8시', '병원 가라고'], ['이틀 뒤 8시에 병원 가라고 알려 줘', '모레 오전 8시', '병원 가라고'], ['일주일 뒤 8시에 병원 가라고 알려 줘', '1월 1일 오전 8시', '병원 가라고'], ['열흘 뒤 오전 10시에 병원 가라고 알려 줘', '1월 4일 오전 10시', '병원 가라고'], ['한 시간 삼십 분 뒤에 약 먹으라고 알려 줘', '오늘 오후 3시 30분', '약 먹으라고'], ['매일 저녁 약 8시에 먹으라고 알려 줘', '매일 오후 8시', '저녁 약 먹으라고'], ['매일 자기 전 10시에 약 먹으라고 알려 줘', '매일 오후 10시', '자기 전 약 먹으라고'], ['아침 약 8시에 먹으라고 알려 줘', '내일 오전 8시', '아침 약 먹으라고'], ['8시에 전화하라고 알려 줘', '오늘 오후 8시', '전화하라고'], ['10분 뒤에 엄마한테 전화하라고 알려 줘', '오늘 오후 2시 10분', '엄마한테 전화하라고'], ['8시에 나한테 약 먹으라고 알려 줘', '오늘 오후 8시', '약 먹으라고'], ['30분 동안 걸으라고 8시에 알려 줘', '오늘 오후 8시', '30분 동안 걸으라고']]) { const r = alarms.parse(t, at); assert.ok(r && !r.do, t); assert.equal(alarms.when(r, at), w, t); assert.equal(alarms.what(r), x, t); }
  for (const t of ['문자로 10분 뒤에 도착한다고 알려 줘', '단톡방에 8시에 모이라고 알려 줘', '엄마보고 8시에 약 먹으라고 말해 줘', '민수더러 8시에 오라고 말해 줘', '카톡으로 8시에 간다고 말해 줘', '엄마한테 8시에 간다고 알려 줘', '3일 뒤 날씨 알려 줘']) assert.equal(alarms.parse(t, at), null, t);
});
test('지울 알림을 낱말로 찾고, 못 찾으면 없다고 하지 않고 읽어 드린다', async () => {
  const at = new Date(2026, 11, 25, 14, 0).getTime(), mk = (t, id) => ({ ...alarms.parse(t, at), id }), l = [mk('매일 아침 8시에 약 먹으라고 알려 줘', 1), mk('매일 저녁 8시에 혈압약 알려 줘', 2), mk('월요일마다 오후 2시에 재활 가라고 알려 줘', 3), mk('평일 7시에 깨워 줘', 4)];
  for (const [t, ids] of [['약 먹으라는 알림 지워 줘', [1, 2]], ['아침 약 알람 지워 줘', [1]], ['저녁 약 알람 지워 줘', [2]], ['약 드시라는 알림 지워 줘', [1, 2]], ['월요일 알람 지워 줘', [3]], ['깨우는 알람 꺼 줘', [4]], ['투석 알림 지워 줘', []]]) assert.deepEqual(alarms.hits(l, alarms.wants(t), at).map((a) => a.id), ids, t);
  const list = [{ id: 1, at: at + 3600000, every: 'day', say: '혈압약 드실 시간이에요.' }]; const p = fake({ kind: 'android', alarms: { list: async () => ({ list: list.map((a) => ({ ...a })) }), drop: async (ids) => { list.splice(0, ids.length); } } }), m = await boot(p, { now: () => at }); m.autoListen = false;
  const h = m.hear('투석 알림 지워 줘'); await until(() => m.pending); assert.match(p.all(), /혈압약.*지울까요/); assert.doesNotMatch(p.all(), /알림은 없어요/); await m.hear('네'); await h; assert.equal(list.length, 0);
});
test('매일 울릴 알림은 여쭙는 사이 때가 지나도 다음 날부터 울린다', async () => {
  let now = new Date(2026, 11, 25, 7, 59, 50).getTime(); const list = [], p = fake({ kind: 'android', alarms: { list: async () => ({ list }), add: async (a) => { list.push(a); return { exact: true }; } } }), m = await boot(p, { now: () => now }); m.autoListen = false;
  const h = m.hear('매일 아침 8시에 약 먹으라고 알려 줘'); await until(() => m.pending); now += 15000; await m.hear('네'); await h; assert.equal(list.length, 1); assert.equal(list[0].at, new Date(2026, 11, 26, 8, 0).getTime());
});
test('번호의 이름과 번호가 갈라져 있거나 꼬리말이 붙어도 AI로 보내지 않는다', async () => {
  for (const [name, value] of [['인증번호', '482913'], ['계좌번호', '110123456789'], ['비밀번호', 'ab12cd'], ['주민등록번호', '740302'], ['6자리 숫자', '482913']]) {
    const r = rig(scr('앱', txt(1, name), { id: 2, role: '입력란', label: '', value }), [[open], [fin('끝')]]); await r.agent.run('봐 줘'); assert.ok(!r.seen.join('').includes(value), name);
    const q = rig(scr('앱', { id: 1, role: '입력란', label: name, value }), [[open], [fin('끝')]]); await q.agent.run('봐 줘'); assert.ok(!q.seen.join('').includes(value), `${name} 이름표`);
  }
  for (const t of ['482913 입니다', '[482913]', '482913이에요.', '482913번입니다', '482913 (3분 안에 입력)']) { const v = new Vault(), out = v.redactAll(['인증번호', t]); assert.ok(!out.join('').includes('482913'), t); assert.equal(v.restore(out[1]), t); }
});
test('화면이 바뀐 뒤에는 예매 버튼을 이름만 보고 다시 찾지 않는다', async () => {
  const r = rig(scr('기차', btn(1, '다음 날'), txt(2, '8시 기차'), btn(3, '예매')), [[open], [['phone_tap', { id: 1 }], ['phone_tap', { id: 3, about: '내일 아침 8시 기차를 예매해요' }]], [fin('다시 볼게요.')]], { after: { '다음 날': scr('기차', txt(1, '8시 기차 매진'), txt(2, '23시 기차'), btn(4, '예매')) } });
  await r.agent.run('내일 8시 기차 예매해 줘'); assert.deepEqual(r.log, ['열기 앱', '누름 다음 날']); assert.equal(r.asked.length, 0);
});
test('멈추신 뒤에는 늦게 온 날씨를 읽지 않고, 안내 도중의 그만에도 카카오톡을 보내지 않는다', async () => {
  for (const bad of [false, true]) {
    const p = fake({ http: async () => { await wait(150); if (bad) throw new Error('network'); return { status: 200, text: SKY }; } }), m = await boot(p); m.autoListen = false; await p.store.set('city', '서울'); await m.hear('오늘 날씨 알려 줘'); assert.match(p.all(), bad ? /인터넷/ : /기온은 3도/); p.clear();
    const h = m.hear('오늘 날씨 알려 줘'); await wait(40); await m.hear('그만'); await h; await wait(200); assert.equal(p.all(), '네, 멈췄어요.');
  }
  const did = [], go = async (stop) => { did.length = 0; let q = null, sel = null, sent = false; const view = () => ({ title: '카카오톡', items: sent ? [{ id: 1, role: '글', label: '엄마' }, { id: 2, role: '글', label: '지금 간다' }] : [q === null ? { id: 1, role: '버튼', label: '검색', tap: true } : { id: 1, role: '입력칸', label: '이름 검색', tap: true, value: q }, { id: 2, role: '글', label: '친구' }, { id: 3, role: '버튼', label: '엄마', tap: true, ...(sel ? { checked: true } : {}) }, { id: 4, role: '버튼', label: '확인', tap: true, ...(sel ? {} : { disabled: true }) }] });
    const phone = { ready: async () => true, share: async () => { did.push('공유'); return view(); }, look: async () => view(), type: async (id, t) => { q = t; return view(); }, tap: async (id) => { did.push(`누름 ${id}`); if (id === 1) q = ''; if (id === 3) sel = '엄마'; if (id === 4) sent = true; return view(); }, finish: async () => {} };
    const p = fake({ kind: 'android', phone, messages: { ready: async () => true, list: async () => [] } }), m = await boot(p); m.autoListen = false; const speak = p.tts.speak; p.tts.speak = async (t) => { await speak(t); if (/열어서 보낼게요/.test(t)) await wait(120); };
    const h = m.hear('엄마한테 지금 간다고 카톡 보내 줘'); await until(() => m.pending); const a = m.hear('네'); await until(() => /열어서 보낼게요/.test(p.all())); if (stop) await m.hear('그만'); await a; await h; await wait(200); return p.all(); };
  assert.match(await go(false), /엄마에게 보냈어요/); assert.ok(did.includes('누름 4')); assert.doesNotMatch(await go(true), /보냈어요/); assert.deepEqual(did, []);
});
test('다른 부탁에 든 날씨 말과, 글을 써 달라는 말을 가로채지 않는다', async () => {
  for (const t of ['추워요 보일러 켜 줘', '더워요 에어컨 켜 줘', '에어컨 켜 줘 더워', '비가 오니까 택시 불러 줘']) { const p = fake(), m = await boot(p); m.autoListen = false; const h = m.hear(t); await until(() => m.pending || !m.busy); assert.doesNotMatch(p.all(), /기온/, t); await m.stop(); await h; }
  for (const t of ['엄마한테 보낼 편지 적어 줘', '답장 적어 줘', '엄마한테 고맙다고 적어 줘', '편지에 사랑한다고 적어 줘']) assert.equal(memory.wants(t), null, t); assert.equal(memory.wants('약은 식후에 먹는다고 메모해 줘').do, 'add');
  const at = new Date(2026, 11, 25, 14, 0).getTime(), list = [], p = fake({ kind: 'android', alarms: { list: async () => ({ list }), add: async (a) => { list.push(a); return {}; } } }), m = await boot(p, { now: () => at }); m.autoListen = false; await m.hear('나는 7시에 일어난다고 기억해 줘'); assert.match(p.all(), /기억할게요/); assert.equal(list.length, 0);
});
test('며칠 뒤나 요일 날씨를 물으시면 오늘 날씨로 답하지 않는다', async () => {
  const p = fake({ http: async () => ({ status: 200, text: SKY }) }), w = async (t) => { const r = await skills.weather(p, '서울', t); return [r.summary, ...(r.details ?? [])].join(' '); }; // 2026-12-25는 금요일, 가장 높은 기온은 며칠 뒤인지와 같다
  for (const [t, re] of [['오늘 날씨', /지금 서울/], ['3일 뒤 날씨 알려 줘', /12월 28일 월요일.*높은 기온은 3도/], ['토요일 날씨 알려 줘', /내일.*높은 기온은 1도/], ['다음 주 월요일 날씨', /12월 28일 월요일/], ['글피 날씨', /12월 28일/], ['이번 주말 날씨', /내일/], ['열흘 뒤 날씨', /1월 4일/], ['20일 뒤 날씨', /열흘 뒤까지/], ['다음 주 날씨 알려 줘', /하루씩/]]) assert.match(await w(t), re, t);
  const m = await boot(p); m.autoListen = false; await p.store.set('city', '서울'); await m.hear('토요일 날씨 알려 줘'); assert.match(p.all(), /내일 서울 날씨/);
});
test('멈추셔도 이미 울린 약 알림은 말씀드리고, 같은 알림은 두 번 맞추지 않는다', async () => {
  const at = new Date(2026, 11, 25, 14, 0).getTime(), list = [], p = fake({ kind: 'android', alarms: { list: async () => ({ list: list.map((a) => ({ ...a })) }), add: async (a) => { list.push({ ...a, id: list.length + 1 }); return { exact: true }; } }, http: async () => { await wait(1100); return { status: 200, text: SKY }; } }), m = await boot(p, { now: () => at }); m.autoListen = false; await p.store.set('city', '서울');
  const h = m.hear('오늘 날씨 알려 줘'); await wait(30); m.alarm({ say: '혈압약 드실 시간이에요.' }); await m.hear('뉴스 읽어 줘'); await m.hear('그만'); await h; await until(() => /혈압약/.test(p.all())); assert.match(p.all(), /멈췄어요\. 기다리던 부탁도/); assert.doesNotMatch(p.all(), /기온/); assert.equal(p.all().match(/혈압약/g).length, 1);
  for (const n of [1, 2]) { p.clear(); const g = m.hear('매일 아침 8시에 약 먹으라고 알려 줘'); await until(() => m.pending || !m.busy); if (m.pending) await m.hear('네'); await g; assert.equal(list.length, 1); } assert.match(p.all(), /이미 맞춰져 있어요/);
  for (const [t, w] of [['정오에 약 먹으라고 알려 줘', '내일 낮 12시'], ['8:30에 약 먹으라고 알려 줘', '오늘 오후 8시 30분'], ['매일 아침 7:05에 약 먹으라고 알려 줘', '매일 오전 7시 5분'], ['스무 시간 뒤에 약 먹으라고 알려 줘', '내일 오전 10시']]) assert.equal(alarms.when(alarms.parse(t, at), at), w, t);
});
test('앞 답을 듣다가 바로 다음 부탁을 하시는 틈에 울린 알림도 말씀드린다', async () => {
  const p = fake({ http: async () => { await wait(150); return { status: 200, text: SKY }; } }), m = await boot(p); m.autoListen = false; await p.store.set('city', '서울');
  const h = m.hear('오늘 날씨 알려 줘'); await wait(30); m.alarm({ say: '혈압약 드실 시간이에요.' }); await m.hear('지금 몇 시야'); await h; await until(() => /혈압약/.test(p.all())); assert.match(p.all(), /지금은 .*시/);
});
test('알아들은 때만 맞추고, 남은 때가 있으면 되여쭙는다', () => {
  const at = new Date(2026, 11, 25, 14, 0).getTime(), T = '!', N = '-'; // 금요일 오후 2시. !는 되여쭘, -는 알림이 아님
  for (const [t, want] of [
    ['주말 빼고 아침 8시에 약 먹으라고 알려 줘',T],['일요일 빼고 8시에 약 먹으라고 알려 줘',T],['평일 말고 아침 9시에 깨워 줘',T],['일요일은 빼고 매일 아침 8시에 약 먹으라고 알려 줘',T],
    ['1월 5일 화요일 오후 2시에 병원 가라고 알려 줘','1월 5일 오후 2시'],['1월 5일 월요일 오후 2시에 병원 가라고 알려 줘',T],['12월 29일 화요일 오후 2시에 병원 가라고 알려 줘','12월 29일 오후 2시'],
    ['삼일 뒤 아침 9시에 병원 가라고 알려 줘','12월 28일 오전 9시'],['십이일 뒤 아침 9시에 병원 가라고 알려 줘','1월 6일 오전 9시'],['엿새 뒤 아침 9시에 병원 가라고 알려 줘','12월 31일 오전 9시'],
    ['월요일 아침마다 8시에 약 먹으라고 알려 줘','매주 월요일 오전 8시'],['이틀 동안 아침 8시에 약 먹으라고 알려 줘',T],['삼일 동안 아침 8시에 약 먹으라고 알려 줘',T],['삼일간 아침 8시에 약 먹으라고 알려 줘',T],
    ['내일 아침 8시 식후 30분 뒤에 약 먹으라고 알려 줘',T],['저녁 먹고 30분 뒤에 약 먹으라고 알려 줘',T],['30분 뒤에 약 먹으라고 알려 줘','오늘 오후 2시 30분'],['30분 뒤에 3시 회의 들어가라고 알려 줘','오늘 오후 2시 30분'],['30분 뒤에 매일 먹는 약 먹으라고 알려 줘','오늘 오후 2시 30분'],['10분 뒤에 저녁 먹으라고 알려 줘','오늘 오후 2시 10분'],
    ['매일 저녁약 8시에 먹으라고 알려 줘','매일 오후 8시'],['매일 저녁밥 먹고 7시에 약 먹으라고 알려 줘','매일 오후 7시'],['내일 저녁약 7시에 알려 줘','내일 오후 7시'],['매일 아침약 8시에 먹으라고 알려 줘','매일 오전 8시'],['매일 저녁식사 후 7시에 약 먹으라고 알려 줘','매일 오후 7시'],
    ['9시에 내일 아침 약 챙기라고 알려 줘','오늘 오후 9시'],['10시에 내일 아침 약 꺼내 두라고 알려 줘','오늘 오후 10시'],['매일 9시에 내일 아침 약 챙기라고 알려 줘',T],['저녁 9시에 내일 아침 약 챙기라고 알려 줘','오늘 오후 9시'],['5시에 새벽기도 가라고 알려 줘','내일 오전 5시'],
    ['오늘부터 매일 아침 8시에 약 먹으라고 알려 줘','매일 오전 8시'],['내일부터 매일 저녁 8시에 약 먹으라고 알려 줘','매일 오후 8시'],['앞으로 매일 아침 8시에 약 먹으라고 알려 줘','매일 오전 8시'],
    ['매일 저녁 8시에 안약 두 번 넣으라고 알려 줘','매일 오후 8시'],['매일 아침 7시에 혈압 두 번 재라고 알려 줘','매일 오전 7시'],['내일 10시에 다음 주 진료 예약 전화하라고 알려 줘','내일 오전 10시'],['매주 일요일 저녁 8시에 월요일 약 챙기라고 알려 줘','매주 일요일 오후 8시'],
    ['아침 8시에 약 먹으라고 매일 알려 줘','매일 오전 8시'],['아침 7시에 매일 깨워 줘','매일 오전 7시'],['매일매일 아침 8시에 약 먹으라고 알려 줘','매일 오전 8시'],['하루 한 번 아침 8시에 약 먹으라고 알려 줘','매일 오전 8시'],['아침 8시에 매일 약 먹으라고 알려 줘','매일 오전 8시'],['아침 8시에 월요일마다 약 먹으라고 알려 줘','매주 월요일 오전 8시'],
    ['8시에 매일 먹는 약 먹으라고 알려 줘',T],['매일 8시에 두 번 알려 줘',T],['내일부터 3일 동안 아침 8시에 약 먹으라고 알려 줘',T],['매주 월 수 금 아침 8시에 약 먹으라고 알려 줘',T],['격일로 아침 8시에 약 먹으라고 알려 줘',T],['매주 월요일 목요일 아침 8시에 약 먹으라고 알려 줘',T],['매일 아침 8시에 약 먹고 저녁 8시에 약 먹으라고 알려 줘',T],['매일 아침 저녁 8시에 약 먹으라고 알려 줘',T],['월요일부터 금요일까지 아침 8시에 약 먹으라고 알려 줘',T],['하루에 두 번 8시에 약 먹으라고 알려 줘',T],['다음 달 3일 아침 8시에 병원 가라고 알려 줘',T],['2주마다 월요일 8시에 약 먹으라고 알려 줘',T],['내일 아침마다 8시에 약 먹으라고 알려 줘',T],['당분간 아침 8시에 약 먹으라고 알려 줘',T],['매달 5일 아침 9시에 월세 보내라고 알려 줘',T],
    ['내일 9시에 은행에 전화로 물어보라고 알려 줘','내일 오전 9시'],['매일 저녁 8시에 카톡으로 혈당 보내라고 알려 줘','매일 오후 8시'],['10분 뒤에 전화로 택시 부르라고 알려 줘','오늘 오후 2시 10분'],['3시에 문자로 답장하라고 알려 줘','오늘 오후 3시'],['매일 8시에 강아지한테 약 먹이라고 알려 줘','매일 오전 8시'],['3시에 언니한테 약 받아 오라고 알려 줘','오늘 오후 3시'],['내일 9시에 의사한테 가라고 알려 줘','내일 오전 9시'],['내일 9시에 언니와 함께 병원 가라고 알려 줘','내일 오전 9시'],['8시에 엄마한테 전화하라고 알려 줘','오늘 오후 8시'],
    ['엄마한테 3시에 온다고 알려 줘',N],['문자로 10분 뒤에 도착한다고 알려 줘',N],['카톡으로 8시에 간다고 말해 줘',N],['단톡방에 8시에 모이라고 알려 줘',N],['엄마보고 8시에 약 먹으라고 말해 줘',N],['민수한테 카톡으로 8시에 전화하라고 보내 줘',N],['카톡으로 8시에 모이라고 말해 줘',N],
    ['3일 뒤 날씨 알려 줘',N],['삼일 뒤 날씨 알려 줘',N],['28일 날씨 알려 줘',N],['매일 아침 8시에 날씨 알려 줘','매일 오전 8시'],['평일 아침 7시에 깨워 줘','평일마다 오전 7시'],['주말마다 아침 9시에 깨워 줘','주말마다 오전 9시'],['매주 수요일 오후 3시에 복지관 가라고 알려 줘','매주 수요일 오후 3시'],['내일 생일 8시에 미역국 끓이라고 알려 줘','내일 오전 8시'],['한 시간 삼십 분 뒤에 약 먹으라고 알려 줘','오늘 오후 3시 30분'],['일주일 뒤 8시에 병원 가라고 알려 줘','1월 1일 오전 8시'],
    ['매일 아침 8시에 간 영양제 먹으라고 알려 줘','매일 오전 8시'],['매일 아침 8시에 3일치 약 챙기라고 알려 줘','매일 오전 8시'],['매일 밤 10시에 약 먹으라고 알려 줘','매일 오후 10시'],['8시에 하는 방송 알려 줘',N],['매일 아침 8시에 물 한 번 마시라고 알려 줘','매일 오전 8시'],['월요일 8시에 약 먹으라고 알려 줘','12월 28일 오전 8시'],['내일 오후 3시에 빼놓은 반지 끼라고 알려 줘','내일 오후 3시'],['오늘 저녁 8시에 쓰레기 버리라고 알려 줘','오늘 오후 8시'],['매일 아침 7시 30분에 약 먹으라고 알려 줘','매일 오전 7시 30분'],['모레 아침 10시에 치과 가라고 알려 줘','모레 오전 10시'],['다음 주 월요일 오전 10시에 치과 가라고 알려 줘','12월 28일 오전 10시'],['다음 주 금요일 오전 10시에 치과 가라고 알려 줘','1월 1일 오전 10시'],
    ['내일 10시에 병원 간다고 한 시간 전에 알려 줘', '내일 오전 9시'], ['오후 5시에 병원 가라고 한 시간 전에 알려 줘', '오늘 오후 4시'], ['오후 3시 병원 가라고 30분 전에 알려 줘', '오늘 오후 2시 30분'], ['내일 오후 2시 한 시간 전에 병원 가라고 알려 줘', '내일 오후 1시'], ['월요일 오전 10시에 병원 가라고 하루 전에 알려 줘', '모레 오전 10시'], ['내일 10시에 병원 가야 되니까 한 시간 전에 깨워 줘', '내일 오전 9시'], ['내일 10시에 병원 예약 있는데 한 시간 반 전에 알려 줘', '내일 오전 8시 30분'], ['매일 아침 8시 10분 전에 약 먹으라고 알려 줘', '매일 오전 7시 50분'], ['매주 수요일 오후 3시에 복지관 가라고 30분 전에 알려 줘', '매주 수요일 오후 2시 30분'], ['오후 3시에 병원 가라고 두 시간 전에 알려 줘', '!'],
    ['일주일간 저녁 8시에 항생제 먹으라고 알려 줘', '!'], ['일주일간 매일 아침 8시에 약 먹으라고 알려 줘', '!'], ['아침 8시에 일주일 간 약 먹으라고 알려 줘', '!'], ['며칠간 아침 8시에 약 먹으라고 알려 줘', '!'], ['일주일 내내 아침 8시에 약 먹으라고 알려 줘', '!'], ['31일까지 매일 아침 8시에 약 먹으라고 알려 줘', '!'],
    ['내일은 오후 3시에 병원 가라고 알려 줘', '내일 오후 3시'], ['내일오후 3시에 병원 가라고 알려 줘', '내일 오후 3시'], ['내일저녁 7시에 모임 가라고 알려 줘', '내일 오후 7시'], ['모레아침 9시에 병원가라고 알려줘', '모레 오전 9시'], ['모레는 아침 8시에 깨워 줘', '모레 오전 8시'], ['28일은 오전 10시에 병원 가라고 알려 줘', '12월 28일 오전 10시'], ['십이월 삼십일 오후 3시에 병원 가라고 알려 줘', '12월 30일 오후 3시'], ['이십팔일 오후 3시에 병원 가라고 알려 줘', '12월 28일 오후 3시'], ['내일 말고 모레 아침 9시에 병원 가라고 알려 줘', '모레 오전 9시'], ['매일아침 8시에 약 먹으라고 알려줘', '매일 오전 8시'], ['토요일은 오전 10시에 깨워 줘', '내일 오전 10시'], ['월요일날 오전 10시에 병원 가라고 알려 줘', '12월 28일 오전 10시'], ['내일 먹을 약 오늘 저녁 8시에 챙기라고 알려 줘', '!'],
    ['매일 아침 8시에 식사 30분 전에 약 먹으라고 알려 줘', '매일 오전 8시'], ['내일 9시에 31일까지 세금 내라고 알려 줘', '내일 오전 9시'], ['이 일 저녁 8시에 끝내라고 알려 줘', '오늘 오후 8시'], ['이번 일요일 아침 10시에 교회 가라고 알려 줘', '모레 오전 10시'], ['일요일 8시에 약 먹으라고 알려 줘', '모레 오전 8시'], ['금요일 오전 8시에 약 먹으라고 알려 줘', '1월 1일 오전 8시'],
    ['이번 주말 아침 9시에 깨워 줘', '!'], ['내일하고 모레 아침 9시에 물리치료 가라고 알려 줘', '!'], ['오늘하고 내일 저녁 8시에 약 먹으라고 알려 줘', '!'], ['하루 건너 아침 8시에 약 먹으라고 알려 줘', '!'], ['주 삼 회 아침 9시에 투석 가라고 알려 줘', '!'], ['설날 아침 9시에 전화하라고 알려 줘', '!'], ['저녁 7 8시에 약 먹으라고 알려 줘', '!'], ['저녁 8시 넘으면 약 먹으라고 알려 줘', '!'], ['1월 5일에 병원 가라고 알려 줘', '!'],
    ['매일마다 아침 8시에 약 먹으라고 알려 줘', '매일 오전 8시'], ['월요일 마다 오전 10시에 재활 가라고 알려 줘', '매주 월요일 오전 10시'], ['매일 아침 8시에 약 먹으라고 해 줘', '매일 오전 8시'], ['매일 아침 8시에 약 먹는 거 잊지 않게 알려 줘', '매일 오전 8시'], ['약 알람 매일 아침 8시로 맞춰 줘', '매일 오전 8시'], ['매일 오후 4시 운동 알려 줘', '매일 오후 4시'], ['매일 10시에 자라고 알려 줘', '매일 오후 10시'], ['모래 아침 9시에 병원 가라고 알려 줘', '모레 오전 9시'], ['다음주월요일아침 9시에 병원 가라고 알려 줘', '12월 28일 오전 9시'], ['내일 아침 6시에 깨워 줘유', '내일 오전 6시'], ['오늘 저녁 7시에 손주한테 영상통화하라고 알려 줘', '오늘 오후 7시'],
    ['내일 아침 6시에 나 좀 깨워 줘', '내일 오전 6시'], ['내일 모닝콜 6시에 해 줘', '내일 오전 6시'],
    ['30분만 자게 깨워 줘', '오늘 오후 2시 30분'], ['한 시간 반 타이머 맞춰 줘', '오늘 오후 3시 30분'], ['라면 타이머 4분 맞춰 줘', '오늘 오후 2시 4분'], ['30분 타이머 맞춰 줘', '오늘 오후 2시 30분'],
    ['내일 아침 8시 뉴스 알려 줘', '-'], ['일요일 오후 3시에 진료하는 약국 알려 줘', '-'], ['아침 8시에 먹는 약 이름 알려 줘', '-'], ['엄마한테 8시에 약 먹으라고 해 줘', '-'],
    ['맨날 저녁 8시에 약 먹으라고 알려 줘', '매일 오후 8시'], ['맨날 아침 6시에 깨워 줘', '매일 오전 6시'], ['항상 아침 8시에 약 먹으라고 알려 줘', '매일 오전 8시'], ['주중 아침 7시에 깨워 줘', '평일마다 오전 7시'], ['3일에 한번 아침 8시에 약 먹으라고 알려 줘', '!'], ['이틀에 한 번 아침 8시에 약 먹으라고 알려 줘', '!'], ['주 3회 아침 9시에 투석 가라고 알려 줘', '!'],
    ['내일 아침 8시 날씨 알려 줘', '-'], ['내일 아침 7시 부산 날씨 알려 줘', '-'], ['내일 오후 3시 일정 알려 줘', '-'], ['저녁 7시에 온 카톡 읽어 줘', '-'], ['8시에 날씨 알려 줘', '오늘 오후 8시'],
    ['매일 저녁 8시에 저녁약 먹으라고 알려 줘', '매일 오후 8시'], ['매일 아침 8시에 3일분 약 챙기라고 알려 줘', '매일 오전 8시'], ['내일 아침 8시에 늘 먹는 약 먹으라고 알려 줘', '내일 오전 8시'], ['오늘 밤 11시에 가스 잠그라고 알려 줘', '오늘 오후 11시'], ['4시 드라마 하기 10분 전에 알려 줘', '오늘 오후 3시 50분'],
  ]) { const p = alarms.parse(t, at); assert.equal(p == null ? N : p.do === 'tell' ? T : alarms.when(p, at), want, t); }
  assert.equal(alarms.parse('내일부터 매일 저녁 8시에 약 먹으라고 알려 줘', at).at, new Date(2026, 11, 26, 20, 0).getTime());
  assert.equal(alarms.parse('내일 10시에 병원 간다고 한 시간 전에 알려 줘', at).say, '오전 10시 병원 간다고 하셨어요.'); assert.equal(alarms.parse('월요일 오전 10시에 병원 가라고 하루 전에 알려 줘', at).say, '12월 28일 오전 10시 병원 가라고 하셨어요.');
  assert.match(alarms.parse('격일로 아침 8시에 약 먹으라고 알려 줘', at).say, /^격일로/); assert.match(alarms.parse('1월 5일 월요일 오후 2시에 병원 가라고 알려 줘', at).say, /1월 5일은 화요일/);
});
test('AI가 여쭙는 사이에 하신 약 알림 부탁이 말없이 사라지지 않는다', async () => {
  const at = new Date(2026, 11, 25, 14, 0).getTime(), go = async (q, said, own) => {
    const list = [], got = [], p = fake({ kind: 'android', alarms: { list: async () => ({ list }), add: async (a) => { list.push({ ...a, id: list.length + 1 }); return { exact: true }; } } }), m = await boot(p, { now: () => at }); m.autoListen = false; let n = 0;
    const call = (name, a) => ({ tool_calls: [{ id: `c${n}`, function: { name, arguments: JSON.stringify(a) } }] });
    m.ai = { chat: async (msgs) => { got.push(String(msgs.at(-1).content)); n++; return n === 1 ? call('ask_user', { question: q }) : n === 2 && own ? call('alarm_set', own) : call('finish', { summary: '기차는 세 대 있어요.', private: false }); } };
    const h = m.hear('부산 가는 기차 찾아 줘'); await until(() => m.pending); const a = m.hear(said); await wait(60); const again = p.all(); if (m.pending && !m.pending.want) await m.hear('서울역'); if (own) { await until(() => m.pending); await m.hear('네'); } await a; await h;
    if (!own) { await until(() => m.pending?.want); await m.hear('네'); await until(() => list.length); } await wait(80); return { list, got, again, all: p.all(), left: m.pending };
  };
  const x = await go('어디서 출발하세요?', '매일 아침 8시에 혈압약 먹으라고 알려 줘'); assert.equal(x.list.length, 1); assert.equal(x.list[0].every, 'day'); assert.doesNotMatch(x.got.join(' '), /혈압약/); assert.match(x.got.join(' '), /서울역/); assert.match(x.again, /아직 맞추지 않았어요.*어디서 출발하세요/);
  const y = await go('언제 알려 드릴까요?', '내일 아침 8시에 약 먹으라고 알려 줘'); assert.match(y.got.join(' '), /사용자의 대답: 내일 아침 8시/); assert.equal(y.list.length, 1);
  const z = await go('언제 알려 드릴까요?', '내일 아침 8시에 약 먹으라고 알려 줘', { time: '2026-12-26 08:00', every: 'once', what: '약' }); assert.equal(z.list.length, 1); assert.equal(z.left, null);
  const k = await go('아침 8시가 좋으세요, 저녁 8시가 좋으세요?', '아침 8시에 약 먹으라고 알려 줘', { time: '2026-12-26 08:00', every: 'once', what: '약' }); assert.match(k.got.join(' '), /사용자의 대답: 아침 8시/); assert.equal(k.list.length, 1); assert.equal(k.left, null);
  const g = await go('어디서 출발하세요?', '내일 아침 8시에 약 먹으라고 알려 줘', { time: '2026-12-26 08:00', every: 'once', what: '약' }); assert.equal(g.list.length, 1); assert.equal(g.left, null);
  // 때만 같고 다른 일이면 약 부탁은 남는다
  const r = await (async () => { const list = [], p = fake({ kind: 'android', alarms: { list: async () => ({ list }), add: async (a) => { list.push({ ...a, id: list.length + 1 }); return { exact: true }; } } }), m = await boot(p, { now: () => at }); m.autoListen = false; let n = 0;
    m.ai = { chat: async () => { n++; const [name, a] = n === 1 ? ['ask_user', { question: '어디서 출발하세요?' }] : n === 2 ? ['alarm_set', { time: '2026-12-26 08:00', every: 'once', what: '기차 타러 가기' }] : ['finish', { summary: '끝났어요.', private: false }]; return { tool_calls: [{ id: `c${n}`, function: { name, arguments: JSON.stringify(a) } }] }; } };
    const h = m.hear('부산 가는 기차 찾아 줘'); await until(() => m.pending); const a = m.hear('내일 아침 8시에 혈압약 먹으라고 알려 줘'); await wait(60); m.hear('서울역'); for (const x of ['네', '네']) { await until(() => m.pending?.want); await m.hear(x); await wait(60); } await a; await h; await wait(60); return list; })();
  assert.deepEqual(r.map((x) => /혈압약/.test(x.say)), [false, true]);
  const again = await go('무엇을 도와드릴까요?', '내일 아침 8시에 약 먹으라고 알려 줘'); assert.equal(again.list.length, 1);
});
test('답장이 안 되어 카카오톡을 열려는 사이의 그만에도 보내지 않고, 누른 뒤의 오류는 꼭 말씀드린다', async () => {
  const run = async (how) => { const did = []; let q = null, sel = null; const view = () => ({ title: '카카오톡', items: [q === null ? { id: 1, role: '버튼', label: '검색', tap: true } : { id: 1, role: '입력칸', label: '이름 검색', tap: true, value: q }, { id: 2, role: '글', label: '친구' }, { id: 3, role: '버튼', label: '엄마', tap: true, ...(sel ? { checked: true } : {}) }, { id: 4, role: '버튼', label: '확인', tap: true, ...(sel ? {} : { disabled: true }) }] });
    const phone = { ready: async () => true, share: async () => { did.push('공유'); return view(); }, look: async () => view(), type: async (id, t) => { q = t; return view(); }, tap: async (id) => { did.push(id); if (id === 1) q = ''; if (id === 3) sel = '엄마'; if (id === 4) { await wait(120); throw new Error('화면을 읽지 못했습니다'); } return view(); }, finish: async () => {} };
    const talk = { id: 'k|엄마', app: '카카오톡', kind: 'kakao', who: '엄마', group: false, fresh: true, canReply: true, items: [{ from: '엄마', text: '어디니', time: Date.now() }] };
    const p = fake({ kind: 'android', phone, messages: { ready: async () => true, list: async () => [talk], reply: async () => { await wait(150); throw new Error('만료'); } } }), m = await boot(p); m.autoListen = false;
    const h = m.hear('엄마한테 지금 간다고 카톡 보내 줘'); await until(() => m.pending); const a = m.hear('네'); if (how === '답장 중') { await wait(50); await m.hear('그만'); } if (how === '누르는 중') { await until(() => did.includes(4)); await m.hear('그만'); } await a; await h; await wait(200); return { did, all: p.all() }; };
  const x = await run('답장 중'); assert.deepEqual(x.did, []); assert.match(x.all, /멈췄어요\.$/);
  for (const how of ['누르는 중', '그대로']) assert.match((await run(how)).all, /보내졌는지 확실하지 않으니/, how);
});
test('가린 번호는 그 번호만 되돌리고, 금액과 시간은 가리지 않는다', async () => {
  for (const [t, v] of [['482913 02:59', '482913'], ['482913 3분 안에 입력', '482913'], ['1588-1234', '1588-1234']]) { const b = new Vault(), o = b.redactAll(['인증번호', t])[1], k = o.match(/\[가림:[^\]]+\]/)[0]; assert.equal(b.restore(k), v, t); }
  const b = new Vault(), once = b.redactAll(['현관 비밀번호는 1234야'])[0]; assert.equal(b.redact(once), once); assert.equal(b.restore(b.redact(once)), '현관 비밀번호는 1234야');
  for (const l of [['계좌 비밀번호', '보낼 금액', '50000'], ['계좌 비밀번호', '시간', '10:30'], ['인증번호', '우편번호', '06236'], ['생년월일', '금액', '50000']]) assert.equal(new Vault().redactAll(l)[2], l[2], l.join());
  for (const l of [['인증번호', '번호 입력', '482913'], ['계좌번호', '- 없이 입력', '110123456789'], ['인증번호', '남은 시간', '482913'], ['계좌번호', '보낼 금액', '110123456789'], ['계좌번호', '이체 날짜', '110123456789'], ['인증번호', '남은 시간', '482 913'], ['인증번호', '남은 시간', '482913 02:59'], ['비밀번호', '결제 금액', '1234'], ['인증번호', '결제 금액', '482913']]) assert.notEqual(new Vault().redactAll(l)[2], l[2], l.join());
});
test('날짜와 요일로 물으신 날씨는 바로 그날 것이거나, 모른다고 한다', async () => {
  const p = fake({ http: async () => ({ status: 200, text: SKY }) }), w = async (t, sky = SKY) => (await skills.weather({ ...p, http: async () => ({ status: 200, text: sky }) }, '서울', t)).summary;
  for (const [t, re] of [['28일 날씨 알려 줘', /12월 28일/], ['1월 1일 날씨 알려 줘', /1월 1일/], ['삼일 뒤 날씨 알려 줘', /12월 28일/], ['엿새 뒤 날씨', /12월 31일/], ['오늘 오후 날씨 알려 줘', /지금 서울/], ['이번 주 일요일 날씨', /모레/], ['다음 주말 날씨', /1월 2일/], ['다음 달 3일 날씨 알려 줘', /1월 3일/], ['앞으로 3일 날씨 알려 줘', /하루씩/], ['3일간 날씨', /하루씩/]]) assert.match(await w(t), re, t);
  for (const t of ['2주 뒤 날씨 알려 줘', '보름 뒤 날씨', '한 달 뒤 날씨', '어제 날씨 알려 줘', '다다음 주 월요일 날씨', '이번 주 월요일 날씨']) assert.match(await w(t), /열흘 뒤까지/, t);
  assert.match(await w('다음 달 3일 날씨 알려 줘', SKY.replace('2026-12-25', '2026-12-01')), /열흘 뒤까지/);
  assert.match(await w('이번 주말 날씨 알려 줘', SKY.replace('2026-12-25', '2026-12-27')), /지금 서울/);
  Object.assign(p, { http: async (r) => ({ status: 200, text: JSON.stringify({ results: [{ country_code: 'KR', name: '양평', latitude: 37.5, longitude: 127.5 }] }) }) }); assert.equal(await skills.namedCity(p, '토요일 양평 날씨 알려 줘'), '양평'); assert.equal(await skills.namedCity(p, '28일 날씨 알려 줘'), null);
});
test('유료가 얼마인지 물으시면 값을 알려 드리고 다시 여쭙는다. 보낼 말로 하신 때는 알림으로 되여쭙지 않는다', async () => {
  const p = fake(), m = await boot(p); m.autoListen = false; const h = m.hear('AI 연결해 줘'); await until(() => m.pending); for (let i = 0; i < 4 && !('free_way' in (m.pending?.want ?? {})); i++) { await m.hear('처음이에요'); await wait(40); } assert.ok('free_way' in m.pending.want);
  p.clear(); await m.hear('유료는 얼마예요?'); assert.match(p.all(), /몇십 원/); assert.ok('free_way' in m.pending.want); await m.stop(); await h;
  // 정말 보냈으면 보낼 말이었으니 여쭙지 않고, 보내지 않았으면 부탁이 사라지지 않게 끝나고 여쭌다
  for (const sends of [true, false]) {
    const at = new Date(2026, 11, 25, 14, 0).getTime(), sent = [], talk = { id: 't1', who: '엄마', canReply: true, app: '카카오톡', kind: 'kakao', items: [{ who: '엄마', text: '언제 오니', at: at - 60000 }], text: '언제 오니', at: at - 60000 };
    const q = fake({ kind: 'android', messages: { ready: async () => true, list: async () => [talk], reply: async (id, x) => { sent.push(x); return true; } }, alarms: { list: async () => ({ list: [] }), add: async () => ({}) } }), n = await boot(q, { now: () => at }); n.autoListen = false; const got = []; let k = 0;
    const steps = [['ask_user', { question: '엄마에게 뭐라고 보낼까요?' }], ...(sends ? [['message_send', { who: '엄마', text: '6시에 도착해요' }]] : []), ['finish', { summary: '다 됐어요.', private: false }]];
    n.ai = { chat: async (msgs) => { got.push(String(msgs.at(-1).content)); const [name, x] = steps[k++]; return { tool_calls: [{ id: `c${k}`, function: { name, arguments: JSON.stringify(x) } }] }; } };
    const g = n.hear('부산 가는 기차 찾아 줘'); await until(() => n.pending); n.hear('6시에 도착한다고 말해 줘'); if (sends) { await until(() => n.pending?.want); await n.hear('네'); }
    await g; await wait(150); assert.match(got.join(' '), /사용자의 대답: 6시에 도착한다고/); assert.equal(sent.length, sends ? 1 : 0, q.all()); assert.equal(/도착한다고 알려 드릴까요/.test(q.all()), !sends, q.all()); await n.stop();
  }
});
test('약과 기상 알림이 한 번만 울리는 것이면 여쭐 때 그렇다고 말한다', async () => {
  const at = new Date(2026, 11, 25, 14, 0).getTime(), p = fake({ kind: 'android', alarms: { list: async () => ({ list: [] }), add: async () => ({ exact: true }) } }), m = await boot(p, { now: () => at }); m.autoListen = false;
  for (const [t, one] of [['저녁 8시에 약 먹으라고 알려 줘', true], ['내일 아침 7시에 깨워 줘', true], ['매일 저녁 8시에 약 먹으라고 알려 줘', false], ['10분 뒤에 약 먹으라고 알려 줘', false], ['내일 10시에 병원 가라고 알려 줘', false]]) { p.clear(); const h = m.hear(t); await until(() => m.pending); assert.equal(/한 번만 울리는/.test(p.all()), one, t); await m.hear('아니요'); await h; }
});
test('기차 시간이나 문 여는 가게를 물으시는 말은 알림으로 듣지 않는다. 컴퓨터와 웹에서도 그렇다', async () => {
  const at = new Date(2026, 11, 25, 14, 0).getTime();
  for (const t of ['내일 아침 서울에서 부산 가는 KTX 시간 알려 줘','내일 부산 가는 기차 찾아 줘','내일 아침 부산 가는 기차 시간 알려 줘','오늘 저녁 영화 시간 알려 줘','내일 오전 진료하는 병원 알려 줘','오늘 밤 하는 드라마 알려 줘','매일 먹는 약 이름 알려 줘','내일 일정 알려 줘','오늘 저녁 7시 이후 부산행 버스 알려 줘','내일 오전 9시쯤 출발하는 기차 알려 줘','내일 아침 9시 부산 가는 기차 알려 줘','오늘 오후 3시 이후에 문 여는 약국 알려 줘','주말에 문 여는 약국 알려 줘','일요일에 여는 병원 알려 줘','다음 주 월요일 비행기 시간 알려 줘','약 먹는 시간 알려 줘','지금 몇 시인지 알려 줘','오늘 며칠인지 알려 줘','내일 물때 알려 줘','크리스마스 영화 뭐 하는지 알려 줘','오늘 저녁 뭐 먹을지 알려 줘','월요일마다 하는 프로그램 알려 줘','내일 아침 첫차 시간 알려 줘','막차 시간 알려 줘','내일 해 뜨는 시간 알려 줘','10분 뒤 오는 버스 알려 줘','30분 안에 갈 수 있는 식당 알려 줘','내일 아침 약속 시간 알려 줘','내일까지 내야 하는 고지서 알려 줘','엄마 생일 언제인지 알려 줘','5월 5일 쉬는 가게 알려 줘','내일 문 여는 은행 시간 알려 줘','오늘 저녁 축구 몇 시에 하는지 알려 줘','오후 5시 KTX 표 있는지 알려 줘','내일 오후 부산에서 서울 가는 KTX 알려 줘','전화번호 알려 줘','서울역 가는 길 알려 줘','하루에 물 얼마나 마셔야 하는지 알려 줘','한 시간 걸리는지 알려 줘']) { assert.equal(alarms.parse(t, at), null, t); assert.equal(alarms.wants(t), null, t); assert.equal(alarms.about(t), false, t); }
  for (const t of ['모닝콜 부탁해', '한 시간쯤 있다가 알려 줘', '이따가 알려 줘', '몇 분 뒤에 알려 줘', '두어 시간 뒤에 약 먹으라고 알려 줘', '알람 좀']) assert.ok(alarms.about(t) || alarms.parse(t, at), t);
  const p = fake(), m = await boot(p); m.autoListen = false; const got = []; m.ai = { chat: async (msgs) => { got.push(1); return { tool_calls: [{ id: 'c1', function: { name: 'finish', arguments: '{"summary":"아침 6시에 있어요.","private":false}' } }] }; } };
  await m.hear('내일 아침 서울에서 부산 가는 KTX 시간 알려 줘'); assert.equal(got.length, 1, p.all()); assert.doesNotMatch(p.all(), /때맞춰/);
});

test('배운 말은 그대로 알아듣고, 낱말만 같은 다른 부탁은 가로채지 않는다', async () => {
  const { fits } = await import('../core/fits.js'), { DATA, expand } = await import('../tools/helper-data.mjs'), { understand } = await import('../core/helper.js');
  for (const k in DATA) if (k !== 'task') for (const s of DATA[k].flatMap(expand)) assert.ok(fits(k, s), `${k}: ${s}`);
  const other = { time: ['진료 시간 알려 줘', '막차 시간이 몇 시야', '지금 파리 몇 시야'], alone: ['혼자 기차 탈 수 있어', '혼자 가도 돼', '혼자 가기 무서워'], company: ['지하철이 안 와', '버스 있어'], stop: ['기차표 취소해 줘', '예매한 거 취소해 줘'], cost: ['택시비 얼마야', '표값 얼마야'], who: ['이 약 이름이 뭐야', '이거 뭐야'], safe: ['여기 안전해', '기차표 안전해'], next: ['다음 기차', '다음 약속'], help: ['약을 두 번 먹었는데 어떻게 해', '키오스크 어떻게 써'], stuck: ['여기가 어딘지 모르겠어'], press: ['장콜 불러 줘'], battery: ['보청기 배터리 얼마나 남았어'], progress: ['밥 다 됐어'], vibration: ['진동 꺼 줘'], louder: ['벨소리 키워 줘', '한쪽 귀가 안 들려'], privacy_hours: ['예약 시간 바꿔 줘'], read_screen: ['지금 어디야', '화면이 안 켜져'], news: ['기차에서 뉴스 읽어 줘'] };
  for (const [k, l] of Object.entries(other)) for (const s of l) assert.ok(!fits(k, s), `${k}: ${s}`);
  // 혼자라는 말에 가려 둔 것이 열리지 않는다
  const p = fake(), m = await boot(p); m.autoListen = false; const h = m.hear('혼자 기차 탈 수 있어'); await until(() => m.pending || !m.busy); assert.doesNotMatch(p.all(), /개인정보도 읽어/); assert.ok(!m.gate.trust); await m.stop(); await h;
  for (const [t, re] of [['내일 무슨 요일이야', /내일은 .*토요일/], ['여보세요', /안녕하세요/]]) { const q = fake(), n = await boot(q, { now: () => new Date(2026, 11, 25, 14).getTime() }); n.autoListen = false; await n.hear(t); assert.match(q.all(), re, t); }
  assert.equal(understand('다음').intent, 'next');
});
test('비밀번호를 알려 달라는 연락에는 AI 없이도 말리고, 급한 말은 바로 알아듣는다', async () => {
  const { trap, undo, parse } = await import('../core/messages.js');
  for (const t of ['인증번호 알려 달라는데 알려 줘도 돼', '은행이라면서 비밀번호 물어보는데 알려 줘도 돼', '인증번호 불러 주면 안 되지']) assert.match(trap(t) ?? '', /알려 주지 마세요/, t);
  for (const t of ['이 문자 사기야', '택배 문자 왔는데 눌러도 되나']) assert.match(trap(t) ?? '', /누르지 마세요/, t);
  for (const t of ['인증번호 읽어 줘', '문자 읽어 줘', '딸한테 비밀번호 알려 달라고 보내 줘', '엄마한테 문자 보내 줘']) assert.equal(trap(t), null, t);
  assert.match(undo('방금 보낸 카톡 취소해 줘'), /되돌리지 못해요/); assert.equal(undo('기차표 취소해 줘'), null);
  for (const t of ['119 불러', '빨리 구급차 불러', '사람이 쓰러졌어', '불났어']) { const p = fake(), m = await boot(p); m.autoListen = false; await m.hear(t); assert.match(p.all(), /1 1 9/, t); }
  for (const [t, w] of [['딸한테 전화하라고 보내 줘', '전화하라고'], ['딸한테 약 먹으라고 보내 줘', '약 먹으라고'], ['도착했다고 딸한테 카톡 보내 줘', '도착했다'], ['딸한테 카톡 읽었다고 보내 줘', '카톡 읽었다'], ['딸한테 약속 취소라고 보내 줘', '약속 취소'], ['딸한테 지금 회의라고 보내 줘', '지금 회의']]) { const r = parse(t); assert.equal(r?.who, '딸', t); assert.equal(r.text, w, t); }
  for (const t of ['카톡 읽지 마', '카톡 탈퇴하는 법 알려 줘', '문자 요금 얼마인지 알려 줘']) assert.equal(parse(t), null, t);
});
test('기억과 알림: 말끝을 자르지 않고, 두 가지 부탁을 하나도 빠뜨리지 않는다', async () => {
  const at = new Date(2026, 11, 25, 14).getTime();
  assert.equal(memory.wants('약 먹는 거 잊지 마').text, '약 먹는 것'); assert.equal(memory.wants('내 생일 기억해'), null); assert.equal(memory.wants('열쇠 기억한 거 지워 줘').do, 'drop'); assert.equal(memory.wants('이 카톡 기억해 줘').do, 'what');
  assert.ok(memory.secret('현관 번호는 일이삼사 별표')); assert.ok(memory.secret('순자 전화번호는 공일공 일이삼사')); assert.ok(!memory.secret('기차는 창가 자리'));
  assert.equal(memory.dated('내일 병원 간다', at), '12월 26일 병원 간다');
  assert.deepEqual(alarms.split('내일 여덟 시에 약 먹으라고 알려 주고 아홉 시에 병원 가라고 알려 줘', at), ['내일 여덟 시에 약 먹으라고 알려 줘', '내일 아홉 시에 병원 가라고 알려 줘']);
  const list = [], p = fake({ kind: 'android', alarms: { list: async () => ({ list }), add: async (a) => { list.push(a); return { exact: true }; } }, http: async () => ({ status: 200, text: '<rss><item><title>소식 하나</title></item></rss>' }) }), m = await boot(p, { now: () => at }); m.autoListen = false;
  const h = m.hear('내일 여덟 시에 깨워 주고 뉴스 틀어 줘'); await until(() => m.pending); await m.hear('네'); await h; await until(() => /소식 하나/.test(p.all())); assert.equal(list.length, 1);
  for (const t of ['말일 열 시에 관리비 내라고 알려 줘', '음력 삼월 오일 열 시에 제사라고 알려 줘']) assert.equal(alarms.parse(t, at)?.do, 'tell', t);
  assert.equal(alarms.parse('딸한테 아홉 시에 연락하라고 해 줘', at), null);
});
test('보내는 말: 다른 분께 가거나, 거절하셨는데 나가거나, 말이 잘리지 않는다', async () => {
  const { parse, match, trap, suspect } = await import('../core/messages.js');
  for (const t of ['다음에 보자고', '병원에 있다고', '회사에 있다고', '추석에 간다고', '안방에 있다고']) { const r = parse(`${t} 답장해 줘`); assert.equal(r?.do, 'reply', t); assert.equal(r.text, t.slice(0, -1), t); }
  assert.equal(parse('서울병원에 예약 취소한다고 답장해 줘').who, '서울병원');
  const L = [{ who: '박과장', group: false }, { who: '김서연', group: false }, { who: '우리 가족', group: true }, { who: '가족센터', group: false }];
  for (const w of ['단톡방', '김서방']) assert.deepEqual(match(L, w), [], w); assert.deepEqual(match(L, '가족방').map((x) => x.who), ['우리 가족']);
  for (const t of ['엄마한테 말고 아빠한테 간다고 보내 줘', '엄마한테 늦는다고 보내고 아빠한테 전화하라고 보내 줘', '엄마한테 간다고 보내지 말고 못 간다고 보내 줘', '이따가 엄마한테 간다고 보내 줘', '노래방에 있다고 보내 줘', '주방에 있다고 해 줘']) assert.notEqual(parse(t)?.do, 'send', t);
  for (const t of ['지금 엄마한테 간다고 보내 줘', '아니 엄마한테 간다고 보내 줘', '빨리 엄마한테 간다고 보내 줘', '간다고 카톡으로 엄마한테 보내 줘']) { const r = parse(t); assert.equal(r?.who, '엄마', t); assert.equal(r.text, '간다', t); }
  for (const [t, w, a] of [['엄마한테 문자 보내지 말라고 카톡 보내 줘', '문자 보내지 말라고', 'kakao'], ['엄마한테 카톡 지워 달라고 보내 줘', '카톡 지워 달라고', 'kakao'], ['영수한테 카톡 좀 보라고 문자 보내 줘', '카톡 좀 보라고', 'sms']]) { const r = parse(t); assert.equal(r?.text, w, t); assert.equal(r.app, a, t); }
  for (const t of ['인증번호 온 거 읽어 달라고', '딸한테 와이파이 비밀번호 알려 달라고 해', '비밀번호 바꿔도 돼', '문자 사기 조심하라고 엄마한테 말해 줘']) assert.equal(trap(t), null, t); assert.ok(trap('은행에서 인증번호 알려 달래'));
  for (const t of ['엄마 나 액정 깨졌어 카톡 안 돼 이 번호로 답장해 줘', '구글 기프트카드 사서 번호 찍어 보내줘', '카카오톡 인증번호 좀 알려줘 내가 잘못 보냈어']) assert.match(suspect(t) ?? '', /조심하세요/, t); assert.equal(suspect('내일 두 시 치과 예약이에요'), null);
  const talk = (who) => ({ id: who, app: '카카오톡', kind: 'kakao', who, group: false, fresh: true, canReply: true, items: [{ from: who, text: '안녕', time: Date.now() - 60000 }] });
  const mk = async (names) => { const sent = [], p = fake({ kind: 'android', messages: { ready: async () => true, list: async () => names.map(talk), reply: async (id, x) => { sent.push([id, x]); return true; }, openSettings: async () => {} } }), m = await boot(p); m.autoListen = false; return { sent, p, m }; };
  for (const no of ['네 알겠어요 안 할게요', '네 좋진 않아', '네 알겠어요 그냥 둘게요', '보내지 말아 줘', '네?']) { const { sent, m } = await mk(['엄마']); const h = m.hear('엄마한테 간다고 보내 줘'); await until(() => m.pending); await m.hear(no); await wait(20); assert.equal(sent.length, 0, no); await m.stop(); await h; assert.equal(sent.length, 0, no); }
  { const { sent, m } = await mk(['큰 영희', '작은 영희']); const h = m.hear('영희한테 간다고 보내 줘'); await until(() => m.pending); await m.hear('큰 영희요'); await until(() => /보낼까요/.test(m.pending?.question ?? '')); await m.hear('네'); await h; assert.equal(sent[0]?.[0], '큰 영희'); }
});
test('AI 없이도 늘 쓰는 말은 여러 말투로 알아듣고, 옆에 사람이 생기면 다시 가린다', async () => {
  const { fits } = await import('../core/fits.js');
  for (const [k, l] of Object.entries({ news: ['뉴스 듣고 싶은데', '뉴스 켜 줘', '뉴스 좀 들려 주이소'], battery: ['배터리 상태 알려 줘', '빳데리 얼마나 남았어', '배터리 없어'], time: ['벌써 몇 시야', '지금 몇 시인지 궁금해'], date: ['오늘 뭔 요일이야'], help: ['니가 할 수 있는 게 뭐야', '처음인데 어떻게 해'], stuck: ['무슨 소린지 모르겠어'], next: ['다음 꺼', '다음 꺼 읽어 줘'], company: ['언니랑 같이 있어', '나 혼자 아니야', '사장님이랑 같이 있어', '옆에 사람 왔어', '우리 딸 옆에 있어'], thanks: ['고맙데이', '수고 많았어'] })) for (const s of l) assert.ok(fits(k, s), `${k}: ${s}`);
  for (const s of ['버스 왔어', '택배 왔어']) assert.ok(!fits('company', s), s);
  const talk = { id: 'k', app: '카카오톡', kind: 'kakao', who: '엄마', group: false, fresh: true, canReply: true, items: [{ from: '엄마', text: '저녁 먹고 오니', time: Date.now() - 60000 }] };
  for (const w of ['언니랑 같이 있어', '나 혼자 아니야', '옆에 사람 왔어', '간병인 옆에 있어']) { const p = fake({ kind: 'android', messages: { ready: async () => true, list: async () => [talk], reply: async () => true, openSettings: async () => {} } }), m = await boot(p); m.autoListen = false; await m.hear('나 혼자 있어'); await m.hear(w); p.clear(); const h = m.hear('카톡 읽어 줘'); await until(() => m.pending || !m.busy); assert.doesNotMatch(p.all(), /저녁 먹고/, w); await m.stop(); await h; }
});
test('알림은 틀린 때로 잡지 않고, 하루만 쉬려다 지우지 않으며, 119는 일하는 도중에도 받는다', async () => {
  const at = new Date(2026, 11, 25, 14).getTime(), night = new Date(2026, 11, 25, 22, 30).getTime(), W = (t, n = at) => alarms.when(alarms.parse(t, n), n);
  for (const t of ['내일 오전 10시에 은행 가라고 알려 주고 3시에 손주 데리러 가라고 알려 줘', '매일 아침 8시에 약 먹으라고 알려 주고 1시에 점심약 먹으라고 알려 줘', '저녁 7시에 밥 먹으라고 알려 주고 30분 뒤에 약 먹으라고 알려 줘']) { assert.equal(alarms.split(t, at), null, t); assert.equal(alarms.parse(t, at).do, 'tell', t); }
  assert.deepEqual(alarms.split('모레 아침 9시에 병원 가라고 알려 주고 오후 2시에 약 먹으라고 알려 줘', at).map((x) => W(x)), ['모레 오전 9시', '모레 오후 2시']);
  assert.deepEqual(alarms.split('날씨 알려 주고 7시에 깨워 줘', at), ['7시에 깨워 줘', '날씨 알려 줘']);
  assert.equal(W('8시에 약 먹으라고 알려 줘', night), '내일 오전 8시'); assert.equal(W('8시에 약 먹으라고 알려 줘'), '오늘 오후 8시'); assert.equal(W('매일 8시에 약 먹는 거 잊지 않게 해 줘'), '매일 오전 8시');
  for (const t of ['오늘만 약 알림 꺼 줘', '내일은 약 알림 꺼 줘', '오늘만 약 알림 9시로 바꿔 줘']) assert.equal(alarms.wants(t).do, 'tell', t); assert.equal(alarms.wants('약 알림 꺼 줘').do, 'drop'); assert.equal(alarms.wants('혈압약 알림 몇 시야').do, 'list');
  const mk = async (o = {}) => { const list = [], opened = [], p = fake({ kind: 'android', eyes: { open: async () => ({}), frame: async () => ({ light: 100, lines: [] }), light: async () => {}, close: async () => {} }, openApp: async (n) => { opened.push(n); return n; }, outside: { dial: async (n) => { opened.push(`걸기 ${n}`); return true; }, sos: async (n) => { opened.push(n); return true; } }, alarms: { list: async () => ({ list }), add: async (a) => { list.push(a); return { exact: true }; } }, ...o }), m = await boot(p, { now: () => at }); m.autoListen = false; return { list, opened, p, m }; };
  { const { p, m } = await mk(); await m.hear('내일 아침에 깨워 줘'); assert.match(p.all(), /몇 시에 알려/); const h = m.hear('일곱시'); await until(() => m.pending); assert.match(m.pending.question, /내일 오전 7시/); await m.stop(); await h; }
  { const { opened, p, m } = await mk(); m.ai = { chat: () => new Promise(() => {}) }; const h = m.hear('기차표 예매해 줘'); await until(() => m.agent); await m.hear('119 불러 줘'); assert.match(p.all(), /1 1 9를 눌러 두었으니, 통화 버튼만/); assert.deepEqual(opened, ['119'], '번호를 채운 전화 화면이 바로 열린다'); assert.doesNotMatch(p.all(), /멈췄어요/); assert.ok(!m.agent); await h; }
  for (const [t, y] of [['어머니가 쓰러지셨어요', 1], ['엄마가 숨을 안 쉬어', 1], ['불이야', 1], ['119 번호 눌러 줘', 1], ['버튼 일일이 눌러 줘', 0], ['전화번호 일일이 불러 줘', 0], ['119번 버스 언제 와', 0], ['불 꺼 줘', 0]]) { const { opened, m } = await mk(); const h = m.hear(t); await until(() => m.pending || !m.busy); await m.stop(); await h; assert.deepEqual(opened, y ? ['119'] : [], t); }
  assert.equal(memory.dated('내일모레 병원 간다', at), '12월 27일 병원 간다'); assert.match(memory.dated('방금 약 먹었다', at), /12월 25일 오후 2시쯤 약 먹었다/); assert.ok(memory.secret('도어락 1234 별')); assert.ok(!memory.secret('내 키는 158'));
  const eyes = await import('../core/eyes.js'); assert.equal(eyes.wantsDate('이거 먹어도 되는 약이야'), false); assert.equal(eyes.wantsDate('유통기한 알려 줘'), true);
});
test('이어지는 대화: 보내는 중에도 물릴 수 있고, 들려드리지 않은 물음의 대답을 지어내지 않으며, 곁에 누가 오면 바로 가린다', async () => {
  const at = new Date(2026, 11, 25, 14).getTime(), talk = { id: 'k|엄마', app: '카카오톡', kind: 'kakao', who: '엄마', group: false, fresh: true, canReply: true, items: [{ from: '엄마', text: '병원 검사 결과 나왔어', time: at - 60000 }] };
  const RSS = `<rss><channel>${['하나', '둘', '셋'].map((x) => `<item><title>소식 ${x}</title></item>`).join('')}</channel></rss>`;
  const mk = async ({ slowList = 0, o = {}, reply } = {}) => { const sent = [], opened = [], eyes = { open: async () => ({}), frame: async () => ({ light: 100, lines: [] }), light: async () => {}, close: async () => {} };
    const p = fake({ kind: 'android', eyes, openApp: async (n) => { opened.push(n); return n; }, http: async (r) => ({ status: 200, text: /rss|news/i.test(r?.url ?? r) ? RSS : SKY }), messages: { ready: async () => true, list: async () => { if (slowList) await wait(slowList); return [talk]; }, reply: reply ?? (async (id, x) => { sent.push(x); return true; }), openSettings: async () => {} }, alarms: { list: async () => ({ list: [] }), add: async () => ({ exact: true }) }, ...o });
    const m = await boot(p, { now: () => at }); m.autoListen = false; return { p, m, sent, opened }; };
  // 1. 보내기를 누르기 전에 물리신 말
  for (const w of ['보내지 마', '잠깐만', '됐어', '취소할래', '아니야', '엄마 말고 아빠', '기다려']) {
    const taps = [], phone = { ready: async () => true, look: async () => ({ title: '', items: [] }), share: async () => { await wait(150); return { title: '카카오톡', items: [] }; }, open: async () => ({ title: '카카오톡', items: [] }), tap: async (i) => { taps.push(i); return { title: '', items: [] }; }, type: async () => { taps.push('쓰기'); return { title: '', items: [] }; }, back: async () => ({ title: '', items: [] }), scroll: async () => ({ title: '', items: [] }), finish: async () => {}, apps: async () => ['카카오톡'] };
    const { p, m } = await mk({ o: { phone } }); const h = m.hear('아빠한테 지금 간다고 카톡 보내 줘'); await until(() => m.pending); const g = m.hear('네'); await wait(60); assert.ok(m.busy, w); await m.hear(w); await Promise.all([h, g]); assert.match(p.all(), /멈췄어요/, w); assert.deepEqual(taps, [], w);
  }
  // 2. 아직 들려드리지 않은 물음에 "네"
  { const { p, m, sent } = await mk({ slowList: 150 }); const h = m.hear('엄마한테 지금 간다고 카톡 보내 줘'); await wait(30); await m.hear('네'); assert.deepEqual(sent, []); assert.ok(m.pending); assert.match(p.spoken.at(-1), /지금 간다, 이렇게 보낼까요/); await m.hear('네'); await h; assert.deepEqual(sent, ['지금 간다']); }
  // 3, 7. AI가 일하는 중에, 그리고 평소에 곁에 누가 오면
  for (const w of ['옆에 사람 있어', '같이 있어', '혼자 아니야', '손님 왔어', '아들 왔어']) { const { m } = await mk(); await m.hear('나 혼자 있어'); m.ai = { chat: () => new Promise(() => {}) }; const h = m.hear('기차표 예매해 줘'); await until(() => m.agent); await m.hear(w); assert.equal(m.gate.trust?.how, 'company', w); assert.ok(m.agent, w); await m.stop(); await h; }
  for (const w of ['손님 왔어', '누가 들어왔어', '옆에 아들 있어', '둘이 있어', '아직 혼자 아니야', '며느리 와 있어', '혼자 있지 않아']) { const { m } = await mk(); await m.hear('나 혼자 있어'); assert.equal(m.gate.trust.how, 'alone'); await m.hear(w); assert.equal(m.gate.trust?.how, 'company', w); }
  // 5, 11. 혼자인지 여쭐 때
  for (const w of ['혼자 있지 않아', '나중에 혼자 있을 때 들을게', '이어폰 안 꼈어', '됐어', '나중에 들을게', '안 들을래']) { const { p, m } = await mk(); const h = m.hear('카톡 읽어 줘'); await until(() => m.pending); await m.hear(w); await wait(10); assert.doesNotMatch(p.all(), /검사 결과/, w); if (/됐어|나중에 들|안 들/.test(w)) { assert.match(p.all(), /읽지 않고 둘게요/, w); assert.ok(!m.pending, w); } await m.stop(); await h; }
  for (const w of ['혼자예요', '아니 혼자야', '응 나 혼자야']) { const { p, m } = await mk(); const h = m.hear('카톡 읽어 줘'); await until(() => m.pending); await m.hear(w); await h; assert.match(p.all(), /검사 결과/, w); }
  // 6. 새 부탁을 하시는 틈에 끝난 일
  { const { p, m } = await mk({ reply: async () => { await wait(150); return true; } }); const h = m.hear('엄마한테 지금 간다고 카톡 보내 줘'); await until(() => m.pending); const g = m.hear('네'); await wait(30); await m.hear('지금 몇 시야'); await Promise.all([h, g]); await until(() => /보냈어요/.test(p.all())); assert.match(p.all(), /오후 2시/); }
  // 8. AI가 일하는 중에 그만두시라는 말
  for (const w of ['이제 됐어', '안 할래', '중단해 줘', '취소할래', '기다려', '찾지 마', '필요 없어', '그만둘래', '일단 멈춰', '됐습니다']) { const { p, m } = await mk(); m.ai = { chat: () => new Promise(() => {}) }; const h = m.hear('기차표 예매해 줘'); await until(() => m.agent); await m.hear(w); assert.ok(!m.agent, w); assert.match(p.all(), /멈췄어요/, w); await h; }
  { const { m } = await mk(); m.ai = { chat: () => new Promise(() => {}) }; const h = m.hear('기차표 예매해 줘'); await until(() => m.agent); for (const w of ['다 됐어?', '이제 다 됐어', '아침 기차는 취소해 줘']) { await m.hear(w); assert.ok(m.agent, w); } await m.stop(); await h; }
  // 9, 10. 뉴스를 듣다가
  for (const w of ['계속해 줘', '이어서 읽어 줘', '나머지도 읽어 줘', '넘겨 줘']) { const { p, m } = await mk(); await m.hear('뉴스 읽어 줘'); p.clear(); await m.hear(w); assert.match(p.all(), /소식 둘/, w); }
  for (const w of ['잠깐만', '이제 됐어', '기다려']) { const { p, m } = await mk(); await m.hear('뉴스 읽어 줘'); p.clear(); await m.hear(w); assert.equal(p.all().trim(), '네.', w); }
  // 12. 보낼 말 대신 그만두시라는 말
  { const { p, m, sent } = await mk(); const h = m.hear('엄마한테 카톡 보내 줘'); await until(() => m.pending); await m.hear('안 할래'); await until(() => m.pending); assert.match(m.pending.question, /보내 달라는 말씀이세요/); await m.hear('아니'); await h; assert.deepEqual(sent, []); assert.match(p.all(), /보내지 않았어요/); }
});
test('결과 알림: 보고 계시지 않을 때를 위해 알리고, 싫다고 하시면 보내지 않으며, 내용은 싣지 않는다', async () => {
  const mk = async ({ reader = true, allowed = false } = {}) => { const sent = [], n = { ok: allowed, allowed: async () => n.ok, allow: async () => (n.ok = true), show: async (k) => { sent.push(k); return true; } }, p = fake({ notice: n }), m = await boot(p); m.autoListen = false; m.speaker.reader = reader; m.longMs = 0; let go; const chat = () => new Promise((r) => { go = () => r({ tool_calls: [{ id: 'a', function: { name: 'finish', arguments: '{"summary":"부산 기차는 7시예요.","private":false}' } }] }); }); m.ai = { chat }; const said = () => p.events.filter((e) => e.type === 'say').map((e) => e.text).join('\n'); return { sent, p, m, n, said, go: () => go() }; };
  { const x = await mk(); const h = x.m.hear('기차표 찾아 줘'); await until(() => x.m.agent); await wait(20); x.go(); await until(() => x.m.pending); assert.deepEqual(x.sent, ['done']); assert.match(x.m.pending.question, /알림으로 알려 드릴까요/); await x.m.hear('아니요'); await h; assert.match(x.said(), /보내지 않을게요/);
    x.sent.length = 0; const g = x.m.hear('버스 시간 찾아 줘'); await until(() => x.m.agent); await wait(20); x.go(); await g; assert.deepEqual(x.sent, []); assert.ok(!x.m.pending); }
  { const x = await mk({ reader: false }); const h = x.m.hear('기차표 찾아 줘'); await until(() => x.m.agent); await x.m.hear('다 되면 알려 줘'); assert.match(x.p.all(), /알림으로도 알려 드릴게요/); assert.ok(x.m.agent); x.go(); await h; assert.deepEqual(x.sent, ['done']);
    x.sent.length = 0; const g = x.m.hear('버스 시간 찾아 줘'); await until(() => x.m.agent); await wait(20); x.go(); await g; assert.deepEqual(x.sent, [], '소리로 들으시는 분께는 부탁하신 때만'); }
  { const x = await mk({ allowed: true }); const h = x.m.hear('기차표 찾아 줘'); await until(() => x.m.agent); await x.m.hear('그만'); await h; assert.deepEqual(x.sent, [], '멈추신 일은 알리지 않는다'); }
});
test('맞춰 둔 알림의 시각을 바꾼다. 새로 건 다음에 옛것을 지우고, 못 알아들으면 그대로 둔다', async () => {
  const at = new Date(2026, 11, 25, 14).getTime(), eight = new Date(2026, 11, 26, 8).getTime(), night = new Date(2026, 11, 25, 20).getTime();
  const mk = async (list) => { const log = [], p = fake({ kind: 'android', alarms: { list: async () => ({ list }), add: async (a) => { log.push('더함 ' + alarms.when({ ...a, every: a.every && /^\d$/.test(a.every) ? Number(a.every) : a.every }, at) + ' ' + a.say); return { exact: true }; }, drop: async (ids) => { log.push('지움 ' + ids); } } }), m = await boot(p, { now: () => at }); m.autoListen = false; return { log, p, m }; };
  const pill = { id: 1, at: eight, every: 'day', say: '약 먹으라고 하셨어요.', title: '', run: null }, pm = { id: 2, at: night, every: 'day', say: '약 먹으라고 하셨어요.', title: '', run: null };
  { const { log, p, m } = await mk([pill]); const h = m.hear('약 알림 9시로 바꿔 줘'); await until(() => m.pending); assert.match(m.pending.question, /매일 오전 8시.*매일 오전 9시로 바꿀까요/); await m.hear('네'); await h; assert.deepEqual(log, ['더함 매일 오전 9시 약 먹으라고 하셨어요.', '지움 1']); assert.match(p.all(), /바꿨어요/); }
  { const { log, m } = await mk([pill, pm]); const h = m.hear('약 알림 한 시간 늦춰 줘'); await until(() => /오전 8시/.test(m.pending?.question ?? '')); await m.hear('아니요'); await until(() => /오후 8시/.test(m.pending?.question ?? '')); await m.hear('네'); await h; assert.deepEqual(log, ['더함 매일 오후 9시 약 먹으라고 하셨어요.', '지움 2']); }
  for (const t of ['약 알림을 모레로 바꿔 줘', '오늘만 약 알림 9시로 바꿔 줘', '약 알림 저녁으로 바꿔 줘']) { const { log, p, m } = await mk([pill]); await m.hear(t); assert.deepEqual(log, [], t); assert.ok(!m.pending, t); assert.doesNotMatch(p.all(), /바꿨어요/, t); }
  assert.equal(alarms.wants('카톡 알림 소리 바꿔 줘'), null);
});
