// 0.6.1: 화면을 보지 않고 하루를 써 본 점검에서 막히거나 헤맨 자리. 하나하나가 고치기 전에는 실패한다.
import test from 'node:test'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs';
import * as alarms from '../core/alarms.js'; import { span } from '../core/skills.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), AT = new Date(2026, 11, 25, 14).getTime();
const sky = async (r) => { const u = String(r.url), D = (n) => new Date(AT + n * 864e5 + 9 * 36e5).toISOString().slice(0, 10); if (/geocoding/.test(u)) return { status: 200, text: '{}' }; if (/open-meteo/.test(u)) return { status: 200, text: JSON.stringify({ current: { temperature_2m: 3, weather_code: 0 }, daily: { time: [...Array(11)].map((_, i) => D(i)), temperature_2m_max: Array(11).fill(5), temperature_2m_min: Array(11).fill(-1), precipitation_probability_max: Array(11).fill(0), weather_code: Array(11).fill(0) } }) }; throw new Error('network'); };
/** 묻는 말이 나올 때까지 */
const asks = async (m, re) => until(() => re.test(m.pending?.question ?? ''));
const mk = async (over = {}, opt = {}) => { const p = fake({ kind: 'android', full: true, http: sky, ...over }), m = await boot(p, { now: () => opt.at ?? AT }); m.autoListen = false; await p.store.set('city', '서울'); return { p, m }; };
/** 말씀을 전한다. 되물으시면 거기서 돌아온다 */
const say = async (m, t) => { let end = false; m.hear(t).finally(() => { end = true; }).catch(() => {}); await until(() => end || m.pending); await wait(5); };
/** 웹 버전의 AI 연결: 준비 물음까지 간다 */
const joining = async (tier = '무료') => { const x = await mk({ kind: 'web', full: undefined, lite: {}, link: true, callback: 'https://x/', left: 0, leave() { x.p.left++; }, canLeave: () => true }); x.h = x.m.hear('AI 연결해 줘'); await asks(x.m, /무료로 쓸까요/); await x.m.hear(tier); await until(() => x.m.pending && !/무료로 쓸까요/.test(x.m.pending.question)); x.q = x.m.pending.question; x.p.clear(); return x; };

test('로그인 직전에 하신 물음을 승낙으로 듣지 않고, 답한 뒤 그 물음에 남는다', async () => {
  for (const [t, re] of [['처음이에요', /구글로 계속하기/], ['로그인이 뭐야?', /내 계정으로/], ['구글 계정이 없으면 어떻게 해?', /있어야 해요/], ['비밀번호를 몰라요', /비밀번호 찾기/], ['네이버로 하면 안 돼?', /네이버나 카카오/], ['돈 드는 거야?', /돈이 들지 않아요/], ['준비가 안 됐으면 어떻게 돼?', /.*/]]) {
    const x = await joining(); await x.m.hear(t); await wait(20); assert.equal(x.p.left, 0, t); assert.equal(x.m.pending?.question, x.q, t); assert.match(x.p.all(), re, t); await x.m.stop(); await x.h; }
  for (const t of ['네', '준비됐어요', '로그인할게요', '로그인해 줘']) { const x = await joining(); await x.m.hear(t); await until(() => x.p.left === 1); await x.m.stop(); await x.h; }
  for (const t of ['안 할래', '나중에', '조금 있다가 할게', '아니요']) { const x = await joining(); await x.m.hear(t); await x.h; assert.equal(x.p.left, 0, t); assert.match(x.p.all(), /연결하지 않을게요/, t); }
  { const x = await joining(); await x.m.hear('잠깐만'); await wait(20); assert.match(x.p.all(), /기다릴게요/); assert.equal(x.m.pending?.question, x.q); await x.m.hear('네'); await until(() => x.p.left === 1); await x.m.stop(); await x.h; }
});
test('무료와 유료의 차이, 돈, 취소를 물으시면 답하고 다시 여쭌다', async () => {
  for (const [t, re] of [['뭐가 달라?', /하루에 네다섯 번/], ['돈 들어?', /미리 충전하신 금액/], ['카드 있어야 돼?', /돈이 들지 않아요/], ['나중에 취소할 수 있어?', /연결 끊어 줘/]]) {
    const { p, m } = await mk({ kind: 'web', full: undefined, lite: {}, link: true, callback: 'https://x/', leave() {}, canLeave: () => true }); const h = m.hear('AI 연결해 줘'); await asks(m, /무료로 쓸까요/); p.clear(); await m.hear(t); assert.match(p.all(), re, t); assert.match(m.pending?.question ?? '', /무료로 쓸까요/, t); await m.hear('생각 좀 해 볼게'); await h; assert.match(p.all(), /연결하지 않을게요/, t); }
});
test('화면 낭독기로 쓰시면 설정이 열린 채로 남고, 부탁하신 칸으로 바로 간다', async () => {
  const { p, m } = await mk({ reader: { on: async () => true, hush() {} } }); assert.ok(m.speaker.reader); await say(m, '설정 열어 줘'); assert.ok(p.events.some((e) => e.type === 'open-settings')); assert.ok(!p.events.some((e) => e.type === 'say' || e.type === 'focus'), '초점을 대화로 가져가면 설정이 닫힌다'); assert.ok(p.events.some((e) => e.type === 'announce' && /설정/.test(e.text)));
  p.events.length = 0; await say(m, '글자 크기 바꿔 줘'); assert.equal(p.events.find((e) => e.type === 'open-settings')?.at, 'look'); assert.ok(p.events.some((e) => e.type === 'announce' && /글자 크게라고/.test(e.text)));
});
test('곁에 계신 분을 높여 말씀하셔도 바로 가린다. 묻는 말과 택배는 아니다', async () => {
  for (const t of ['어머니 오셨어', '활동지원사님 오셨어요', '요양보호사님 와 계셔', '손님 오셨네', '이웃집 아주머니 오셨어요', '택배 기사님 오셨어', '동생 왔어']) { const { m } = await mk(); await say(m, t); assert.equal(m.gate.trust?.how, 'company', t); }
  for (const t of ['손님 언제 오셔', '택배 왔어', '선생님이 뭐야']) { const { m } = await mk(); await say(m, t); if (m.pending) await m.stop(); assert.notEqual(m.gate.trust?.how, 'company', t); }
});
test('손님이 가셨다고 하시면 혼자이신지 여쭙고, 분명한 네일 때만 푼다', async () => {
  { const { m } = await mk(); await m.hear('손님 오셨어'); const h = m.hear('손님 가셨어'); await asks(m, /이제 혼자 계세요/); await m.hear('아니요'); await h; assert.equal(m.gate.trust?.how, 'company'); }
  { const { m } = await mk(); await m.hear('손님 오셨어'); const h = m.hear('손님 갔어'); await asks(m, /이제 혼자 계세요/); await m.hear('네'); await h; assert.notEqual(m.gate.trust?.how, 'company'); }
  { const { m } = await mk(); await m.hear('손님 오셨어'); await say(m, '손님 갔어?'); assert.ok(!/이제 혼자/.test(m.pending?.question ?? '')); assert.equal(m.gate.trust?.how, 'company'); }
});
const talk = (id, who, text, min) => ({ id, kind: 'kakao', app: '카카오톡', who, group: false, fresh: true, canReply: true, items: [{ from: who, text, time: AT - min * 60000 }] });
test('가린 메시지는 끝까지 들으신 것만 빠지고, 묶음 전체가 남는다', async () => {
  const talks = [talk('a', '엄마', '저녁에 뭐 먹을래', 3), talk('b', '김철수', '내일 두 시에 봐요', 5), talk('c', '박영희', '사진 잘 봤어요', 9)];
  const { p, m } = await mk({ messages: { ready: async () => true, list: async () => talks, reply: async () => {} } });
  await m.hear('손님 오셨어'); await m.hear('카톡 읽어 줘'); assert.doesNotMatch(p.all(), /뭐 먹을래|두 시에|잘 봤어요/); assert.equal(m.speaker.held.length, 3);
  let n = 0; p.tts.speak = async (t) => { p.spoken.push(t); if (/두 시에/.test(t)) { n++; await new Promise((r) => { p.cut = r; }); } }; p.tts.stop = () => p.cut?.(); m.speaker.tts && Object.assign(m.speaker.tts, p.tts);
  const h = m.hear('가린 것 읽어 줘'); await until(() => m.pending || n); if (m.pending) { await m.hear('혼자'); await until(() => n); } assert.match(p.all(), /뭐 먹을래/); await m.stop(); await h;
  assert.deepEqual(m.speaker.held.map((x) => /두 시에|잘 봤어요/.test(x.text)), [true, true], '듣다가 멈춘 것부터 남는다');
});
test('알림 뒤의 “10분 뒤에 다시 알려 줘”와 “먹었어”', async () => {
  const added = [], over = { alarms: { list: async () => ({ list: [] }), add: async (a) => { added.push(a); return { exact: true, allowed: true }; }, drop: async () => {} } };
  { const { m } = await mk(over); await m.alarm({ say: '혈압약 먹으라고 하셨어요.', run: null }); const h = m.hear('10분 뒤에 다시 알려 줘'); await asks(m, /혈압약 먹으라고 한 번 더/); await m.hear('네'); await h; assert.equal(added.pop().say, '혈압약 먹으라고 하셨어요.'); }
  { const { m } = await mk(over); const h = m.hear('10분 뒤에 다시 알려 줘'); await asks(m, /무엇을 알려 드릴까요/); await m.hear('빨래 꺼내라고'); await asks(m, /빨래 꺼내라고/); await m.hear('네'); await h; assert.match(added.pop().say, /빨래 꺼내라고/); }
  { const { p, m } = await mk(over); await m.alarm({ say: '혈압약 먹으라고 하셨어요.', run: null }); p.clear(); await say(m, '먹었어'); assert.match(p.all(), /^네, 알겠어요\./); assert.ok(!m.pending); assert.equal(added.length, 0); }
  { const { p, m } = await mk(over); p.clear(); await say(m, '먹었어'); assert.notEqual(p.all(), '네, 알겠어요.', '알림이 울리지 않았으면 알림의 대답이 아니다'); }
});
test('보내기 직전에 고치시면 보내지 않고 다시 여쭌다. 그만두시라는 말은 거절이다', async () => {
  const go = async () => { const sent = [], x = await mk({ messages: { ready: async () => true, list: async () => [talk('a', '엄마', '언제 와', 3)], reply: async (i, b) => void sent.push(b) } }); x.h = x.m.hear('엄마한테 여섯 시에 간다고 답장해 줘'); await until(() => x.m.pending); if (!/보낼까요/.test(x.m.pending.question)) { await x.m.hear('혼자'); await asks(x.m, /보낼까요/); } return { ...x, sent }; };
  { const x = await go(); await x.m.hear('아니 일곱 시로 바꿔'); await asks(x.m, /아직 안 보냈어요/); assert.deepEqual(x.sent, []); await x.m.hear('일곱 시에 갈게'); await asks(x.m, /일곱 시에 갈게.*보낼까요/); await x.m.hear('네'); await x.h; assert.deepEqual(x.sent, ['일곱 시에 갈게']); }
  for (const t of ['아니 하지 마', '아니 내가 전화할게', '됐어', '아니 다음에 할게']) { const x = await go(); await x.m.hear(t); await x.h; assert.deepEqual(x.sent, [], t); assert.match(x.p.all(), /보내지 않았어요/, t); }
});
test('일정: 모르는 때를 오늘로 답하지 않는다', async () => {
  const D = (t) => { const r = span(t, AT); return r && [r[0], r[1]].map((d) => `${d.getMonth() + 1}/${d.getDate()}`).join('~'); }; // 2026-12-25는 금요일
  assert.equal(D('다음 주 일정'), '12/28~1/3'); assert.equal(D('이번 달 일정'), '12/25~12/31'); assert.equal(D('1월 5일 일정'), '1/5~1/5'); assert.equal(D('월요일 일정'), '12/28~12/28'); assert.equal(D('다음 주 수요일 일정'), '12/30~12/30'); assert.equal(D('오늘 일정'), '12/25~12/25'); assert.equal(D('내일 일정'), '12/26~12/26'); assert.equal(D('주말 일정'), '12/26~12/27');
  for (const t of ['지난주 일정', '내년 일정', '다음 달 일정', '2월 31일 일정']) assert.equal(D(t), null, t);
  const { p, m } = await mk({ calendar: { list: async () => { throw new Error('부르면 안 된다'); } } }); await say(m, '다음 달 일정 알려 줘'); if (!m.ai) assert.match(p.all(), /찾지 못해요/);
});
test('날씨를 듣고 “내일은?”이라고 하시면 같은 도시로 답한다', async () => {
  const { p, m } = await mk(); await m.hear('부산 날씨 알려 줘'); assert.match(p.all(), /부산/); p.clear(); await m.hear('내일은?'); assert.match(p.all(), /내일 부산 날씨/); p.clear(); await m.hear('모레 비 와?'); assert.match(p.all(), /모레 부산/);
});
test('차례 번호는 들려드린 것 다음부터 센다', async () => {
  const { p, m } = await mk({ http: async () => ({ status: 200, text: ['가', '나', '다', '라'].map((t) => `<item><title>${t} 소식</title></item>`).join('') }) }); await m.hear('뉴스 읽어 줘'); assert.match(p.all(), /첫 번째, 가 소식/); p.clear(); await m.hear('다음'); assert.match(p.all(), /두 번째\. 나 소식/); p.clear(); await m.hear('다음'); assert.match(p.all(), /세 번째\. 다 소식/);
});
test('글자와 색: 한 번에 가장 크게, 원래대로, 고대비. 책과 사진 이야기는 아니다', async () => {
  const L = async (m) => (await m.platform.store.get('look')) ?? {};
  { const { m } = await mk(); await m.hear('글자 가장 크게'); assert.equal((await L(m)).size, 2.4); await m.hear('원래대로 해 줘'); assert.ok(((await L(m)).size ?? 1) === 1); await m.hear('고대비로 해 줘'); assert.equal((await L(m)).theme, 'yellow'); await m.hear('원래대로'); assert.notEqual((await L(m)).theme, 'yellow'); await m.hear('다크 모드로 해 줘'); assert.equal((await L(m)).theme, 'dark'); await m.hear('화면 크게 해 줘'); assert.ok((await L(m)).size > 1); }
  for (const t of ['글자 크게 쓴 책 찾아 줘', '원래대로 말해 줘', '사진 확대해 줘', '약 봉투 글자가 작아서 안 보여']) { const { m } = await mk(); await say(m, t); if (m.pending) await m.stop(); assert.equal(await m.platform.store.get('look'), undefined, t); }
});
test('웹 버전: 말로의 설치 방법과 홈페이지만 버튼으로 드린다', async () => {
  const on = async (t) => { const { p, m } = await mk({ kind: 'web', full: undefined, lite: {}, link: true, site: 'https://x/', openUrl: async () => {} }); await say(m, t); if (m.pending) await m.stop(); return p.events.find((e) => e.type === 'link' && e.url?.startsWith('https://x/'))?.url; };
  assert.equal(await on('설치 방법 알려 줘'), 'https://x/install.html'); assert.equal(await on('말로 홈페이지 열어 줘'), 'https://x/index.html'); assert.equal(await on('홈 화면에 추가하는 방법'), 'https://x/homescreen.html');
  for (const t of ['코레일 홈페이지 열어 줘', '카카오톡 설치 방법 알려 줘']) assert.equal(await on(t), undefined, t);
});
test('고지서: 가리고 전했으면 내는 날도 소리 내지 않고, 다 들으신 뒤에 여쭌다. 같은 날 같은 것은 한 번 더 확인한다', async () => {
  const L = (t, y) => ({ t, x: 0.2, y, w: 0.6, h: 0.05, a: 0, c: 0.9 }), page = { light: 120, lines: [L('관리비 고지서', 0.1), L('납부금액 52,000원', 0.2), L('납부기한 2027.01.05', 0.3)] };
  const bill = async (had = []) => { const cal = [], al = [], x = await mk({ eyes: { open: async () => ({ flash: true }), close: async () => {}, light: async () => {}, frame: async () => page, snap: async () => ({ image: 'x', light: 100 }) }, calendar: { list: async () => had, add: async (e) => void cal.push(e) }, alarms: { list: async () => ({ list: [] }), add: async (a) => { al.push(a); return { exact: true, allowed: true }; }, drop: async () => {} } }); x.m.snapMs = 1; return { ...x, cal, al }; };
  { const x = await bill(); await x.m.hear('손님 오셨어'); x.p.clear(); await x.m.hear('고지서 읽어 줘'); assert.ok(!x.m.pending); assert.doesNotMatch(x.p.all(), /1월 5일|52,000/); }
  { const x = await bill(); const h = x.m.hear('고지서 읽어 줘'); await until(() => x.m.pending); if (!/달력/.test(x.m.pending.question)) await x.m.hear('혼자'); await asks(x.m, /달력에 넣어/); await x.m.hear('네'); await asks(x.m, /1월 4일 오전 9시에 알려/); await x.m.hear('네'); await h; assert.equal(x.cal.length, 1); assert.equal(new Date(x.al[0].at).getDate(), 4); }
  { const x = await bill([{ title: '고지서 내는 날', start: '2027-01-05T09:00' }]); const h = x.m.hear('고지서 읽어 줘'); await until(() => x.m.pending); if (!/달력/.test(x.m.pending.question)) await x.m.hear('혼자'); await asks(x.m, /달력에 넣어/); await x.m.hear('네'); await asks(x.m, /벌써 들어 있어요/); await x.m.hear('아니요'); await h; assert.equal(x.cal.length, 0); }
});
