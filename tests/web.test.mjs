// 설치 없이 쓰는 웹 버전: 아이폰 받아쓰기 먹통, 사진 이어 묻기, 못 하는 부탁, 로그인하러 다녀오기
import test from 'node:test'; import assert from 'node:assert/strict'; import { ear } from '../ui/ear.js'; import { flip } from '../core/photo.js'; import { fake, boot, until } from './fake.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 받아쓰기(말하기 버튼)
const T = { ask: 60, soon: 15, speak: 40, hang: 15, blink: 8 };
/** 흉내 낸 받아쓰기. f(x)가 시작한 뒤에 올 신호를 정한다 */
const rec = (f, log = []) => class { start() { log.push('start'); f?.(this); } stop() { log.push('stop'); this.onstop?.(); } abort() { log.push('abort'); this.onabort?.(); } };
const says = (x, t) => { x.onresult({ results: [[{ transcript: t }]] }); }, ends = (x, error) => { if (error) x.onerror?.({ error }); x.onend?.(); };
const once = async (f, o) => { const log = [], e = ear(rec(f, log), { ...T, ...o }), at = Date.now(), r = await e.listen(); return { r, e, log, ms: Date.now() - at }; };
test('받아쓰기가 아무 신호도 보내지 않으면 스스로 끝내고, 허용하는 창과 글로 쓰는 길을 알린다', async () => {
  const { r, e, log } = await once(null); assert.equal(r.error, 'stuck'); assert.match(r.tell, /허용할지 묻는 창이 있으면 허용을 누르고, 말하기 버튼을 다시/); assert.match(r.tell, /글 입력란에서 키보드의 받아쓰기로 말씀하셔도 돼요\.$/);
  assert.equal(e.available, false); assert.deepEqual(log, ['start', 'stop', 'abort']); // 먹통이 된 듣기가 마이크를 쥐고 있지 않게
});
test('이미 허용하신 마이크면 오래 기다리지 않는다', async () => { const a = await once(null, { ask: 5000, granted: async () => true }); assert.equal(a.r.error, 'stuck'); assert.ok(a.ms < 1000, String(a.ms)); const b = await once(null, { granted: async () => { throw new Error('모르는 인터넷 앱'); } }); assert.equal(b.r.error, 'stuck'); });
test('시작만 하고 끝 신호가 없거나, 멈추지 않았는데 취소되거나, 켜자마자 끝나는 것도 못 들은 것으로 안내한다', async () => {
  for (const [n, f] of [['끝 신호 없음', (x) => x.onstart()], ['취소만', (x) => { x.onstart(); setTimeout(() => ends(x, 'aborted'), 20); }], ['멈추면 취소만', (x) => { x.onstart(); x.onstop = () => ends(x, 'aborted'); }], ['바로 끝', (x) => { x.onstart(); ends(x); }]]) {
    const { r, e } = await once(f); assert.equal(r.error, 'stuck', n); assert.equal(e.available, false, n); assert.match(r.tell, /^말씀을 듣지 못했어요\. 말하기 버튼을 다시 누르시거나, 글 입력란에서 키보드의 받아쓰기로 말씀하셔도 돼요\.$/, n);
  }
  const bad = await once(() => { throw new Error('InvalidState'); }); assert.equal(bad.r.error, 'stuck');
});
test('말씀은 왔는데 끝 신호가 없으면 그 말씀을 쓴다', async () => { const { r } = await once((x) => { x.onstart(); setTimeout(() => says(x, ' 오늘 날씨 '), 5); }); assert.deepEqual(r, { text: '오늘 날씨' }); });
test('말씀이 없으셨던 것과 먹통을 가른다. 두 번 이어서 못 들으면 글로 쓰는 길을 덧붙인다', async () => {
  let f; const e = ear(rec((x) => f(x)), T), quiet = (x) => { x.onstart(); setTimeout(() => ends(x, 'no-speech'), 20); };
  f = quiet; assert.deepEqual(await e.listen(), { error: 'silence' }); assert.equal(e.available, true);
  const two = await e.listen(); assert.equal(two.error, 'silence'); assert.match(two.tell, /^잘 못 들었어요\. .*잘 안 되면 글 입력란에서/);
  f = (x) => { x.onstart(); says(x, '네'); ends(x); }; assert.deepEqual(await e.listen(), { text: '네' }); f = quiet; assert.deepEqual(await e.listen(), { error: 'silence' });
  f = (x) => { x.onstart(); x.onstop = () => ends(x); }; assert.equal((await e.listen()).error, 'silence'); // 끝까지 기다렸다가 제대로 끝난 것도 말씀이 없으셨던 것이다
});
test('마이크가 막혔거나 먹통이면 저절로 다시 켜지 않고, 직접 누르셔서 되면 되돌린다', async () => {
  let f = (x) => ends(x, 'not-allowed'); const e = ear(rec((x) => f(x)), T); assert.deepEqual(await e.listen(), { error: 'permission' }); assert.equal(e.available, false);
  f = (x) => { x.onstart(); says(x, '여보세요'); ends(x); }; assert.deepEqual(await e.listen(), { text: '여보세요' }); assert.equal(e.available, true);
  f = (x) => ends(x, 'network'); assert.deepEqual(await e.listen(), { error: 'offline' }); assert.equal(e.available, true);
});
test('말로가 멈춘 듣기는 조용히 끝나고, 늦게 온 신호가 다음 듣기를 망치지 않는다', async () => {
  const xs = [], e = ear(rec((x) => { xs.push(x); x.onstart(); }), T); const a = e.listen(); e.stop(); const old = { ...xs[0] }; const b = e.listen(); assert.deepEqual(await a, { error: 'cancelled' });
  old.onend?.(); says(xs[1], '두 번째 말씀'); xs[1].onend(); assert.deepEqual(await b, { text: '두 번째 말씀' }); assert.equal(e.available, true);
});
const mk = async (o = {}, reader = true) => { const p = fake({ kind: 'web', full: undefined, lite: {}, link: true, site: 'https://x/', openUrl: async () => {}, ...o }), m = await boot(p); m.earMs = 1; m.speaker.reader = reader; return { p, m }; };
test('말하기 버튼을 누르셨는데 먹통이면 말로 알리고, 다시 쓸 수 있는 상태로 둔다', async () => {
  let f = null; const { p, m } = await mk({ stt: ear(rec((x) => f?.(x)), T) }); await m.press(); assert.match(p.events.filter((e) => e.type === 'say').at(-1).text, /키보드의 받아쓰기로 말씀하셔도 돼요/); assert.equal(m.hearing, false); assert.equal(p.events.filter((e) => e.type === 'state').at(-1).state, 'idle');
  f = (x) => { x.onstart(); says(x, '지금 몇 시야'); ends(x); }; await m.press(); assert.match(p.events.filter((e) => e.type === 'say').at(-1).text, /시/);
});
test('여쭐 때 저절로 켠 마이크가 먹통이어도 고르시는 중에 초점을 빼앗지 않고, 다음 물음부터는 켜지 않는다', async () => {
  const log = [], { p, m } = await mk({ stt: ear(rec(null, log), T) }), a = m.ask('무엇을 할까요?').catch(() => null); await until(() => log.includes('start')); await until(() => !m.hearing); await wait(200);
  assert.deepEqual(p.events.filter((e) => e.type === 'say').map((e) => e.text), ['무엇을 할까요?']); assert.ok(m.pending); await m.hear('산책'); assert.equal(await a, '산책');
  const n = log.length, b = m.ask('또 무엇을 할까요?').catch(() => null); await until(() => m.pending); await wait(500); assert.equal(log.length, n); await m.hear('낮잠'); await b;
});
// ── 사진을 보고 이어서 묻기
const say = async (m, t) => { const was = m.pending; let end = false; m.hear(t).finally(() => { end = true; }).catch(() => {}); await until(() => m.pending && m.pending !== was || end && !m.busy); await wait(8); }, all = async (m, ...l) => { for (const t of l) await say(m, t); };
const call = (name, a) => ({ tool_calls: [{ id: 'c1', function: { name, arguments: JSON.stringify(a) } }] }), done = (summary, o = {}) => call('finish', { summary, private: false, ...o });
const texts = (p, type = 'say') => p.events.filter((e) => e.type === type).map((e) => e.text).join('\n'), heard = (p) => p.events.flatMap((e) => (e.type === 'answer' ? e.items.map((x) => x.full ?? x.text) : /^(say|announce|result)$/.test(e.type) ? [e.text] : [])).join('\n');
/** 웹에서 사진을 고르고 AI에게 물을 수 있는 말로. sent에 AI가 받은 것이 쌓인다 */
const web = async (o = {}, reader = true) => {
  const x = { t: Date.now(), sent: [], picks: 0, photo: '흰 약 봉투예요. 행복약국에서 지은 약이에요. 하루 한 번, 자기 전에 한 봉지씩 드시라고 적혀 있어요. 전화번호는 0 2, 1 2 3 4, 5 6 7 8이에요.', task: () => done('자기 전에 한 봉지 드세요.') };
  const p = fake({ kind: 'web', full: undefined, lite: { screen: '여기서는 다른 화면을 볼 수 없어요.' }, link: true, site: 'https://x/', openUrl: async () => {}, camera: { ask: async () => `사진${++x.picks}`, open() {}, drop() {} }, ...o }), m = await boot(p, { now: () => x.t }); m.autoListen = false; m.speaker.reader = reader;
  x.link = (provider = 'openrouter') => ({ provider, p: { name: '시험' }, chat: async (msgs, tools, opt) => { x.sent.push({ by: provider, msgs: structuredClone(msgs), tools: tools?.map((q) => q.function.name) ?? null, opt }); return tools ? x.task(msgs, x.sent.length) : { content: typeof x.photo === 'function' ? await x.photo(msgs) : x.photo }; } }); m.ai = x.link();
  return Object.assign(x, { p, m });
};
test('사진을 보고 나서 이어서 물으시면, AI가 방금 설명한 것을 알고 답한다', async () => {
  for (const t of ['언제 먹으래?', '몇 봉지 먹어?', '하루에 몇 번이야', '유통기한은?', '전화번호도 있어?']) {
    const x = await web(); await all(x.m, '약 봉투 읽어 줘', '네'); assert.match(heard(x.p), /자기 전에 한 봉지씩/); assert.equal(x.sent.length, 1); assert.deepEqual(x.sent[0].opt, { deny: true });
    await say(x.m, t); const got = JSON.stringify(x.sent[1].msgs); assert.match(got, /행복약국에서 지은 약/, t); assert.match(got, /자기 전에 한 봉지씩/, t); assert.ok(got.indexOf('행복약국') < got.lastIndexOf(t), t); assert.doesNotMatch(got, /base64/, '사진을 또 보내지 않는다'); assert.ok(x.sent[1].tools.includes('photo_again'));
    await say(x.m, '고마워. 그럼 물은 얼마나 마셔'); assert.equal(JSON.stringify(x.sent[2].msgs).split('행복약국').length, 2, '같은 이야기를 두 번 넣지 않는다');
  }
});
test('설명에 없던 것을 물으시면 AI가 같은 사진을 다시 볼 수 있다. 번호는 가려서 오간다', async () => {
  const x = await web(); await all(x.m, '이 사진 뭐야', '네'); x.photo = '유통기한은 2027년 3월 1일이에요. 문의는 010-1234-5678이에요.';
  x.task = (msgs, n) => (n === 2 ? call('photo_again', { question: '유통기한이 언제까지인지 읽어 줘' }) : done('2027년 3월 1일까지예요.')); await say(x.m, '유통기한은?');
  assert.equal(x.sent.length, 4); assert.equal(x.sent[2].tools, null); assert.match(JSON.stringify(x.sent[2].msgs), /base64,사진1/); assert.match(JSON.stringify(x.sent[2].msgs), /유통기한이 언제까지인지/); assert.deepEqual(x.sent[2].opt, { deny: true });
  const back = x.sent[3].msgs.at(-1).content; assert.match(back, /2027년 3월 1일/); assert.doesNotMatch(back, /1234-5678/); assert.match(heard(x.p), /3월 1일까지예요/); assert.equal(x.picks, 1);
});
test('10분이 지났거나 다른 회사의 AI로 바꾸셨으면 사진 이야기를 넘기지 않는다', async () => {
  const x = await web(); await all(x.m, '이 사진 뭐야', '네'); x.t += 11 * 60000; await say(x.m, '언제 먹으래?'); assert.doesNotMatch(JSON.stringify(x.sent[1].msgs), /행복약국/); assert.ok(!x.sent[1].tools.includes('photo_again'));
  const y = await web(); await all(y.m, '이 사진 뭐야', '네'); y.m.worker = null; y.m.ai = y.link('gemini'); await say(y.m, '언제 먹으래?'); assert.doesNotMatch(JSON.stringify(y.sent[1].msgs), /행복약국/); assert.ok(!y.sent[1].tools.includes('photo_again'));
  const z = await web(); await all(z.m, '이 사진 뭐야', '네', 'AI 연결 끊어 줘', '네'); assert.equal(z.m.ai, null); z.p.events.length = 0; await say(z.m, '방금 사진에 글자 있어'); assert.match(heard(z.p), /방금 본 사진이 없어요/); assert.equal(z.sent.length, 1);
});
test('뒷면도 읽어 달라고 하시면 사진 고르기를 다시 연다. 본 사진이 없으면 그렇게 듣지 않는다', async () => {
  for (const t of ['뒷면도 읽어 줘', '뒷면은 뭐라고 써 있어?', '다음 장도 읽어 줘', '반대쪽도 봐 줘']) { const x = await web(); await all(x.m, '약 봉투 읽어 줘', '네', t); assert.equal(x.picks, 2, t); assert.match(x.m.pending?.question ?? '', /보낼까요/, t); await say(x.m, '네'); assert.match(JSON.stringify(x.sent[1].msgs), /base64,사진2/, t); }
  const x = await web(); await say(x.m, '뒷면도 읽어 줘'); assert.equal(x.picks, 0);
  const seen = { at: 0 }; for (const t of ['다음 장소 알려 줘', '반대쪽 출구 알려 줘', '뒷면이 뭐야 영어로', '앞면에 이름 쓰는 법', '다른 쪽지 읽어 줘']) assert.equal(flip(t, seen, 1), false, t);
});
test('사진을 보는 동안 조용하지 않다. 바로 보고 있다고 하고, 오래 걸리면 또 말한다', async () => {
  const x = await web(); let go; x.photo = () => new Promise((r) => { go = () => r('바닷가 사진이에요.'); }); x.m.tickMs = 5; x.m.quietMs = 25; await say(x.m, '이 사진 뭐야'); x.p.events.length = 0; const h = x.m.hear('네'); await until(() => go);
  await until(() => /아직 보고 있어요\. 멈추시려면 그만이라고 말씀하세요/.test(texts(x.p, 'announce'))); assert.match(texts(x.p, 'announce'), /^네, 사진을 보고 있어요\./); go(); await h; await until(() => !x.m.busy); assert.match(heard(x.p), /바닷가 사진이에요/);
  const y = await web({}, false); y.photo = '산 사진이에요.'; await all(y.m, '이 사진 뭐야', '네'); const i = y.p.spoken.findIndex((t) => /사진을 보고 있어요/.test(t)); assert.ok(i > 0 && y.p.spoken.findIndex((t) => /산 사진이에요/.test(t)) > i, y.p.all());
});
