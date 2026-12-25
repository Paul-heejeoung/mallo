import test from 'node:test'; import assert from 'node:assert/strict';
import { fake, boot, until } from './fake.mjs'; import { Mallo } from '../core/app.js';
import * as update from '../core/update.js'; import * as photo from '../core/photo.js';

const list = (version, id = 'android', url = `https://github.com/Paul-heejeoung/mallo/releases/download/v${version}/mallo-${version}.apk`) => async () => ({ status: 200, text: JSON.stringify({ version, files: [{ id, url, bytes: 13202487 }] }), headers: {} });
const phone = (over) => fake({ kind: 'android', full: true, version: '0.4.0', opened: [], ...over });

test('판 번호 견주기', () => {
  for (const [a, b, r] of [['0.4.1', '0.4.0', true], ['0.10.0', '0.9.9', true], ['1.0', '0.9.9', true], ['0.4.0', '0.4.0', false], ['0.3.9', '0.4.0', false], ['나쁜 값', '0.4.0', false], ['9.9.9', undefined, false]]) assert.equal(update.newer(a, b), r, `${a} ${b}`);
});
test('업데이트하라는 말만 알아듣는다', () => {
  for (const t of ['업데이트해 줘', '업데이트 해줘', '말로 업데이트해 줘', '앱 업데이트', '업데이트 있어?', '새 버전 있어?', '새 버전 나왔어?', '최신 버전으로 바꿔 줘', '최신 버전이야?', '업데이트 할래']) assert.equal(update.wants(t), 'now', t);
  for (const t of ['지금 몇 버전이야', '버전 알려 줘', '말로 버전이 뭐야']) assert.equal(update.wants(t), 'which', t);
  for (const t of ['새 버전 확인하지 마', '업데이트 알림 꺼 줘', '업데이트 확인하지 마']) assert.equal(update.wants(t), 'off', t);
  for (const t of ['카카오톡 업데이트해 줘', '뉴스 알려 줘', '새 메시지 있어?', '오늘 날씨', '최신 뉴스 읽어 줘', '코레일 앱 업데이트해 줘', '새 옷 사고 싶어', '업데이트된 뉴스 있어', '피자 한 판 시켜 줘']) assert.equal(update.wants(t), null, t);
});
test('기기에 맞는 파일을 고른다', () => {
  for (const [p, id] of [[{ kind: 'android', full: true }, 'android'], [{ kind: 'android', full: false }, 'basic'], [{ kind: 'desktop', os: 'win32', arch: 'x64' }, 'win'], [{ kind: 'desktop', os: 'darwin', arch: 'arm64' }, 'mac'], [{ kind: 'desktop', os: 'darwin', arch: 'x64' }, 'macintel'], [{ kind: 'desktop', os: 'linux' }, null]]) assert.equal(update.mine(p), id);
});
test('새 버전: 켰을 때 한 번만 알리고, 말하면 받는 곳을 연다', async () => {
  const p = phone({ http: list('0.4.1') }); p.openUrl = async (u) => p.opened.push(u);
  await p.store.set('welcomed', true); let m = new Mallo(p); await m.start(); await until(() => /새 버전이 나왔어요/.test(p.all())); assert.deepEqual(p.opened, []);
  p.clear(); m = new Mallo(p, { now: () => Date.now() + 3 * 864e5 }); await m.start(); await new Promise((r) => setTimeout(r, 50)); assert.doesNotMatch(p.all(), /새 버전/, '같은 판은 다시 알리지 않는다');
  const d = m.hear('업데이트해 줘'); await until(() => m.pending); assert.match(p.all(), /0\.4\.1/); assert.deepEqual(p.opened, []); await m.hear('네'); await d;
  assert.deepEqual(p.opened, ['https://github.com/Paul-heejeoung/mallo/releases/download/v0.4.1/mallo-0.4.1.apk']); assert.match(p.all(), /지우지 마세요/);
});
test('새 버전: 바뀌치기된 주소는 열지 않는다', async () => {
  for (const u of ['https://evil.example/mallo-9.9.9.apk', 'https://github.com/Paul-heejeoung/mallo/releases/download/../../../evil/x.apk', 'https://github.com/Paul-heejeoung/mallo/releases/download/v9.9.9/mallo-x.apk?y=https://evil', 'http://github.com/Paul-heejeoung/mallo/releases/download/v9.9.9/mallo-9.9.9.apk']) {
    const p = phone({ http: list('9.9.9', 'android', u) }); p.openUrl = async (x) => p.opened.push(x); const m = await boot(p); p.clear(); await m.hear('업데이트해 줘'); assert.equal(m.pending, null, u); assert.deepEqual(p.opened, [], u);
  }
});
test('새 버전: 끄면 켤 때 알아보지 않고, 인터넷이 없으면 그렇게 말한다', async () => {
  let n = 0; const p = phone({ http: async () => { n++; throw new Error('network'); } }); const m = await boot(p); await new Promise((r) => setTimeout(r, 20)); assert.equal(n, 1);
  await m.hear('새 버전 확인하지 마'); assert.match(p.all(), /먼저 알리지 않을게요/); const k = new Mallo(p, { now: () => Date.now() + 5 * 864e5 }); await k.start(); await new Promise((r) => setTimeout(r, 20)); assert.equal(n, 1);
  p.clear(); await m.hear('업데이트해 줘'); assert.match(p.all(), /확인하지 못했어요/);
});
test('새 버전: 이미 말을 시작했으면 끼어들지 않고 다음에 알린다', async () => {
  let go; const p = phone({ http: () => new Promise((r) => { go = async () => r(await list('0.4.1')()); }) }); await p.store.set('welcomed', true); const m = new Mallo(p); await m.start(); await until(() => go); await m.hear('지금 몇 시야'); await go(); await new Promise((r) => setTimeout(r, 30));
  assert.doesNotMatch(p.all(), /새 버전/); assert.equal(await p.store.get('update.told'), undefined); assert.equal(await p.store.get('update.day'), null);
});

test('사진 설명을 부탁하는 말', () => {
  for (const t of ['사진 설명해 줘', '이 사진 뭐야', '사진에 뭐가 있어', '사진 좀 설명해 줘', '이모티콘이 뭐야', '이 그림 무슨 그림이야', '딸이 보낸 사진 설명해 줘'.replace('딸이 보낸 ', '')]) assert.equal(photo.wants(t), 'photo', t);
  for (const t of ['앞에 뭐가 있어', '내 앞에 뭐가 보여', '이거 무슨 색이야', '이 옷 무슨 색이야', '사진 찍어서 설명해 줘', '이게 뭔지 봐 줘', '주변 설명해 줘']) assert.equal(photo.wants(t), 'scene', t);
  for (const t of ['화면 설명해 줘', '이 화면 좀 설명해 줘']) assert.equal(photo.wants(t), 'screen', t);
  for (const t of ['방금 사진에 글자 있어', '아까 사진에 사람이 몇 명이야']) assert.equal(photo.wants(t), 'more', t);
  for (const t of ['화면 읽어 줘', '카카오톡 읽어 줘', '사진 보내 줘', '사진 찍는 방법 알려 줘', '종이 읽어 줘', '오늘 날씨', '주변에 맛집 있어', '사진 정리해 줘', '우리 집 앞에 버스 언제 와', '앞에 있는 글자 읽어 줘']) assert.equal(photo.wants(t), null, t);
});
const seeing = (shot, answer = '바닷가에서 찍은 사진이에요. 두 사람이 웃고 있어요. 글자는 없어요.') => {
  const p = phone({ sent: [], phone: { ready: async () => true, photo: async () => shot }, eyes: { open: async () => ({}), snap: async () => ({ light: 120, image: 'AAAA' }), light: async () => {}, close: async () => {}, frame: async () => ({ light: 100, lines: [] }) } });
  p.http = async (r) => { if (/downloads/.test(r.url)) throw new Error('network'); p.sent.push(JSON.parse(r.body)); return { status: 200, text: JSON.stringify({ choices: [{ message: { role: 'assistant', content: answer } }] }), headers: {} }; }; return p;
};
const withAi = async (p) => { await p.store.set('ai', { provider: 'openrouter', tier: 'free', allowLearning: true }); await p.secret.set('ai.key', 'k'); const m = await boot(p); m.autoListen = false; return m; };
test('사진: 여쭙기 전에는 보내지 않고, 배우지 않는 곳으로만 보내고, 개인정보로 읽는다', async () => {
  const p = seeing({ title: '카카오톡', image: 'QUJD', whole: false }); const m = await withAi(p); const d = m.hear('사진 설명해 줘'); await until(() => m.pending); assert.equal(p.sent.length, 0); assert.match(p.all(), /얼굴과 글자도 함께 가요/);
  await m.hear('네'); await until(() => m.pending); assert.doesNotMatch(p.all(), /바닷가/, '주변을 확인하기 전에 읽지 않는다'); await m.hear('혼자야'); await d;
  assert.match(p.all(), /바닷가/); assert.match(p.all(), /잘못 볼 수도/); assert.deepEqual(p.sent[0].provider, { data_collection: 'deny' }); assert.equal(p.sent[0].messages[1].content[1].image_url.url, 'data:image/jpeg;base64,QUJD');
  p.clear(); await m.hear('방금 사진에 글자 있어'); assert.equal(p.sent.length, 2); assert.match(JSON.stringify(p.sent[1]), /글자 있어/);
});
test('사진: 아니요라고 하면 보내지 않는다. 비밀번호·은행 화면은 묻지도 않고 거절한다', async () => {
  let p = seeing({ title: '카카오톡', image: 'QUJD' }), m = await withAi(p); let d = m.hear('사진 설명해 줘'); await until(() => m.pending); await m.hear('아니요'); await d; assert.equal(p.sent.length, 0); assert.match(p.all(), /보내지 않고/);
  for (const s of [{ title: '우리은행', image: 'x' }, { title: '아무 앱', password: true }]) { p = seeing(s); m = await withAi(p); await m.hear('사진 설명해 줘'); assert.equal(p.sent.length, 0); assert.equal(m.pending, null); assert.match(p.all(), /밖으로 보내지 않을게요/); }
  p = seeing({ self: true }); m = await withAi(p); await m.hear('사진 설명해 줘'); assert.match(p.all(), /사진이 있는 앱을 먼저/);
});
test('눈앞 보기: 찍고 나서도 여쭙고, 그만하면 바로 멈춘다', async () => {
  const p = seeing(null); let m = await withAi(p); let d = m.hear('앞에 뭐가 있어'); await until(() => m.pending); assert.match(p.all(), /방금 찍은 사진/); assert.equal(p.sent.length, 0);
  p.http = () => new Promise(() => {}); await m.hear('네'); await until(() => !m.pending && m.busy); await m.hear('그만'); await d; assert.equal(m.busy, null); assert.match(p.all(), /멈췄어요/);
});
test('사진: AI가 없으면 연결해 드릴지 묻고, 기본판에서는 공유로 보내는 길을 말한다', async () => {
  let p = seeing({ image: 'x' }); let m = await boot(p); m.autoListen = false; const d = m.hear('사진 설명해 줘'); await until(() => m.pending); assert.match(p.all(), /AI를 연결해야/); await m.hear('아니요'); await d;
  p = seeing(null); delete p.phone; p.full = false; m = await boot(p); await m.hear('사진 설명해 줘'); assert.equal(p.all(), '말로 기본판은 다른 앱의 사진을 바로 보지 못해요. 그 사진을 크게 연 뒤 공유 버튼을 누르고, 목록에서 말로를 고르세요. 그러면 글자를 읽고 설명해 드려요.');
});

test('연습: 한 번씩 해 보면 끝까지 간다', async () => {
  const p = fake(); const m = await boot(p); const d = m.hear('연습하기');
  for (const t of ['지금 몇 시야', '다시', '다음', '그만', '아니요']) { await until(() => m.pending); await new Promise((r) => setTimeout(r, 5)); await m.hear(t); }
  await d; assert.match(p.all(), /연습이 끝났어요/); assert.doesNotMatch(p.all(), /이라고\/라고|undefined/);
});
test('연습: 잘 안 돼도 붙잡지 않고 넘어가고, 멈추기를 누르면 그만둔다', async () => {
  let p = fake(), m = await boot(p), d = m.hear('사용법 알려 줘'); await until(() => m.pending); for (let i = 0; i < 3; i++) await m.hear('음 글쎄 그게'); await until(() => /두 번째/.test(p.all())); await m.stop(); await d; assert.equal(m.busy, null); assert.doesNotMatch(p.all(), /끝났어요/);
});

// ── 화면 낭독기가 읽고, 초점이 답으로 간다 ──
const withReader = (over = {}) => { const p = fake({ kind: 'android', ...over }); p.reader = { on: async () => p.on ?? true, onChange: (f) => { p.fire = f; }, hush() {}, quiet: async () => true }; return p; };
const types = (p) => p.events.map((e) => e.type);
test('톡백이 켜져 있으면 말로는 소리를 내지 않고, 답마다 초점을 한 번 옮긴다', async () => {
  const p = withReader(), m = await boot(p); m.earMs = 1; await m.hear('지금 몇 시야'); await until(() => types(p).includes('focus'));
  assert.deepEqual(p.spoken, []); assert.equal(types(p).filter((t) => t === 'focus').length, 1); assert.match(p.events.find((e) => e.type === 'say').text, /지금은/);
});
test('톡백: 결론과 자세한 내용을 한꺼번에 올리고, 넘기라는 말을 하지 않는다', async () => {
  const p = withReader(), m = await boot(p); await m.speaker.present({ summary: '세 곳을 찾았어요.', details: ['첫 집은 열었어요.', '둘째 집은 닫았어요.'] }); await m.speaker.settled();
  assert.deepEqual(p.events.find((e) => e.type === 'answer').items.map((x) => x.text), ['세 곳을 찾았어요.', '첫 집은 열었어요.', '둘째 집은 닫았어요.']); assert.ok(!types(p).includes('say'));
  await m.hear('다음'); assert.equal(p.events.at(-1).type === 'focus' ? p.events.at(-1).at : p.events.find((e) => e.at === 1)?.at, 1);
});
test('톡백: 개인정보는 확인하기 전에 대화에 올라오지 않는다', async () => {
  const p = withReader(), m = await boot(p); m.earMs = 1; const d = m.speaker.present({ summary: '입금 문자가 왔어요.', details: ['연금 53만 원이에요.'] }); await until(() => m.pending); await m.speaker.settled();
  assert.ok(!/53/.test(JSON.stringify(p.events))); await m.hear('같이 있어요'); await d; assert.ok(!/53/.test(JSON.stringify(p.events)));
  const a = m.hear('가린 것 읽어 줘'); await until(() => m.pending); await m.hear('혼자야'); await a; assert.match(JSON.stringify(p.events), /53만/);
});
test('톡백을 끄면 말로 목소리로, 켜면 다시 톡백으로 바뀐다', async () => {
  const p = withReader(), m = await boot(p); p.on = false; await p.fire(false); await m.hear('지금 몇 시야'); assert.match(p.all(), /지금은/); p.clear(); p.on = true; await p.fire(true); await m.hear('지금 몇 시야'); assert.equal(p.all(), '');
});
test('말로 부탁하면 답한 뒤 이어서 듣고, 말씀이 없으면 조용히 끝낸다. 글로 부탁하면 듣지 않는다', async () => {
  let n = 0; const p = withReader({ stt: { available: true, stop() {}, listen: async () => (++n === 1 ? { text: '지금 몇 시야' } : { error: 'silence' }) } }), m = await boot(p); m.earMs = 1;
  await m.listen(); await until(() => n === 2); await new Promise((r) => setTimeout(r, 30)); assert.equal(p.events.filter((e) => e.type === 'say').length, 1); await m.hear('지금 몇 시야'); await new Promise((r) => setTimeout(r, 60)); assert.equal(n, 2);
});

test('여쭙는 중에 다른 부탁을 하면 그 일로 바로 넘어간다', async () => {
  const p = fake(); const m = new Mallo(p); m.autoListen = false; m.start(); await until(() => m.pending); // 첫 인사의 빠르기 묻기
  await m.hear('지금 몇 시야'); assert.match(p.all(), /지금은 .*시/); assert.doesNotMatch(p.all(), /먼저 그만/); assert.ok(!m.pending);
  const q = m.confirm('엄마에게 카카오톡으로, 지금 간다, 이렇게 보낼까요?').then(() => 'sent', () => 'dropped'); await until(() => m.pending); p.clear(); await m.hear('오늘 며칠이야'); assert.equal(await q, 'dropped'); assert.match(p.all(), /하지 않고 넘어갈게요/); assert.match(p.all(), /월 .*일/);
});
test('대답이나 망설임은 새 부탁으로 듣지 않는다', async () => {
  for (const w of ['네 보내 줘', '아니 보내지 마', '글쎄요', '잠깐만', '뭐라고요', '이게 무슨 말이야']) { const p = fake(); const m = await boot(p); m.autoListen = false; let r = null; const h = m.confirm('이렇게 보낼까요?').then((x) => { r = x; }, () => { r = 'dropped'; }); await until(() => m.pending); m.hear(w); await new Promise((x) => setTimeout(x, 60)); assert.notEqual(r, 'dropped', w); if (m.pending) await m.stop(); await h; }
});
