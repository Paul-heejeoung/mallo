// 받아쓰기가 안 될 때: "잘 못 들었어요"만 되풀이하면 그분의 말씀이 문제인 줄 아신다. 왜 안 되는지와 다음 길을 말한다
import test from 'node:test'; import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** heard: 듣기를 켤 때마다 차례로 돌려줄 것. 다 쓰면 마지막 고장을 되풀이하고, 말이었으면 조용하다 */
const mk = async (heard, o = {}) => { let n = 0; const p = fake({ kind: 'android', full: false, stt: { available: true, stop() {}, listen: async () => { if (n > 40) throw new Error('끝없이 듣는다'); return heard[n++] ?? (heard.at(-1).error ? heard.at(-1) : { error: 'silence' }); } }, ...o }), m = await boot(p); m.earMs = 1; return { p, m, n: () => n }; };
const NOT = /잘 못 들었어요/;

test('받아쓰기가 없는 휴대폰: 몇 번을 눌러도 다시 말씀하시라고 하지 않고, 적으실 자리를 말한다', async () => {
  const { p, m } = await mk([{ error: 'none' }]);
  for (let i = 0; i < 3; i++) { p.clear(); await m.listen(); assert.equal(p.all(), '이 휴대폰의 받아쓰기를 쓸 수 없어요. 글 입력란에 적어 주세요. 키보드에 마이크 버튼이 있으면, 그 버튼으로 말씀하셔도 돼요.'); }
});
test('받아쓰기가 없는 휴대폰: 여쭐 때마다 마이크를 다시 켜지 않고, 적으신 대답은 그대로 받는다', async () => {
  const { p, m, n } = await mk([{ error: 'none' }]); const q = m.confirm('지금 열까요?'); await until(() => n() === 1); await wait(30); assert.match(p.all(), /받아쓰기를 쓸 수 없어요/); assert.doesNotMatch(p.all(), NOT); assert.ok(m.pending, '여쭙던 것은 그대로 있다');
  await m.hear('네'); assert.equal(await q, true); const q2 = m.confirm('하나 더 열까요?'); await until(() => m.pending); await wait(30); assert.equal(n(), 1, '안 되는 것을 또 켜지 않는다'); await m.hear('아니요'); assert.equal(await q2, false);
});
test('인터넷이 잠깐 끊겼을 때: 끊겼다고 말하고, 다음에 여쭐 때는 다시 듣는다', async () => {
  const { p, m, n } = await mk([{ error: 'offline' }, { text: '네' }]); await m.listen(); assert.match(p.all(), /^인터넷이 끊겨서 말씀을 알아듣지 못했어요/); assert.doesNotMatch(p.all(), NOT);
  assert.equal(m.autoListen, true); assert.equal(await m.confirm('지금 열까요?'), true); assert.equal(n(), 2);
});
test('인터넷이 계속 끊겨 있으면 여쭐 때마다 끼어들지 않고, 다시 들리면 이어 듣기도 돌아온다', async () => {
  const { p, m, n } = await mk([{ error: 'offline' }, { error: 'offline' }, { text: '지금 몇 시야' }, { error: 'silence' }, { text: '네' }]); await m.listen(); await m.listen();
  const q = m.confirm('지금 열까요?'); await until(() => m.pending); await wait(30); assert.equal(n(), 2); assert.doesNotMatch(p.all(), NOT); await m.hear('아니요'); assert.equal(await q, false);
  await m.listen(); assert.match(p.all(), /지금은 .*시/); await until(() => n() === 4); await wait(20); assert.equal(await m.confirm('하나 더 열까요?'), true); assert.equal(n(), 5);
});
test('이어 듣기를 꺼 두신 분께는, 다시 들려도 켜지 않는다', async () => {
  const { m, n } = await mk([{ error: 'none' }, { text: '지금 몇 시야' }]); await m.platform.store.set('autoListen', false); m.autoListen = false; await m.listen(); await m.listen(); await wait(5); assert.equal(m.autoListen, false);
  const q = m.confirm('지금 열까요?'); await until(() => m.pending); await wait(30); assert.equal(n(), 2); await m.hear('아니요'); assert.equal(await q, false);
});
test('까닭을 모르는 고장이 두 번 이어지면, 말씀이 아니라 받아쓰기가 안 되는 것이라고 말한다', async () => {
  const { p, m } = await mk([{ error: 'error 11' }, { error: 'error 4' }, { error: 'silence' }, { error: 'error 8' }]); await m.listen(); assert.match(p.all(), NOT); p.clear();
  await m.listen(); assert.equal(p.all(), '지금 받아쓰기가 안 되고 있어요. 글 입력란에 적어 주시거나, 조금 뒤에 다시 말씀해 주세요.'); p.clear();
  await m.listen(); assert.match(p.all(), NOT); p.clear(); await m.listen(); assert.match(p.all(), NOT, '한 번 들린 뒤에는 처음부터 다시 센다');
});
test('아무 말씀이 없던 것과 권한이 없던 것은 전과 같다', async () => {
  const a = await mk([{ error: 'silence' }]); for (let i = 0; i < 3; i++) { a.p.clear(); await a.m.listen(); assert.match(a.p.all(), NOT); } assert.equal(a.m.autoListen, true);
  const b = await mk([{ error: 'permission' }]); await b.m.listen(); assert.match(b.p.all(), /마이크 권한을 허용해 주셔야/); assert.equal(b.m.autoListen, true);
});
test('이어서 듣다가 난 고장은 말하지 않는다', async () => {
  const { p, m, n } = await mk([{ text: '지금 몇 시야' }, { error: 'offline' }]); await m.listen(); await until(() => n() === 2); await wait(30); assert.doesNotMatch(p.all(), /끊겨서|받아쓰기/);
});
test('휴대폰 쪽(Ears.java)이 보내는 오류 이름을 두뇌가 모두 안다', async () => {
  const java = readFileSync(new URL('../android/app/src/main/java/app/mallo/Ears.java', import.meta.url), 'utf8'), names = [...new Set([...java.matchAll(/(?:err\(\w+, |\? |: )"([a-z]+)"/g)].map((m) => m[1]))].sort();
  assert.deepEqual(names, ['cancelled', 'none', 'offline', 'permission', 'silence']);
  for (const error of names) { const { p, m } = await mk([{ error }]); m.autoListen = false; await m.listen(); if (error === 'silence') assert.match(p.all(), NOT); else assert.doesNotMatch(p.all(), NOT, error); assert.equal(p.all() === '', error === 'cancelled', error); }
});
