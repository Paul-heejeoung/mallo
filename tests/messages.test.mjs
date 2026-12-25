import test from 'node:test'; import assert from 'node:assert/strict';
import { parse, match, tell, kakaoSend } from '../core/messages.js'; import { fake, boot, until } from './fake.mjs';
const P = (t, o) => { const r = parse(t); assert.deepEqual(r && { do: r.do, ...(r.who !== undefined ? { who: r.who } : {}), ...(r.text !== undefined ? { text: r.text } : {}), app: r.app ?? null }, o && { app: null, ...o }, t); };
test('부탁 알아듣기: 보내기', () => {
  P('엄마한테 지금 간다고 카톡 보내 줘', { do: 'send', who: '엄마', text: '지금 간다', app: 'kakao' });
  P('엄마한테 카톡으로 저녁 먹고 갈게요라고 보내 줘', { do: 'send', who: '엄마', text: '저녁 먹고 갈게요', app: 'kakao' });
  P('카톡으로 김철수에게 내일 보자고 전해 줘', { do: 'send', who: '김철수', text: '내일 보자', app: 'kakao' });
  P('영희 씨한테 도착했다고 문자 보내 주세요.', { do: 'send', who: '영희 씨', text: '도착했다', app: 'sms' });
  P('엄마한테 카톡 보내 줘', { do: 'send', who: '엄마', text: null, app: 'kakao' });
  P('가족방에 다 왔다고 보내 줘', { do: 'send', who: '가족방', text: '다 왔다' });
  P('영수한테 밥 먹었냐고 물어봐 줘', { do: 'send', who: '영수', text: '밥 먹었냐' }); P('누나한테 사랑한다고 해 줘', { do: 'send', who: '누나', text: '사랑한다' }); P('엄마한테 비가 오더라고 보내 줘', { do: 'send', who: '엄마', text: '비가 오더라고' });
  P('김 선생님께 감사합니다라고 답장해 줘', { do: 'send', who: '김 선생님', text: '감사합니다' });
});
test('부탁 알아듣기: 답장과 읽기', () => {
  P('답장해 줘', { do: 'reply', text: null }); P('알겠다고 답장해 줘', { do: 'reply', text: '알겠다' }); P('네라고 답장해 주세요', { do: 'reply', text: '네' });
  P('카톡 읽어 줘', { do: 'read', who: null, app: 'kakao' }); P('새 카톡 왔어?', { do: 'read', who: null, app: 'kakao' }); P('온 메시지 있어', { do: 'read', who: null });
  P('엄마한테 온 카톡 읽어 줘', { do: 'read', who: '엄마', app: 'kakao' }); P('철수가 보낸 문자 읽어 줘', { do: 'read', who: '철수', app: 'sms' }); P('엄마가 뭐라고 했어', { do: 'read', who: '엄마' }); P('엄마 카톡 읽어 줘', { do: 'read', who: '엄마', app: 'kakao' }); P('은행에서 온 문자 읽어 줘', { do: 'read', who: '은행', app: 'sms' }); P('카톡 안 읽은 거 읽어 줘', { do: 'read', who: null, app: 'kakao' }); P('엄마가 보낸 거 읽어 줘', { do: 'read', who: '엄마' }); P('카톡 답장 좀 해 줘', { do: 'reply', text: null }); P('연금 들어왔는지 문자 좀 봐 줘', { do: 'read', who: null, app: 'sms' });
});
test('메시지 부탁이 아닌 말은 건드리지 않는다', () => { for (const t of ['톡백 확인해 줘', '톡백이 뭐야 알려 줘', '코레일톡 알림 확인해 줘', '메시지 온 거 다 지워 줘', '문자 크게 해 줘', '카카오맵 알려 줘', '엄마한테 전화해 줘', '카톡 열어 줘', '오늘 날씨', '다시 읽어 줘', '코레일톡 켜 줘', '화면 읽어 줘', '뉴스 읽어 줘', '내일 부산 가는 기차 찾아 줘', '엄마 생일 일정 넣어 줘', 'AI 연결해 줘', '네', '다음', '뭐라고 했어']) assert.equal(parse(t), null, t); });
test('이름 맞추기: 똑같은 이름이 먼저다', () => {
  const l = [{ who: '엄마' }, { who: '엄마 친구' }, { who: '김철수 ♥' }]; assert.deepEqual(match(l, '엄마'), [l[0]]); assert.deepEqual(match(l, '철수'), [l[2]]); assert.deepEqual(match(l, '영희'), []);
});
const T = 1766558400000; const talk = (o = {}) => ({ id: 'k|엄마', app: '카카오톡', kind: 'kakao', who: '엄마', group: false, fresh: true, canReply: true, items: [{ from: '엄마', text: '저녁 먹었니?', time: T - 180000 }], ...o });
const phone = (list, on = true) => { const sent = []; const p = fake({ kind: 'android', messages: { ready: async () => on, openSettings: async () => { on = true; }, list: async () => list, reply: async (id, t) => { sent.push([id, t]); return true; } } }); p.sent = sent; return p; };
const go = async (p) => { const m = await boot(p, { now: () => T }); m.autoListen = false; return m; };
test('읽기: 먼저 주변을 묻고, 확인 전에는 내용을 말하지 않는다', async () => {
  const p = phone([talk(), talk({ id: 'k|방', who: '가족', group: true, items: [{ from: '형', text: '언제 와', time: T - 9e6 }] })]); const m = await go(p);
  const h = m.hear('카톡 읽어 줘'); await until(() => m.pending); assert.match(p.all(), /2곳에서 2개/); assert.doesNotMatch(p.all(), /저녁/); assert.match(p.all(), /혼자, 아니면/);
  await m.hear('혼자예요'); await h; assert.match(p.all(), /엄마, 3분 전\. 저녁 먹었니/); p.clear(); await m.hear('다음'); assert.match(p.all(), /가족 방, 2시간 전\. 형이, 언제 와/);
});
test('답장: 읽던 사람에게, 확인한 뒤에만 보낸다', async () => {
  const p = phone([talk()]); const m = await go(p); m.gate.setHours(5); await m.gate.confirm('alone', p.route); await m.hear('카톡 읽어 줘'); p.clear();
  let h = m.hear('답장해 줘'); await until(() => m.pending); assert.match(p.all(), /엄마에게 뭐라고 보낼까요/); await m.hear('네 먹었어요'); await until(() => m.pending?.want); assert.match(p.all(), /엄마에게 카카오톡으로, 네 먹었어요, 이렇게 보낼까요/); assert.equal(p.sent.length, 0);
  await m.hear('네'); await h; assert.deepEqual(p.sent, [['k|엄마', '네 먹었어요']]); assert.match(p.all(), /엄마에게 보냈어요/);
  h = m.hear('엄마한테 싫다고 카톡 보내 줘'); await until(() => m.pending); await m.hear('아니요'); await h; assert.equal(p.sent.length, 1); assert.match(p.all(), /보내지 않았어요/);
});
test('단체방에 온 사람 이름으로 부르면 방에 보내지 않는다', async () => {
  const p = phone([talk({ who: '회사', group: true, items: [{ from: '김부장', text: '회의', time: T }] })]); const m = await go(p); const h = m.hear('김부장한테 문자로 알겠다고 보내 줘'); await h; assert.equal(p.sent.length, 0); assert.match(p.all(), /있어야 답장/);
});
test('허락이 없으면 설정을 여는 것부터 돕는다', async () => { const p = phone([], false); const m = await go(p); const h = m.hear('카톡 읽어 줘'); await until(() => m.pending); assert.match(p.all(), /알림을 볼 수 있게/); await m.hear('네'); await h; assert.match(p.all(), /잘 켜졌어요/); assert.match(p.all(), /새로 온 카카오톡은 없어요/); });
// 카카오톡 "누구에게 보낼까요" 화면 흉내
function talkApp(names, { confirm = '확인', noShow = false } = {}) {
  let q = null, sel = null, sent = null; const log = [];
  const view = () => { const it = []; const add = (role, label, tap, x = {}) => it.push({ id: it.length + 1, role, label, tap, ...x });
    if (sent) { add('글', sel, false); if (!noShow) add('글', '지금 간다', false); add('입력칸', '메시지 입력', true); return { title: '카카오톡', items: it }; }
    add('글', '공유할 대상 선택', false); if (q === null) add('버튼', '검색', true); else add('입력칸', '이름 검색', true, { value: q });
    for (const [part, l] of Object.entries(names)) { add('글', part, false); for (const n of l) if (!q || n.includes(q)) add('버튼', n, true, sel === n ? { checked: true } : {}); }
    add('버튼', confirm, true, sel ? {} : { disabled: true }); return { title: '카카오톡', items: it }; };
  return { log, get sent() { return sent; }, share: async () => view(), look: async () => view(), type: async (id, t) => { q = t; return view(); }, tap: async (id) => { const e = view().items[id - 1]; log.push(e.label); if (e.label === '검색') q = ''; else if (e.label === confirm) sent = sel; else sel = e.label; return view(); } };
}
test('카카오톡 먼저 보내기: 딱 한 사람일 때만 누른다', async () => {
  let a = talkApp({ 친구: ['엄마', '엄마 친구'], 채팅: ['엄마'] }); assert.deepEqual(await kakaoSend(a, '엄마', '지금 간다'), { ok: true }); assert.equal(a.sent, '엄마');
  a = talkApp({ 친구: ['엄마', '엄마'] }); assert.equal((await kakaoSend(a, '엄마', 'ㅇ')).why, 'many'); assert.equal(a.sent, null);
  a = talkApp({ 친구: ['김철수'] }); const r = await kakaoSend(a, '철수', 'ㅇ'); assert.deepEqual([r.why, r.near], ['none', ['김철수']]); assert.equal(a.sent, null);
  a = talkApp({ 친구: ['엄마'] }, { confirm: '알 수 없음' }); assert.equal((await kakaoSend(a, '엄마', '지금 간다')).why, 'screen'); assert.equal(a.sent, null);
  a = talkApp({ 친구: ['엄마'] }, { noShow: true }); assert.equal((await kakaoSend(a, '엄마', '지금 간다')).ok, null);
});
test('알림에 내용이 숨겨져 있으면 켜는 곳을 알려 준다', async () => { const p = phone([talk({ items: [{ from: '엄마', text: '메시지가 도착했습니다.', time: T }] })]); const m = await go(p); await m.hear('카톡 읽어 줘'); assert.match(p.all(), /엄마에게서 왔어요.*미리보기를 켜시면/); });
test('인증번호: 든 문자를 찾아 확인 뒤에만 읽는다', async () => { const p = phone([talk({ id: 's', kind: 'sms', app: '문자', who: '1588', items: [{ from: '1588', text: '인증번호 482913 입니다', time: T }] })]); const m = await go(p); const h = m.hear('인증번호 읽어 줘'); await until(() => m.pending); assert.doesNotMatch(p.all(), /4\s?8\s?2/); await m.hear('혼자예요'); await h; assert.match(p.all().replace(/[ ,]/g, ''), /482913/); });
test('휴대폰이 가려서 넘겨준 문자: 없다고 하지 않고, 가렸다고 말하고 그 대화를 열어 드린다', async () => {
  const mk = async (list, veil, o = {}) => { const did = []; const p = phone(list); p.messages.veiled = async () => veil; p.messages.open = async (id) => { did.push(['open', id]); return o.open ?? true; }; p.openApp = async (n) => { did.push(['app', n]); return n; }; const m = await go(p); return { p, m, did }; };
  const V = (o = {}) => ({ id: 's|1|', app: '문자', kind: 'sms', who: '', fresh: true, veiled: true, items: [{ from: '', text: '', time: T - 60000 }], ...o }), ask = async (m, t) => { m.hear(t); await until(() => m.pending || !m.busy); };
  { const { p, m, did } = await mk([], [V()]); await ask(m, '방금 온 문자 읽어 줘'); assert.match(m.pending.question, /1분 전 온 문자는 휴대폰이 중요한 내용일 수 있다고 보고 가려 두어서, 저는 읽지 못해요\. .*그 문자를 열까요\?/); assert.doesNotMatch(p.all(), /새로 온 문자는 없어요/);
    await m.hear('응'); await until(() => did.length); assert.deepEqual(did, [['open', 's|1|']]); await until(() => !m.busy); p.clear(); await ask(m, '문자 읽어 줘'); assert.match(p.all(), /새로 온 문자는 없어요/, '열어 드린 것은 새것이 아니다'); }
  { const { p, m, did } = await mk([], [V()]); await ask(m, '문자 읽어 줘'); await m.hear('아니'); await until(() => !m.busy); assert.deepEqual(did, []); await ask(m, '문자 읽어 줘'); assert.match(m.pending?.question ?? '', /가려 두어서/, '열지 않으셨으면 다시 물으실 때 또 알린다'); await m.hear('아니'); assert.doesNotMatch(p.all(), /없어요/); }
  { const old = talk({ id: 's|2', kind: 'sms', app: '문자', who: '1588', items: [{ from: '1588', text: '인증번호 482913 입니다', time: T - 600000 }] }); const { p, m } = await mk([old], [V()]); await ask(m, '인증번호 알려 줘'); assert.match(m.pending.question, /가려 두어서/); assert.doesNotMatch(p.all() + m.pending.question, /482913/, '더 새것이 가려져 있으면 예전 인증번호를 읽지 않는다'); await m.hear('아니'); }
  { const { p, m, did } = await mk([talk({ id: 's|3', kind: 'sms', app: '문자' })], [V()], { open: false }); m.gate.settle?.('alone'); await ask(m, '엄마가 보낸 문자 읽어 줘'); if (m.pending) { await m.hear('혼자'); await until(() => !m.busy); } assert.doesNotMatch(p.all(), /가려 두어서/, '한 분 것만 물으셨으면 다른 이야기를 덧붙이지 않는다');
    await ask(m, '철수가 보낸 문자 읽어 줘'); assert.match(m.pending.question, /^철수가 보낸 문자는 찾지 못했어요\. 그런데 1분 전 온 문자는/); await m.hear('응'); await until(() => did.length > 1); assert.deepEqual(did, [['open', 's|1|'], ['app', '문자']]); await until(() => !m.busy); assert.match(p.all(), /그 대화로 바로 가지는 못해서 문자 앱을 열었어요/); }
  { const { p, m } = await mk([], [V(), V({ id: 's|9|', items: [{ from: '', text: '', time: T - 600000 }] })]); await ask(m, '이 문자 사기야?'); assert.match(p.all(), /1분 전 온 문자는 휴대폰이 내용을 가려 두어서 보지 못했어요/); await ask(m, '문자 읽어 줘'); assert.match(m.pending.question, /온 문자 2개는 .*가장 새로 온 문자를 열까요/); await m.hear('아니'); }
});
