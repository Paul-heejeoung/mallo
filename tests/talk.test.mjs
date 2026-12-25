// 부탁을 알아듣고 답하는 말. AI가 없는 기본판 휴대폰에서도 "못 해요"로 끝나지 않고 다음 길을 드리는지 본다.
import test from 'node:test'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs'; import { urgent } from '../core/urgent.js'; import { untimed } from '../core/alarms.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), AT = new Date(2026, 11, 28, 9, 12).getTime();
/** 한마디 하고, 말로가 다 하거나 새로 여쭐 때까지 */
const say = async (m, t) => { const was = m.pending; let end = false; m.hear(t).finally(() => { end = true; }).catch(() => {}); await until(() => m.pending && m.pending !== was || end && !m.busy); await wait(8); };
const all = async (m, ...l) => { for (const t of l) await say(m, t); };
const asks = (m) => m.pending?.question ?? '';
/** 기본판 휴대폰. 다른 앱을 누르거나 온 알림을 볼 수 없다. over로 전체판처럼 바꾼다 */
const mk = async ({ ai = null, over = {}, has = () => true } = {}) => {
  const x = { t: AT, opened: [], shared: [], set: [], sent: [] };
  const p = fake({ kind: 'android', full: false, guide: false, eyes: { open: async () => ({}), close: async () => {}, light: async () => {}, frame: async () => ({ light: 120, lines: [] }), snap: async () => ({ image: 'x', light: 100 }) },
    openApp: async (n) => { if (!has(n)) return null; x.opened.push(n); return n; }, share: async (...a) => { x.shared.push(a); return true; }, calendar: { list: async () => [], add: async () => {} },
    alarms: { list: async () => ({ list: x.set.map((a) => ({ ...a })), exact: true, allowed: true }), add: async (a) => { x.set.push({ id: x.set.length + 1, ...a }); return { exact: true, allowed: true }; }, drop: async (ids) => { x.set = x.set.filter((a) => !ids.includes(a.id)); }, grant: async () => {}, loud: async () => {}, rang: async () => [] }, ...over });
  const m = await boot(p, { now: () => x.t }); m.autoListen = false;
  if (ai) m.ai = { provider: 'openrouter', p: { name: '시험' }, chat: async (msgs, tools) => { x.sent.push({ msgs: structuredClone(msgs), tools: (tools ?? []).map((q) => q.function?.name) }); return ai(msgs, x.sent.length); } };
  return Object.assign(x, { p, m });
};
const call = (name, a) => ({ tool_calls: [{ id: 'c1', function: { name, arguments: JSON.stringify(a) } }] });
const done = (summary = '끝났어요.', o = {}) => call('finish', { summary, private: false, ...o });

test('다치거나 위험하다는 말은 급한 말로, 이야기나 묻는 말은 그냥 말로 듣는다', () => {
  for (const t of ['가슴이 너무 아파', '가슴이 답답하고 숨이 차', '숨쉬기가 힘들어', '넘어져서 못 일어나겠어', '엄마가 넘어졌어', '침대에서 떨어졌어', '선로에 떨어졌어', '피가 안 멈춰', '머리를 부딪쳤어', '다리가 부러진 것 같아', '쓰러질 것 같아', '가스 냄새가 나', '타는 냄새가 나는데 어떡해', '집에 연기가 가득해', '약을 잘못 먹었어', '약을 두 번 먹은 것 같아', '락스를 물인 줄 알고 마셨어', '목에 떡이 걸렸어', '길을 잃었어', '길 잃어버렸어 도와줘', '도와줘요 급해요']) assert.equal(urgent(t)?.to, '119', t);
  for (const t of ['도둑이 들었어', '누가 자꾸 따라와']) assert.equal(urgent(t)?.to, '112', t); assert.equal(urgent('죽고 싶어')?.to, '109');
  for (const t of ['가스 냄새 없애는 방법', '숨이 차는 이유가 뭘까', '피가 나는 꿈을 꿨어', '드라마에서 주인공이 쓰러졌어', '가슴 아픈 노래 틀어 줘', '아침에 못 일어나겠어', '못 일어나겠어', '주가가 떨어졌어', '휴대폰이 침대에서 떨어졌어', '화분이 넘어졌어', '딸한테 넘어졌다고 카톡 보내 줘', '커피가 너무 많이 나왔어', '약을 잘못 먹으면 어떻게 돼', '약 먹었어', '넘어질 뻔했어', '어제 머리를 부딪쳤어', '길 찾아 줘', '가방을 잃어버렸어', '배고파 죽겠어', '도와줘', '누가 왔어', '예약을 두 번 했어', '손흥민이 다쳤어?']) assert.equal(urgent(t), null, t);
});
test('급한 말에는 AI를 권하지 않고 119로 가는 길을 여쭌다', async () => {
  for (const t of ['가슴이 너무 아파', '넘어져서 못 일어나겠어', '가스 냄새가 나', '약을 잘못 먹었어', '길을 잃었어']) { const { m, p, opened } = await mk(); await say(m, t); assert.match(asks(m), /1 1 9에 전화하세요\. 전화 앱을 열어 드릴까요/, t); assert.doesNotMatch(p.all(), /AI/, t); assert.deepEqual(opened, [], '여쭙기 전에 열지 않는다'); await say(m, '네'); assert.deepEqual(opened, ['전화'], t); }
  { const { m, p, opened } = await mk(); await all(m, '가슴이 너무 아파', '숨도 못 쉬겠어'); assert.deepEqual(opened, ['전화'], '또 급하다고 하시면 승낙이다'); assert.doesNotMatch(p.all(), /가운데 하나/); }
  { const { m, p, opened } = await mk(); await all(m, '가슴이 답답해', '아니요'); assert.deepEqual(opened, []); assert.match(p.all(), /열지 않을게요\. 급해지면 1 1 9 불러 줘라고/); assert.equal(m.pending, null); }
  { const { m, p } = await mk(); await say(m, '가스 냄새가 나'); assert.match(asks(m), /스위치를 만지지 마세요/); void p; }
  { const { p, m } = await mk({ over: { eyes: undefined, openApp: async () => assert.fail('컴퓨터에서 열지 않는다'), kind: 'desktop', full: undefined } }); await say(m, '넘어졌어'); assert.equal(m.pending, null); assert.match(p.all(), /1 1 9에 전화하세요/); assert.match(p.all(), /휴대폰으로 1 1 9에/); }
});
test('급한 말은 네, 아니요 물음보다 먼저지만, 보낼 글을 말씀하시는 중에는 그 글로 듣는다', async () => {
  { const { m } = await mk(); await say(m, '에스엠 엔터테인먼트가 뭐 하는 데야'); assert.match(asks(m), /AI를 연결/); await say(m, '가슴이 너무 아파'); assert.match(asks(m), /1 1 9/); await m.stop(); }
  { const { m, opened } = await mk(); await all(m, '엄마한테 카톡 보내 줘', '숨이 차'); assert.match(asks(m), /숨이 차, 이 글을/); assert.deepEqual(opened, []); await m.stop(); }
  { const { m, sent } = await mk({ ai: () => new Promise(() => {}) }); const h = m.hear('부산 가는 기차 찾아 줘'); await until(() => m.agent && sent.length); await say(m, '머리를 부딪쳤어'); assert.match(asks(m), /1 1 9/); assert.ok(!m.agent, '하던 일은 멈춘다'); await m.stop(); await h; }
});
test('급하지 않다고 하시면, AI가 있을 때는 그 말씀을 이어서 듣는다', async () => {
  const { m, p, sent } = await mk({ ai: () => done('부딪친 곳을 차갑게 해 주세요.') }); await all(m, '머리를 부딪쳤어', '아니요'); await until(() => /차갑게/.test(p.all())); assert.match(JSON.stringify(sent[0].msgs), /머리를 부딪쳤어/);
  { const { m: n, p: q, sent: s } = await mk({ ai: () => done() }); await all(n, '죽고 싶어'); assert.match(asks(n), /1 0 9에 전화하시면/); await say(n, '아니요'); assert.equal(s.length, 0); assert.match(q.all(), /언제든 다시 말씀해 주세요/); }
});

test('시각 없이 알림을 부탁하시면 몇 시인지 여쭙고, 시각만 답하셔도 이어서 맞춘다', async () => {
  for (const t of ['약 알림 맞춰 줘', '혈압약 알림 해 줘', '약 챙겨 줘', '약 먹을 시간 되면 알려 줘', '약 먹으라고 알려 줘', '병원 가라고 알려 줘', '알람 맞춰 줘', '깨워 줘', '모닝콜 해 줘', '타이머 맞춰 줘']) { const { m, p } = await mk(); await say(m, t); assert.match(p.all(), /몇 (시|분).*(드릴까요)/, t); assert.doesNotMatch(p.all(), /AI|못해요/, t); }
  { const { m, set } = await mk(); await all(m, '약 알림 맞춰 줘', '아침 여덟 시'); assert.match(asks(m), /^매일 오전 8시에 약 드시라고 알려 드릴까요/); await say(m, '네'); assert.equal(set[0].every, 'day'); assert.equal(new Date(set[0].at).getHours(), 8); assert.equal(set[0].say, '약 드실 시간이에요.'); }
  { const { m, set } = await mk(); await all(m, '혈압약 챙겨 줘', '저녁 7시요'); assert.match(asks(m), /^매일 오후 7시에 혈압약/); await say(m, '아니요'); assert.match(asks(m), /한 번만 울리는 알림이에요\. 오늘 오후 7시에/); await say(m, '네'); assert.equal(set.length, 1); assert.equal(set[0].every, null); }
  { const { m, set } = await mk(); await all(m, '알람 좀 맞춰 줘', '내일 아침 일곱 시'); assert.match(asks(m), /^내일 오전 7시에 알려 드릴까요/); await say(m, '네'); assert.equal(set.length, 1); }
  { const { m, set } = await mk(); await all(m, '타이머 맞춰 줘', '3분', '네'); assert.equal(set[0].at - AT, 180000); }
  { const { m, set } = await mk(); await all(m, '날씨 알림 해 줘', '아침 여덟 시', '네'); assert.equal(set[0].run, '오늘 날씨'); assert.equal(set[0].every, 'day'); }
});
test('다른 앱의 알림과 묻는 말은 약 알림으로 듣지 않는다', () => {
  for (const t of ['카톡 알림 맞춰 줘', '카톡 알림 설정해 줘', '은행 알림 해 줘', '택배 알림 해 줘', '알림 켜 줘', '알람 소리 키워 줘', '약 먹는 시간 알려 줘', '약 이름 알려 줘', '약속 챙겨 줘', '예약 챙겨 줘', '엄마한테 약 먹으라고 말해 줘', '딸한테 전화하라고 해 줘', '이름은 영희라고 알려 줘', '사람들이 뭐라고 하는지 알려 줘', '내릴 때 되면 깨워 줘', '대전역에서 깨워 줘', '비 오면 우산 챙기라고 알려 줘', '아들 오라고 해 줘']) assert.equal(untimed(t), null, t);
});
test('기본판에서는 그때 가서 못 읽을 카카오톡을 읽어 드린다고 약속하지 않는다', async () => {
  for (const [t, w] of [['매일 아침 8시에 카톡 읽어 줘', '카카오톡'], ['매일 아침 8시에 카톡 온 거 알려 줘', '카카오톡'], ['저녁 7시에 문자 읽어 줘', '문자']]) { const { m, p, set } = await mk(); await say(m, t); assert.match(asks(m), new RegExp(`^말로 기본판은 온 ${w}.? 읽지 못해요\\. 대신 .*시에 ${w} 확인하라고 알려 드릴까요\\?`), t); await say(m, '네'); assert.equal(set[0].run, null); assert.equal(set[0].say, `${w} 확인하라고 하셨어요.`); assert.equal(m.pending, null, '한 번만 여쭌다'); void p; }
  { const { m, set } = await mk({ over: { full: true, messages: { ready: async () => true, list: async () => [] } } }); await all(m, '매일 아침 8시에 카톡 읽어 줘', '네'); assert.equal(set[0].run, '카카오톡 읽어 줘', '전체판은 읽을 수 있으니 그대로'); }
  { const { m, set } = await mk({ over: { full: true, messages: { ready: async () => true, list: async () => [] } } }); await all(m, '저녁 7시에 문자 읽어 줘', '네'); assert.equal(set[0].run, '문자 읽어 줘', '문자를 부탁하셨으면 문자다'); }
});
