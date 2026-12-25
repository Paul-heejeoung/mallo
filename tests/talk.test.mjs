// 부탁을 알아듣고 답하는 말. AI가 없는 기본판 휴대폰에서도 "못 해요"로 끝나지 않고 다음 길을 드리는지 본다.
import test from 'node:test'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs'; import { urgent, advice } from '../core/urgent.js'; import { untimed } from '../core/alarms.js'; import { mask, Vault } from '../core/privacy.js';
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
test('급한 말은 사투리로 하셔도, 말이 조금 달라도 알아듣는다', () => {
  for (const t of ['가슴이 마이 아프다', '가심이 답답혀', '가슴이 쥐어짜듯이 아파', '심장이 너무 빨리 뛰어', '숨을 쉴 수가 없어', '아기가 숨을 안 쉬어', '넘어져서 못 일나겄다', '넘어졌는데 일어날 수가 없어', '화장실에서 미끄러졌어', '계단 내려오다가 넘어졌어', '화분 옮기다가 넘어졌어', '허리를 다쳐서 못 움직이겠어', '한쪽 팔에 힘이 없어', '말이 어눌해', '정신을 잃었어', '피가 철철 나', '칼에 찔렸어', '뜨거운 국에 데었어', '까스 냄새가 나', '부엌에 불 붙었어', '콘센트에서 불꽃이 튀어', '목에 뭐가 걸렸어', '아이가 동전을 삼켰어', '다른 약을 먹었어', '약을 두 번 먹었는데 괜찮을까', '엘리베이터에 갇혔어', '화장실 문이 안 열려서 갇혔어', '차에 치였어', '교통사고 났어', '개한테 물렸어', '여기가 어딘지 모르겠어', '아파 죽을 것 같아', '응급실 가야 될 것 같아']) assert.equal(urgent(t)?.to, '119', t);
  for (const t of ['누가 집에 들어왔어', '모르는 남자가 따라와', '누가 문을 따고 있어', '남편이 자꾸 때려', '신고해 줘']) assert.equal(urgent(t)?.to, '112', t); for (const t of ['죽는 게 나을 것 같아', '죽고 싶은 생각이 들어']) assert.equal(urgent(t)?.to, '109', t);
  assert.match(advice(urgent('엘리베이터에 갇혔는데 어떡해')), /억지로 열지 마시고.*비상 호출 버튼.*1 1 9에/);
});
test('사람이 아니라 물건이나 동물 이야기면, 다친 데가 없다고 하시면 급한 말로 듣지 않는다', () => {
  for (const t of ['물 떨어졌어', '냉장고에 물 떨어졌어', '휴대폰 물에 빠졌는데 어떡해', '리모컨 침대에서 떨어졌어', '화분 넘어졌어', '물컵 엎어졌어', '태풍에 나무 쓰러졌대', '강아지 다쳤어', '강아지가 비누 먹었어', '고양이가 베란다에 갇혔어', '은행 전산이 마비됐대', '담배 연기가 들어와', '목에 스카프 걸렸어', '넘어졌는데 안 다쳤어', '넘어졌는데 괜찮아', '하루에 약 두 번 먹었어', '오늘 약 두 번 먹었어', '엄마 약 드셨어', '허리가 너무 아파', '이가 아파 죽겠어', '배고파서 쓰러지겠어', '감동받아서 가슴이 터질 것 같아', '딸이 보고 싶어서 가슴이 아파', '손주가 말을 안 들어', '화면이 안 움직여', '이거 다 끝내고 싶어', '누가 자꾸 전화해', '택배 분실 신고해 줘', '산불 났어', '안경 어디 있는지 모르겠어', '사우나 40도야']) assert.equal(urgent(t), null, t);
});
test('119를 여쭙는 중에 괜찮아졌다고 하시면 열지 않는다', async () => {
  for (const t of ['괜찮아졌어', '이제 안 아파', '그 정도는 아니야', '급한 건 아니야']) { const { m, p, opened } = await mk(); await all(m, '가슴이 너무 아파', t); assert.deepEqual(opened, [], t); assert.equal(m.pending, null, t); assert.match(p.all(), /열지 않을게요/, t); }
  { const { m, p, opened } = await mk(); await say(m, '가슴이 너무 아파'); m.hear('괜찮아').catch(() => {}); await until(() => /헷갈려요/.test(p.all())); assert.deepEqual(opened, [], '사양인지 승낙인지 모르면 되묻는다'); assert.ok(m.pending); await m.stop(); }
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
test('기본판: AI를 이어도 못 하는 일에 AI를 권하지 않고, 까닭과 다음 길을 드린다', async () => {
  const WAY = { '에어컨 켜 줘': /기본판은 에어컨을 켜고 끄지 못해요\. 전체판에서는 돼요.*어느 앱을 열까요/, '확인 눌러 줘': /확인 버튼을 찾아 두 번 탭하세요.*전체판은 대신 눌러/, '알림 온 거 읽어 줘': /알림은 읽지 못해요.*알림창이 열려요/, '와이파이 연결해 줘': /설정의 연결 안에 있어요\. 설정을 열어 드릴까요/, '부재중 전화 있어?': /최근 기록에 있어요\. 전화 앱을 열어 드릴까요/, '아래로 내려 줘': /두 손가락으로 위로 쓰세요/, '유튜브에서 이미자 노래 틀어 줘': /이미자 노래라고 찾으시면 돼요\. 유튜브를 열어/, '아들한테 십만 원 보내 줘': /돈을 보내는 일은.*은행 앱은 열어/, '사진 찍어 줘': /카메라 앱을 열어 드릴까요/, '전화 끊어 줘': /두 손가락으로 두 번 탭/, '화면이 멈췄어': /두 손가락으로 쓸어야/, '톡백 꺼졌어': /함께 3초쯤/, '약 먹었나 모르겠어': /알지 못해요.*약국에 물어보세요/, '바코드 읽어 줘': /카메라로 읽어 줘라고/, '카톡 왜 안 돼': /전체판에서는 돼요.*담아 드려요/, '이 화면 뭐야': /톡백이 읽어 드려요/, '딸한테 연락해 줘': /전화와 카카오톡 가운데 무엇으로/ };
  for (const [t, re] of Object.entries(WAY)) { const { m, p } = await mk(); await say(m, t); assert.match(p.all(), re, t); assert.doesNotMatch(p.all(), /AI/, t); await m.stop(); }
  { const { m, opened } = await mk(); await all(m, '에어컨 켜 줘', '엘지'); assert.deepEqual(opened, ['씽큐']); }
  { const { m, p, opened } = await mk(); await all(m, '와이파이 연결해 줘', '아니요'); assert.deepEqual(opened, []); assert.match(p.all(), /네, 열지 않을게요/); }
  { const { m, p } = await mk({ has: () => false }); await all(m, '부재중 전화 있어?', '네'); assert.match(p.all(), /전화 앱을 찾지 못했어요/); }
  { const { m, set } = await mk(); await say(m, '내일 아침 7시에 에어컨 켜 줘'); assert.match(asks(m), /^시간에 맞춰 에어컨을 켜는 것은 제가 하지 못해요\. 대신 내일 오전 7시에 에어컨 켜라고 알려 드릴까요/); await say(m, '네'); assert.match(set[0].say, /에어컨/); }
  { const { m, p, sent } = await mk({ ai: () => done('했어요.') }); await say(m, '에어컨 켜 줘'); assert.equal(sent.length, 0, 'AI가 있어도 헛일을 시키지 않는다'); assert.match(p.all(), /켜고 끄지 못해요/); await m.stop(); }
  { const { m, p } = await mk({ over: { full: true, phone: { ready: async () => true, onNav() {} }, messages: { ready: async () => true, list: async () => [] } } }); await say(m, '에어컨 켜 줘'); assert.doesNotMatch(p.all(), /기본판/); await m.stop(); }
});
test('기본판: 비슷하지만 다른 부탁은 가로채지 않는다', async () => {
  const { what } = await import('../core/basic.js');
  for (const t of ['안과 예약해 줘', '밥솥 예약해 줘', '이상한 전화가 왔어', '에어컨 추천해 줘', '불고기 만드는 법', '노래 제목 알려 줘', '근처 치과 전화번호 찾아 줘', '기차표 예매해 줘', '와이파이 비밀번호가 뭐야', '카카오톡 열어 줘', '약 먹는 법 알려 줘', '티비에서 뭐 해', '톡백 사용법', '엄마한테 불 꺼 달라고 카톡 보내 줘', '음악 앱 열어 줘', '커피는 하루에 몇 잔까지 괜찮아', '국민은행 열어 줘']) assert.equal(what(t), null, t);
});
test('기본판: 카카오톡에 담을 글을 고치고, 그만두고, 여러 말로 승낙하신다', async () => {
  { const { m, shared } = await mk(); await all(m, '엄마한테 여섯 시에 간다고 카톡 보내 줘', '네 보내 줘'); assert.deepEqual(shared, [['com.kakao.talk', '여섯 시에 간다']]); }
  { const { m, shared, p } = await mk(); await all(m, '엄마한테 여섯 시에 간다고 카톡 보내 줘', '아니 여덟 시로 바꿔'); assert.match(asks(m), /아직 보내지 않았어요\. 엄마에게 뭐라고/); await say(m, '여덟 시에 갈게'); assert.match(asks(m), /^여덟 시에 갈게, 이 글을 카카오톡에 담을까요/); await say(m, '네'); assert.deepEqual(shared, [['com.kakao.talk', '여덟 시에 갈게']]); assert.match(p.all(), /엄마를 찾아 고르고/); }
  { const { m, shared, p } = await mk(); await all(m, '엄마한테 지금 간다고 카톡 보내 줘', '아니 아빠한테', '네'); assert.deepEqual(shared.length, 1); assert.match(p.all(), /아빠를 찾아 고르고/); }
  for (const t of ['안 보낼래', '나중에 할게', '아니야 됐어', '그냥 안 할래']) { const { m, shared, p } = await mk(); await all(m, '엄마한테 카톡 보내 줘', t); if (m.pending) { assert.match(asks(m), /보내 달라는 말씀이세요/, t); await say(m, '아니요'); } assert.deepEqual(shared, [], t); assert.match(p.all(), /네, 보내지 않았어요/, t); assert.equal(m.pending, null, t); }
  { const { m, shared } = await mk(); await all(m, '카톡 보내 줘', '엄마한테 늦는다고 보내 줘'); assert.match(asks(m), /^늦는다, 이 글을/, '이름을 여쭸는데 부탁을 통째로 하셨다'); await say(m, '아니요'); assert.deepEqual(shared, []); }
  { const { m } = await mk(); await all(m, '카톡 보내 줘', '딸'); assert.match(asks(m), /딸에게 뭐라고 보낼까요/); await m.stop(); }
  { const { m, p } = await mk({ over: { share: async () => false } }); await all(m, '엄마한테 지금 간다고 카톡 보내 줘', '네'); assert.match(p.all(), /카카오톡이 없어서 열지 못했어요\. 문자로 보내시려면/); }
});
test('기본판: 온 카톡, 문자, 인증번호를 물으시면 그 앱을 열어 드릴지 여쭙는다', async () => {
  for (const [t, app] of [['카톡 온 거 읽어 줘', '카카오톡'], ['문자 온 거 읽어 줘', '메시지'], ['인증번호 뭐라고 왔어', '메시지'], ['딸한테 늦는다고 문자 보내 줘', '메시지']]) { const { m, opened, p } = await mk(); await say(m, t); assert.match(asks(m), /열어 드릴까요\?/, t); assert.doesNotMatch(p.all(), /AI/, t); await say(m, '네'); assert.deepEqual(opened, [app], t); }
});
test('전체판과 기본판, 처음이라 모르겠다는 말', async () => {
  { const { m, p } = await mk(); await say(m, '전체판이 뭐야'); assert.match(asks(m), /지금 쓰시는 것은 말로 기본판이에요\. 전체판은 카카오톡과 문자를 읽고.*설치 방법을 열어 드릴까요/); const url = []; m.platform.openUrl = async (u) => { url.push(u); }; await say(m, '네'); assert.match(url[0], /^https:\/\/.*install\.html#android$/); assert.doesNotMatch(p.all(), /AI/); }
  { const { m, p } = await mk({ over: { full: true, messages: { ready: async () => true, list: async () => [] } } }); await say(m, '기본판이랑 뭐가 달라'); assert.match(p.all(), /지금 쓰시는 것이 말로 전체판이에요/); assert.equal(m.pending, null); }
  for (const t of ['처음이라 잘 모르겠어', '어떻게 하는 거야', '뭘 할 수 있는지 모르겠어', 'AI 없이 뭐 할 수 있어']) { const { m, p } = await mk(); await say(m, t); assert.match(p.all(), /말로 시키시면 대신 해 드려요/, t); assert.equal(m.pending, null); await say(m, '끝까지 읽어 줘'); assert.match(p.all(), /엄마한테 지금 간다고 카톡 보내 줘라고/, t); assert.doesNotMatch(p.all(), /연결할까요|에어컨|앱 조작/, t); assert.equal(m.pending, null); }
  { const { m, p } = await mk({ over: { full: true, phone: { ready: async () => true, onNav() {} }, messages: { ready: async () => true, list: async () => [] } } }); await say(m, '처음이라 잘 모르겠어'); assert.match(p.all(), /말로 시키시면/); assert.doesNotMatch(p.all(), /담아 드려요/); }
});
test('이 기기에서 안 되는 일을 된다고 하지 않는다', async () => {
  { const { m, p } = await mk(); await say(m, '엄마가 돌아가셨어'); assert.match(p.all(), /마음이 많이 힘드시겠어요.*카카오톡으로 보낼 글을 담아/); assert.doesNotMatch(p.all(), /문자를 보내|AI/); }
  { const { m, p } = await mk(); await all(m, '에스엠 엔터테인먼트가 뭐 하는 데야', '아니요'); assert.match(p.all(), /시간, 날씨, 뉴스, 앱 열기, 알림 맞추기, 종이 읽기는 지금도/); assert.doesNotMatch(p.all(), /카카오톡 읽고/); }
  { const { m, p } = await mk({ ai: () => done() }); await all(m, 'AI 연결 끊어 줘', '네'); assert.match(p.all(), /연결을 끊었어요\. 날씨나 종이 읽기 같은/); }
  { const { m, p } = await mk({ over: { calendar: { list: async () => { throw new Error('달력을 볼 수 있는 권한이 없습니다.'); }, add: async () => {} } } }); await say(m, '오늘 일정 알려 줘'); assert.match(p.all(), /물으면 허용을 눌러 주세요.*캘린더를 허용으로/); assert.doesNotMatch(p.all(), /문제가 생겼어요|없습니다/); }
});
test('AI를 연결할지 여쭙는 중에 하신 새 부탁은 그 일로 넘어간다', async () => {
  for (const [t, re] of [['내일 아침 8시에 약 먹으라고 알려 줘', /내일 오전 8시에/], ['약 알림 맞춰 줘', /몇 시에 알려 드릴까요/], ['맞춰 둔 알림 알려 줘', /맞춰 둔 알림이 없어요/], ['에어컨 켜 줘', /켜고 끄지 못해요/]]) { const { m, p } = await mk(); await say(m, '에스엠 엔터테인먼트가 뭐 하는 데야'); assert.match(asks(m), /AI를 연결/); p.clear(); await say(m, t); assert.match(p.all(), re, t); assert.doesNotMatch(p.all(), /AI/, t); await m.stop(); }
});
test('지폐는 글자로 알아보고, 값이 적힌 종이를 돈으로 듣지 않는다', async () => {
  const { money, wantsMoney } = await import('../core/eyes.js'), F = (...l) => ({ light: 120, lines: l.map((t, i) => ({ t, a: 0, x: 0.2, y: 0.2 + i / 10, w: 0.4, h: 0.05 })) });
  for (const t of ['이 돈 얼마야', '이거 얼마짜리 지폐야', '이거 오만 원짜리 맞아?']) assert.ok(wantsMoney(t), t); for (const t of ['이거 얼마야', '돈 얼마 들어', '통장에 돈 얼마 있어', '돈 보내 줘']) assert.ok(!wantsMoney(t), t);
  assert.deepEqual(money(['한국은행', '오만원', '50000']), ['오만 원']); assert.deepEqual(money(['BANK OF KOREA', '1000 WON']), ['천 원']); assert.equal(money(['두부 5,000원', '합계 10,000원']), null);
  const cam = (f) => ({ open: async () => ({}), close: async () => {}, light: async () => {}, frame: async () => f });
  { const { m, p } = await mk({ over: { eyes: cam(F('한국은행', '만원', '10000')) } }); await say(m, '이 돈 얼마야'); assert.match(p.all(), /만 원짜리 지폐 같아요\. 글자만 보고 하는 말이라 틀릴 수 있어요/); assert.doesNotMatch(p.all(), /AI/); }
});
test('말이 너무 빠르다, 길다, 돈이 드냐는 말과 라면 3분', async () => {
  { const { m, p } = await mk({ over: { reader: undefined } }); const was = m.speaker.rate; await say(m, '목소리가 너무 빨라'); assert.ok(m.speaker.rate < was); assert.match(p.all(), /천천히 말할게요/); }
  { const { m } = await mk(); await say(m, '너무 길어'); assert.equal(m.speaker.length, 'short'); }
  for (const t of ['무료야?', '이거 돈 나가?', '공짜예요?']) { const { m, p } = await mk(); await say(m, t); assert.match(p.all(), /기본 기능은 무료예요/, t); assert.doesNotMatch(p.all(), /연결할까요/, t); }
  { const { m } = await mk(); await say(m, '라면 3분 재 줘'); assert.match(asks(m), /오전 9시 15분에 알려 드릴까요/); await m.stop(); }
});
test('문을 여는지 묻는 말은 앱 열기로 듣지 않는다', async () => {
  const { fits } = await import('../core/fits.js'), { appIn } = await import('../core/skills.js');
  for (const t of ['국립중앙도서관 내일 열어?', '국립중앙도서관 내일 열어', '우체국 토요일에 열어?', '이마트 지금 열어?', '이마트 몇 시까지 열어', '은행 내일 열어요?', '은행 언제 열어', '수원역 약국 지금 열어', '이마트 아홉 시에 열어']) assert.equal(fits('open_app', t), false, t);
  for (const t of ['유튜브 열어', '지금 유튜브 열어', '카카오톡 열어 줘', '유튜브 지금 열어 줘', '오늘의집 열어', '내일 배움 카드 열어 줘']) assert.equal(fits('open_app', t), true, t);
  assert.equal(appIn('지금 유튜브 열어'), '유튜브'); assert.equal(appIn('유튜브 지금 열어 줘'), '유튜브'); assert.equal(appIn('유튜브 앱 좀 열어 줘'), '유튜브');
  for (const t of ['국립중앙도서관 내일 열어?', '약국 열어?']) { const { m, sent, opened } = await mk({ ai: () => done('내일은 쉬어요.'), has: (n) => n === '유튜브' }); await say(m, t); assert.equal(sent.length, 1, t); assert.deepEqual(opened, []); }
  { const { m, sent, opened } = await mk({ ai: () => done(), has: (n) => n === '유튜브' }); await say(m, '유튜브 열어'); assert.deepEqual(opened, ['유튜브']); assert.equal(sent.length, 0); }
});
test('받는 분 앞에 다른 부탁이 붙은 말, 때맞춰 보내 달라는 말', async () => {
  const { parse } = await import('../core/messages.js');
  for (const t of ['내일 부산 가는 기차 시간 찾아서 딸한테 카톡 보내 줘', '저녁 6시에 딸한테 카톡 보내 줘', '저녁 먹고 딸한테 카톡 보내 줘']) assert.equal(parse(t), null, t);
  for (const [t, who, text] of [['민서 엄마한테 카톡 보내 줘', '민서 엄마', null], ['은서 아빠한테 늦는다고 카톡 보내 줘', '은서 아빠', '늦는다'], ['도착했다고 딸한테 카톡 보내 줘', '딸', '도착했다']]) { const r = parse(t); assert.equal(r.who, who, t); assert.equal(r.text, text, t); }
  const { m, set } = await mk(); await say(m, '저녁 6시에 딸한테 밥 먹자고 카톡 보내 줘'); assert.match(asks(m), /^시간에 맞춰 보내는 것은 제가 하지 못해요\. 대신 오늘 오후 6시에 딸한테 밥 먹자고 카톡 보내라고 알려 드릴까요/); await say(m, '네'); assert.match(set[0].say, /딸한테 밥 먹자고 카톡 보내라고/);
  { const { m: n, p } = await mk({ ai: () => done('했어요.') }); await say(n, '딸한테 여섯 시에 간다고 카톡 보내 줘'); assert.match(asks(n), /^여섯 시에 간다, 이 글을/, '글 속의 시각은 보낼 때가 아니다'); void p; await n.stop(); }
});
test('오래 걸리는 일은 2초 뒤에 무엇을 하는지 먼저 말하고, 그다음부터는 뜸하게 말한다', async () => {
  const step = (note) => call('web_search', { query: '기차', note }), web = { open: async () => ({ title: '찾은 글', items: [] }) };
  const run = async (slow, reader) => { const { m, p } = await mk({ over: { web }, ai: async (_, i) => { if (i > 1) await wait(slow); return i === 1 ? step('기차 시간을 찾고 있어요') : i === 2 ? step('표를 하나씩 보고 있어요') : done('첫 기차는 5시 13분이에요.'); } }); assert.equal(m.firstMs, 2000); m.firstMs = 100; m.speaker.reader = !!reader; await say(m, '부산 가는 기차 찾아 줘'); await until(() => /5시 13분/.test(p.all() + JSON.stringify(p.events))); return p; };
  assert.deepEqual((await run(160)).spoken, ['네, 해 볼게요.', '기차 시간을 찾고 있어요', '첫 기차는 5시 13분이에요.'], '두 번째 진행은 9초가 지나야 말한다');
  assert.deepEqual((await run(5)).spoken, ['네, 해 볼게요.', '첫 기차는 5시 13분이에요.'], '금방 끝나는 일에는 말을 보태지 않는다');
  assert.deepEqual((await run(160, true)).events.filter((e) => e.type === 'announce').map((e) => e.text), ['네, 해 볼게요.', '기차 시간을 찾고 있어요'], '화면 낭독기로 들으시면 초점을 옮기지 않고 알린다');
});
/** 웹에서 찾아보고 답하는 AI. page: 본 화면, end: 마지막 답 */
const PENSION = '18세부터 64세까지는 기초급여로 최대 월 349,700원을 받아요.', seek = (end, { page = {}, first = [call('web_search', { query: '장애인연금' })] } = {}) => ({
  web: { open: async () => ({ title: '복지로', url: 'https://www.bokjiro.go.kr/x', items: [{ id: 1, role: '글', label: '장애인연금 안내' }], ...page }), look: async () => ({ title: '복지로', url: 'https://www.bokjiro.go.kr/x', items: [], ...page }), show: async () => {}, hide: async () => {} },
  ai: () => { let n = 0; return () => { n++; return first[n - 1] ?? end; }; } });
const GUIDE = done('장애인연금은 장애 정도가 심한 분이 받아요.', { details: [PENSION, '부가급여까지 더하면 최대 43만 원이에요.'] });
const seen = async (end, o = {}, ask = '장애인연금 안내를 쉬운 말로 풀어 줘') => { const s = seek(end, o), x = await mk({ over: { web: s.web, ...o.over }, ai: s.ai() }); await say(x.m, ask); await until(() => x.m.pending || !x.m.busy); return x; };
test('웹에서 누구나 보는 안내를 찾아본 답은, 장애 정도나 연금 같은 낱말 때문에 여쭙거나 금액을 가리지 않는다', async () => {
  { const { m, p } = await seen(GUIDE); assert.equal(m.pending, null); assert.match(p.all(), /장애 정도가 심한 분이 받아요/); await say(m, '다음'); assert.match(p.all(), /349,700원/); assert.doesNotMatch(p.all(), /가린|혼자/); }
  { const { m, p } = await seen(done('담당자는 010-1234-5678이고, 급여는 월 349,700원이에요.')); assert.match(asks(m), /전화번호/); assert.doesNotMatch(asks(m), /금액/); await say(m, '같이 있어요'); assert.match(p.all(), /담당자는 가린 전화번호이고, 급여는 월 349,700원/); } // 번호는 그대로 가린다
  { const { m, p } = await seen(done('행복치과 전화번호는 0507-1315-7177이에요.')); assert.equal(m.pending, null); assert.match(p.all(), /0 5 0 7, 1 3 1 5, 7 1 7 7이에요/); }
});
test('웹 화면을 다시 읽기만 한 공개 답은 본인 것으로 보지 않는다', async () => {
  const { m, p } = await seen(done(PENSION), { first: [call('web_search', { query: '장애인연금' }), call('web_look', {})] }); assert.equal(m.pending, null); assert.match(p.all(), /349,700원/);
});
test('웹에서 본 답이라도 본인 것이 섞였을 수 있으면 지금처럼 여쭙고 가린다', async () => {
  const own = async (x, why) => { assert.match(asks(x.m), /개인|금액/, why); assert.doesNotMatch(x.p.all(), /349,700/, why); await x.m.stop(); };
  await own(await seen(done(PENSION, { private: true })), 'AI가 개인 이야기라고 했다');
  await own(await seen(done(PENSION), { first: [] }), '웹을 보지 않은 답');
  await own(await seen({ content: PENSION }), 'AI가 개인 이야기인지 밝히지 않았다');
  await own(await seen(done(PENSION), { page: { items: [{ id: 1, role: '링크', label: '로그아웃' }] } }), '로그인되어 있는 화면');
  await own(await seen(done(PENSION), {}, '내 월급이 200만 원인데 장애인연금 받을 수 있어?'), '부탁하신 말에 본인 돈 이야기가 있다');
  await own(await seen(done(`[가림:전화번호1]로 오신 분, ${PENSION}`)), '가려 둔 번호가 든 답');
  await own(await seen(done(PENSION), { first: [call('web_search', { query: '연금' }), call('web_type', { id: 1, text: '홍길동' })], page: { items: [{ id: 1, role: '입력칸', label: '이름' }], }, over: {} }), '찾기 칸이 아닌 곳에 적었다');
  const x = await seen(done(PENSION), { first: [call('web_search', { query: '연금' }), call('handoff', { what: '로그인해 주세요.' })] }); assert.match(asks(x.m), /직접 하실 차례/); await say(x.m, '다 했어요'); await until(() => /개인|금액/.test(asks(x.m))); assert.doesNotMatch(x.p.all(), /349,700/); await x.m.stop();
  assert.deepEqual(await x.p.store.get('web.own'), ['bokjiro.go.kr'], '로그인하신 홈페이지는 다음에도 본인 것으로 본다');
  { const s = seek(done(PENSION)), y = await mk({ over: { web: s.web }, ai: s.ai() }); await y.p.store.set('web.own', ['bokjiro.go.kr']); await say(y.m, '장애인연금 안내해 줘'); await until(() => y.m.pending || !y.m.busy); await own(y, '전에 로그인하신 홈페이지'); }
});
test('로그아웃이 메뉴 속에 숨은 화면에서도, 로그인하신 티가 나거나 본인 돈과 건강을 말하면 여쭙고 가린다', async () => {
  const pg = (title, ...l) => ({ title, url: 'https://www.bank.example/a', items: l.map((label, i) => ({ id: i + 1, role: '글', label })) });
  for (const [page, end, out] of [[pg('내 연금', '마이페이지', '예상 연금 월 612,300원'), '예상 연금은 월 612,300원이에요.', /612,300/], [pg('연금', '박희정님', '이번 달 325,000원'), '이번 달 연금은 325,000원이에요.', /325,000/], [{ ...pg('연금', '이번 달 325,000원'), url: 'https://m.nps.example/mypage/list' }, '이번 달 연금은 325,000원이에요.', /325,000/],
    [pg('전체 계좌', '잔액 1,234,000원'), '통장 잔액은 1,234,000원이에요.', /1,234,000/], [pg('조회', '커피 4,500원'), '카드로 4,500원 결제하셨어요. 연금 통장이에요.', /4,500/], [pg('진료', '고혈압'), '지난달에 고혈압 약을 처방받으셨어요.', /고혈압/], [pg('검진', '당뇨 의심'), '검사 결과 당뇨가 의심된대요.', /당뇨/]]) {
    const { m, p } = await seen(done(end), { page }); assert.match(asks(m), /금액|개인적인/, end); assert.doesNotMatch(p.all(), out, end); await m.stop(); }
  for (const [page, end] of [[pg('장애인연금', '로그인', '마이페이지', '기초급여'), PENSION], [pg('근로장려금', '회원가입', '최대 330만 원'), '근로장려금은 최대 330만 원이고, 신청하면 석 달 안에 입금돼요.'], [pg('당뇨 식사', '로그인'), '당뇨가 있으면 단 음료를 줄이는 것이 좋대요.']]) { const { m, p } = await seen(done(end), { page }); assert.equal(m.pending, null, end); assert.doesNotMatch(p.all(), /가린|혼자/, end); }
});
test('안심번호는 사람의 번호로 보고 가린다. 누구나 보는 글에 적힌 가게 번호만 그대로 읽는다', async () => {
  for (const t of ['0507-1234-5678', '0504-123-4567', '050-7123-4567', '0507 1234 5678', '050712345678']) { assert.equal(mask(`받는 분 ${t}입니다`).text, '받는 분 가린 전화번호입니다', t); assert.match(new Vault().redact(t), /^\[가림:전화번호1\]$/, t); assert.equal(mask(t, true).text, t); }
  assert.equal(mask('0506-01-123456으로', true).text, '가린 계좌번호로'); assert.equal(mask('농협 0507-1234-5678', true).text, '농협 가린 계좌번호', '은행 이름 뒤에서는 계좌번호일 수 있다'); assert.equal(mask('잔액 53,000원', true).text, '잔액 가린 금액');
  const list = [{ id: 'm|택배', app: '메시지', kind: 'sms', who: '한진택배', group: false, fresh: true, canReply: false, items: [{ from: '한진택배', text: '오늘 도착합니다. 기사 0507-1234-5678', time: AT - 60000 }] }], { m, p } = await mk({ over: { full: true, messages: { ready: async () => true, list: async () => list } } });
  await say(m, '문자 읽어 줘'); if (m.pending) await say(m, '같이 있어요'); assert.doesNotMatch(p.all(), /5678|5 6 7 8/); assert.match(p.all(), /가린 전화번호/);
});
test('이어서 하신 부탁: 앞에서 본인 이야기를 했으면 가리고, 안내만 들으셨으면 그대로 읽는다', async () => {
  const go = async (one) => { const s = seek(null), l = [...one, call('web_search', { query: '연금' }), done(PENSION)]; let n = 0; const x = await mk({ over: { web: s.web }, ai: () => l[n++] }); await say(x.m, '연금 이야기 좀 찾아 줘'); await until(() => x.m.pending || !x.m.busy); if (x.m.pending) await say(x.m, '같이 있어요'); x.p.clear(); await say(x.m, '그럼 얼마나 받아?'); await until(() => x.m.pending || !x.m.busy); return x; };
  { const x = await go([call('web_search', { query: '연금' }), GUIDE]); assert.equal(x.m.pending, null); assert.match(x.p.all(), /349,700원/); }
  { const x = await go([done('잔액 53만 원이 입금됐어요.', { private: true })]); assert.doesNotMatch(x.p.all(), /349,700/); await x.m.stop(); }
});
test('번호를 가리면 뒤에 붙은 토씨도 맞춘다', () => {
  for (const [a, b] of [['010-1234-5678이라고 해요', '가린 전화번호라고 해요'], ['010-1234-5673으로 거세요', '가린 전화번호로 거세요'], ['번호는 010-1234-5678이에요.', '번호는 가린 전화번호예요.'], ['계좌 110-234-567893은 제 거예요', '계좌 가린 계좌번호는 제 거예요'], ['통장에 53만 원이 입금됐어요', '통장에 가린 금액이 입금됐어요'], ['통장에서 53만원이체했어요', '통장에서 가린 금액이체했어요']]) assert.equal(mask(a).text, b);
});
test('적어 달라고 하신 것은 AI 없이 다시 읽어 드리고, 적어 둔 것이 없을 때만 AI에게 넘긴다', async () => {
  const { wants } = await import('../core/memory.js'), ab = '두부하고 계란 사야 된다\n기차는 늘 창가 자리';
  for (const t of ['적어 둔 거 읽어 줘', '내가 적어 놓은 거 뭐야', '메모해 둔 거 알려 줘']) assert.deepEqual([wants(t, ab)?.do, wants(t, '', true), wants(t)?.do], ['list', null, 'list'], t);
  for (const t of ['뭐 사야 된다고 했지', '내가 뭐 산다고 했더라', '장 볼 거 뭐야']) assert.deepEqual(wants(t, ab)?.hit, ['두부하고 계란 사야 된다'], t);
  for (const t of ['종이에 적어 둔 거 읽어 줘', '뭐 사면 좋을까', '선물 뭐 사야 돼', '문자 적어 둔 거 읽어 줘']) assert.equal(wants(t, ab), null, t);
  const { m, p } = await mk(); await all(m, '두부하고 계란 사야 된다고 적어 줘', '뭐 사야 된다고 했지'); assert.match(p.all(), /적어 두신 것은, 두부하고 계란 사야 된다\./); assert.doesNotMatch(p.all(), /AI/); assert.equal(m.pending, null, '장 볼 것에 혼자 계신지 여쭙지 않는다');
  { const { m: n, p: q } = await mk(); await say(n, '적어 둔 거 읽어 줘'); assert.match(q.all(), /아직 기억해 둔 것이 없어요/); assert.equal(n.pending, null); }
});
test('신호등과 차는 AI가 있어도 봐 드리지 않는다', async () => {
  const { cross } = await import('../core/urgent.js');
  for (const t of ['신호등 무슨 색이야', '신호등 바뀌었어?', '신호 바뀌었나 봐 줘', '지금 파란불이야?', '길 건너도 돼?', '지금 건너도 돼', '횡단보도 건너도 될까', '차 오는지 봐 줘']) assert.match(cross(t) ?? '', /음향신호기를 쓰시거나, 옆에 계신 분께/, t);
  for (const t of ['신호등 색깔 순서 알려 줘', '신호등은 누가 만들었어', '길 건너편에 뭐 있어', '신호가 안 잡혀', '신호 어때', '차 와', '신호등 고장 신고해 줘', '파란불 켜진 버튼 뭐야']) assert.equal(cross(t), null, t);
  const { m, p, sent } = await mk({ ai: () => done() }); await say(m, '신호등 무슨 색이야'); assert.equal(sent.length, 0); assert.match(p.all(), /늦거나 틀리면 다치실 수 있어요/);
});
test('기본판에서 AI를 이어도 못 하는 일을 더 알아듣는다', async () => {
  for (const [t, re] of [['세탁기 다 됐나 봐 줘', /세탁기가 어떤지 보지 못해요.*어느 앱을 열까요/], ['에어컨 앱 열어 줘', /^엘지 씽큐나 삼성 스마트싱스 앱은/], ['에어컨 켜져 있어?', /에어컨이 어떤지 보지 못해요/], ['보이스톡 해 줘', /보이스톡과 페이스톡은.*카카오톡 앱을 열어 드릴까요/], ['전화번호 저장해 줘', /전화번호는.*연락처 앱을 열어 드릴까요/], ['말로 지워 줘', /말로를 지우는 것은.*맞춰 둔 알림과 기억한 것도 없어져요.*설정을 열어 드릴까요/], ['사진 찍고 싶어', /카메라 앱을 열어 드릴까요/], ['딸 불러 줘', /전화와 카카오톡 가운데/]])
    for (const ai of [null, () => done()]) { const { m, sent } = await mk({ ai }); await say(m, t); assert.match(asks(m), re, t); assert.equal(sent.length, 0, t); await m.stop(); }
  { const { m, p } = await mk(); await say(m, '톡백이 이상해'); assert.match(p.all(), /휴대폰을 껐다 켜시면/); assert.doesNotMatch(p.all(), /톡백을 끄|AI/); }
  { const { m, p, sent } = await mk({ ai: () => done('네.') }); for (const t of ['불 켜져 있어?', '노래 불러 줘', '밥 다 됐어', '안과 예약해 줘']) await say(m, t); assert.equal(sent.length, 4, p.all()); }
});
test('무슨 때인지만 말씀하시고 알려 달라고 하셔도 알림으로 듣는다. 곳을 묻는 말은 아니다', async () => {
  const { parse } = await import('../core/alarms.js');
  for (const [t, s] of [['열 시에 드라마 하는데 알려 줘', '드라마 한다고'], ['세 시에 병원 가야 하는데 알려 줘', '병원 가야 한다고'], ['내일 아침 9시에 약속 있는데 알려 줘', '약속 있다고'], ['세 시에 버스 오는데 알려 줘', '버스 온다고']]) assert.equal(parse(t, AT)?.say, `${s} 하셨어요.`, t);
  for (const t of ['밤 열 시에 하는데 알려 줘', '밤 열 시에도 하는 데 알려 줘', '저녁 7시에 축구 하는데 누가 이기는지 알려 줘', '지금 세 시인데 날씨 알려 줘', '약국 있는데 알려 줘', '주차 되는데 알려 줘', '병원 가야 하는데 알려 줘', '내일 부산 가는데 알려 줘']) assert.equal(parse(t, AT) ?? untimed(t), null, t);
  const x = await mk(); await all(x.m, '내일 병원 가는 날인데 알려 줘', '아침 여덟 시'); assert.match(asks(x.m), /내일 오전 8시에 병원 가는 날이라고 알려 드릴까요/); await say(x.m, '네'); assert.equal(x.set[0]?.say, '병원 가는 날이라고 하셨어요.'); assert.equal(new Date(x.set[0].at).getDate(), 29);
});
test('앞에 누가 있는지, 냉장고에 무엇이 있는지는 카메라로 본다', async () => {
  const { wants } = await import('../core/photo.js');
  for (const t of ['앞에 사람 있어?', '앞에 누가 있는지 봐 줘', '냉장고에 뭐 있는지 봐 줘', '바닥에 뭐 떨어졌는지 봐 줘', '양말 짝 맞는지 봐 줘', '가방에 뭐 들었는지 봐 줘']) assert.equal(wants(t), 'scene', t);
  for (const t of ['앞에 사람 있어', '옆에 사람 있어?', '냉장고에 뭐 있어', '메일에 뭐 있는지 봐 줘']) assert.equal(wants(t), null, t); // 곁에 사람이 있다는 말씀일 수 있다
});
test('물음표나 느낌표로 끝난 글을 따옴표로 묶어 쓰셔도, 하신 말만 보낸다', async () => {
  const { parse } = await import('../core/messages.js');
  for (const [t, w] of [['엄마한테 "밥 먹었어?"라고 카톡 보내 줘', '밥 먹었어?'], ['딸한테 \'언제 와?\'라고 카톡 보내 줘', '언제 와?'], ['딸한테 밥 먹었어? 라고 카톡 보내 줘', '밥 먹었어?'], ['딸한테 "저녁 먹고 간다"고 카톡 보내 줘', '저녁 먹고 간다'], ['딸한테 “사랑해!”라고 문자 보내 줘', '사랑해!'], ['엄마한테 전화하라고 카톡 보내 줘', '전화하라고']]) assert.equal(parse(t)?.text, w, t);
  assert.equal(parse('"응, 알았어!"라고 답장해 줘')?.text, '응, 알았어!');
});
test('보낼 것을 받는 분보다 먼저 말씀하셔도, 받는 분의 이름에 붙여 듣지 않는다', async () => {
  const { parse } = await import('../core/messages.js');
  for (const [t, who] of [['답장 엄마한테 보내 줘', '엄마'], ['민준 엄마한테 카톡 보내 줘', '민준 엄마'], ['노래 선생님한테 카톡 보내 줘', '노래 선생님'], ['그림 학원 원장님한테 카톡 보내 줘', '그림 학원 원장님'], ['돈 보냈다고 엄마한테 카톡 보내 줘', '엄마'], ['엄마한테 사진 잘 나왔다고 카톡 보내 줘', '엄마']]) assert.equal(parse(t)?.who, who, t);
  for (const t of ['사진 엄마한테 카톡으로 보내 줘', '계좌번호 아빠한테 카톡으로 보내 줘', '우리 집 주소 딸한테 문자로 보내 줘', '노래 할머니한테 카톡으로 보내 줘']) assert.equal(parse(t), null, t);
});
test('기본판: 사진과 계신 곳과 돈은 어느 차례로 부탁하셔도 AI를 권하지 않고, 되는 길을 말한다', async () => {
  const { what } = await import('../core/basic.js');
  for (const [t, re] of [['사진 엄마한테 보내 줘', /^사진은 제가 보내지 못해요\. 갤러리에서 .*갤러리 앱을 열어 드릴까요\?/], ['사진 엄마한테 카톡으로 보내 줘', /^사진은 제가 보내지 못해요/], ['방금 찍은 사진 딸한테 보내 줘', /^사진은 제가 보내지 못해요/], ['동영상 엄마한테 보내 줘', /^동영상은 제가 보내지 못해요\. 갤러리에서 동영상을 고르고/], ['엄마한테 사진 보내 줘', /^사진은 제가 보내지 못해요/],
    ['딸한테 내 위치 보내 줘', /^계신 곳은 제가 보내지 못해요\. 카카오톡 대화방의 지도에서 보내실 수 있어요\. 카카오톡 앱을 열어 드릴까요\?/], ['내가 어디 있는지 딸한테 알려 줘', /^계신 곳은 제가 보내지 못해요/], ['위치 공유해 줘', /^계신 곳은 제가 보내지 못해요/]]) for (const ai of [null, () => done()]) { const x = await mk({ ai }); await say(x.m, t); assert.match(asks(x.m), re, t); assert.equal(x.sent.length, 0, t); await say(x.m, '아니'); assert.deepEqual(x.opened, [], t); }
  for (const [t, re] of [['여기가 어디야', /저는 계신 곳을 알지 못해요\. 빅스비나 구글 어시스턴트에게 여기가 어디야라고 물어보세요\. 길을 잃으셨으면, 1 1 9 불러 줘라고/], ['나 지금 어디 있어', /계신 곳을 알지 못해요/], ['내 위치 알려 줘', /계신 곳을 알지 못해요/], ['5만원 엄마한테 보내 줘', /돈을 보내는 일은 안전을 위해/], ['용돈 손자한테 보내 줘', /돈을 보내는 일은 안전을 위해/]]) { const x = await mk({}); await say(x.m, t); assert.match(x.p.all(), re, t); assert.equal(x.m.pending, null, t); }
  for (const t of ['내 휴대폰 어디 있어', '리모컨 어디 있어', '어디야', '화장실 어디야', '엄마 위치 알려 줘', '친구한테 식당 위치 보내 줘', '공원 위치 엄마한테 보내 줘', '맛있는 데 알려 줘', '사진 설명 엄마한테 보내 줘', '영희 전화번호 엄마한테 보내 줘']) assert.equal(what(t), null, t);
});
