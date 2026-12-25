import test from 'node:test'; import assert from 'node:assert/strict'; import { said } from '../core/said.js'; import { stuck } from '../core/stuck.js'; import { fake, boot, until } from './fake.mjs';
test('말끝과 사투리만 다른 부탁은 같은 말로 듣는다', () => {
  for (const [a, b] of [['뉴스 읽어 주시겠어요', '뉴스 읽어 줘'], ['뉴스 들려 주이소', '뉴스 들려 줘'], ['날씨 좀 알려 주시면 감사하겠습니다', '날씨 좀 알려 줘'], ['다시 말해 도', '다시 말해 줘'], ['천천히 말해 주이소', '천천히 말해 줘'], ['지금 몇 시고', '지금 몇 시야'], ['지금 몇 시여', '지금 몇 시야'], ['오늘 날씨 우떻노', '오늘 날씨 어때'], ['배터리 얼마나 남았는교', '배터리 얼마나 남았어'], ['이름이 뭐꼬', '이름이 뭐야'], ['여덟 시에 약 먹으라 캐라', '여덟 시에 약 먹으라고 해 줘'], ['화면 일거 줘', '화면 읽어 줘'], ['약 알림을 좀', '약 알림 맞춰 줘']]) assert.equal(said(a), b, a);
  for (const t of ['뉴스 읽어 줘', '지금 몇 시야', '읽어도 돼', '왜 안 읽어 줘', '엄마한테 밥 먹었냐고 보내 줘', '안녕하세요', '', '가'.repeat(100)]) assert.equal(said(t), null, t);
});
const mk = async (over = {}) => { const p = fake({ kind: 'android', full: false, battery: async () => ({ percent: 60 }), ...over }), m = await boot(p, { now: () => new Date(2026, 11, 26, 14).getTime() }); m.autoListen = false; return { p, m }; };
const say = async (x, t, re) => { x.p.clear(); x.m.hear(t).catch(() => {}); await until(() => re.test(x.p.all())); return x.p.all(); };
test('AI가 없어도 고친 말로 한 번 더 길을 찾고, 그래도 없으면 연결을 여쭌다', async () => {
  const x = await mk(); await say(x, '지금 몇 시고', /지금은 오후 2시예요/); await say(x, '배터리 얼마나 남았는교', /60퍼센트/); await say(x, '천천히 말해 주이소', /천천히 말할게요/);
  await say(x, '김치찌개 끓이는 법 좀 가르쳐 주이소', /AI를 연결해야/); assert.ok(x.m.pending); assert.equal(x.p.spoken.filter((t) => /AI를 연결해야/.test(t)).length, 1, '두 번 여쭙지 않는다'); assert.equal(x.m.queue.length, 0);
});
test('AI에게는 하신 말씀 그대로 맡긴다. 바로 되는 말만 고쳐 듣는다', async () => {
  const x = await mk(), got = []; x.m.ai = { p: { name: 'x' }, chat: async (q) => { got.push(JSON.stringify(q.messages ?? q)); return { tool_calls: [{ id: 'a', function: { name: 'finish', arguments: '{"summary":"다 했어요.","private":false}' } }] }; } };
  await say(x, '김치찌개 끓이는 법 좀 가르쳐 주이소', /다 했어요/); assert.match(got[0], /가르쳐 주이소/); got.length = 0; await say(x, '천천히 말해 주이소', /천천히 말할게요/); assert.equal(got.length, 0);
});
test('막히셨다는 말에는 AI 연결을 권하지 않고, 해 보실 것을 알려 드린다', async () => {
  const x = await mk(); for (const [t, re] of [['왜 이렇게 안 돼', /무엇이 안 되는지 말씀해 주세요/], ['와 이리 안 되노', /무엇이 안 되는지/], ['고장 났나', /무엇이 안 되는지/], ['말을 못 알아들어', /신호음이 난 뒤에/], ['버튼이 안 눌려', /빠르게 두 번 두드리셔야/]]) { await say(x, t, re); assert.equal(x.m.pending, null, t); assert.doesNotMatch(x.p.all(), /연결할까요/, t); }
  assert.match(stuck('소리가 안 나요', { kind: 'desktop' }), /소리를 키우는 키/); assert.match(stuck('보이스오버가 말을 안 해', { kind: 'desktop', os: 'darwin' }), /커맨드 키와 F5/); assert.match(stuck('센스리더가 이상해', { kind: 'desktop', os: 'win32' }), /내레이터/); assert.match(stuck('버튼이 안 눌려', { kind: 'desktop' }), /탭 키로/);
  for (const t of ['세탁기가 안 돼', '카톡이 안 보내져', '소리 크게 해 줘', '왜 하늘은 파래', '안 돼']) assert.equal(stuck(t), null, t);
});
test('무엇을 해 줄 수 있는지 어떻게 물으셔도 할 수 있는 일을 답한다', async () => {
  const x = await mk(); for (const t of ['뭐 해 줄 수 있어', '뭘 도와줄 수 있어', '너는 뭐 할 수 있어', '할 줄 아는 게 뭐야', '니가 할 줄 아는 게 뭐꼬']) await say(x, t, /말로 시키시면 대신 해 드려요/);
  x.p.clear(); x.m.hear('오늘 저녁에 뭐 할 수 있어'); await until(() => x.p.spoken.length); assert.doesNotMatch(x.p.all(), /말로 시키시면/); await x.m.stop();
});
