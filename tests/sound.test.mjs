import test from 'node:test'; import assert from 'node:assert/strict';
import { wants, reply, ofReader, howReader } from '../core/sound.js'; import { fake, boot, until } from './fake.mjs';
test('목소리와 빠르기를 바꿔 달라는 말만 알아듣는다', () => {
  for (const [t, w] of [['목소리 바꿔 줘', 'voice'], ['다른 목소리로 해 줘', 'voice'], ['음성 선택', 'voice'], ['목소리 목록 보여 줘', 'voice'], ['남자 목소리로 바꿔 줘', 'voice'], ['말 빠르기 바꿔 줘', 'rate'], ['음성 속도 변경', 'rate'], ['속도 조절', 'rate'], ['말 속도 빠르게 해 줘', 'faster'], ['말 속도가 너무 빨라', 'slower'], ['음성 속도 줄여 줘', 'slower'], ['말하는 속도가 너무 느려', 'faster'],
    ['인터넷 속도 알려 줘', null], ['엄마 목소리 메시지 읽어 줘', null], ['음성 메시지 보내 줘', null], ['속도위반 벌금 찾아 줘', null], ['오늘 날씨', null]]) assert.equal(wants(t), w, t);
  for (const [t, w] of [['이 목소리로', 'keep'], ['네', 'keep'], ['다음 목소리', 'next'], ['아니요', 'next'], ['아니 다른 거', 'next'], ['이전 목소리', 'prev'], ['원래대로', 'back'], ['날씨', null]]) assert.equal(reply(t), w, t);
});
const voices = [{ id: 'a', name: '목소리 1' }, { id: 'b', name: '목소리 2' }, { id: 'c', name: '목소리 3' }];
const withVoices = (list = voices) => { const p = fake(); p.used = []; p.tts = { speak: async (t, o) => { p.spoken.push(t); p.used.push(o.voice); }, stop() {}, voices: async () => list }; return p; };
test('목소리를 하나씩 들려 주고, 고르면 다음에 켜도 그대로다', async () => {
  const p = withVoices(), m = await boot(p); const h = m.hear('목소리 바꿔 줘'); await until(() => m.pending); assert.equal(p.used.at(-1), 'a');
  m.hear('다음 목소리'); await until(() => p.used.at(-1) === 'b' && m.pending); m.hear('이 목소리로'); await h;
  assert.equal(await p.store.get('tone'), 'b'); assert.equal(p.used.at(-1), 'b'); assert.match(p.all(), /이제 이 목소리로/);
});
test('고르다 멈추거나 원래대로 하면 쓰던 목소리로 돌아간다', async () => {
  for (const end of ['그만', '원래대로']) { const p = withVoices(), m = await boot(p); const h = m.hear('목소리 바꿔 줘'); await until(() => m.pending); await m.hear(end); await h; assert.equal(m.speaker.tone, '', end); assert.equal(p.used.at(-1), '', end); assert.equal(await p.store.get('tone'), undefined); }
});
test('목소리가 하나뿐이면 묻지 않고 알려 준다', async () => { const p = withVoices([voices[0]]), m = await boot(p); await m.hear('목소리 바꿔 줘'); assert.match(p.all(), /하나뿐/); assert.ok(!m.pending); });
test('말 빠르기를 들으면서 맞추고, 끝에서는 끝이라고 한다', async () => {
  const p = withVoices(), m = await boot(p); const h = m.hear('음성 속도 변경'); await until(() => m.pending); const q = m.pending; m.hear('더 빨리'); await until(() => m.pending && m.pending !== q); m.hear('괜찮아요'); await h; assert.equal(await p.store.get('rate'), 1.2);
  await m.setRate(3); p.clear(); await m.hear('빨리'); assert.match(p.all(), /가장 빠른/); assert.equal(m.speaker.rate, 3);
});
test('화면 낭독기가 읽고 있으면 그쪽 설정을 알려 준다', async () => { const p = withVoices(), m = await boot(p); await m.setVoice('reader'); for (const t of ['목소리 바꿔 줘', '말 빠르기 바꿔 줘', '빨리']) { p.events.length = 0; await m.hear(t); assert.match(p.events.filter((e) => e.type === 'say').map((e) => e.text).join(), /화면 낭독기의 설정/, t); } assert.equal(p.spoken.length, 0); });

test('화면 낭독기의 목소리를 두고 하시는 말: 말로 설정을 열지 않고 그 낭독기에서 바꾸는 법을 알려 드린다', async () => {
  const k = (t) => ofReader(t)?.k ?? null;
  for (const [t, w] of [['톡백 말이 너무 빨라', 'rate'], ['톡백 속도 바꿔 줘', 'rate'], ['보이스오버 천천히 읽게 해 줘', 'rate'], ['톡백 소리 키워 줘', 'louder'], ['톡백 목소리가 너무 작아', 'louder'], ['톡백 소리가 너무 커', 'quieter'], ['톡백 소리 줄여 줘', 'quieter'], ['톡백 목소리 바꿔 줘', 'voice'], ['화면 낭독기 여자 목소리로 바꿔 줘', 'voice']]) assert.equal(k(t), w, t);
  for (const t of ['톡백 켜 줘', '톡백 꺼 줘', '톡백이 말을 안 해', '톡백 소리가 안 나', '톡백으로 읽어 줘', '톡백 목소리랑 겹쳐', '톡백 버튼 크게 말해 줘', '말 빠르기 바꿔 줘', '소리 키워 줘']) assert.equal(k(t), null, `${t}: 다른 말이다`);
  assert.match(howReader({ k: 'rate', name: '톡백' }, 'android'), /세 손가락.*말하기 속도/); assert.match(howReader({ k: 'rate', name: '보이스오버' }, 'web'), /두 손가락.*다이얼/); assert.match(howReader({ k: 'rate', name: '보이스오버' }, 'desktop', 'darwin'), /컨트롤, 옵션, 커맨드, 시프트/); assert.match(howReader({ k: 'rate', name: 'NVDA' }, 'desktop', 'win32'), /NVDA 키와 컨트롤/); assert.match(howReader({ k: 'voice', name: '센스리더' }, 'desktop', 'win32'), /그 화면 낭독기의 설정/); assert.match(howReader({ k: 'rate', name: '톡백' }, 'desktop', 'win32'), /휴대폰에 설치한 말로/);
  const did = [], p = fake({ kind: 'android', setVolume: async (v) => did.push(v), direct: { setting: async (x) => (did.push(x), x) } }), m = await boot(p), go = async (t) => { did.length = 0; const n = p.spoken.length; await m.hear(t); return p.spoken.slice(n).join(' '); };
  assert.match(await go('톡백 소리 키워 줘'), /키웠어요/); assert.deepEqual(did, [1]); assert.match(await go('톡백 목소리 바꿔 줘'), /설정 화면을 열게요/); assert.deepEqual(did, ['voice']); assert.match(await go('톡백 말이 너무 빨라'), /말하기 속도라고 들리면/); assert.deepEqual(did, []);
});
