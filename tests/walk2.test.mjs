// 0.6.1 공개 전 살펴보기에서 찾은 자리. 옆 사람 앞에서 소리가 나거나, 다른 분께 나가거나, 약 알림이 빠지던 것들이다.
import test from 'node:test'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs';
import * as alarms from '../core/alarms.js'; import { span } from '../core/skills.js'; import { mask } from '../core/privacy.js'; import { tierAside } from '../core/connect.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), AT = new Date(2026, 11, 28, 14).getTime(); // 월요일 오후 2시
const asks = async (m, re) => until(() => re.test(m.pending?.question ?? ''));
const talk = (id, who, text, min) => ({ id, kind: 'kakao', app: '카카오톡', who, group: false, fresh: true, canReply: true, items: [{ from: who, text, time: AT - min * 60000 }] });
const TALKS = () => [talk('a', '엄마', '언제 와', 3), talk('b', '김철수', '내일 두 시에 봐요', 5)];
const mk = async ({ talks = TALKS(), l = [], at = AT, ...over } = {}) => {
  const sent = [], x = { sent, l, t: at }, p = fake({ kind: 'android', full: true, messages: { ready: async () => true, list: async () => talks, reply: async (i, b) => void sent.push([i.id ?? i, b]) },
    alarms: { list: async () => ({ list: [...l] }), add: async (a) => { l.push({ id: l.length + 100, ...a }); return { exact: true, allowed: true }; }, drop: async (ids) => { for (const i of ids) { const n = l.findIndex((a) => a.id === i); if (n >= 0) l.splice(n, 1); } } }, ...over });
  const m = await boot(p, { now: () => x.t }); m.autoListen = false; return Object.assign(x, { p, m });
};
const say = async (m, t) => { let end = false; m.hear(t).finally(() => { end = true; }).catch(() => {}); await until(() => end || m.pending); await wait(8); };
const all = async (m, ...l) => { for (const t of l) await say(m, t); };
const REPLY = '엄마한테 여섯 시에 간다고 답장해 줘', PILL = '매일 저녁 8시에 혈압약 먹으라고 알려 줘';

test('어떤 것을 여쭙는 중이어도 누가 왔다고 하시면 먼저 가리고, 그 물음을 이어 여쭌다', async () => {
  for (const [first, guest, q] of [[REPLY, '손님 왔어', /보낼까요/], [PILL, '엄마 오셨어', /알려 드릴까요/], [REPLY, '옆에 누가 있어', /보낼까요/]]) {
    const { p, m } = await mk(); await all(m, '혼자야', first, guest); assert.equal(m.gate.trust?.how, 'company', guest); assert.match(m.pending.question, q); await all(m, '아니요'); p.clear(); await all(m, '카톡 읽어 줘'); assert.doesNotMatch(p.all(), /언제 와/); }
});
test('혼자라는 말이 들어 있어도 누가 왔거나 바라는 말이면 읽지 않는다', async () => {
  for (const t of ['혼자 있다가 이제 엄마 왔어', '혼자 있고 싶어']) { const { p, m } = await mk(); await all(m, '엄마한테 온 카톡 읽어 줘', t); assert.doesNotMatch(p.all(), /언제 와/, t); assert.ok(m.pending, t); }
  for (const t of ['혼자', '집에 혼자 있어', '엄마 나갔어 혼자야']) { const { p, m } = await mk(); await all(m, '엄마한테 온 카톡 읽어 줘', t); assert.match(p.all(), /언제 와/, t); }
});
test('다른 분이 계시면 번호가 든 메시지도 통째로 가리고, 종이의 고객번호도 소리 내지 않는다', async () => {
  const { p, m } = await mk({ talks: [talk('a', '엄마', '010-1234-5678로 전화해. 이혼 서류 접수했어', 3)] }); await all(m, '손님 오셨어', '카톡 읽어 줘'); assert.doesNotMatch(p.all(), /이혼|접수|1234/); assert.equal(m.speaker.held.length, 1);
  for (const [who, canReply, text, open] of [['행복은행', false, '국민연금 612,000원이 입금되었습니다', true], ['김철수', false, '계좌로 612,000원 입금했어 이혼 얘기는 나중에', false], ['행복은행 김대리', true, '대출 612,000원 승인됐어요', false], ['건강보험공단', false, '당뇨 진단 결과 문의 010-1234-5678', false],
    ['행복은행', true, '[Web발신]\n[행복은행] 국민연금 612,000원 입금. 잔액 1,840,500원', true], ['1588-0000', true, '[Web발신]\n행복카드 승인 612,000원 입금 취소', true], ['행복은행', true, '어제 말씀드린 612,000원 입금 건이에요', false], ['010-9999-0000', true, '[Web발신] 이혼 상담 예약 612,000원', false], ['행복은행', true, '[Web발신][국제발신] 612,000원 입금', false], ['행복은행', true, '[Web발신] 연체 안내 612,000원 입금 바랍니다', false], ['행복은행', false, '연체 안내 612,000원 입금 바랍니다', false]]) {
    const x = await mk({ talks: [{ ...talk('b', who, text, 3), kind: 'sms', app: '문자', canReply }] }); await all(x.m, '손님 오셨어', '문자 읽어 줘'); assert.doesNotMatch(x.p.all(), /612,000|1234/, who); assert.doesNotMatch(x.p.all(), /1,840,500|Web발신/, who); assert.equal(/입금|승인|이혼|당뇨|연체/.test(x.p.all()), open, `${who} ${text}`); }
  assert.doesNotMatch(mask('납기일 1월 20일. 고객번호 0123456789').text, /0123456789/); assert.match(mask('고객번호 문의는 1588-1234').text, /1588/);
});
test('듣다가 손님이 오셔서 끊긴 메시지는 읽은 것으로 치지 않고, 가린 것으로 다시 들으신다', async () => {
  const { p, m } = await mk(); await all(m, '혼자야'); let cut; p.tts.speak = async (t) => { p.spoken.push(t); if (/언제 와/.test(t) && !cut) await new Promise((r) => { cut = r; }); }; p.tts.stop = () => cut?.(); Object.assign(m.speaker.tts ?? {}, p.tts);
  const h = m.hear('카톡 읽어 줘'); await until(() => cut); await m.hear('손님 오셨어'); await h; assert.ok(m.speaker.held.some((x) => /언제 와/.test(x.text)));
  await all(m, '손님 가셨어', '네'); p.clear(); await all(m, '가린 것 읽어 줘'); assert.match(p.all(), /엄마, .*언제 와/); assert.match(p.all(), /김철수, .*두 시에/, '못 들으신 다른 분 것도 남는다');
});
test('이어폰을 여쭙는 사이에 빠지면 “네”라고 하셔도 스피커로 읽지 않는다', async () => {
  let on = true; const { p, m } = await mk({ audioRoute: async () => ({ headphones: on, name: on ? '버즈' : '' }) }); await all(m, '카톡 읽어 줘'); assert.match(m.pending?.question ?? '', /귀에 끼고/); on = false; await all(m, '네'); assert.doesNotMatch(p.all(), /언제 와/); assert.match(p.all(), /이어폰이 빠져/);
});
test('“답장해 줘”는 지금 들으신 분께 간다. 누구인지 모르면 여쭌다', async () => {
  { const { m, sent } = await mk(); await all(m, '혼자야', '카톡 읽어 줘', '다음', '답장해 줘'); assert.match(m.pending.question, /김철수에게 뭐라고/); await all(m, '네 봬요', '네'); assert.deepEqual(sent.map((x) => x[1]), ['네 봬요']); }
  { const { p, m } = await mk({ reader: { on: async () => true, hush() {} } }); await all(m, '혼자야', '카톡 읽어 줘', '답장해 줘'); assert.match(m.pending.question, /누구에게 답장할까요\? 엄마, 김철수/, '화면 낭독기로 여러 분 것을 한꺼번에 올렸다'); }
});
test('듣는 중에 그만이라고 하시면 뒤에 물음이 남지 않는다', async () => {
  const { p, m } = await mk(); let cut; p.tts.speak = async (t) => { p.spoken.push(t); if (/왔어요/.test(t)) await new Promise((r) => { cut = r; }); }; p.tts.stop = () => cut?.(); Object.assign(m.speaker.tts ?? {}, p.tts);
  const h = m.hear('카톡 읽어 줘'); await until(() => cut); await m.stop(); await h; await wait(10); assert.ok(!m.pending); assert.doesNotMatch(p.all(), /언제 와|같이 있어요/);
});
test('화면 낭독기: 손님이 오시면 바로 다시 가리고, 가신 뒤에 다시 들으실 수 있다', async () => {
  const { p, m } = await mk({ reader: { on: async () => true, hush() {} } }); await all(m, '혼자야', '카톡 읽어 줘'); p.events.length = 0; await all(m, '손님 오셨어'); assert.ok(p.events.some((e) => e.type === 'remask')); assert.equal(m.speaker.held.length, 2);
  await all(m, '손님 가셨어', '네'); p.events.length = 0; await all(m, '가린 것 읽어 줘'); assert.ok(p.events.some((e) => e.type === 'answer' && e.items.some((x) => /언제 와/.test(x.full ?? x.text))));
});
test('보낼까요에서 바꾸신 것이 없으면 원래 글을 다시 읽고, “네”라는 글을 보내지 않는다', async () => {
  for (const t of ['아 네 엄마한테', '아니 뭐라고', '아 여섯 시 맞아', '아니 그대로 보내라고']) { const { m, sent } = await mk(); await all(m, REPLY, t); assert.match(m.pending.question, /여섯 시에 간다.*보낼까요/, t); assert.deepEqual(sent, [], t); await all(m, '네'); assert.deepEqual(sent.map((x) => x[1]), ['여섯 시에 간다'], t); }
  { const { m, sent } = await mk(); await all(m, REPLY, '아니 내용을 바꿔 줘', '그대로 보내', '네'); assert.deepEqual(sent.map((x) => x[1]), ['여섯 시에 간다']); }
  for (const t of ['안 늦을게', '안녕하세요', '안 가도 돼']) { const { m, sent } = await mk(); await all(m, REPLY, '아니 내용을 바꿔 줘', t, '네'); assert.deepEqual(sent.map((x) => x[1]), [t]); }
});
test('받는 분을 고치시면 그분으로 다시 여쭌다', async () => {
  for (const [t, re] of [['엄마 말고 김철수', /^김철수에게.*여섯 시에 간다/], ['아니 김철수 씨한테', /^김철수에게.*여섯 시에 간다/], ['아니 김철수한테 일곱 시에 간다고', /^김철수에게.*일곱 시에 간다/]]) { const { m, sent } = await mk(); await all(m, REPLY, t); assert.match(m.pending.question, re, t); assert.deepEqual(sent, []); }
});
test('약 알림을 여쭐 때 시각만 고치셔도 매일과 약 이름이 남는다', async () => {
  for (const [t, h] of [['아홉 시에 알려 줘', 21], ['아홉 시로 해 줘', 21], ['아침 여덟 시에 알려 줘', 8]]) { const { m, l } = await mk(); await all(m, PILL, t, '네'); assert.equal(l.length, 1, t); assert.equal(l[0].every, 'day', t); assert.match(l[0].say, /혈압약/, t); assert.equal(new Date(l[0].at).getHours(), h, t); }
});
test('돈 이야기가 붙어도 고르신 말을 먼저 듣는다', () => {
  for (const t of ['돈 안 드는 걸로 할게', '무료로 해 줘 돈 없어', '유료 말고 무료']) assert.equal(tierAside(t)?.as, 'free_way', t);
  for (const t of ['유료로 할게 돈 있어', '돈 내고 쓸게', '무료 말고 유료']) assert.equal(tierAside(t)?.as, 'paid_way', t);
  assert.ok(tierAside('유료는 얼마야?')?.say);
});
test('부고를 손님이 가셨다는 말로 듣거나, AI를 연결하시겠냐고 여쭙지 않는다', async () => {
  for (const t of ['아버지 돌아가셨어', '할머니가 돌아가셨어요']) { const { p, m } = await mk(); await all(m, '손님 왔어'); p.clear(); await all(m, t); assert.match(p.all(), /힘드시겠어요/, t); assert.ok(!m.pending, t); assert.equal(m.gate.trust?.how, 'company', t); }
  const { m } = await mk(); await all(m, '손님 왔어', '손님 돌아가셨어'); assert.match(m.pending.question, /이제 혼자/);
});
const pill = (h, mi = 0, every = 'day', say = '혈압약 먹으라고 하셨어요.', now = AT) => { const d = new Date(now); d.setHours(h, mi, 0, 0); return { id: h * 100 + mi, at: d.getTime() > now ? d.getTime() : alarms.next(d.getTime(), 'day', now), every, say }; };
test('약 알림을 앞당겨도 오늘 것이 말없이 빠지지 않고, 드신 뒤에 늦추면 오늘 또 울리지 않는다', async () => {
  const at = new Date(2026, 11, 28, 7, 30).getTime();
  { const { p, m, l } = await mk({ at, l: [pill(8, 0, 'day', '혈압약 먹으라고 하셨어요.', at)] }); await all(m, '약 알림 7시로 바꿔 줘', '네'); assert.match(p.all(), /오늘 것은 오전 8시에 그대로/); assert.deepEqual(l.map((a) => [a.every, new Date(a.at).getDate(), new Date(a.at).getHours()]).sort(), [['day', 29, 7], [null, 28, 8]].sort()); }
  { const late = new Date(2026, 11, 28, 20, 5).getTime(), { p, m, l } = await mk({ at: late, l: [pill(20, 0, 'day', '혈압약 먹으라고 하셨어요.', late)] }); await all(m, '약 알림 9시로 바꿔 줘', '네'); assert.match(p.all(), /내일부터/); assert.deepEqual(l.map((a) => [new Date(a.at).getDate(), new Date(a.at).getHours()]), [[29, 21]]); }
});
test('알림 시각: 자정을 넘기거나, 12시로 바꾸거나, 다른 날로 옮겨도 뜻대로 된다', async () => {
  const at = new Date(2026, 11, 28, 7, 30).getTime(), hm = (a, to, shift = 0) => { const r = alarms.moved(a, { to, shift }, at, true); return r && `${new Date(r.at).getDate()} ${new Date(r.at).getHours()}:${new Date(r.at).getMinutes()}`; };
  assert.equal(hm(pill(11, 0, 'day', '약', at), '12시'), '28 12:0'); assert.equal(hm(pill(23, 30, 'day', '약', at), '한 시간', 1), '29 0:30');
  for (const t of ['한 시간 뒤', '한 시간 더', '한 시간']) assert.equal(hm(pill(8, 0, 'day', '약', at), t, 1), '28 9:0', t); assert.equal(hm(pill(20, 0, null, '병원', at), '내일 아침 9시'), '29 9:0');
  const { p, m } = await mk({ at, l: [pill(8, 0, 'day', '혈압약 먹으라고 하셨어요.', at), pill(23, 30, 'day', '혈압약 먹으라고 하셨어요.', at)] }); await all(m, '약 알림 한 시간 늦춰 줘', '아니요'); assert.match(m.pending?.question ?? '', /12시 30분/); await all(m, '아니요'); assert.doesNotMatch(p.all(), /문제가 생겼|오류/);
});
test('“다시 한 번”, “이거 다시”도 방금 울린 약 알림을 이어받는다', async () => {
  for (const t of ['10분 뒤에 다시 한 번 알려 줘', '10분 뒤에 또 한 번 알려 줘', '10분 뒤에 이거 다시 알려 줘']) { const { m } = await mk(); await m.alarm({ say: '혈압약 먹으라고 하셨어요.', run: null }); await all(m, t); assert.match(m.pending?.question ?? '', /혈압약 먹으라고 한 번 더/, t); }
});
test('일정: 며칠 뒤는 세고, 모르는 때는 모른다고 한다', () => {
  const d = (t, now = AT) => { const r = span(t, now); return r && `${r[0].getMonth() + 1}/${r[0].getDate()}`; };
  assert.equal(d('3일 뒤 일정'), '12/31'); assert.equal(d('사흘 뒤 일정'), '12/31'); assert.equal(d('2주 뒤 일정'), '1/11'); assert.equal(d('1월 일정'), null); assert.equal(d('설날 일정'), null); assert.equal(d('30일 일정', new Date(2027, 0, 31, 10).getTime()), null); assert.equal(d('오늘 일정'), '12/28');
});
test('화면 색을 바꿔 달라고 하시면 화면 색 칸으로 간다', async () => {
  const { p, m } = await mk({ reader: { on: async () => true, hush() {} } }); await all(m, '화면 색 바꿔 줘'); assert.equal(p.events.find((e) => e.type === 'open-settings')?.at, 'theme');
});
