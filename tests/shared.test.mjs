// 다른 앱에서 공유로 보내신 사진과 글 (안드로이드). 글자는 휴대폰 안에서 읽고, AI로 보내는 것은 매번 여쭙는다
import test from 'node:test'; import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs';
import { letter, parts, pick, words } from '../core/shared.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const L = (t, y, o = {}) => ({ t, x: 0.1, y, w: 0.5, h: 0.04, a: 0, c: 0.9, ...o });
const NOTE = [L('행복아파트 안내', 0.1), L('내일 오전 10시부터 물이 나오지 않습니다', 0.2)], P = { image: 'AAA', lines: NOTE }, PLAIN = { image: 'BBB', lines: [] };
/** say: 한마디 하고 다 하거나 새로 여쭐 때까지. give: 다른 앱에서 공유하셨다. sent: AI로 나간 사진 */
const mk = async ({ ai = 'gemini', alone = true, see = '파란 바다 사진이에요. 배가 한 척 있어요.', ...o } = {}) => {
  const sent = [], T = { at: new Date(2026, 11, 25, 14).getTime() }, p = fake({ kind: 'android', full: false, front: async () => true, ...o }), m = await boot(p, { now: () => T.at }); m.autoListen = false;
  if (alone) await m.gate.confirm('alone', p.route); const join = () => { m.ai = { provider: ai, p: { name: '구글' }, chat: async (l) => { sent.push(l.at(-1).content.find((x) => x.type === 'image_url').image_url.url.split(',')[1]); return { content: await (typeof see === 'function' ? see() : see) }; } }; }; if (ai) join();
  const till = async (f) => { const was = m.pending; let end = false; p.clear(); Promise.resolve(f()).finally(() => { end = true; }).catch(() => {}); await until(() => m.pending && m.pending !== was || end && !m.busy); await wait(8); return p.all(); };
  return { p, m, sent, T, say: (t) => till(() => m.hear(t)), give: (shared) => till(() => m.arrive({ shared })) };
};
const ASK = '공유하신 사진을 받았어요. 적힌 글자를 읽어 드릴까요, 어떤 사진인지 설명해 드릴까요? 직접 공유하신 것이 아니면 아니요라고 하세요.';
const SEND = '어떤 사진인지 설명해 드리려면 구글 회사로 보내야 해요. 얼굴과 글자도 함께 가요. 그 회사의 규칙에 따라 AI 학습에 쓰일 수도 있어요. 보낼까요? 네, 아니요로 말씀해 주세요.';
const READ = '공유하신 사진에 적힌 글이에요. 행복아파트 안내. 내일 오전 10시부터 물이 나오지 않습니다', MORE = '어떤 사진인지도 들으시려면, 사진 설명해 줘라고 하세요.';
const HOW = '말로 기본판은 다른 앱의 사진을 바로 보지 못해요. 그 사진을 크게 연 뒤 공유 버튼을 누르고, 목록에서 말로를 고르세요. 그러면 글자를 읽고 설명해 드려요.';

test('글자가 있는 사진: 무엇을 들으실지 한 번 여쭙고, 글자는 AI 없이 읽는다', async () => {
  const { sent, say, give } = await mk({ ai: null }); assert.equal(await give(P), ASK); assert.equal(await say('글자 읽어 줘'), `${READ}\n${MORE}`); assert.deepEqual(sent, []);
});
test('사진에 적힌 글도 개인적인 내용이다. 옆에 누가 있는지 여쭌 뒤에 읽는다', async () => {
  const { say, give } = await mk({ ai: null, alone: false }); await give(P); const q = await say('네'); assert.match(q, /혼자, 아니면 다른 분과/); assert.doesNotMatch(q, /행복아파트/); assert.match(await say('혼자 있어'), /행복아파트 안내/);
});
test('사진 설명: 어디로 보내는지 말하고 여쭌 다음에만 보낸다. 들으신 뒤에 더 물으셔도 된다', async () => {
  const { sent, say, give } = await mk(); await give(P); assert.equal(await say('사진 설명'), SEND); assert.deepEqual(sent, []);
  assert.match(await say('네'), /^네, 사진을 보고 있어요\.\n파란 바다 사진이에요\./); assert.deepEqual(sent, ['AAA']); assert.match(await say('방금 사진에 사람이 있어?'), /파란 바다/); assert.deepEqual(sent, ['AAA', 'AAA']);
  assert.equal(await say('사진 설명해 줘'), SEND, '다시 보내는 것은 다시 여쭌다'); assert.equal(await say('아니요'), '네, 보내지 않고 지웠어요.'); assert.equal(sent.length, 2); assert.equal(await say('사진 설명해 줘'), HOW, '지웠다고 했으면 정말 없다');
});
test('글자를 먼저 들으신 뒤에도, 십 분 안에는 같은 사진을 설명해 달라고 하실 수 있다', async () => {
  const { m, sent, T, say, give } = await mk(); await give(P); await say('글자'); assert.equal(await say('사진 설명해 줘'), SEND); assert.match(await say('네'), /파란 바다/); assert.deepEqual(sent, ['AAA']);
  T.at += 600001; assert.equal(await say('사진 설명해 줘'), HOW); assert.equal(sent.length, 1); assert.equal(m.given, null, '때가 지난 사진은 들고 있지 않는다');
});
test('다른 앱을 보고 계실 때의 사진 설명해 줘는 공유하신 사진이 아니다', async () => {
  const { say, give } = await mk({ front: async () => false }); await give(P); await say('글자'); assert.equal(await say('사진 설명해 줘'), HOW);
  const shot = []; const f = await mk({ full: true, front: async () => false, phone: { ready: async () => true, photo: async () => { shot.push(1); return { image: 'CCC', title: '갤러리' }; } } }); await f.give(P); await f.say('글자'); assert.match(await f.say('사진 설명해 줘'), /^화면에 있는 사진을 구글 회사로 보낼까요\?/); assert.equal(shot.length, 1);
});
test('둘 다 들으시겠다고 하시면 글자를 읽고 이어서 여쭌다', async () => { const { say, give } = await mk(); await give(P); assert.equal(await say('둘 다'), `${READ}\n${SEND}`); });
test('글자가 없는 사진: 못 찾았다고 말하고 바로 설명을 여쭌다. 무늬를 잘못 읽은 한두 글자는 글로 보지 않는다', async () => {
  const say1 = '공유하신 사진을 받았어요. 적힌 글자는 찾지 못했어요. 어떤 사진인지 설명해 드리려면 구글 회사로 보내야 해요. 얼굴과 글자도 함께 가요. 그 회사의 규칙에 따라 AI 학습에 쓰일 수도 있어요. 직접 공유하신 것이 아니면 아니요라고 하세요. 보낼까요? 네, 아니요로 말씀해 주세요.';
  for (const lines of [[], [L('ㅇl', 0.3)], [L('흐린 글자들', 0.3, { c: 0.1 })], undefined]) { const { sent, say, give } = await mk(); assert.equal(await give({ image: 'BBB', lines }), say1); assert.deepEqual(sent, []); await say('네'); assert.deepEqual(sent, ['BBB']); }
  assert.deepEqual(words(NOTE), ['행복아파트 안내', '내일 오전 10시부터 물이 나오지 않습니다']);
});
test('오픈라우터는 학습에 쓰지 않는 곳으로만 보내므로, 학습 이야기를 하지 않는다', async () => { const { give } = await mk({ ai: 'openrouter' }), t = await give(PLAIN); assert.match(t, /오픈라우터를 거쳐 AI 회사로 보내야 해요/); assert.doesNotMatch(t, /학습/); });
test('AI가 없으면 연결할지 여쭙고, 아니라고 하시면 지운다', async () => {
  const { m, sent, say, give } = await mk({ ai: null }); assert.match(await give(PLAIN), /AI를 연결해야 해요\. 직접 공유하신 것이 아니면 아니요라고 하세요\. 지금 연결할까요\?/); assert.equal(await say('아니요'), '네, 사진은 지웠어요.'); assert.equal(m.given, null); assert.deepEqual(sent, []);
});
test('직접 공유하신 것이 아니면: 아니요든 그만이든 지우고, 뒤에 다시 꺼내지 않는다', async () => {
  for (const no of ['아니요', '그만', '내가 공유한 거 아니야']) for (const s of [P, PLAIN]) { const { m, sent, say, give } = await mk(); await give(s); assert.match(await say(no), no === '그만' ? /멈췄어요/ : /지웠어요/, no); assert.equal(m.given, null); assert.equal(await say('사진 설명해 줘'), HOW); assert.deepEqual(sent, []); }
});
test('여쭙는데 다른 부탁을 하시면 그 부탁을 한다', async () => { const { say, give } = await mk(); await give(P); assert.equal(await say('지금 몇 시야'), '지금은 오후 2시예요.'); assert.equal(await say('사진 설명해 줘'), SEND); });
test('고지서를 찍은 사진: 금액과 내는 날부터 말하고, 한 번만 읽었다고 밝힌다', async () => {
  const add = [], { say, give } = await mk({ ai: null, calendar: { list: async () => [], add: async (e) => { add.push(e); } } }); await give({ image: 'C', lines: [L('관리비 고지서', 0.1), L('납부금액 52,000원', 0.2), L('납부기한 2027.01.05', 0.3)] });
  const t = await say('글자 읽어 줘'); assert.match(t, /^공유하신 사진에 적힌 글이에요\. 돈 내라는 종이 같아요\. 금액은 52,000원, 내는 날은 2027년 1월 5일까지예요\. 한 번만 읽은 것이라 숫자가 틀릴 수 있어요\. 다른 분께도 확인해 주세요\./); assert.match(t, /달력에 넣어 드릴까요\?/); assert.doesNotMatch(t, /여러 번 읽어도/);
  await say('네'); assert.deepEqual(add, [{ title: '고지서 내는 날', start: '2027-01-05T09:00' }]);
});
test('약 봉투를 찍은 사진: 약국에 확인하시라고 한다', async () => { const { say, give } = await mk({ ai: null }); await give({ image: 'C', lines: [L('내복약 3일분', 0.1), L('1일 3회 식후 30분 복용', 0.2)] }); assert.match(await say('글자'), /식후 30분 복용\n약 이름이나 먹는 양은 제가 잘못 읽을 수 있어요\. 중요한 것은 약국에/); });
test('열지 못한 사진과 비어 있는 공유는 받지 못했다고 말한다', async () => {
  const { give } = await mk(); assert.equal(await give({ image: 'bad' }), '공유하신 사진을 열 수 없었어요. 화면을 캡처한 사진이나 다른 사진으로 다시 공유해 주세요.'); assert.equal(await give({ text: '' }), '공유하신 것을 받지 못했어요. 한 번 더 공유해 주세요.');
});
test('여쭙던 중에 또 공유하시면 조용히 멈추고 새로 온 것을 받는다', async () => {
  const { m, sent, say, give } = await mk(); await give(P); assert.equal(await give({ image: 'DDD', lines: [L('두 번째 안내문입니다', 0.1)] }), ASK); assert.equal(m.given.image, 'DDD'); assert.match(await say('글자'), /두 번째 안내문입니다/);
  const q = m.confirm('다른 것을 열까요?').catch((e) => e.message); await until(() => m.pending); assert.equal(await give(PLAIN).then((t) => /멈췄/.test(t)), false); assert.equal(await q, 'cancelled'); await say('네'); assert.deepEqual(sent, ['BBB']);
});
test('AI가 일하는 중에 공유하시면 하던 일을 끊지 않고, 끝난 뒤에 여쭌다', async () => {
  let go; const gate = new Promise((r) => { go = r; }), { p, m } = await mk(); m.ai = { provider: 'gemini', p: { name: '구글' }, chat: async () => { await gate; return { content: '기차는 3시에 있어요.' }; } };
  const h = m.hear('내일 부산 가는 기차 찾아 줘'); await until(() => m.agent); p.clear(); await m.arrive({ shared: P }); assert.equal(p.all(), '공유하신 것은 하던 일이 끝나면 볼게요.'); assert.ok(m.agent, '하던 일은 그대로다');
  p.clear(); go(); await h; await until(() => m.pending); assert.match(p.all(), /기차는 3시에 있어요/); assert.ok(p.all().endsWith(ASK));
});
test('공유하신 글: 말로가 쓴 글이 아니라고 밝히고, 여쭌 다음에 읽는다', async () => {
  const { say, give } = await mk(); assert.equal(await give({ text: '오늘 저녁 6시에 만나요' }), '밖에서 온 글이 있어요. 직접 공유하신 것이 아니면 믿지 마세요. 읽어 드릴까요? 네, 아니요로 말씀해 주세요.'); assert.equal(await say('네'), '밖에서 온 글이에요. 오늘 저녁 6시에 만나요');
  await give({ text: '안녕' }); assert.equal(await say('아니요'), '네, 읽지 않고 지웠어요.');
});
test('글 속의 인터넷 주소와 소수점은 문장으로 잘리지 않는다. 주소는 들어 있다고만 한다', () => {
  const W = '인터넷 주소가 들어 있어요. 저는 열지 않았어요. 아는 곳이 아니면 누르지 마세요.';
  assert.deepEqual(letter('서울시, 지하철 요금 인상. https://n.news.naver.com/article/001/0015123456'), { summary: `밖에서 온 글이에요. 서울시, 지하철 요금 인상. ${W}`, details: [] }); assert.deepEqual(letter('https://a.example.com/b'), { summary: `밖에서 온 글이에요. ${W}`, details: [] });
  assert.deepEqual(parts('기온은 3.5도예요. 내일은 비가 와요!\n\n우산 챙기세요'), ['기온은 3.5도예요. 내일은 비가 와요! 우산 챙기세요']); const l = parts(Array(9).fill('서른 글자쯤 되는 문장을 여러 번 되풀이해 봅니다.').join(' ')); assert.ok(l.length > 1 && l.every((x) => x.length <= 113 && x.endsWith('봅니다.')), String(l.map((x) => x.length)));
  const long = letter(`${Array(9).fill('서른 글자쯤 되는 문장을 여러 번 되풀이해 봅니다.').join(' ')} https://a.example.com/b`); assert.equal(long.details.at(-1), W);
});
test('돈이나 정보를 노리는 글처럼 보이면, 읽기 전에 조심하시라고 한다', () => assert.match(letter('[Web발신]\n국세청 환급금 미수령, 확인 https://a.xyz/1').summary, /^밖에서 온 글이에요\. 조심하세요\. .*1 3 9 4번.*국세청 환급금/));
test('톡백: 여쭙는 말과 읽은 글이 화면에 글로 올라가고, 말로 목소리는 나지 않는다', async () => {
  const { p, m, say, give } = await mk({ ai: null, reader: { quiet: async () => {}, hush() {} } }); await m.setVoice('reader', false); await give(P); assert.ok(p.events.some((e) => e.type === 'ask' && e.question === ASK || e.text === ASK), JSON.stringify(p.events).slice(0, 400)); p.events.length = 0; await say('글자 읽어 줘');
  assert.equal(p.events.find((e) => e.type === 'answer').items[0].full, READ); assert.equal(p.spoken.length, 0);
});
test('무엇을 들으실지에 대한 대답을 알아듣고, 다른 부탁은 가로채지 않는다', () => {
  for (const [w, l] of Object.entries({ text: '글자|글자 읽어 줘|글자요|글자를 읽어 줘|읽어 줘|글 읽어 줘|적힌 글자|적힌 글자 읽어 줘|네|네.|응|첫 번째|글자 읽기|내용 읽어 줘|글자만 읽어 줘|글자부터|사진에 적힌 글자 읽어 줘|사진 읽어 줘|글자 좀 읽어 줄래|읽어 주세요', photo: '사진|사진이요|사진 설명|사진 설명해 줘|설명해 줘|어떤 사진인지 설명해 줘|어떤 사진인지 알려 줘|무슨 사진이야|두 번째|사진 봐 줘|사진으로|사진에 뭐가 있어|설명해 주세요', both: '둘 다|둘 다요|둘 다 해 줘|모두|전부 다|다', no: '아니|아니요|그만|됐어|안 볼래|공유 안 했어|내가 공유한 거 아니야|나 공유한 적 없는데|둘 다 아니야|싫어|괜찮아|지워 줘', null: '지금 몇 시야|엄마한테 전화해 줘|날씨 알려 줘|카톡 읽어 줘|뉴스 읽어 줘|글쎄|글자 크게 해 줘|다음 주 날씨|다음|글자 색 바꿔 줘|설명서 읽어 줘' })) for (const t of l.split('|')) assert.equal(String(pick(t)), w, t);
});
test('기본판에서 다른 앱의 사진이나 화면을 물으시면, 공유로 보내는 길을 말한다', async () => {
  const { say } = await mk(); assert.equal(await say('사진 설명해 줘'), HOW); assert.equal(await say('화면 설명해 줘'), HOW.replace('사진을 바로', '화면을 바로').replace('그 사진을 크게 연 뒤', '화면을 캡처한 뒤'));
});
test('안드로이드: 공유 목록에 사진과 글로 나오고, 다른 앱이 내준 것만 받는다', () => {
  const at = (f) => readFileSync(new URL(`../android/app/src/main/${f}`, import.meta.url), 'utf8'), x = at('AndroidManifest.xml'), j = at('java/app/mallo/Shared.java');
  for (const type of ['image/*', 'text/plain']) assert.ok(x.includes(`<intent-filter><action android:name="android.intent.action.SEND" /><category android:name="android.intent.category.DEFAULT" /><data android:mimeType="${type}" /></intent-filter>`), type);
  assert.match(j, /SCHEME_CONTENT\.equals\(u\.getScheme\(\)\)/); assert.match(j, /!h\.equals\(me\) && !h\.startsWith\(me \+ "\."\)/); assert.doesNotMatch(j, /openFileOutput|FileOutputStream|getCacheDir|getFilesDir/, '받은 사진을 파일로 남기지 않는다');
});
test('공유하신 사진은 10분 뒤에 저절로 놓는다. 그 사이에 새로 공유하신 것은 건드리지 않는다. 개인정보 안내에도 그렇게 적혀 있다', async () => {
  const real = globalThis.setTimeout, late = []; globalThis.setTimeout = (f, ms, ...a) => (ms === 600000 ? (late.push(f), { unref() {} }) : real(f, ms, ...a));
  try { const { m, say, give } = await mk(); await give(P); await say('글자'); assert.equal(m.given.image, 'AAA'); assert.equal(late.length, 1); await give({ ...P, image: 'CCC' }); await say('글자'); assert.equal(late.length, 2); late[0](); assert.equal(m.given.image, 'CCC'); late[1](); assert.equal(m.given, null); } finally { globalThis.setTimeout = real; }
  const page = readFileSync(new URL('../site/pages/privacy.html', import.meta.url), 'utf8'); for (const t of ['다른 앱에서 공유하신 사진과 글', '10분 동안만 쓰고, 말로를 끄면 사라져요', '길동무', '연락처 전체를 보는 권한은 달라고 하지 않아요', '날씨와 미세먼지']) assert.ok(page.includes(t), t);
});
