// 설치 없이 쓰는 웹 버전: 아이폰 받아쓰기 먹통, 사진 이어 묻기, 못 하는 부탁, 로그인하러 다녀오기
import test from 'node:test'; import assert from 'node:assert/strict'; import { ear } from '../ui/ear.js'; import { flip } from '../core/photo.js'; import * as lite from '../core/lite.js'; import { twice } from '../core/sound.js'; import { speakable } from '../core/text.js'; import { systemPrompt, toolsFor } from '../core/agent.js'; import { fake, boot, until } from './fake.mjs';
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
// ── 웹에서 못 하는 부탁과 AI가 외운 번호
const links = (p) => p.events.filter((e) => e.type === 'link').map((e) => e.label), L = { news: '뉴스는 못 해요.', letters: '메시지는 못 해요.', press: '누르기는 못 해요.', notifications: '알림은 못 해요.', read_screen: '화면은 못 읽어요.', open_app: '앱은 못 열어요.', screen: '화면은 못 봐요.' };
test('웹에서 AI를 연결해도 못 하는 부탁에는 AI를 권하지 않고, 까닭과 바로 누를 버튼을 드린다', async () => {
  const want = [['근처 치과 찾아서 전화번호 알려 줘', '네이버에서 근처 치과 전화번호 찾기'], ['내일 부산 가는 기차 찾아 줘', '네이버에서 내일 부산 가는 기차 찾기'], ['내일 아침 부산 가는 기차 몇 시에 있어', '네이버에서 내일 아침 부산 가는 기차 시간 찾기'], ['점자 도서관 전화번호 뭐야', '네이버에서 점자 도서관 전화번호 찾기'], ['국립중앙도서관 내일 열어?', '네이버에서 국립중앙도서관 운영 시간 찾기'], ['이마트 몇 시에 닫아', '네이버에서 이마트 영업시간 찾기'], ['이 근처 약국 어디야', '네이버에서 근처 약국 찾기'], ['오늘 환율 얼마야', '네이버에서 오늘 환율 찾기'], ['시청역까지 어떻게 가', '네이버에서 시청역 가는 길 찾기'], ['택시 불러 줘', '네이버에서 콜택시 전화번호 찾기'], ['장애인 콜택시 불러 줘', '네이버에서 장애인 콜택시 전화번호 찾기'], ['기차표 예매해 줘', '네이버에서 기차표 예매 찾기'], ['쿠팡에서 휴지 주문해 줘', '네이버에서 쿠팡 휴지 찾기'], ['트로트 틀어 줘', '유튜브에서 트로트 찾기'], ['유튜브에서 임영웅 노래 찾아 줘', '유튜브에서 임영웅 노래 찾기'], ['KBS 라디오 틀어 줘', '네이버에서 KBS 라디오 듣기 찾기'], ['유튜브 열어 줘', '유튜브 열기'], ['뉴스 들려 줘', '네이버에서 오늘 뉴스 찾기'], ['인터넷에서 전동 칫솔 찾아 줘', '네이버에서 전동 칫솔 찾기'],
    ['에어컨 켜 줘'], ['와이파이 켜 줘'], ['지금 어디야'], ['부재중 전화 있어?'], ['손전등 켜 줘'], ['엄마한테 5만원 보내 줘'], ['확인 눌러 줘'], ['길 찾아 줘'], ['말로 꺼 줘'], ['엄마 전화번호 알려 줘'], ['톡백이 말을 안 해']];
  for (const [t, l] of want) for (const ai of [false, true]) {
    const { p, m, sent } = await web({ lite: L }); if (!ai) m.ai = null; await say(m, t); const said = heard(p);
    assert.equal(m.pending, null, `${t}: 여쭙지 않는다`); assert.equal(sent.length, 0, `${t}: AI에게 보내지 않는다`); assert.deepEqual(links(p), l ? [l] : [], t); if (l) assert.ok(said.includes(`화면의 ${l} 버튼을 누르`), `${t}: ${said}`); assert.doesNotMatch(said, /기본판|연결할까요/, t); assert.ok(said.length > 8, t);
  }
  const { p, m } = await web({ lite: L }); await say(m, '근처 치과 찾아서 전화번호 알려 줘'); assert.equal(p.events.find((e) => e.type === 'link').url, `https://search.naver.com/search.naver?query=${encodeURIComponent('근처 치과 전화번호')}`); assert.equal(heard(p), '여기서는 인터넷을 찾아 드리지 못해요. 화면의 네이버에서 근처 치과 전화번호 찾기 버튼을 누르시면, 찾은 화면이 새로 열려요.');
});
test('AI가 답할 수 있는 말은 가로채지 않는다', async () => {
  for (const t of ['환율이 뭐야', '이 글에서 틀린 거 찾아 줘', '기차에서 할 수 있는 운동 알려 줘', '주소 바꾸는 방법 알려 줘', '엄마 생신에 보낼 문자 써 줘', '근처에 사는 친구한테 보낼 인사말 알려 줘', '거기 전화번호 알려 줘', '방금 사진에 있는 전화번호 알려 줘', '전화번호도 있어?', '유통기한은?', '전화번호가 영어로 뭐야', '기초연금 신청하는 방법 알려 줘', '성공으로 가는 길 알려 줘', '인증번호가 뭐야', '집 주소가 뭐야', '영희가 보낸 주소 어디야', '혈압계 어떻게 눌러', '주변에 뭐가 있어', '역사가 왜 중요해', '고혈압에 좋은 음식 알려 줘', '심심해', '책 추천해 줘', '장애인 활동지원은 어디에 신청해?', '기초연금 언제 신청해', '여권은 어떻게 발급해', '보험은 꼭 가입해야 해', '백내장 수술은 어디서 예약해']) assert.equal(lite.cannot(t, L, true), null, t);
  for (const t of ['차이나타운 맛집 알려 줘', '왜관역 가는 기차 찾아 줘', '역사박물관 전화번호 알려 줘', '시내버스 시간표 알려 줘']) assert.ok(lite.cannot(t, L, true)?.link, t);
});
test('AI를 연결하시기 전에 무엇이 되고 안 되는지 말하고, 싫다고 하시면 직접 찾아보실 버튼을 드린다', async () => {
  const { p, m } = await web({ lite: L }); m.ai = null; await say(m, '당뇨에 좋은 음식 알려 줘'); assert.match(m.pending.question, /^이 말씀에는 AI를 연결해야 답해 드릴 수 있어요\. 여기서 AI는 묻고 답하기와 글쓰기, 사진 설명을 해요\. 인터넷 찾기, 전화, 다른 앱 쓰기는 연결해도 못 해요\. 지금 연결할까요\?$/);
  await say(m, '아니요'); assert.deepEqual(links(p), ['네이버에서 당뇨에 좋은 음식 찾기']); assert.match(heard(p), /네\. 직접 찾아보시려면 화면의 네이버에서 당뇨에 좋은 음식 찾기 버튼을 누르세요\.$/);
  p.events.length = 0; await say(m, '엄마 생신에 보낼 문자 써 줘'); assert.equal(m.pending.question, 'AI를 연결해야 답해 드릴 수 있어요. 지금 연결할까요?', '두 번째부터는 짧게'); await say(m, '에어컨 켜 줘'); assert.equal(m.pending, null, '여쭙는 중에 하신 새 부탁도 받는다'); assert.match(heard(p), /에어컨을 켜고 끄지 못해요/); assert.deepEqual(links(p), []);
});
test('AI가 외운 전화번호에는 틀릴 수 있다고 먼저 밝히고, 찾아볼 버튼을 드린다. 말씀하셨거나 사진에 있던 번호는 그대로 읽는다', async () => {
  const x = await web({ lite: L }); x.task = () => done('행복복지관은 02-123-4567로 전화하시면 돼요.'); await say(x.m, '복지관에서 무엇을 배울 수 있어');
  assert.match(heard(x.p), /AI가 외운 번호라 틀릴 수 있어요\. 행복복지관은/); assert.match(heard(x.p), /전화하시기 전에, 맞는 번호인지 다른 분께 확인해 주세요\.$/); assert.deepEqual(links(x.p), []);
  for (const n of ['1588-1234', '0212345678', '0 2, 1 2 3 4, 5 6 7 8', '1577 0000', '031) 123-4567']) { const r = { summary: '물어보실 곳을 알려 드릴게요.', details: ['천천히 하세요.', `번호는 ${n}이에요.`] }; const a = lite.after(r, '행복치과 알려 줘', []); assert.match(r.details[1], /^AI가 외운 번호라 틀릴 수 있어요/, n); assert.equal(a.link.label, '네이버에서 행복치과 찾기'); }
  for (const s of ['급하시면 119에 전화하세요.', '임진왜란은 1592-1598년이에요.', '청나라는 1644-1911년이에요.', '12,000원이에요.', '1588년이에요.']) { const r = { summary: s, details: [] }; assert.equal(lite.after(r, '알려 줘', []), null, s); assert.equal(r.summary, s); }
  const y = await web({ lite: L }); y.task = () => done('치과 02-123-4567, 이렇게 적어 두시면 돼요.'); await say(y.m, '치과 번호 02-123-4567 외우기 쉽게 만들어 줘'); assert.doesNotMatch(heard(y.p), /외운 번호/); await say(y.m, '다시 짧게 해 줘'); assert.doesNotMatch(heard(y.p), /외운 번호/, '앞에서 말씀하신 번호다');
  const z = await web({ lite: L }); z.photo = '행복약국 봉투예요. 전화번호는 02-777-8888이에요.'; z.task = () => done('02-777-8888이에요.'); await all(z.m, '약 봉투 읽어 줘', '네', '전화번호도 있어?'); assert.doesNotMatch(heard(z.p), /외운 번호/);
});
test('웹의 AI에게는 여기서 되는 일만 시킨다. 찾아볼 것은 버튼으로 나가고, 넘겨 드릴 화면이 없으면 헛걸음시키지 않는다', async () => {
  const lt = { lite: L, kind: 'web' }, s = systemPrompt(lt, Date.now(), '수원에 산다'); assert.match(s, /인터넷 검색도, 기기 조작도 못 한다/); assert.match(s, /전화번호, 주소, 가격, 시세, 시간표, 여는 시간, 요즘 소식은 외운 것을 말하지 않는다/); assert.match(s, /수원에 산다/); assert.doesNotMatch(s, /먼저 찾아본다|검색 결과부터|handoff|아는 만큼만|직접 끝까지|114/);
  const names = toolsFor(lt).map((t) => t.function.name); assert.deepEqual(names, ['finish', 'ask_user', 'remember']); assert.ok(toolsFor(lt)[0].function.parameters.properties.search); assert.equal(toolsFor({ web: {} })[0].function.parameters.properties.search, undefined); assert.ok(toolsFor({ web: {} }).some((t) => t.function.name === 'handoff'));
  const x = await web({ lite: L }); x.task = () => done('여기서는 여는 시간을 찾아볼 수 없어요.', { search: '행복미용실 영업시간' }); await say(x.m, '행복미용실은 쉬는 날이 언제일 것 같아'); assert.deepEqual(links(x.p), ['네이버에서 행복미용실 영업시간 찾기']); assert.match(heard(x.p), /직접 찾아보시려면 화면의 네이버에서 행복미용실 영업시간 찾기 버튼을 누르세요/);
  const y = await web({ lite: L }); y.task = (msgs, n) => (n === 1 ? call('handoff', { what: '코레일에 로그인해 주세요' }) : done('여기서는 예매해 드릴 수 없어요.')); await say(y.m, '코레일 표를 어떻게 하면 좋을까'); assert.equal(y.m.pending, null); assert.match(y.sent[1].msgs.at(-1).content, /넘겨 드릴 화면이 없습니다/); assert.doesNotMatch(heard(y.p), /로그인해 주세요/);
  const z = await web({ lite: L }); z.task = () => done('찾아볼 수 없어요.', { search: '[가림:전화번호1] 누구' }); await say(z.m, '이 번호 누구 것인지 궁금해'); assert.deepEqual(links(z.p), []);
});
// ── 이어폰을 알 수 없는 기기
test('이어폰이 꽂혔는지 알 수 없는 웹에서는 끼셨다고 하셔도 연결되지 않았다고 하지 않고, 소리가 이어폰으로만 들리는지 여쭌 뒤에 두 시간까지만 믿는다', async () => {
  const x = await web({ route: { headphones: null, name: '' } }); await say(x.m, '이어폰 꼈어'); assert.equal(x.m.pending?.question, '이 기기로는 이어폰이 꽂혔는지 알 수 없어요. 소리가 이어폰으로만 들리시나요?'); assert.equal(x.m.gate.trust, null, '여쭙기 전에는 믿지 않는다');
  await say(x.m, '네'); assert.match(heard(x.p), /이제 개인정보도 읽어 드릴 수 있어요/); assert.equal(x.m.gate.trust.how, 'earphones'); assert.equal(x.m.gate.trust.until - x.t, 2 * 3600000, '빠진 것을 알 수 없으니 길게 믿지 않는다'); assert.doesNotMatch(heard(x.p), /연결되지 않았어요/);
  const y = await web({ route: { headphones: null, name: '' } }); await all(y.m, '이어폰 꼈어', '아니요'); assert.match(heard(y.p), /개인정보는 가리고 읽을게요/); assert.equal(y.m.gate.trust.how, 'company');
  const known = await web({ route: { headphones: true, name: '버즈' } }); await say(known.m, '이어폰 꼈어'); assert.equal(known.m.pending, null); assert.equal(known.m.gate.trust.until - known.t, 5 * 3600000, '빠지면 알 수 있는 기기는 전과 같다');
  const off = await web({ route: { headphones: false, name: '' } }); await say(off.m, '이어폰 꼈어'); assert.match(heard(off.p), /아직 이어폰이 연결되지 않았어요/);
});
test('이어폰을 알 수 없으면 소리가 밖으로 나간다고 단정하지 않고, 이어폰이 빠지면 여쭙겠다고 약속하지도 않는다', async () => {
  const x = await web({ route: { headphones: null, name: '' }, lite: L }); x.photo = '안내문이에요. 전화번호는 010-1234-5678이에요.'; await all(x.m, '사진 설명해 줘', '네'); assert.match(x.m.pending?.question ?? '', /혼자, 아니면 다른 분과 같이 있어요/); assert.doesNotMatch(x.m.pending.question, /밖으로 나가요/);
  await say(x.m, '이어폰 꼈어'); assert.match(x.m.pending?.question ?? '', /이어폰으로만 들리시나요/); await say(x.m, '네'); assert.match(heard(x.p), /0 1 0, 1 2 3 4, 5 6 7 8/, '부탁하신 번호를 들으신다'); assert.equal(x.m.gate.trust.until - x.t, 2 * 3600000);
  const y = await web({ route: { headphones: null, name: '' } }); await say(y.m, '개인정보 다섯 시간마다 물어봐'); assert.match(heard(y.p), /이 기기로는 이어폰이 빠진 것을 알 수 없어요\. 그래서 길어도 두 시간에 한 번은 여쭤볼게요\.$/); assert.doesNotMatch(heard(y.p), /그때는 바로/); await say(y.m, '개인정보 두 시간마다 물어봐'); assert.match(heard(y.p), /두 시간에 한 번 여쭤볼게요\.$/);
  const z = await web({ route: { headphones: false, name: '' } }); await say(z.m, '개인정보 다섯 시간마다 물어봐'); assert.match(heard(z.p), /다섯 시간에 한 번 여쭤볼게요\. 이어폰이 빠지면 그때는 바로 다시 여쭤봐요/);
});
// ── 목소리 겹침, 마이크와 아이폰
test('목소리가 겹친다고 하시면 AI를 권하지 않는다. 화면 낭독기 이름을 말씀하시면 바로, 아니면 한 번 여쭌 뒤에 말로 목소리를 끈다', async () => {
  for (const t of ['톡백이랑 겹쳐', '보이스오버랑 소리가 겹쳐 들려', '화면 낭독기로 바꿔 줘', '톡백으로 바꿔 줘']) { const { p, m } = await web({ lite: L }, false); m.ai = null; await say(m, t); assert.equal(m.pending, null, t); assert.equal(m.speaker.reader, true, t); assert.match(heard(p), /화면 낭독기가 읽어요/, t); }
  for (const t of ['소리가 겹쳐', '두 목소리가 같이 나와', '소리가 두 번 들려']) { const { p, m } = await web({ lite: L }, false); m.ai = null; await say(m, t); assert.match(m.pending?.question ?? '', /함께 들리시나요/, t); assert.equal(m.speaker.reader, false, '꺼져 있는데 바꾸면 아무 소리도 나지 않는다'); await say(m, '네'); assert.equal(m.speaker.reader, true); assert.match(heard(p), /제 목소리는 끄고/); }
  const no = await web({ lite: L }, false); await all(no.m, '소리가 겹쳐', '아니요'); assert.equal(no.m.speaker.reader, false); assert.match(heard(no.p), /그대로 둘게요/);
  const on = await web({ lite: L }); await say(on.m, '소리가 겹쳐'); assert.equal(on.m.pending, null); assert.match(heard(on.p), /저는 말소리를 내지 않아요/);
  for (const t of ['일정이 겹쳐', '두 번 들려 줘', '톡백이랑 같이 읽어 줘', '두 번째 소리가 뭐야', '같은 말 두 번 하지 마']) assert.equal(twice(t), null, t);
});
test('웹에서 마이크가 안 되거나 아이폰에서 쓰시려고 하면 AI를 권하지 않고 바로 답한다. 아이폰에 없는 앱을 쓰라고 하지 않는다', async () => {
  for (const t of ['마이크가 안 돼', '말하기 버튼이 안 돼', '내 말을 못 알아들어']) { const { p, m } = await web({ lite: L }); m.ai = null; await say(m, t); assert.equal(m.pending, null, t); assert.match(heard(p), /허용을 누르세요.*키보드의 받아쓰기로 말씀하셔도 돼요\.$/, t); }
  for (const t of ['아이폰에서도 돼?', '아이폰에 말로 어떻게 깔아', '아이폰에서 쓸 수 있어?']) { const { p, m } = await web({ lite: L }); m.ai = null; await say(m, t); assert.equal(m.pending, null, t); assert.match(heard(p), /아이폰에서는 설치하지 않고 이 화면에서 바로 쓰시면 돼요/, t); assert.deepEqual(links(p), ['홈 화면에 추가하는 방법 열기']); }
  const a = await web({ lite: L }); await say(a.m, '10분 뒤에 알려 줘'); assert.match(heard(a.p), /안드로이드 휴대폰에 설치한 말로에서 할 수 있어요/);
  for (const t of ['아이폰 화면 캡처 어떻게 해', '아이폰 얼마야', '아이폰에서 톡백 되나', '노래방 마이크 추천해 줘', '엄마가 내 말을 못 알아들어']) assert.equal(lite.usage(t), null, t);
});
// ── AI에 로그인하러 다녀오시는 길
/** 오픈라우터로 떠났다가 돌아오는 웹 흉내. left: 떠날 때 맡긴 것 */
const trip = async (o = {}) => {
  const left = [], x = await web({ lite: L, reader: { on: async () => true, quiet: async () => {} }, canLeave: () => true, callback: 'https://x/web/', leave(url, keep) { this.left = true; left.push({ url, keep: JSON.parse(JSON.stringify(keep)) }); }, http: async (r) => (/auth\/keys/.test(r.url) ? { status: 200, text: JSON.stringify({ key: 'sk-or-v1-test' }) } : { status: 200, text: JSON.stringify({ choices: [{ message: r.body.includes('네 라고만') ? { content: '네' } : { content: null, tool_calls: [{ id: '1', type: 'function', function: { name: 'finish', arguments: JSON.stringify({ summary: '주민센터에 신청하시면 돼요.', details: [], private: false }) } }] } }] }) }), ...o }); x.m.ai = null;
  return Object.assign(x, { left, home: async (more = {}) => { const k = left.at(-1).keep; const y = await trip(o); y.t = x.t + 60000; const go = y.m.arrive({ back: { ...k, code: 'abc', got: k.state, ...more } }); await Promise.race([go, until(() => y.m.pending)]); await wait(60); return y; } });
};
test('부탁하시다가 AI를 연결하러 다녀오시면, 그 부탁을 기억했다가 이어서 할지 여쭙는다', async () => {
  const x = await trip(); await all(x.m, '장애인 활동지원은 어디에 신청해?', '네', '무료', '네'); assert.equal(x.left.length, 1); assert.equal(x.left[0].keep.wish.text, '장애인 활동지원은 어디에 신청해?');
  const y = await x.home(); assert.match(heard(y.p), /AI가 연결됐어요/); assert.equal(y.m.pending?.question, '아까 하신 말씀이에요. 장애인 활동지원은 어디에 신청해? 이어서 할까요?'); assert.doesNotMatch(heard(y.p), /궁금한 것을 물어보세요/, '이어서 여쭐 것이 있으면 다른 권유는 하지 않는다');
  y.p.events.length = 0; await say(y.m, '네'); await until(() => /주민센터/.test(heard(y.p))); assert.ok(y.p.events.some((e) => e.type === 'user' && e.text === '장애인 활동지원은 어디에 신청해?'), '대화에도 다시 적힌다');
  const n = await x.home(); await say(n.m, '아니요'); assert.match(heard(n.p), /하지 않을게요/); assert.doesNotMatch(heard(n.p), /주민센터/);
  const z = await trip(); await all(z.m, '약 봉투 읽어 줘', '네', '무료', '네'); assert.equal(z.left[0].keep.wish.text, '약 봉투 읽어 줘'); const w = await z.home(); await say(w.m, '네'); await until(() => /사진 찍기나 저장된 사진 고르기/.test(heard(w.p)));
});
test('맡긴 부탁은 10분까지만 쓰고, 로그인을 마치지 않으셨으면 버린다. 건강이나 번호가 든 말은 소리 내어 되풀이하지 않는다', async () => {
  const x = await trip(); await all(x.m, '요약하는 법 좀 가르쳐 줄래', '네', '무료', '네'); const k = x.left[0].keep;
  const late = await x.home({ wish: { ...k.wish, at: k.wish.at - 700000 } }); assert.equal(late.m.pending, null); assert.match(heard(late.p), /궁금한 것을 물어보세요/);
  const quit = await x.home({ code: null }); assert.equal(quit.m.pending, null); assert.match(heard(quit.p), /로그인이 끝나지 않았어요\. 괜찮아요/); assert.doesNotMatch(heard(quit.p), /이어서 할까요/);
  for (const t of ['우울증 약을 끊어도 되는지 알려 줘', '010-1234-5678이 어느 통신사야']) { const y = await trip(); await all(y.m, t, '네', '무료', '네'); const h = await y.home(); assert.equal(h.m.pending?.question, '아까 부탁하신 것을 이어서 할까요?', t); }
  const own = await trip(); await all(own.m, 'AI 연결해 줘', '무료', '네'); assert.equal(own.left[0].keep.wish, undefined); const h = await own.home(); assert.equal(h.m.pending, null); assert.match(heard(h.p), /궁금한 것을 물어보세요/);
});
test('인터넷이 끊겨 있으면 로그인하러 떠나지 않는다', async () => {
  let on = false; const x = await trip({ online: async () => on }); await say(x.m, 'AI 연결해 줘'); assert.equal(x.m.pending, null, '끝까지 안내한 뒤에 막지 않는다'); assert.match(heard(x.p), /인터넷이 끊겨 있어서 AI에 로그인할 수 없어요/); assert.equal(x.left.length, 0);
  on = true; await all(x.m, 'AI 연결해 줘', '무료'); on = false; await say(x.m, '네'); assert.equal(x.left.length, 0, '떠나기 바로 전에도 본다'); assert.match(heard(x.p), /인터넷이 연결되면, AI 연결해 줘라고 다시 말씀해 주세요\.$/);
});
// ── 급할 때 누르실 전화 버튼, 번호 읽기
test('휴대폰의 웹에서는 119를 부르시면 누르실 전화 걸기 버튼을 드린다. 급한 말에도 여쭙지 않고 바로 드린다. 컴퓨터에서는 걸 수 있다고 하지 않는다', async () => {
  const tel = (p) => p.events.filter((e) => e.type === 'link').map((e) => [e.label, e.url]);
  for (const [t, n] of [['119 불러 줘', '119'], ['112에 신고해 줘', '112'], ['가슴이 너무 아파', '119'], ['가스 냄새가 나', '119']]) { const { p, m } = await web({ lite: L, outside: { tel: true } }); m.ai = null; await say(m, t); assert.equal(m.pending, null, t); assert.deepEqual(tel(p), [[`${n}에 전화 걸기`, `tel:${n}`]], t); assert.match(heard(p), new RegExp(`화면의 ${n.split('').join(' ')}에 전화 걸기 버튼을 누르세요\\.$`), t); }
  const { p, m } = await web({ lite: L }); await say(m, '119 불러 줘'); assert.deepEqual(tel(p), []); assert.match(heard(p), /휴대폰으로 1 1 9에 전화하시거나/);
});
test('1577로 시작하는 대표 번호도 한 자리씩 읽는다. 해를 적은 것은 그대로 읽는다', () => {
  for (const [a, b] of [['코레일은 1544-7788이에요.', '코레일은 1 5 4 4, 7 7 8 8이에요.'], ['1577-1577로 전화하세요.', '1 5 7 7, 1 5 7 7로 전화하세요.'], ['고객센터 1588-1234', '고객센터 1 5 8 8, 1 2 3 4'], ['02-123-4567', '0 2, 1 2 3, 4 5 6 7'], ['임진왜란은 1592-1598년이에요.', '임진왜란은 1592-1598년이에요.'], ['1811-1822', '1811-1822'], ['1588-1599 년', '1588-1599 년'], ['11588-1234', '11588-1234'], ['1577-12345', '1577-12345']]) assert.equal(speakable(a), b);
});
// ── 남에게 보낼 글: 보내기 창과 복사는 누르신 순간에만 되므로 글을 담은 버튼을 드린다
const phone = (o = {}) => web({ lite: L, send: async () => 'ok', copy: async () => true, outside: { tel: true }, ...o }), cards = (p) => p.events.filter((e) => e.type === 'share').map((e) => e.text), last = (p) => p.events.filter((e) => e.type === 'say').at(-1)?.text;
test('휴대폰의 웹: 보낼 글을 버튼에 담아 드리고, 앱과 받는 분을 고르시라고 말한다. 대신 보냈다고 하지 않는다', async () => {
  for (const [t, text, say1] of [['엄마한테 저녁 먹고 간다고 카톡 보내 줘', '저녁 먹고 간다', '보낼 글이에요. 저녁 먹고 간다. 화면의 보내기 창 열기 버튼을 누르고 카카오톡을 고른 다음, 엄마를 찾아 보내세요.'], ['영희에게 늦는다고 문자 보내 줘', '늦는다', '보낼 글이에요. 늦는다. 화면의 보내기 창 열기 버튼을 누르고 메시지를 고른 다음, 영희를 찾아 보내세요.'], ['고맙다고 답장해 줘', '고맙다', '보낼 글이에요. 고맙다. 화면의 보내기 창 열기 버튼을 누르고 카카오톡을 고른 다음, 받는 분을 찾아 보내세요.']]) {
    const { p, m } = await phone(); m.ai = null; await say(m, t); assert.equal(m.pending, null, t); assert.deepEqual(cards(p), [text], t); assert.equal(last(p), say1); assert.doesNotMatch(heard(p), /보냈어요|AI를 연결/);
  }
  const { p, m } = await phone(); await say(m, '엄마한테 카톡 보내 줘'); assert.match(m.pending.question, /^엄마에게 뭐라고 보낼까요\?/); await say(m, '지금 출발한다고 해 줘'); assert.deepEqual(cards(p), ['지금 출발한다']);
  const q = await phone(); await all(q.m, '카톡 보내 줘', '안 보낼래'); assert.deepEqual(cards(q.p), []); assert.match(heard(q.p), /보내지 않았어요/);
});
test('담은 글을 고치시거나 받는 분을 바꾸신다. 다른 부탁은 그대로 다른 부탁으로 듣는다', async () => {
  const { p, m } = await phone(); await say(m, '엄마한테 일곱 시에 간다고 카톡 보내 줘'); await say(m, '엄마 말고 아빠한테 보내 줘'); assert.deepEqual(cards(p), ['일곱 시에 간다', '일곱 시에 간다']); assert.match(last(p), /아빠를 찾아 보내세요\.$/);
  await say(m, '아니 여덟 시로 바꿔'); assert.match(m.pending.question, /^아빠에게 뭐라고 보낼까요\?/); await say(m, '여덟 시에 간다'); assert.equal(cards(p).at(-1), '여덟 시에 간다');
  await say(m, '네 보내 줘'); assert.equal(cards(p).length, 4); assert.equal(last(p), '보낼 글을 담았어요. 화면의 보내기 창 열기 버튼을 누르고 카카오톡을 고른 다음, 아빠를 찾아 보내세요.');
  await say(m, '지금 몇 시야'); assert.equal(cards(p).length, 4); assert.match(heard(p), /오전|오후/);
});
test('컴퓨터의 웹과 보내기 창이 없는 인터넷 앱에서는 되는 것만 말한다', async () => {
  const a = await web({ lite: L, copy: async () => true }); a.m.ai = null; await say(a.m, '엄마한테 간다고 카톡 보내 줘'); assert.deepEqual(cards(a.p), []); assert.equal(last(a.p), L.letters);
  const b = await phone({ send: undefined }); await say(b.m, '엄마한테 간다고 카톡 보내 줘'); assert.deepEqual(cards(b.p), ['간다']); assert.match(last(b.p), /화면의 글 복사하기 버튼을 누르고, 카카오톡에서 엄마를 찾아 붙여 넣으세요\.$/);
  const c = await phone(); await say(c.m, '카톡 읽어 줘'); assert.equal(last(c.p), L.letters); await say(c.m, '이거 복사해 줘'); assert.match(last(c.p), /^복사할 글이 아직 없어요\. 엄마한테 지금 간다고 카톡 보내 줘처럼/); assert.deepEqual(cards(c.p), []);
});
test('AI가 써 드린 글은 들려드린 뒤 보내기와 복사 버튼을 드린다. AI가 답에 빠뜨려도 꼭 들려드린다', async () => {
  const x = await phone(); x.task = () => done('생일 축하 문자예요.', { letter: '어머니, 생신 축하드려요. 늘 건강하세요.' }); await say(x.m, '어머니께 보낼 생일 축하 문자 써 줘'); await until(() => cards(x.p).length);
  assert.deepEqual(cards(x.p), ['어머니, 생신 축하드려요. 늘 건강하세요.']); assert.match(heard(x.p), /생일 축하 문자예요\..*어머니, 생신 축하드려요/s); assert.match(last(x.p), /^보내시려면 화면의 보내기 창 열기 버튼을, 다른 곳에 붙여 넣으시려면 글 복사하기 버튼을 누르세요\.$/);
  await say(x.m, '이거 엄마한테 카톡으로 보내 줘'); assert.equal(cards(x.p).at(-1), '어머니, 생신 축하드려요. 늘 건강하세요.'); assert.match(last(x.p), /^써 드린 글을 담았어요\. .*엄마를 찾아 보내세요\.$/); assert.equal(x.sent.length, 1, 'AI에게 다시 묻지 않는다');
  await say(x.m, '방금 글 복사해 줘'); assert.match(last(x.p), /^화면의 글 복사하기 버튼을 누르시면 써 드린 글이 복사돼요\.$/);
  const y = await web({ lite: L, copy: async () => true }); y.task = () => done('무지개는 물방울에 햇빛이 꺾여서 생겨요.', { details: ['비가 그친 뒤 해를 등지면 보여요.'] }); await say(y.m, '무지개는 왜 생겨'); await until(() => /햇빛/.test(heard(y.p))); await say(y.m, '이거 메일로 보내 줘');
  assert.deepEqual(cards(y.p), ['무지개는 물방울에 햇빛이 꺾여서 생겨요.\n비가 그친 뒤 해를 등지면 보여요.']); assert.match(last(y.p), /^여기서는 보내지 못해요\. 화면의 글 복사하기 버튼을 누르시면 방금 드린 답이 복사돼요\./);
});
test('엄마에게 뭐라고 보낼까요에 방금 쓴 글이라고 하시면 그 글을 담는다. 가려 둔 내용은 먼저 들으신 뒤에 드린다', async () => {
  const x = await phone(); x.task = () => done('감사 인사예요. 선생님, 고맙습니다.'); await say(x.m, '감사 인사 한 줄만 지어 줘'); await until(() => /고맙습니다/.test(heard(x.p))); await say(x.m, '엄마한테 카톡 보내 줘'); await say(x.m, '방금 쓴 글이요'); assert.deepEqual(cards(x.p), ['감사 인사예요. 선생님, 고맙습니다.']);
  const y = await phone(); y.task = () => done('혈압약은 아침에 드세요.', { private: true }); await say(y.m, '혈압약 언제 먹는지 정리해 줘'); await until(() => y.m.pending); await say(y.m, '아니 옆에 사람 있어'); await until(() => !y.m.busy); await say(y.m, '이거 복사해 줘'); assert.deepEqual(cards(y.p), []); assert.match(last(y.p), /^가려 둔 내용이 있어요\./);
});
test('보내 달라는 말 전체가 덮일 때만 받는다', () => {
  for (const t of ['문자 보내 줘', '엄마한테 카톡 보내 줘', '사진 보내 줘', '이 사진 엄마한테 보내 줘', '파일 보내 줘', '택배 보내 줘', '영희 전화번호 엄마한테 보내 줘', '화면 복사해 줘', '열쇠 복사해 줘', '이거 번역해서 보내 줘', '엄마한테 늦는다고 보내 줘', '안부 전해 줘', '이거 버려 줘', '보내는 방법 알려 줘', '이 글 요약해 줘', '사진 엄마한테 보내 줘', '노래 할머니한테 보내 줘', '번호 보내 줘', '날씨 영희한테 보내 줘', '말로 알려 줘', '말로 소개해 줘']) { assert.equal(lite.pass(t), null, t); assert.equal(lite.pass(t, true), null, t); }
  for (const t of ['엄마한테 전화번호 보내 줘', '우리 집 주소 엄마한테 보내 줘']) { assert.deepEqual(lite.pass(t, true), { do: 'send', who: '엄마', text: null, app: null }, t); assert.equal(lite.pass(t, true, true), null, `${t}: 기억해 둔 것은 AI가 안다`); }
  assert.deepEqual(lite.pass('인증번호 영희한테 보내 줘', false, true), { do: 'send', who: '영희', text: null, app: null, code: '인증번호' }); assert.equal(lite.pass('전화번호 복사해 줘')?.do, 'pass');
  for (const [t, who] of [['우리 딸한테 보내 줘', '우리 딸'], ['민서 엄마한테 이거 보내 줘', '민서 엄마'], ['큰 아들에게 이 글 보내 줘', '큰 아들']]) assert.equal(lite.pass(t)?.who, who, t);
});
test('말로를 남에게 알려 주시려는 말은 방금 드린 답이 아니라 말로 주소를 담는다. 받는 분 앞의 말은 이름이 아니다', async () => {
  for (const [t, re] of [['말로 앱 친구한테 보내 줘', /친구를 찾아 보내세요\.$/], ['친구한테 말로 앱 보내 줘', /친구를 찾아 보내세요\.$/], ['말로 공유해 줘', /받는 분을 찾아 보내세요\.$/], ['이 앱 공유해 줘', /받는 분을 찾아 보내세요\.$/], ['말로 주소 보내 줘', /받는 분을 찾아 보내세요\.$/]]) { const { p, m } = await phone(); await say(m, t); assert.match(cards(p)[0], /^화면을 안 봐도 쓰는 무료 AI 비서 말로예요\..*\/mallo\/try\/$/, t); assert.match(last(p), re, t); }
  const { p, m } = await phone(); await say(m, '도착했다고 딸한테 보내 줘'); assert.deepEqual(cards(p), ['도착했다']); assert.match(last(p), /딸을 찾아 보내세요\.$/);
});
test('웹: 이름 없이 가까운 곳을 물으시거나, 경기와 택배와 신문을 물으셔도 AI를 권하지 않고 찾는 버튼을 드린다', async () => {
  for (const [t, q] of [['약국 어디 있어', '근처 약국'], ['응급실 어디야', '근처 응급실'], ['근처 약국 열었어?', '근처 약국'], ['오늘 야구 어떻게 됐어', '오늘 야구 결과'], ['택배 어디쯤 왔어', '택배 조회'], ['신문 읽어 줘', '오늘 뉴스'], ['내일 부산 가는 기차표 끊어 줘', '내일 부산 가는 기차표 예매']])
    for (const o of [{ ai: null }, {}]) { const x = await web({ lite: L }); if ('ai' in o) x.m.ai = null; await say(x.m, t); assert.equal(links(x.p).at(-1), `네이버에서 ${q} 찾기`, t); assert.equal(x.sent.length, 0, t); assert.equal(x.m.pending, null, t); }
  for (const [t, re] of [['카톡 왜 안 돼', /메시지는 못 해요/], ['카톡은 돼?', /메시지는 못 해요/], ['내일 두 시에 안과 가는 거 일정에 넣어 줘', /달력은/], ['병원 예약 언제야', /달력은/], ['표 끊어 줘', /예매를 대신 하지 못해요\. 휴대폰의 앱이나 전화로/], ['말로 지워 줘', /지우실 것이 없어요/], ['톡백이 이상해', /휴대폰을 껐다 켜시면/], ['전화번호 저장해 줘', /휴대폰의 연락처 앱에서/]]) { const x = await web({ lite: { ...L, calendar: '달력은 못 해요.' } }); x.m.ai = null; await say(x.m, t); assert.match(heard(x.p), re, t); assert.equal(x.m.pending, null, t); assert.equal(links(x.p).length, 0, t); }
  for (const t of ['병원에서 뭐라고 했어', '야구가 뭐야', '택배 상자 버리는 법', '신문에 낼 글 써 줘', '은행 이자 계산해 줘', '일정 짜 줘']) { const x = await web({ lite: L }); await say(x.m, t); assert.equal(x.sent.length, 1, t); }
});
test('웹: 번호나 주소를 보내 달라고 하시면 받는 분을 바로 듣고 보낼 말을 여쭌다. 인증번호면 사기일 수 있다고 먼저 알린다', async () => {
  for (const [t, who] of [['주소 엄마한테 보내 줘', '엄마'], ['엄마한테 우리 집 주소 보내 줘', '엄마'], ['계좌번호 아빠한테 카톡으로 보내 줘', '아빠']]) { const x = await phone(); x.m.ai = null; await say(x.m, t); assert.equal(x.m.pending?.question, `${who}에게 뭐라고 보낼까요? 보낼 말만 그대로 말씀해 주세요.`, t); await say(x.m, '서울 강서구 화곡로 1'); assert.deepEqual(cards(x.p), ['서울 강서구 화곡로 1'], t); }
  for (const t of ['인증번호 딸한테 보내 줘', '딸한테 인증번호 보내 줘', '딸한테 인증 번호 카톡으로 보내 줘']) { const x = await phone(); x.m.ai = null; await say(x.m, t); assert.match(x.m.pending?.question ?? '', /^인증\s?번호를 달라는 연락은 사기일 때가 많아요\. 보내시기 전에 딸에게 전화해서 확인하세요\. 그래도 보내시려면, 보낼 말만/, t); await say(x.m, t.length % 2 ? '아니' : '네'); assert.equal(last(x.p), '네, 보내지 않았어요.'); assert.equal(cards(x.p).length, 0); }
  { const x = await phone(); await say(x.m, '인증번호 딸한테 보내 줘'); assert.match(x.m.pending?.question ?? '', /사기일 때가 많아요/); await say(x.m, '483920'); assert.deepEqual(cards(x.p), ['483920']); assert.equal(x.sent.length, 0, '번호가 AI로 가지 않는다'); }
  for (const [t, re] of [['사진 엄마한테 보내 줘', /사진은 제가 보내지 못해요/], ['동영상 딸한테 카톡으로 보내 줘', /동영상은 제가 보내지 못해요\. 휴대폰의 사진 앱에서 동영상을/], ['딸한테 내 위치 보내 줘', /계신 곳은 제가 보내지 못해요/], ['여기가 어디야', /계신 곳을 알지 못해요/], ['5만원 엄마한테 보내 줘', /돈을 보내는 일은/]]) { const x = await phone(); x.m.ai = null; await say(x.m, t); assert.match(heard(x.p), re, t); assert.equal(x.m.pending, null, t); assert.equal(cards(x.p).length, 0, t); }
  { const x = await phone(); x.m.ai = null; await all(x.m, '엄마한테 지금 간다고 카톡 보내 줘', '계좌번호 아빠한테 보내 줘'); assert.match(x.m.pending?.question ?? '', /^아빠에게 뭐라고 보낼까요/); } // 조금 전에 담아 드린 글을 대신 보내지 않는다
});
test('웹: 사진을 보신 뒤에 여기가 어디야라고 물으시면 사진 이야기로 듣는다', async () => {
  const x = await web({ lite: L }); x.photo = '바닷가 사진이에요.'; await all(x.m, '이 사진 뭐야', '네'); const n = x.sent.length; await say(x.m, '여기가 어디야'); assert.ok(x.sent.length > n); assert.doesNotMatch(heard(x.p), /계신 곳을 알지 못해요/);
  const y = await web({ lite: L }); await say(y.m, '여기가 어디야'); assert.equal(y.sent.length, 0); assert.match(heard(y.p), /계신 곳을 알지 못해요/);
});
