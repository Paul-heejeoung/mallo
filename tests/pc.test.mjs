// 컴퓨터(윈도우, 맥): 쓰시던 창을 읽고, 눌러 드리고, 답을 들려드리는 자리. 손은 가짜다.
import test from 'node:test'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs'; import * as desk from '../core/desk.js'; import * as screen from '../core/screen.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 한마디 하고, 말로가 다 하거나 새로 여쭐 때까지 */
const say = async (m, t) => { const was = m.pending; let end = false; m.hear(t).finally(() => { end = true; }).catch(() => {}); await until(() => m.pending && m.pending !== was || end && !m.busy); await wait(8); };
const B = (id, label, o = {}) => ({ id, role: '버튼', label, tap: true, ...o }), T = (id, label) => ({ id, role: '글', label });
const NOTE = () => ({ title: '메모장, 편지', app: 'notepad', window: '편지', wid: 7, items: [B(1, '파일', { role: '메뉴', bar: true }), T(2, '안녕하세요. 편지입니다.'), { id: 3, role: '입력칸', label: '제목', value: '가을' }, B(4, '저장'), B(5, '보내기'), { id: 6, role: '체크', label: '중요', checked: false, tap: true }], more: false });
const DIALOG = { title: '메모장, 저장', app: 'notepad', window: '저장', wid: 8, items: [T(1, '어디에 저장할까요?'), B(2, '확인'), B(3, '취소')], more: false };
/** @param o.after 눌렀을 때 나올 화면 */
const mk = async ({ os = 'win32', on = true, see = true, reader = false, after = null, wins, more = {}, ...over } = {}) => {
  const x = { did: [], keys: ['Control+Shift+Space', 'Control+Alt+Space', 'Control+Shift+M'], key: 'Control+Shift+Space', want: 'Control+Shift+Space', on, see, now: NOTE() };
  const step = (name) => async (...a) => { x.did.push([name, ...a]); if (after instanceof Error) throw after; if (after) x.now = typeof after === 'function' ? after(name, ...a) : after; return x.now; };
  const pc = { can: async () => ({ on: x.on, see: x.see, ocr: true }), ready: async () => x.on, openSettings: async (stale, what) => { x.did.push(['settings', stale, what]); }, look: async () => x.now, see: async () => { x.did.push(['see']); return { ...x.now, seen: true, items: [{ id: 1, role: '이미지 글자', label: '난방 24도', tap: true, x: 10, y: 10 }] }; }, tap: step('tap'), type: step('type'), key: step('key'), scroll: step('scroll'),
    go: async (wid) => { x.did.push(['go', wid]); return x.now; }, windows: async () => wins ?? [{ wid: 7, title: '메모장', window: '편지', front: true }, { wid: 9, title: '크롬', window: '네이버 - Chrome', front: false }], ...more };
  const p = fake({ os, pc, phone: pc, reader: { on: () => reader, hold: async () => true, quiet: async () => {} }, names: async (n) => [n, { 엣지: 'Microsoft Edge', 크롬: 'Google Chrome' }[n]].filter(Boolean), home: async () => { x.did.push(['home']); return true; }, startup: async (v) => { if (v != null) x.start = v; return !!x.start; }, quit: async () => { x.did.push(['quit']); },
    openApp: async (n) => { x.did.push(['open', n]); return n; }, callKey: async (to) => { if (to) { if (x.taken !== to) x.key = x.want = to; } return { key: x.key, want: x.want, all: x.keys, extra: x.extra ?? null }; }, ...over });
  const m = await boot(p); m.autoListen = false; return Object.assign(x, { p, m });
};
const all = async (m, ...l) => { for (const t of l) await say(m, t); };

test('지금 창을 읽는다. 메뉴는 뒤로 빼고, 비밀번호 칸은 있다고만 한다', async () => {
  const { p, m, now } = await mk(); now.items.push({ id: 9, role: '입력칸', label: '비밀번호', password: true, value: '' }); await all(m, '지금 창 읽어 줘');
  assert.match(p.all(), /메모장, 편지예요\. 안녕하세요\. 편지입니다/); assert.match(p.all(), /제목 입력칸, 가을/); assert.match(p.all(), /중요 체크 상자, 선택 안 됨/); assert.doesNotMatch(p.all(), /파일/);
  await all(m, '다음', '다음', '다음'); assert.match(p.all(), /비밀번호 칸이 있어요\. 비밀번호는 읽지 않아요/); assert.match(p.all(), /메뉴 읽어 줘라고/);
});
test('버튼을 누르고, 새 창이 나오면 그렇다고 한다', async () => {
  const { p, m, did } = await mk({ after: DIALOG }); await all(m, '저장 버튼 눌러 줘'); assert.deepEqual(did, [['tap', 4]]); await all(m, '혼자야'); assert.match(p.all(), /저장을 눌렀어요\. 저장이라는 창이 나왔어요/);
});
test('되돌리기 어려운 버튼은 여쭙고 누른다. 아니라고 하시면 누르지 않는다', async () => {
  const { m, did } = await mk(); await all(m, '보내기 눌러 줘'); assert.match(m.pending.question, /보내기/); await all(m, '아니요'); assert.deepEqual(did, []); await all(m, '보내기 눌러 줘', '네'); assert.deepEqual(did, [['tap', 5]]);
});
test('누른 뒤 프로그램이 바쁘면 또 누르지 마시라고 한다. 대답이 없으면 됐는지 모른다고 한다', async () => {
  { const { p, m } = await mk({ after: { title: '메모장', app: 'notepad', window: '', items: [], more: false, busy: true } }); await all(m, '저장 눌러 줘'); assert.match(p.all(), /아직 바빠서 화면을 읽지 못했어요\. 한 번 더 누르지 마시고/); }
  { const { p, m } = await mk({ after: new Error('화면이 대답하지 않습니다.') }); await all(m, '저장 눌러 줘'); assert.match(p.all(), /됐는지 아직 알 수 없어요/); }
});
test('화면 낭독기를 쓰시면, 새 창이 떴을 때 초점을 빼앗지 않는다', async () => {
  { const { p, m } = await mk({ reader: true, after: DIALOG }); await all(m, '저장 눌러 줘'); await wait(200); const f = p.events.filter((e) => e.type === 'focus'); assert.deepEqual(f, [{ type: 'focus', away: true }]); assert.match(p.events.find((e) => e.type === 'answer').items[0].text, /저장이라는 창이 나왔어요/); assert.equal(m.pending, null, '개인정보를 여쭙지 않는다'); assert.equal(p.spoken.length, 0); }
  { const { p, m, now } = await mk({ reader: true }); now.items = now.items.slice(1, 2); await all(m, '지금 창 읽어 줘'); await wait(200); assert.deepEqual(p.events.filter((e) => e.type === 'focus'), [{ type: 'focus' }]); }
});
test('창을 옮기고, 닫고, 열린 창을 알려 준다', async () => {
  const x = await mk(); await all(x.m, '열려 있는 창 알려 줘'); assert.match(x.p.all(), /창이 2개 열려 있어요\. 첫 번째, 메모장, 편지/); await all(x.m, '크롬으로 가 줘'); assert.deepEqual(x.did.at(-1), ['go', 9]); assert.match(x.p.all(), /크롬 창으로 옮겼어요/);
  await all(x.m, '두 번째 창으로 가 줘'); assert.deepEqual(x.did.at(-1), ['go', 9]); await all(x.m, '세 번째 창으로 가 줘'); assert.match(x.p.all(), /창은 2개뿐이에요/);
  const y = await mk({ after: { title: '바탕 화면', app: '', window: '', items: [], none: true } }); await all(y.m, '이 창 닫아 줘'); assert.deepEqual(y.did, [['key', 'alt+f4']]); assert.match(y.p.all(), /편지 창을 닫았어요/); const z = await mk({ os: 'darwin' }); await all(z.m, '이 창 닫아 줘'); assert.deepEqual(z.did, [['key', 'cmd+w']]); assert.match(z.p.all(), /닫히지 않았어요/);
});
test('칸에 써 준다. 들어간 글이 다르면 다르다고 한다', async () => {
  const typed = (name, id, text) => { const s = NOTE(); s.items[2].value = text; return s; };
  { const { p, m, did } = await mk({ after: typed }); await all(m, '제목 칸에 겨울 편지라고 써 줘'); assert.deepEqual(did, [['type', 3, '겨울 편지', false]]); assert.match(p.all(), /제목 칸에 겨울 편지라고 썼어요/); }
  { const { p, m } = await mk({ after: () => NOTE() }); await all(m, '제목 칸에 겨울 편지라고 써 줘'); assert.match(p.all(), /들어간 글이 달라요/); }
  { const { p, m, now } = await mk({ after: typed }); now.items[2].password = true; await all(m, '제목 칸에 겨울이라고 써 줘'); assert.match(p.all(), /제가 대신 쓰지 않아요/); }
});
test('키도 눌러 준다. 맥에서는 커맨드로 바꾼다', async () => {
  { const { did, m } = await mk(); await all(m, '저장해 줘'); assert.deepEqual(did, [['key', 'ctrl+s']]); } { const { did, m } = await mk({ os: 'darwin' }); await all(m, '저장해 줘'); assert.deepEqual(did, [['key', 'cmd+s']]); }
});
test('그림뿐인 창은 찍어서 읽는다. 맥에서 화면 기록이 꺼져 있으면 까닭을 말하고 여쭙는다', async () => {
  { const { p, m } = await mk(); await all(m, '화면 찍어서 읽어 줘'); assert.match(p.all(), /난방 24도/); assert.match(p.all(), /이 컴퓨터 안에서/); }
  { const { m, did } = await mk({ os: 'darwin', see: false }); await all(m, '화면 찍어서 읽어 줘'); assert.match(m.pending.question, /화면 기록에서 말로를 켜야/); await all(m, '아니요'); assert.deepEqual(did, []); }
});
test('맥 27부터는 켜실 메뉴를 바뀐 이름으로 말한다', async () => {
  { const { m } = await mk({ os: 'darwin', on: false, macos: 27 }); await all(m, '지금 창 읽어 줘'); assert.match(m.pending.question, /맥 설정의 기기 제어 및 데이터 접근에서 말로를 켜야/); await all(m, '아니요'); }
  { const { m } = await mk({ os: 'darwin', see: false, macos: 26 }); await all(m, '화면 찍어서 읽어 줘'); assert.match(m.pending.question, /화면 및 시스템 오디오 녹음에서 말로를 켜야/); await all(m, '아니요'); }
});
test('맥에서 권한이 꺼져 있으면 설정을 열고, 켜질 때까지 기다렸다 이어서 한다', async () => {
  const x = await mk({ os: 'darwin', on: false }); x.m.pollMs = 5; await all(x.m, '지금 창 읽어 줘'); assert.match(x.m.pending.question, /손쉬운 사용에서 말로를 켜야/); setTimeout(() => { x.on = true; }, 60); await all(x.m, '네');
  await until(() => /편지입니다/.test(x.p.all())); assert.deepEqual(x.did, [['settings', false, undefined]]); assert.match(x.p.all(), /잘 켜졌어요/);
  const y = await mk({ os: 'darwin', on: false }); await y.p.store.set('on.phone', true); await all(y.m, '지금 창 읽어 줘'); assert.match(y.m.pending.question, /새 버전으로 바뀌면서/);
});
test('부르는 단축키를 알려 주고 바꾼다. 다른 프로그램이 쓰면 못 바꿨다고 한다', async () => {
  const x = await mk(); await all(x.m, '단축키 뭐야'); assert.match(x.p.all(), /컨트롤 시프트 스페이스예요/); await all(x.m, '단축키 바꿔 줘'); assert.match(x.m.pending.hint, /컨트롤 알트 스페이스/); await all(x.m, '컨트롤 알트 스페이스'); assert.equal(x.key, 'Control+Alt+Space'); assert.match(x.p.all(), /이제 컨트롤 알트 스페이스로 부르세요/);
  x.taken = 'Control+Shift+M'; await all(x.m, '단축키 바꿔 줘', '컨트롤 시프트 엠'); assert.equal(x.key, 'Control+Alt+Space'); assert.match(x.p.all(), /다른 프로그램이 쓰고 있어서/); await all(x.m, '단축키 바꿔 줘', '그대로 둘래요'); assert.match(x.p.spoken.at(-1), /그대로 둘게요/);
});
test('켤 때 단축키를 다른 프로그램이 쓰고 있으면 바꿨다고 한 번만 알린다', async () => {
  const p = (await mk()).p; let key = 'Control+Alt+Space'; p.callKey = async () => ({ key, want: 'Control+Shift+Space', all: [], extra: null }); const { Mallo } = await import('../core/app.js');
  await new Mallo(p).start(); assert.match(p.all(), /컨트롤 시프트 스페이스를 다른 프로그램이 쓰고 있어서, 말로를 부르는 단축키를 컨트롤 알트 스페이스로 바꿨어요/); p.clear(); await new Mallo(p).start(); assert.doesNotMatch(p.all(), /단축키/); key = null; await new Mallo(p).start(); assert.match(p.all(), /모두 쓰고 있어요/);
});
test('컴퓨터 켤 때 함께 켜기와 끝내기', async () => {
  const x = await mk(); await all(x.m, '컴퓨터 켤 때 같이 켜 줘'); assert.equal(x.start, true); await all(x.m, '컴퓨터 켤 때 켜지 마'); assert.equal(x.start, false); await all(x.m, '말로 끝내 줘'); assert.match(x.m.pending.question, /완전히 끌까요/); await all(x.m, '아니요'); assert.deepEqual(x.did, []); await all(x.m, '말로 꺼 줘', '네'); assert.deepEqual(x.did, [['quit']]);
  for (const [t, w] of [['컴퓨터 켤 때마다 말로도 켜 줘', { do: 'startup', on: true }], ['자동 실행 꺼 줘', { do: 'startup', on: false }], ['시작 프로그램에 넣어 줘', { do: 'startup', on: true }], ['말로 부르는 키 알려 줘', { do: 'call' }], ['단축키가 안 돼', { do: 'recall' }]]) assert.deepEqual(desk.wants(t), w, t);
  for (const t of ['컴퓨터 켜 줘', '불 꺼 줘', '말로 설정 열어 줘', '복사 단축키 뭐야', '저장 단축키 알려 줘', '메모장 꺼 줘', '알람 꺼 줘', '말로 해 줘']) assert.equal(desk.wants(t), null, t);
});
test('직접 하실 차례에는 그 창으로 데려다 드리고 기다린다', async () => {
  const x = await mk(); let end = false; x.m.speaker.reader = true; const ui = new Promise((r) => { x.m.worker = null; r(); }); await ui;
  // 두뇌 안의 길을 그대로 쓴다: AI가 넘기라고 한 때
  x.m.ai = { p: { name: '시험' }, provider: 'custom', chat: async (msgs) => { const n = msgs.filter((q) => q.role === 'tool').length; return n === 0 ? call('pc_look', {}) : n === 1 ? call('handoff', { what: '인증서 비밀번호를 넣고 확인을 누르세요.' }) : call('finish', { summary: '끝났어요.' }); } };
  const call = (name, a) => ({ role: 'assistant', content: null, tool_calls: [{ id: `c${Math.floor(performance.now() * 1000)}`, type: 'function', function: { name, arguments: JSON.stringify({ note: 'x', ...a }) } }] });
  x.m.hear('정부24에서 등본 떼는 데까지 데려다 줘').finally(() => { end = true; }); await until(() => x.m.pending); assert.match(x.m.pending.question, /직접 하실 차례예요\. 인증서 비밀번호를/); await x.m.hear('그 창으로 가기'); await until(() => x.did.some((d) => d[0] === 'home')); assert.ok(x.m.pending && !end); await x.m.hear('다 했어요'); await until(() => end); assert.match(x.p.events.filter((e) => e.type === 'answer').at(-1).items[0].text, /끝났어요/);
});
test('컴퓨터에서 안 되는 일은 안 된다고 하고, 되는 길을 말한다', async () => {
  const x = await mk(); await all(x.m, '문자 읽어 줘'); assert.match(x.p.all(), /컴퓨터에서는 문자를 읽거나 보내지 못해요/); await all(x.m, '약 봉투 읽어 줘'); assert.match(x.p.all(), /카메라로 종이를 읽지 못해요/); await all(x.m, '카카오톡 읽어 줘'); assert.deepEqual(x.did, [['open', '카카오톡']]); if (x.m.pending) await all(x.m, '혼자야');
  assert.match(x.p.all(), /편지입니다/); x.p.clear(); await all(x.m, '도와줘'); assert.match(x.p.all(), /말로 시키시면/); await all(x.m, '다음', '다음', '다음'); assert.match(x.p.all(), /지금 창 읽어 줘/); assert.doesNotMatch(x.p.all(), /에어컨|톡백/);
});
const does = (t) => { const w = screen.wants(t, true); return w && [w.do, w.box ?? w.name ?? w.keys ?? w.dir ?? w.text, w.on ?? w.today ?? w.empty].filter((x) => x != null && x !== false).join(' '); };
test('컴퓨터에서 자주 하실 말을 AI 없이 알아듣는다', () => {
  for (const [t, w] of [['팝업 닫아 줘', 'dismiss'], ['이 팝업 닫아 줘. 오늘 하루 안 보기로', 'dismiss true'], ['광고 좀 꺼 줘', 'dismiss'], ['오늘 하루 보지 않기 눌러 줘', 'dismiss true'], ['오류 창 닫아 줘', 'dismiss'], ['커서 어디 있어', 'spot'], ['지금 커서가 어디야', 'spot'], ['초점이 어디 갔어', 'spot'], ['이 단추 뭐야', 'spot'], ['이 버튼 이름 알려 줘', 'spot'],
    ['검색창으로 옮겨 줘', 'focus 검색'], ['입력 칸으로 데려다 줘', 'focus '], ['제목 칸으로 가 줘', 'focus 제목'], ['주소창으로 가 줘', 'focus 주소'], ['초점이 어디 갔는지 모르겠어. 검색창으로 옮겨 줘', 'focus 검색'], ['입력칸 읽어 줘', 'boxes'], ['빈칸 있어?', 'boxes true'], ['빠진 거 알려 줘', 'boxes true'], ['내가 빼먹은 거 있어?', 'boxes true'],
    ['자동 로그인 체크 빼 줘', 'check 자동 로그인'], ['전체 동의 체크해 줘', 'check 전체 동의 true'], ['뒤로 가 줘', 'back'], ['이전 페이지로 가 줘', 'back'], ['맨 위로 올려 줘', 'key 맨 끝으로 가기를'], ['맨 아래로 내려 줘', 'key 맨 끝으로 가기를'], ['바탕 화면으로 가 줘', 'desktop'], ['모든 창 내려 줘', 'desktop'], ['창 다 내려 줘', 'desktop'],
    ['뭐라고 떴어', 'read'], ['에러 떴어', 'read'], ['오류 창이 자꾸 떠 있어', 'read'], ['여기 뭐라고 써 있어', 'read'], ['여기 읽어 줘', 'read'], ['이 메일 읽어 줘', 'read'], ['이 표 읽어 줘', 'read'], ['새 문서 만들어 줘', 'key 새로 만들기를'], ['새 탭 열어 줘', 'key 새 탭 열기를'], ['이 탭 닫아 줘', 'key 탭 닫기를'], ['글 전체 복사해 줘', 'copy'], ['설치하다 멈췄어. 다음 단추 좀 찾아서 눌러 줘', 'press 다음 단추 좀 찾아서 눌러 줘'],
    ['크롬 꺼 줘', 'close 크롬'], ['메모장 닫아 줘', 'close 메모장'], ['이 창 닫아 줘', 'close'], ['이전 창으로 가 줘', 'go'], ['검색창에 날씨라고 써 줘', 'type 날씨']]) assert.equal(does(t), w, t);
});
test('커서가 있는 자리, 입력칸, 빠진 칸을 알려 주고 칸으로 데려다 준다', async () => {
  const x = await mk(); x.now.items[4].focus = true; await all(x.m, '이 단추 뭐야'); assert.match(x.p.all(), /지금 자리는 보내기 버튼이에요\. 창은 메모장, 편지예요/); x.now.items.push({ id: 11, role: '입력칸', label: '받는 분', value: '' }, { id: 12, role: '입력칸', label: '비밀번호', password: true });
  await all(x.m, '입력칸 읽어 줘'); if (x.m.pending) await all(x.m, '혼자야'); assert.match(x.p.all(), /입력칸은 3개예요\. 제목, 가을\. 받는 분, 비어 있음/); x.p.clear(); await all(x.m, '빠진 거 있어?'); assert.match(x.p.all(), /비어 있는 칸은 1개예요\. 받는 분\. 비밀번호 칸은 비어 있는지 제가 알 수 없어요/);
  await all(x.m, '받는 분 칸으로 가 줘'); assert.deepEqual(x.did.at(-1), ['tap', 11]); await all(x.m, '입력 칸으로 데려다 줘'); assert.deepEqual(x.did.at(-1), ['tap', 11]); await all(x.m, '전화번호 칸으로 가 줘'); assert.match(x.p.all(), /전화번호 칸을 찾지 못했어요/);
  const y = await mk(); await all(y.m, '커서 어디 있어'); assert.match(y.p.all(), /알 수 없어요/);
});
test('체크 상자를 켜고 끈다. 이미 그렇게 되어 있으면 누르지 않는다', async () => {
  const on = (name, id) => { const s = NOTE(); if (name === 'tap' && id === 6) s.items[5].checked = true; return s; }, x = await mk({ after: on }); await all(x.m, '중요 체크해 줘'); assert.deepEqual(x.did, [['tap', 6]]); assert.match(x.p.all(), /중요, 선택했어요/); await all(x.m, '중요 체크해 줘'); assert.match(x.p.all(), /이미 선택되어 있어요/); assert.equal(x.did.length, 1); await all(x.m, '광고 받기 체크 빼 줘'); assert.match(x.p.all(), /광고 받기라는 체크 상자를 찾지 못했어요\. 지금 창에 있는 것은 중요예요/);
});
test('설치할 때 딸려 오는 것은 하나씩 여쭤 뺀다. 꼭 필요한 동의는 두고, 체크된 것을 들려준다', async () => {
  const S = () => ({ title: '설치', app: 'setup', window: '설치', wid: 7, more: false, items: [T(1, '함께 설치할 항목'), ...[['이용약관에 동의합니다 (필수)', true], ['네이버를 시작 페이지로 설정', true], ['쇼핑 도우미 설치', true], ['바탕 화면에 바로 가기 만들기', false]].map(([label, checked], i) => ({ id: i + 2, role: '체크', label, checked, tap: true })), B(9, '다음')] });
  const x = await mk(); x.now = S(); const pc = x.p.phone; pc.tap = async (id) => { x.did.push(['tap', id]); const e = x.now.items.find((y) => y.id === id); e.checked = !e.checked; return x.now; };
  await all(x.m, '체크된 거 뭐 있어'); assert.match(x.p.all(), /체크된 것은 3개예요/); assert.deepEqual(x.did, []);
  await all(x.m, '같이 깔리는 프로그램 있으면 체크 빼 줘'); assert.match(x.m.pending.question, /네이버를 시작 페이지로 설정이 체크되어 있어요\. 뺄까요/); await all(x.m, '네'); assert.match(x.m.pending.question, /쇼핑 도우미 설치/); await all(x.m, '아니요');
  assert.deepEqual(x.did, [['tap', 3]]); assert.match(x.p.all(), /네이버를 시작 페이지로 설정을 뺐어요\. 쇼핑 도우미 설치는 그대로 두었어요/);
});
test('열려 있지 않은 프로그램을 꺼 달라고 하시면 그렇다고 한다. 맨 위로 가면 거기까지만 말한다', async () => {
  const x = await mk({ wins: [{ wid: 7, title: '메모장', window: '편지', front: true }] }); await all(x.m, '크롬 꺼 줘'); assert.match(x.p.all(), /크롬은 열려 있지 않아요/); assert.doesNotMatch(x.p.all(), /AI/); assert.deepEqual(x.did, []);
  await all(x.m, '맨 위로 가 줘'); assert.match(x.p.spoken.at(-1)?.text ?? x.p.spoken.at(-1), /^맨 위로 왔어요\.$/);
});
test('팝업은 닫기 버튼으로 닫고, 없으면 ESC를 누른다. 예매 취소 같은 버튼은 누르지 않는다', async () => {
  const web = (...more) => ({ title: '크롬, 극장', app: 'c', window: '극장', wid: 3, items: [T(1, '공지'), { id: 2, role: '링크', label: '오늘 하루 보지 않기', tap: true }, B(3, '닫기'), B(4, '닫기', { bar: true }), ...more], more: false }), gone = { ...web(), items: [T(1, '공연 목록')] };
  { const x = await mk({ after: gone }); x.now = web(); await all(x.m, '팝업 닫아 줘'); assert.deepEqual(x.did, [['tap', 3]]); assert.match(x.p.all(), /^닫았어요/m); } { const x = await mk({ after: gone }); x.now = web(); await all(x.m, '이 팝업 닫아 줘. 오늘 하루 안 보기로'); assert.deepEqual(x.did, [['tap', 2]]); }
  { const x = await mk(); x.now = { ...web(), items: [T(1, '예매 내역'), { id: 2, role: '링크', label: '극장', tap: true }, B(3, '취소'), B(4, '닫기', { bar: true })] }; await all(x.m, '팝업 닫아 줘'); assert.deepEqual(x.did, [['key', 'esc']]); assert.match(x.p.all(), /닫을 팝업을 찾지 못했어요/); }
  { const x = await mk({ after: NOTE() }); x.now = structuredClone(DIALOG); await all(x.m, '이 대화 상자 닫아 줘'); assert.deepEqual(x.did, [['tap', 3]]); assert.match(x.p.all(), /닫았어요\. 지금은 메모장, 편지예요/); }
});
test('이름을 부른 프로그램만 닫는다. 그런 창이 없으면 다른 부탁으로 듣는다', async () => {
  const x = await mk({ after: { title: '메모장, 편지', app: 'notepad', window: '편지', wid: 9, items: [], none: false } }); await all(x.m, '크롬 꺼 줘'); assert.deepEqual(x.did.slice(0, 2), [['go', 9], ['key', 'alt+f4']]); const y = await mk({ os: 'darwin' }); await all(y.m, '크롬 꺼 줘'); assert.deepEqual(y.did[1], ['key', 'cmd+q']);
  const z = await mk(); await all(z.m, '거실 불 꺼 줘'); assert.deepEqual(z.did, []);
});
test('뒤로 가기, 맨 위, 바탕 화면, 지금 버튼 누르기', async () => {
  for (const [os, t, w] of [['win32', '뒤로 가 줘', ['key', 'alt+left']], ['darwin', '뒤로 가 줘', ['key', 'cmd+[']], ['win32', '맨 위로 올려 줘', ['key', 'ctrl+home']], ['darwin', '맨 아래로 내려 줘', ['key', 'cmd+down']], ['win32', '바탕 화면으로 가 줘', ['key', 'win+d']], ['darwin', '바탕 화면으로 가 줘', ['open', '바탕 화면']]]) { const x = await mk({ os }); await all(x.m, t); assert.deepEqual(x.did, [w], `${os} ${t}`); }
  const x = await mk(); await all(x.m, '이 버튼 눌러 줘'); assert.deepEqual(x.did, []); assert.match(x.p.all(), /어느 버튼에 계신지 알 수 없어요/); x.now.items[3].focus = true; await all(x.m, '이거 눌러 줘'); assert.deepEqual(x.did, [['tap', 4]]);
});
test('복사가 정말 됐는지 말한다', async () => {
  let clip = '예전 글', x = await mk({ after: (n, k) => { if (k === 'ctrl+c') clip = '새로 복사한 글'; return NOTE(); }, clipboard: { read: async () => clip, clear: async () => {} } }); await all(x.m, '글 전체 복사해 줘'); assert.deepEqual(x.did, [['key', 'ctrl+a'], ['key', 'ctrl+c']]); assert.match(x.p.all(), /복사했어요\. 모두 8글자예요/);
  x = await mk({ clipboard: { read: async () => '예전 글', clear: async () => {} } }); await all(x.m, '복사해 줘'); assert.match(x.p.all(), /복사해 둔 글이 아까와 같아요/);
});
test('방금 받은 파일은 이름을 들려 드리고 여쭌 뒤에 연다. 설치 파일은 열지 않고 있는 곳만 알려 준다', async () => {
  const opened = [], over = (f) => ({ recent: async () => f, openRecent: async (...a) => { opened.push(a); return true; } }), at = Date.now() - 60000;
  let x = await mk(over({ name: '안내문.pdf', at })); await all(x.m, '방금 받은 파일 열어 줘'); assert.match(x.m.pending.question, /안내문\.pdf예요.*열까요/); await all(x.m, '아니요'); assert.deepEqual(opened, []); await all(x.m, '방금 다운로드한 파일 열어 줘', '네'); assert.deepEqual(opened, [['안내문.pdf']]);
  x = await mk(over({ name: 'setup.exe', at, runs: true })); await all(x.m, '방금 받은 거 열어 줘'); assert.match(x.m.pending.question, /대신 열지 않아요/); await all(x.m, '네'); assert.deepEqual(opened.at(-1), ['setup.exe', true]); x = await mk(over({ name: 'a.crdownload', at, part: true })); await all(x.m, '방금 받은 파일 뭐야'); assert.match(x.p.all(), /아직 받는 중/); x = await mk(over(null)); await all(x.m, '방금 받은 파일 뭐야'); assert.match(x.p.all(), /파일이 없어요/);
});
test('인터넷과 소리 나가는 곳을 알려 준다', async () => {
  let x = await mk({ online: async () => true, http: async () => ({ status: 200, text: '{}' }) }); await all(x.m, '와이파이 연결됐어?'); assert.match(x.p.all(), /인터넷에 연결되어 있어요/); x = await mk({ online: async () => true }); await all(x.m, '인터넷 돼?'); assert.match(x.p.all(), /인터넷이 열리지 않아요/); x = await mk({ online: async () => false }); await all(x.m, '인터넷이 안 돼'); assert.match(x.p.all(), /끊겨 있어요/);
  x = await mk({ audioRoute: async () => ({ headphones: true, name: '에어팟' }) }); await all(x.m, '소리가 안 나와. 스피커가 뭘로 잡혀 있는지 봐 줘'); assert.match(x.p.all(), /에어팟으로 나가요/);
});
test('AI가 없어도 어려운 부탁에 창이라도 읽어 드린다', async () => {
  const x = await mk(); await all(x.m, '이 창이 뭐라는 건지 쉽게 말해 줘. 눌러도 되는 거야?'); assert.match(x.p.all(), /편지입니다/); assert.equal(x.m.pending, null); await all(x.m, '다음'); assert.match(x.p.all(), /골라서 들으시거나/); const y = await mk(); await all(y.m, '카톡으로 온 파일 받아서 열어 줘'); assert.deepEqual(y.did, []); assert.match(y.m.pending.question, /AI를 연결해야/);
});
test('짧은 말을 컴퓨터 일로 잘못 알아듣지 않는다', () => {
  for (const t of ['카톡 읽어 줘', '뉴스 읽어 줘', '약 봉투 읽어 줘', '냉장고 문 닫아 줘', '창문 닫아 줘', '소리 올려 줘', '엄마한테 간다고 써 줘', '저장', '알람 저장해 줘?', '내일 창원 날씨', '문서 써 줘', '글 써 줘', '버튼이 고장 났어', '열이 났어', '불이 났어', '새 신발 사 줘', '체크카드 알려 줘', '칸이 좁아', '위로해 줘', '병원으로 데려다 줘 전화번호가 뭐야?', '알림 왔어', '여기 어디야', '지금 어디야', '택시 불러 줘', '설명서 어디 있어']) { const w = screen.wants(t, true); assert.ok(!w || w.sure === false, t); } // 그런 이름의 창이 있을 때만 하는 것은 괜찮다
});
test('버튼 어디 있어: 누르지 않고 키보드의 자리만 옮기고, 무슨 키로 누르는지 말한다', async () => {
  const aimed = [], more = { aim: async (id) => { aimed.push(id); return { ok: true, key: 'space' }; } }, add = (x) => x.now.items.push(B(7, '자세히 보기', { role: '링크' }), B(8, '결제하기'), T(9, '총 결제금액 12,000원'));
  { const x = await mk({ more }); add(x); await all(x.m, '저장 버튼 어디 있어'); await until(() => aimed.length); assert.match(x.p.all(), /저장 버튼을 찾았어요\. 그 자리로 옮길게요\. 맞으면 스페이스 키를 누르세요\./); assert.doesNotMatch(x.p.all(), /테두리|톡백|두 번 탭/); assert.deepEqual(aimed, [4]); assert.deepEqual(x.did, []); }
  { const x = await mk({ more, reader: true }); add(x); await all(x.m, '자세히 보기 링크 어디 있어'); await until(() => aimed.length > 1); const said = JSON.stringify(x.p.events); assert.match(said, /맞으면 엔터 키를 누르세요/); assert.equal(aimed[1], 7); await all(x.m, '제목 칸 어디 있어'); await until(() => aimed.length > 2); assert.match(JSON.stringify(x.p.events), /거기에 바로 쓰시면 돼요/); assert.equal(aimed[2], 3); }
  { const x = await mk({ more }); add(x); await all(x.m, '결제하기 눌러 줘'); await until(() => aimed.length > 3); assert.match(x.p.all(), /돈이 나갈 수 있어서 제가 누르지 않아요.*12,000원.*맞으면 스페이스 키를 누르세요/); assert.equal(aimed[3], 8); assert.deepEqual(x.did, [], '누르지 않는다'); }
  { const x = await mk({ more: { aim: async () => { throw new Error('그 자리로 옮기지 못했습니다.'); } } }); await all(x.m, '저장 버튼 어디 있어'); await until(() => /그 자리로 옮기지 못했어요/.test(x.p.all())); }
});
