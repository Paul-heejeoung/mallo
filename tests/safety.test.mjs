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
