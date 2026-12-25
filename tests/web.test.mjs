// 설치 없이 쓰는 웹 버전: 아이폰 받아쓰기 먹통, 사진 이어 묻기, 못 하는 부탁, 로그인하러 다녀오기
import test from 'node:test'; import assert from 'node:assert/strict'; import { ear } from '../ui/ear.js'; import { fake, boot, until } from './fake.mjs';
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
