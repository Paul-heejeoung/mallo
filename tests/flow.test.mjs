// 피클처럼 이어지는 대화, 스카이다이브처럼 끊기지 않는 조작: 끼어들기, 이어 하기, 길 외우기, 기억
import test from 'node:test'; import assert from 'node:assert/strict';
import { fake, boot, until } from './fake.mjs'; import { Agent, Cancelled } from '../core/agent.js'; import { Recipes, keyOf } from '../core/recipes.js'; import * as memory from '../core/memory.js';
const call = (...l) => ({ content: null, tool_calls: l.map(([name, args]) => ({ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })) }), end = (s = '다 됐어요.') => call(['finish', { summary: s, private: false }]);
const B = (id, label, o = {}) => ({ id, role: '버튼', label, tap: true, ...o });
/** 화면이 여럿인 흉내 앱: 이름을 누르면 그 화면으로 간다 */
function phone(did, map = { 처음: [B(1, '예약'), B(2, '조회하기')], '예약': [B(1, '도착역'), B(2, '조회하기'), B(3, '예매하기'), { id: 4, role: '글', label: '59,800원' }], '조회하기': [B(1, '7시 기차'), B(2, '8시 기차')] }) {
  let at = '처음'; const snap = () => ({ title: '코레일톡', app: 'rail', items: map[at] ?? map['처음'] });
  return { ready: async () => true, open: async (n) => { did.push(`열기 ${n}`); at = '처음'; return snap(); }, look: async () => { did.push('보기'); return snap(); }, tap: async (id) => { const e = snap().items.find((x) => x.id === id); did.push(e.label); if (map[e.label]) at = e.label; return snap(); }, type: async () => snap(), scroll: async () => snap(), back: async () => { at = '처음'; return snap(); }, apps: async () => [], finish: async () => {} };
}
const rig = (steps, ui = {}, did = []) => { const seen = []; const ag = new Agent({ platform: { kind: 'android', phone: phone(did) }, ai: { chat: async (m) => { seen.push(structuredClone(m)); const s = steps.shift(); return typeof s === 'function' ? s() : s; } }, ui: { progress() {}, ask: async () => '네', confirm: async () => true, handoff: async () => {}, ...ui } }); return { ag, seen, did }; };

test('한꺼번에 시킨 누르기: 화면이 바뀌면 같은 이름을 새 번호로 찾고, 없으면 누르지 않는다', async () => {
  const { ag, did, seen } = rig([call(['phone_open', { name: '코레일톡' }]), call(['phone_tap', { id: 1 }], ['phone_tap', { id: 2 }], ['phone_tap', { id: 1 }]), end()]);
  await ag.run('기차'); assert.deepEqual(did, ['열기 코레일톡', '예약', '조회하기']); assert.match(JSON.stringify(seen.at(-1)), /하지 않음: 앞 행동으로 화면이 바뀌었/);
});
test('생각하는 동안 하신 말씀은, 정해 둔 행동보다 먼저다', async () => {
  let ag; const r = rig([call(['phone_open', { name: '코레일톡' }]), () => { ag.addInstruction('아니 버스로 찾아 줘'); return call(['phone_tap', { id: 1 }]); }, end('버스는 세 대 있어요.')]); ag = r.ag;
  assert.equal((await ag.run('기차')).summary, '버스는 세 대 있어요.'); assert.deepEqual(r.did, ['열기 코레일톡']); const last = r.seen.at(-1); assert.match(last.at(-1).content, /새로 말함.*버스로/); assert.equal(last.filter((m) => m.role === 'tool').length, last.flatMap((m) => m.tool_calls ?? []).length);
});
test('멈추면 AI의 답을 기다리지 않고, 이어서 하면 한 일을 되풀이하지 않는다', async () => {
  const r = rig([call(['phone_open', { name: '코레일톡' }]), call(['phone_tap', { id: 1 }]), () => new Promise(() => {}), end('이어서 끝냈어요.')]); const h = r.ag.run('기차 찾아 줘'); await until(() => r.seen.length === 3); r.ag.cancel(); await assert.rejects(h, Cancelled);
  assert.match(r.ag.soFar, /코레일톡을 열었어요.*예약 버튼을 눌렀어요/); assert.equal((await r.ag.run('이어서 해 줘', { resume: true })).summary, '이어서 끝냈어요.'); const m = r.seen.at(-1); assert.match(JSON.stringify(m), /기차 찾아 줘/); assert.match(m.at(-1).content, /이어서.*화면부터/); assert.equal(r.ag.held, null);
});
test('예매는 무엇을 하는지와 화면의 금액까지 말하고 여쭌다', async () => {
  const q = []; const { ag, did } = rig([call(['phone_open', { name: '코레일톡' }]), call(['phone_tap', { id: 1 }]), call(['phone_tap', { id: 3, about: '내일 7시 부산행 한 장을 예매해요.' }]), end()], { confirm: async (t) => { q.push(t); return false; } });
  await ag.run('x'); assert.deepEqual(q, ["내일 7시 부산행 한 장을 예매해요. 화면에 보이는 금액은 59,800원이에요. '예매하기' 버튼을 누를까요?"]); assert.ok(!did.includes('예매하기'));
});
test('길 외우기: 다음에는 AI 없이 거기까지 가고, 달라졌으면 AI에게 넘긴다', async () => {
  const a = rig([call(['phone_open', { name: '코레일톡' }]), call(['phone_tap', { id: 2 }]), end()]); const { path } = await a.ag.run('기차 시간 봐 줘'); assert.deepEqual(path.map((s) => s.name ?? s.label), ['코레일톡', '조회하기']);
  const b = rig([end('7시와 8시예요.')]); assert.equal((await b.ag.run('기차 시간 봐 줘', { path })).summary, '7시와 8시예요.'); assert.equal(b.seen.length, 1); assert.deepEqual(b.did, ['열기 코레일톡', '조회하기']); assert.match(JSON.stringify(b.seen[0]), /7시 기차/);
  const c = rig([end()]); await c.ag.run('x', { path: [path[0], { ...path[1], label: '없어진 버튼' }] }); assert.deepEqual(c.did, ['열기 코레일톡']);
});
test('길 외우기: 켜고 끄는 버튼, 위험한 버튼, 돌아 나온 길은 외우지 않는다', async () => {
  for (const [l, o] of [['전원', {}], ['거실 에어컨', { checked: false }], ['전송', {}]]) { const did = []; const { ag } = rig([call(['phone_open', { name: '집' }]), call(['phone_tap', { id: 1 }]), end()], {}, did); ag.platform.phone = phone(did, { 처음: [B(1, l, o)] }); assert.deepEqual((await ag.run('x')).path.map((s) => s.do), ['open'], l); assert.ok(did.includes(l)); }
  const { ag } = rig([call(['phone_open', { name: '코레일톡' }]), call(['phone_tap', { id: 1 }]), call(['phone_back', {}]), end()]); assert.equal((await ag.run('x')).path, null);
  assert.equal(keyOf('에어컨 좀 켜 줘요.'), keyOf('에어컨 켜줘')); const m = new Map(), r = new Recipes({ get: async (k) => m.get(k), set: async (k, v) => m.set(k, v) }); await r.load(); await r.learn('세탁기 얼마나 남았어?', [{ do: 'open', name: '씽큐' }]); assert.ok(r.find('세탁기 얼마나 남았어')); await r.forget(); assert.equal(r.find('세탁기 얼마나 남았어'), null);
});
test('기억: 말로 넣고, 듣고, 지운다. 번호는 기억하지 않는다', async () => {
  const p = fake(); const m = await boot(p); m.autoListen = false;
  await m.hear('기차는 늘 창가 자리로 기억해 줘'); assert.match(p.all(), /기억할게요/); assert.match(m.about, /창가/); await m.hear('나는 수원에 산다고 기억해 줘'); assert.match(m.about, /수원에 산다/);
  p.clear(); await m.hear('내 카드번호 4111-1111-1111-1111 기억해 줘'); assert.match(p.all(), /기억해 두지 않아요/); assert.doesNotMatch(m.about, /4111/);
  p.clear(); await m.hear('창가 자리 기억 지워 줘'); assert.doesNotMatch(m.about, /창가/); assert.equal(await p.store.get('about'), m.about);
  p.clear(); m.gate.confirm('alone', { headphones: false, name: '' }); await m.hear('기억한 것 알려 줘'); assert.match(p.all(), /한 가지|1가지/);
  const h = m.hear('기억한 것 다 지워 줘'); await until(() => m.pending); await m.hear('네'); await h; assert.equal(m.about, '');
  for (const w of ['엄마한테 두부 기억하라고 카톡 보내 줘', '기억력에 좋은 음식 찾아 줘', '오늘 날씨']) assert.equal(memory.wants(w), null, w);
});
test('대화로: 고를 것은 버튼으로 나오고, 멈춘 뒤 이어서 해 줘가 된다', async () => {
  const did = [], steps = [call(['phone_open', { name: '코레일톡' }]), call(['ask_user', { question: '어느 기차로 할까요?', choices: ['7시, 빠른 기차', '8시 기차'] }]), () => new Promise(() => {}), end('7시 기차예요.')];
  const p = fake({ kind: 'android', phone: phone(did) }); const m = await boot(p); m.autoListen = false; m.ai = { chat: async () => { const s = steps.shift(); return typeof s === 'function' ? s() : s; } };
  const h = m.hear('코레일 앱에서 부산 가는 기차 찾아 줘'); await until(() => m.pending); assert.deepEqual(p.events.findLast((e) => e.type === 'ask').choices, ['7시 빠른 기차', '8시 기차']); await m.hear('7시 빠른 기차'); await until(() => steps.length === 1);
  await m.hear('그만'); await h; await until(() => /거기서부터/.test(p.all())); assert.match(p.all(), /코레일톡을 열었어요/); p.clear(); await m.hear('이어서 해 줘'); assert.match(p.all(), /7시 기차예요/); p.clear(); await m.hear('하던 일 이어서 해 줘'); assert.match(p.all(), /이어서 할 일이 없어요/);
});

import { parse, when, what, next, wants as ringWants, hits, about, made } from '../core/alarms.js';
const NOW = new Date(2026, 11, 25, 9, 30).getTime(); // 금요일 오전 9시 30분
test('밤 12시는 그 전날 밤으로 부른다: 밤 10시 반에 맞춘 두 시간 뒤는 내일이 아니라 오늘 밤이다', () => {
  const at = (h, m = 0, d = 25) => new Date(2026, 11, d, h, m).getTime(), say = (t, now) => when(parse(t, now), now);
  assert.equal(say('두 시간 뒤에 빨래 널라고 알려 줘', at(22, 28)), '오늘 밤 12시 28분'); assert.equal(say('오늘 밤 12시에 약 먹으라고 알려 줘', at(14)), '오늘 밤 12시'); assert.equal(say('내일 밤 12시에 약 먹으라고 알려 줘', at(14)), '내일 밤 12시');
  assert.equal(say('내일 새벽 1시에 약 먹으라고 알려 줘', at(14)), '내일 오전 1시'); assert.equal(say('내일 낮 12시에 약 먹으라고 알려 줘', at(14)), '내일 낮 12시'); assert.equal(say('밤 12시 반에 알려 줘', at(0, 5)), '이따 밤 12시 30분', '이미 자정이 지났으면 오늘 밤이라고 하지 않는다');
});
test('때맞춰 알리기: 말한 때를 알아듣고, 찾아 달라는 말과 헷갈리지 않는다', () => {
  for (const [t, w, x] of [['매일 아침 8시에 날씨 알려 줘', '매일 오전 8시', '오늘 날씨'], ['10분 뒤에 약 먹으라고 알려 줘', '오늘 오전 9시 40분', '약 먹으라고'], ['8시에 약 먹으라고 알려줘', '오늘 오후 8시', '약 먹으라고'], ['내일 아침 일곱 시 반에 깨워 줘', '내일 오전 7시 30분', '일어나시라고'], ['평일 7시에 뉴스 읽어 줘', '평일마다 오전 7시', '뉴스'], ['월요일마다 오후 2시에 병원 가라고 말해 줘', '매주 월요일 오후 2시', '병원 가라고'], ['밤 12시에 알려 줘', '오늘 밤 12시', '알림'], ['삼십 분 후에 세탁기 꺼내라고 알려 줘', '오늘 오전 10시', '세탁기 꺼내라고']]) { const r = parse(t, NOW); assert.ok(r, t); assert.equal(when(r, NOW), w, t); assert.equal(what(r), x, t); assert.ok(r.at > NOW, t); }
  for (const t of ['8시에 하는 방송 알려 줘', '내일 8시 기차 알려 줘', '오늘 날씨 알려 줘', '내일 부산 날씨 알려 줘', '지금 몇 시야', '엄마한테 8시에 간다고 카톡 보내 줘', '카카오톡 읽어 줘', '내일 3시에 비 오는지 알려 줘', '서울역에서 8시 출발하는 기차 알려 줘', '1시 예약 가능한 병원 알려 줘', '엄마한테 8시에 간다고 알려 줘', '알람 앱 열어 줘']) assert.equal(parse(t, NOW), null, t);
  assert.equal(new Date(next(NOW, 'weekday', NOW)).getDay(), 1);
});
test('때맞춰 알리기: 사투리와 짧은 말, 앞뒤가 바뀐 말도 알아듣는다', () => {
  const at = new Date(2026, 11, 25, 14, 0).getTime();
  for (const [t, w, x] of [['3시 10분 전에 알려 줘', '오늘 오후 2시 50분', '알림'], ['7시에 깨워 줘', '내일 오전 7시', '일어나시라고'], ['10분 뒤에 알려 주이소', '오늘 오후 2시 10분', '알림'], ['8시에 약 먹으라 캐라', '오늘 오후 8시', '약 먹으라고'], ['약 먹게 10분 뒤에 알려 줘', '오늘 오후 2시 10분', '약 먹으라고'], ['병원 내일 10시에 알려 줘', '내일 오전 10시', '병원'], ['타이머 3분', '오늘 오후 2시 3분', '알림'], ['알람 7시로 해 줘', '오늘 오후 7시', '알림'], ['매일 8시 약 알림', '매일 오전 8시', '약 드시라고'], ['다음 주 월요일 10시에 병원 가라고 알려 줘', '12월 28일 오전 10시', '병원 가라고'], ['일곱 시간 뒤에 알려 줘', '오늘 오후 9시', '알림'], ['8시에 약 먹어야 되니까 알려 줘', '오늘 오후 8시', '약 먹어야 한다고']]) { const r = parse(t, at); assert.ok(r?.at, t); assert.equal(when(r, at), w, t); assert.equal(what(r), x, t); }
  // 짐작해서 하나만 맞추면 약을 거르신다
  for (const t of ['아침 8시랑 저녁 8시에 약 알려 줘', '8시간마다 약 먹으라고 알려 줘', '하루 세 번 약 먹으라고 알려 줘', '월수금 8시에 알려 줘', '저녁에 약 먹으라고 알려 줘', '오늘 아침 8시에 약 먹으라고 알려 줘', '8시부터 약 먹으라고 알려 줘']) assert.equal(parse(t, at)?.do, 'tell', t);
  assert.ok(about('알람 좀 어떻게 해 봐') && !about('알람 앱 열어 줘'));
  assert.equal(made({ time: '2026-12-26 08:00', every: 'day', what: '약 먹으라고' }, at).say, '약 먹으라고 하셨어요.'); assert.equal(made({ time: '2026-12-24 08:00', what: 'x' }, at), null);
});
test('때맞춰 알리기: 지우라는 말은 때를 숫자로 견주고, 다른 일의 취소를 가로채지 않는다', () => {
  const l = [{ id: 1, at: new Date(2026, 11, 26, 8, 0).getTime(), every: 'day', say: '약 먹으라고 하셨어요.' }, { id: 2, at: new Date(2026, 11, 25, 20, 0).getTime(), every: null, say: '전화하라고 하셨어요.' }];
  const ids = (t) => { const r = ringWants(t); return r && hits(l, r, NOW).map((a) => a.id); };
  assert.deepEqual(ids('아침 8시 알람 지워 줘'), [1]); assert.deepEqual(ids('8시 거 취소해 줘'), [1, 2]); assert.deepEqual(ids('약 알림 지워 줘'), [1]); assert.deepEqual(ids('알림 다 지워 줘'), [1, 2]); assert.deepEqual(ids('모든 알림 지워 줘'), [1, 2]); assert.deepEqual(ids('9시 알람 꺼 줘'), []);
  assert.equal(ringWants('기차 예약 취소해 줘'), null); assert.ok(ringWants('업데이트 알림 꺼 줘').maybe); assert.ok(ringWants('카톡 알림 꺼 줘').maybe); assert.equal(ringWants('내 알람 뭐 있어').do, 'list');
});
/** 휴대폰에 걸린 목록 흉내 */
const phoneAlarms = (extra = {}) => { const list = []; let id = 0; return { list, api: { list: async () => ({ list: list.map((a) => ({ ...a })), exact: true, allowed: true }), add: async (a) => { list.push({ ...a, id: ++id }); return { exact: true, allowed: true, ...extra }; }, drop: async (ids) => { for (const i of ids) list.splice(list.findIndex((a) => a.id === i), 1); }, grant: async () => {}, loud: async () => {} } }; };
test('때맞춰 알리기: 여쭌 뒤에 맞추고, 듣고, 지운다', async () => {
  const al = phoneAlarms(); const p = fake({ kind: 'android', alarms: al.api }); const m = await boot(p, { now: () => NOW }); m.autoListen = false;
  const yes = async (t, a = '네') => { p.clear(); const h = m.hear(t); await until(() => m.pending); await m.hear(a); await h; return p.all(); };
  assert.match(await yes('10분 뒤에 약 먹으라고 알려 줘'), /오늘 오전 9시 40분에 약 먹으라고 알려 드릴까요/); assert.equal(al.list[0].title, '약 먹으라고 하셨어요.'); assert.equal(al.list[0].at, NOW + 600000);
  assert.match(await yes('매일 아침 8시에 날씨 알려 줘', '알려 줘'), /매일 오전 8시에 오늘 날씨를 알려 드릴까요/); assert.equal(al.list.length, 2); assert.match(await yes('8시에 약 먹으라고 알려 줘', '아니요'), /맞추지 않았어요/); assert.equal(al.list.length, 2);
  assert.match(await yes('내일 7시에 깨워 줘'), /일어나시라고 깨워 드릴까요\? 알람처럼 계속 울리지 않고/); assert.match(await yes('내일 7시 알람 지워 줘'), /지웠어요/);
  p.clear(); await m.hear('맞춰 둔 알림 알려 줘'); assert.match(p.all(), /2개 있어요/); assert.match(await yes('약 알림 지워 줘'), /지웠어요/); assert.deepEqual(al.list.map((a) => a.run), ['오늘 날씨']);
  p.clear(); m.hear('유튜브 알림 꺼 줘').catch(() => {}); await until(() => p.all()); await m.stop(); assert.doesNotMatch(p.all(), /그런 알림은 없어요/);
  const d = fake(); const n = await boot(d); await n.hear('10분 뒤에 알려 줘'); assert.match(d.all(), /여기서는 때맞춰 알려 드리지 못해요/); d.clear(); await n.hear('타이머 좀 어떻게 해 봐'); assert.match(d.all(), /시계 앱/);
});
test('때맞춰 알리기: AI가 일하는 중에 하신 알림 부탁을 잊지 않고, 끝나면 여쭌다', async () => {
  const al = phoneAlarms(); const p = fake({ kind: 'android', alarms: al.api }); const m = await boot(p, { now: () => NOW }); m.autoListen = false; let go; const done = { tool_calls: [{ id: '1', function: { name: 'finish', arguments: '{"summary":"찾았어요.","private":false}' } }] };
  m.ai = { chat: () => new Promise((r) => { go = () => r(done); }) };
  const h = m.hear('부산 가는 기차 시간을 인터넷에서 자세히 찾아봐 줘'); await until(() => go); await m.hear('10분 뒤에 약 먹으라고 알려 줘'); assert.match(p.all(), /아직 맞추지 않았어요/); assert.equal(al.list.length, 0);
  go(); await h; await until(() => m.pending); await m.hear('네'); await until(() => al.list.length === 1);
});
test('때맞춰 알리기: AI가 부른 알림도 여쭌 뒤에 휴대폰에 걸고, 안 걸렸으면 걸렸다고 하지 않는다', async () => {
  const al = phoneAlarms(); const p = fake({ kind: 'android', alarms: al.api }); const m = await boot(p, { now: () => NOW }); m.autoListen = false; const got = []; let n = 0; const call = (name, a) => ({ tool_calls: [{ id: String(++n), function: { name, arguments: JSON.stringify(a) } }] });
  m.ai = { chat: async (msgs) => { got.push(String(msgs.at(-1).content)); return n === 0 ? call('alarm_set', { time: '2026-12-26 08:00', every: 'day', what: '약 먹으라고' }) : call('finish', { summary: '끝났어요.', private: false }); } };
  const h = m.hear('아침마다 밥 먹고 나서 혈압약 챙기게 어떻게 좀 해 줘'); await until(() => m.pending); await m.hear('아니요'); await h; assert.equal(al.list.length, 0); assert.match(got.at(-1), /맞추지 않았습니다/);
});
test('도시를 모르겠다고 하시거나 다른 부탁을 하시면 같은 질문에 가두지 않는다', async () => {
  const p = fake(); const m = await boot(p); m.autoListen = false; let h = m.hear('오늘 날씨 알려 줘'); await until(() => m.pending); await m.hear('몰라'); await h; assert.match(p.all(), /부산 날씨 알려 줘처럼/);
  p.clear(); h = m.hear('오늘 날씨 알려 줘'); await until(() => m.pending); await m.hear('지금 몇 시야'); await h; await until(() => /시/.test(p.all().split('사세요').at(-1).replace(/도시|시나/g, '')));
});
test('여쭙는 중에 다른 부탁을 하셔도 하신 말이 화면에 한 번만 남는다', async () => {
  const p = fake(); const m = await boot(p); m.autoListen = false; const l = []; m.on((e) => { if (e.type === 'user') l.push(e.text); }); const h = m.hear('AI 연결해 줘'); await until(() => m.pending); await m.hear('지금 몇 시야'); await h; assert.equal(l.filter((t) => t === '지금 몇 시야').length, 1);
});
test('사투리와 짧은 말: 멈추기, 다시 듣기, 날씨', async () => {
  const p = fake(); const m = await boot(p); m.autoListen = false; let far = 0; const http = p.http; p.http = (r) => { if (/open-meteo/.test(r.url)) far++; return http?.(r) ?? Promise.reject(new Error('network')); }; await p.store.set('city', '서울');
  for (const t of ['내일은 비 오남', '밖에 춥나', '우산 챙겨야 돼']) { far = 0; await m.hear(t); assert.ok(far > 0, t); }
  await m.hear('지금 몇 시야'); const was = p.all(); p.clear(); await m.hear('뭔 소리여'); assert.ok(p.all().length > 4); assert.doesNotMatch(p.all(), /AI를 연결/); assert.ok(was);
});

test('일하는 중에 다른 부탁을 하시면 거절하지 않고, 끝난 뒤에 바로 한다', async () => {
  let go; const p = fake(); const http = p.http; p.http = (r) => (/open-meteo/.test(r.url) ? new Promise((ok, no) => { go = () => no(new Error('network')); }) : http?.(r)); const m = await boot(p); m.autoListen = false; await m.platform.store.set('city', '서울');
  const a = m.hear('오늘 날씨 알려 줘'); await until(() => go); await m.hear('지금 몇 시야'); assert.match(p.all(), /끝나면 바로 할게요/); assert.doesNotMatch(p.all(), /하던 일이 있어요/); p.clear(); go(); await a; await until(() => /시/.test(p.all().replace(/다시/g, '')));
});

test('보고 계신 화면을 가리키시면 미리 읽어 AI에게 한 번에 준다. 다른 부탁에는 화면을 보내지 않는다', async () => {
  const p = fake(); const m = await boot(p); m.autoListen = false; m.phoneOk = true; let looks = 0; const seen = [];
  p.phone = { ready: async () => true, look: async () => { looks++; return { title: '우리집', app: 'x', items: [{ id: 1, role: '글자', label: '거실 에어컨 꺼짐' }] }; } };
  m.ai = { chat: async (msgs) => { seen.push(JSON.stringify(msgs)); return { tool_calls: [{ id: '1', function: { name: 'finish', arguments: JSON.stringify({ summary: '됐어요.' }) } }] }; } };
  await m.hear('지금 화면에서 거실 에어컨이 켜져 있는지 자세히 알아봐 줘'); const first = looks;
  assert.ok(seen.some((x) => /거실 에어컨 꺼짐/.test(x)), '화면이 함께 가야 한다');
  seen.length = 0; await m.hear('부산 가는 기차 시간을 인터넷에서 자세히 찾아봐 줘'); assert.equal(looks, first); assert.ok(!seen.some((x) => /거실 에어컨 꺼짐/.test(x)));
});

test('말로 앱을 알려 달라는 말만 알아듣고, 말로 전해 달라는 말과 헷갈리지 않는다', async () => {
  const { parse, INVITE } = await import('../core/messages.js');
  for (const t of ['엄마한테 말로 앱 알려 줘', '엄마한테 말로 앱 링크 보내 줘', '엄마에게 이 앱 추천해 주세요', '엄마한테 말로 주소 보내 줘']) assert.deepEqual(parse(t), { do: 'send', who: '엄마', text: INVITE, app: null }, t);
  for (const t of ['엄마한테 말로 알려 줘', '엄마한테 전화로 알려 줘']) assert.notEqual(parse(t)?.text, INVITE, t);
});

test('"해 볼게요"라고 말하는 동안 멈추시면 일을 시작하지 않는다', async () => {
  const p = fake(); const m = await boot(p); m.autoListen = false; let ran = 0; m.ai = { chat: async () => { ran++; return { tool_calls: [{ id: '1', function: { name: 'finish', arguments: '{"summary":"다 됐어요."}' } }] }; } };
  const say = m.speaker.say.bind(m.speaker); m.speaker.say = async (t, o) => { if (/해 볼게요/.test(t)) { await m.stop(); return; } return say(t, o); };
  await m.hear('부산 가는 기차 시간을 인터넷에서 자세히 찾아봐 줘'); assert.equal(ran, 0); assert.doesNotMatch(p.all(), /다 됐어요/); assert.match(p.all(), /멈췄어요/);
});
