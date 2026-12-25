// 어디서든 부르기: 디지털 어시스턴트로 불려 쓰시던 앱 위에 뜬 말로가, 접근성 권한 없이 그 화면을 읽고 누를 곳을 알려 드린다. 휴대폰은 가짜다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { fake, boot, until } from './fake.mjs'; import * as peek from '../core/peek.js'; import * as aim from '../core/aim.js'; import { toolsFor, systemPrompt } from '../core/agent.js'; import { MAYBE } from '../core/names.js'; import { SAMPLE } from '../core/board.js'; import { BANNED, ODD } from '../core/words.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), file = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const B = (id, label, o = {}) => ({ id, role: '버튼', label, tap: true, ...o }), T = (id, label, o = {}) => ({ id, role: '글', label, ...o });
const MART = () => ({ title: '쿠팡', app: 'com.coupang.mobile', more: true, items: [{ id: 1, role: '입력칸', label: '검색어를 입력하세요', tap: true, x: 45, y: 9, wide: true }, B(2, '장바구니', { x: 93, y: 9 }), T(3, '무항생제 우유 1리터', { x: 50, y: 40 }), T(4, '3,480원', { x: 20, y: 46 }),
  { id: 5, role: '스위치', label: '로켓배송만 보기', checked: true, tap: true, x: 80, y: 52 }, B(6, '장바구니 담기', { x: 28, y: 95 }), B(7, '바로 구매', { disabled: true, x: 75, y: 95 }), B(8, '확인', { x: 80, y: 70 })] });
const SHOP = () => ({ title: '연습 가게', app: 'shop', more: false, items: [B(1, '', { hint: 'btn_cart', x: 10, y: 8 }), B(2, '', { hint: 'iv_0147', x: 50, y: 8 }), T(3, '두부 한 모', { x: 20, y: 20 }), B(4, '담기', { x: 80, y: 20 }), T(5, '우유 1리터', { x: 20, y: 28 }), B(6, '담기', { x: 80, y: 28 }), T(7, '총 결제 금액', { x: 20, y: 45 }), T(8, '13,900원', { x: 20, y: 48 }), B(9, '결제하기', { x: 50, y: 55 })] });
/** 이름표 없는 버튼에 짐작한 이름을 붙이는 일은 휴대폰 쪽(platform-android.js)이 한다. 그 뒤의 모습 */
const guessed = (s) => { s.items.find((e) => e.hint === 'btn_cart').label = `${MAYBE}장바구니`; return s; };
const ON = { on: true, role: true }, OVER = { ...ON, up: true, front: false };
/** st 어시스턴트가 켜졌는지와 떠 있는지, screen 쓰시던 앱의 화면, see 그림에서 읽은 것까지 넣은 화면, pick 설정에서 하신 일 */
const mk = async ({ st = {}, screen = MART(), see, focus = null, pick, reader = true, full = false, allow, ...over } = {}) => {
  const x = { log: [], heard: [], st: { can: true, on: false, role: false, up: false, front: true, read: 2, sdk: 35, maker: 'google', door: 0, ...st }, screen }, log = (n, f) => async (...a) => { x.log.push(n); return f?.(...a); };
  const pk = { up: () => x.st.up, ready: async () => ({ ...x.st }), openSettings: log('settings', () => { pick?.(x.st); return 0; }), allow: log('allow', () => (allow ? (x.st.read = allow) : x.st.read)), front: log('front', () => { x.st.front = true; }), hide: log('hide', () => { x.st.up = false; }), look: log('look', () => { if (x.screen instanceof Error) throw x.screen; return structuredClone(x.screen); }), see: log('see', () => structuredClone(see ?? x.screen)), focused: log('focused', () => focus), picture: async () => ({}), photo: log('photo', () => ({ image: 'x', whole: true, title: '쿠팡' })) };
  const p = fake({ kind: 'android', full, peek: pk, reader: { on: async () => reader, quiet: async () => {} }, ...(full ? { phone: { ready: async () => false, openSettings: async () => {}, aim: async () => ({ ok: true }), look: async () => ({ items: [] }), tap: async () => {} }, messages: { ready: async () => false, openSettings: async () => {}, list: async () => [] } } : {}), ...over });
  const m = await boot(p); Object.assign(m, { autoListen: false, tickMs: 5, pollMs: 5, earMs: 1 }); m.on((e) => { if (e.type === 'say') x.heard.push(e.text); if (e.type === 'answer') x.heard.push(...e.items.map((i) => i.full ?? i.text)); });
  x.heard.length = 0; x.log.length = 0; return Object.assign(x, { p, m, told: () => x.heard.join('\n') });
};
/** 한마디 하고, 말로가 다 하거나 새로 여쭐 때까지 */
const say = async (x, t) => { const { m } = x, was = m.pending; let end = false; x.heard.length = 0; m.hear(t).finally(() => { end = true; }).catch(() => {}); await until(() => m.pending && m.pending !== was || end && !m.busy); await wait(12); return x.told(); };

test('켜고 끄고 부르는 법을 묻는 말은 언제나 알아듣는다', () => {
  for (const [w, l] of [['on', ['어디서든 부르기 켜 줘', '측면 버튼으로 부르기 켜 줘', '말로를 디지털 어시스턴트로 바꿔 줘', '다른 앱에서도 말로 부를 수 있게 해 줘']], ['off', ['어디서든 부르기 꺼 줘', '디지털 어시스턴트를 구글로 돌려 줘', '헤이 구글이 안 돼', '제미나이가 안 나와']], ['way', ['말로 빨리 부르는 법', '말로 빨리 부르는 법 알려 줘', '측면 버튼으로 부르는 방법', '다른 앱에서도 말로 쓰는 법 알려 줘']], ['status', ['지금 켜진 것 알려 줘', '말로에 뭐가 켜져 있어', '권한 상태 알려 줘']]])
    for (const t of l) for (const [up, bare] of [[false, false], [false, true], [true, false], [true, true]]) assert.equal(peek.wants(t, up, bare)?.do, w, `${t} ${up} ${bare}`);
});
test('다른 뜻의 말은 가로채지 않는다', () => {
  for (const t of ['유튜브 켜 줘', '엄마한테 전화해 줘', '오늘 날씨 어때', '구글 지도 열어 줘', '제미나이가 뭐야', '어시스턴트가 뭐야', '비서 같은 앱 추천해 줘', '손전등 켜 줘', '알림 켜 줘', '카카오톡 켜 줘', '측면 버튼이 고장 났어', '전원 버튼 눌러서 끄는 법', '세탁기 표준 버튼 어디 있어', '말로가 뭐야', '여기 어디야', '커피 어디서든 마실 수 있어', '확인 버튼 누르지 마'])
    for (const bare of [false, true]) assert.equal(peek.wants(t, false, bare), null, `${t} ${bare}`);
  for (const t of ['유튜브 켜 줘', '엄마한테 전화해 줘', '오늘 날씨 어때', '확인 버튼 누르지 마', '두 번 누르는 법 알려 줘', '이거 얼마야', '이 앱 지우는 법', '화면 읽어 주고 확인 눌러 줘', '화면에 나온 인증번호 읽어 줘']) assert.equal(peek.wants(t, true, true), null, t);
  assert.equal(peek.wants('세탁기 표준 버튼 어디 있어', true, true).sure, false, '화면에 없으면 진짜 가전 이야기다'); assert.equal(peek.wants('이 앱은 뭐 하는 거야', false, true), null, '말로 화면에서는 말로 이야기다'); assert.equal(peek.wants('이 앱은 뭐 하는 거야', true, true).do, 'read');
});
test('다른 앱의 화면 이야기: 떠 있으면 받고, 기본판은 말로 화면에서도 받는다. 전체판의 버튼 찾기는 버튼에 대 놓기에 맡긴다', () => {
  const same = [['확인 버튼 어디 있어', { do: 'find', name: '확인', noun: '버튼', sure: true }], ['확인 버튼 알려 줘', { do: 'find', name: '확인', noun: '버튼', sure: true }], ['검색창 어디 있어', { do: 'find', name: '검색', noun: '칸', sure: true }], ['로그인 버튼으로 가 줘', { do: 'find', name: '로그인', noun: '버튼', sure: true, go: true }], ['누를 수 있는 것 알려 줘', { do: 'taps' }], ['이 버튼 뭐야', { do: 'this' }], ['버튼이라고만 읽어', { do: 'this' }], ['이름 없는 버튼 뭐 있어', { do: 'nameless' }], ['입력칸 뭐 있어', { do: 'boxes' }], ['빈칸 어디 있어', { do: 'boxes', empty: true }], ['팝업 닫아 줘', { do: 'press', name: '닫기', noun: '버튼', popup: true }]];
  for (const [t, w] of same) { assert.deepEqual(peek.wants(t, true, true), w, t); assert.deepEqual(peek.wants(t, false, true), w, t); assert.equal(peek.wants(t, false, false), null, t); }
  for (const [t, w] of [['화면 읽어 줘', { do: 'read' }], ['여기 뭐라고 써 있어', { do: 'read' }], ['이거 읽어 줘', { do: 'read' }], ['화면 다시 읽어 줘', { do: 'read' }], ['확인 눌러 줘', { do: 'press', name: '확인', noun: '' }], ['확인 버튼을 눌러 줘', { do: 'press', name: '확인', noun: '버튼' }], ['눌러 줘', { do: 'press', name: '', noun: '' }], ['첫 번째 버튼 눌러 줘', { do: 'press', name: '', noun: '' }], ['닫아 줘', { do: 'shut' }], ['말로 창 닫아 줘', { do: 'shut' }], ['이 창 닫아 줘', { do: 'press', name: '닫기', noun: '버튼', popup: true }], ['약관 동의 체크해 줘', { do: 'press', name: '약관 동의', noun: '' }]]) { assert.deepEqual(peek.wants(t, true, true), w, t); assert.notEqual(peek.wants(t, false, true)?.do, 'shut', t); }
  assert.equal(peek.wants('확인 어디 있어', true)?.sure, false, '버튼이라고 하지 않으셨다'); assert.equal(peek.wants('약국 어디 있어', false, true), null); assert.equal(peek.wants('아래로 내려 줘', true)?.do, 'move'); assert.equal(peek.wants('뒤로 가', true)?.back, true);
});
test('버튼 찾는 말의 빈틈: 빈칸은 이름이 아니고, 메뉴와 링크는 화면에 있을 때만, 검색창은 휴대폰에서도 칸이다', () => {
  for (const t of ['빈칸 어디 있어', '안 쓴 칸 어디 있어', '첫 번째 버튼 어디 있어', '누를 수 있는 버튼 알려 줘']) assert.equal(aim.wants(t), null, t);
  assert.deepEqual(aim.wants('점심 메뉴 찾아 줘'), { do: 'aim', name: '점심', noun: '메뉴', sure: false }); assert.deepEqual(aim.wants('검색창 찾아 줘'), { do: 'aim', name: '검색', noun: '칸' }); assert.equal(aim.wants('주소창으로 가 줘', true), null, '컴퓨터에서는 커서를 옮기는 말이다');
  assert.deepEqual(aim.called('확인 버튼'), { name: '확인', noun: '버튼' }); assert.deepEqual(aim.called('장바구니'), { name: '장바구니' }); for (const t of ['이', '여기', '두 번째 버튼', '빨간 버튼', '길게', '위']) assert.equal(aim.called(t), null, t);
  for (const t of ['다음 버튼 어디 있어', '다음 버튼 알려 줘', '다음 버튼이 없어']) assert.deepEqual(aim.wants(t), { do: 'aim', name: '다음', noun: '버튼' }, t); assert.equal(aim.called('다음').name, '다음'); assert.equal(aim.called('맨 아래 버튼').edge, 'bottom'); for (const t of ['다음 어디 있어', '입력칸 어디 있어', '입력칸 찾아 줘', '화면에 버튼이 없어', '누를 버튼이 없어', '빨간 버튼 어디 있어']) assert.equal(aim.wants(t), null, t);
});

test('기본판에서 켜기 전: 무엇이 되고 무엇이 안 될 수 있는지 먼저 말하고 여쭌다', async () => {
  const x = await mk({ pick: (st) => { Object.assign(st, { front: false }); setTimeout(() => Object.assign(st, ON), 20); } });
  assert.match(await say(x, '확인 버튼 어디 있어'), /그 버튼이 있는 앱에서 말로를 부르시면 어디 있는지 알려 드려요\. 그러려면 말로를 디지털 어시스턴트로 골라야 해요\. 그러면 헤이 구글과 제미나이가 안 될 수 있어요\. 되돌리시려면 같은 화면에서 구글을 고르시면 돼요\. 설정을 열어 드릴까요/);
  assert.match(await say(x, '아니요'), /네, 그대로 둘게요/); assert.ok(!x.log.includes('settings'));
  assert.match(await say(x, '화면 읽어 줘'), /쓰시던 앱에서 말로를 부르시면 그 화면을 읽어 드려요\. 그러려면/); x.m.hear('네'); await until(() => /잘 켜졌어요/.test(x.told()));
  assert.match(x.told(), /디지털 어시스턴트 앱 화면이 열려요\. 맨 위에 있는 기본 디지털 어시스턴트 앱을 누르고, 목록에서 말로를 고르세요/); assert.match(x.told(), /말로는 부르신 때의 화면만 이 휴대폰 안에서 읽어요/); assert.match(x.told(), /잘 켜졌어요\. 이제 다른 앱을 쓰시다가 전원 버튼을 길게 누르시면 제가 들어요/);
  assert.deepEqual(x.log.filter((n) => n !== 'look'), ['settings', 'front'], '다 고르시면 말로로 모셔 온다'); assert.equal(await x.p.store.get('on.peek'), true);
});
test('고르지 않고 돌아오시면 더 기다리지 않고, 골라져만 있으면 없음을 골랐다가 다시 고르시라고 한다', async () => {
  { const x = await mk({ pick: (st) => { st.front = false; setTimeout(() => { st.front = true; }, 15); } }); await say(x, '어디서든 부르기 켜 줘'); assert.match(await say(x, '네'), /아직 켜지지 않았어요\. 디지털 어시스턴트 앱에서 말로를 고르셔야 해요/); assert.equal(await x.p.store.get('on.peek'), undefined); }
  { const x = await mk({ st: { role: true } }); assert.match(await say(x, '어디서든 부르기 켜 줘'), /말로가 골라져 있는데, 부르는 기능은 꺼져 있어요\. 디지털 어시스턴트 앱에서 없음을 골랐다가 말로를 다시 고르시면 켜져요/); }
});
test('안드로이드 17: 화면 읽기 허용을 따로 받는다', async () => {
  const pick = (st) => Object.assign(st, ON, { read: 0 });
  { const x = await mk({ st: { sdk: 37 }, pick, allow: 1 }); await say(x, '어디서든 부르기 켜 줘'); assert.match(await say(x, '네'), /하나가 더 있어요\. 말로가 화면을 읽어도 되는지 휴대폰이 물어봐요\. 허용을 눌러 주세요[\s\S]*잘 켜졌어요/); assert.ok(x.log.includes('allow')); }
  { const x = await mk({ st: { sdk: 37 }, pick }); await say(x, '어디서든 부르기 켜 줘'); const t = await say(x, '네'); assert.match(t, /말로를 부르실 수는 있는데, 화면 읽기는 아직 꺼져 있어요/); assert.doesNotMatch(t, /잘 켜졌어요/); }
});
test('부르는 법은 휴대폰마다 다르게, 짧게', async () => {
  for (const [st, re] of [[{ maker: 'samsung', sdk: 35 }, /측면 버튼을 길게 누르시면 제가 들어요/], [{ maker: 'samsung', sdk: 34 }, /화면 아래 모서리에서 가운데로 쓸어 올리시면 제가 들어요/], [{ maker: 'google', sdk: 35 }, /전원 버튼을 길게 누르시면 제가 들어요/], [{ maker: 'google', sdk: 30, can: false, on: false, role: true }, /홈 버튼을 길게 누르시면 말로가 열려요\. 쓰시던 앱의 화면을 읽는 것은 안드로이드 12부터 돼요/]])
    assert.match(await say(await mk({ st: { ...ON, ...st } }), '말로 빨리 부르는 법 알려 줘'), re, JSON.stringify(st));
  assert.match(await say(await mk({ st: { maker: 'samsung' } }), '말로 빨리 부르는 법'), /어디서든 부르기 켜 줘라고 하세요[\s\S]*헤이 구글을 그대로 두고 말로를 빨리 여실 수도 있어요[\s\S]*두 번 누르기[\s\S]*다섯 번 누르면 긴급 전화/, '구글을 잃지 않는 길도 말한다');
});
test('되돌리기와 켜진 것', async () => {
  { const x = await mk({ st: ON, pick: (st) => Object.assign(st, { on: false, role: false, front: false }) }); assert.match(await say(x, '어디서든 부르기 꺼 줘'), /디지털 어시스턴트 앱에서 구글을 고르시면 되돌아가요/); assert.match(await say(x, '네'), /목록에서 구글을 고르세요[\s\S]*바꾸셨어요\. 말로는 이제 홈 화면에서 열어 주세요/); }
  { const x = await mk({ st: ON }); assert.match(await say(x, '헤이 구글이 안 돼'), /말로를 디지털 어시스턴트로 골라 두셔서 그럴 수 있어요/); }
  { const x = await mk({ st: ON }); const t = await say(x, '지금 켜진 것 알려 줘'); assert.match(t, /지금 켜진 것은 어디서든 부르기예요/); assert.match(t, /꺼져 있는 것은 AI 연결이에요/); }
  { const x = await mk({ full: true }); const t = await say(x, '지금 켜진 것 알려 줘'); assert.match(t, /지금 켜진 것이 없어요/); assert.match(t, /다른 앱 대신 쓰기, 카카오톡과 문자 읽기, 어디서든 부르기, AI 연결/); }
});
test('켜 두셨는데 휴대폰이 껐거나, 예전 버전에서 골라만 두셨으면 열 때 알려 드린다', async () => {
  const open = async (st, was) => { const x = await mk({ st }); await x.p.store.set('peek.told', null); await x.p.store.set('on.peek', was || null); const said = []; const { Mallo } = await import('../core/app.js'); const m = new Mallo(x.p); m.on((e) => { if (e.type === 'say') said.push(e.text); }); await m.start(); await wait(30); return said.join('\n'); };
  assert.match(await open({}, true), /켜 두셨던 어디서든 부르기 권한이 꺼져 있어요\. .*어디서든 부르기 켜 줘라고 하시면/); assert.doesNotMatch(await open(ON, true), /꺼져 있어요/); assert.doesNotMatch(await open({}, false), /꺼져 있어요/);
  assert.match(await open({ role: true }, false), /이제 말로를 부르시면 쓰시던 앱의 화면도 읽어 드려요\. 어디서든 부르기 켜 줘라고 하시면/);
});
test('켜 두셨으면 말로 화면에서는 그 앱에서 부르시는 법을 말한다. 휴대폰 몸통의 버튼은 가로채지 않는다', async () => {
  const x = await mk({ st: ON }); assert.match(await say(x, '확인 버튼 어디 있어'), /그 버튼이 있는 앱을 여신 뒤 전원 버튼을 길게 누르시면 제가 들어요\. 그때 확인 버튼 어디 있어라고 하시면 어디 있는지 알려 드려요/);
  assert.match(await say(x, '확인 눌러 줘'), /제가 대신 누르지는 못해요\. 그 버튼이 있는 앱을 여신 뒤/); assert.match(await say(x, '이 버튼 뭐야'), /톡백으로 그 버튼에 가신 뒤 전원 버튼을 길게 누르시면/); assert.match(await say(x, '화면에 뭐 있어'), /쓰시던 앱을 여신 뒤/); assert.ok(!x.log.includes('look'), '말로 화면을 읽지 않는다');
  for (const t of ['전원 버튼 어디 있어', '엘리베이터 버튼 어디 있어', '점심 메뉴 찾아 줘']) assert.doesNotMatch(await say(await mk({ st: ON }), t), /그 버튼이 있는 앱|찾지 못했어요/, t);
});

test('쓰시던 앱 위에서: 화면을 읽고, 누를 수 있는 것을 말한다', async () => {
  const x = await mk({ st: OVER }); const t = await say(x, '화면 읽어 줘'); assert.match(t, /쿠팡이에요\./); assert.match(t, /검색어를 입력하세요 입력칸/); assert.match(t, /3,480원/); assert.match(t, /로켓배송만 보기 스위치, 켜짐/); assert.match(t, /바로 구매 버튼, 지금은 못 눌러요/); assert.match(t, /화면을 아래로 넘기신 뒤 화면 읽기 버튼을 누르시면 새로 나온 글을/);
  assert.match(await say(x, '누를 수 있는 것 알려 줘'), /누를 수 있는 것은 6개예요\./); assert.deepEqual(x.log.filter((n) => n !== 'look'), [], '누르거나 옮기지 않는다');
});
test('화면을 넘기신 뒤 다시 읽으면 새로 나온 글만 읽는다', async () => {
  const x = await mk({ st: OVER, screen: { title: '공지', app: 'news', more: true, items: [T(1, '첫째 줄', { x: 50, y: 20 }), T(2, '둘째 줄', { x: 50, y: 50 }), T(3, '셋째 줄', { x: 50, y: 80 })] } }); await say(x, '화면 읽어 줘');
  x.screen = { ...x.screen, items: [T(1, '둘째 줄', { x: 50, y: 20 }), T(2, '셋째 줄', { x: 50, y: 50 }), T(3, '넷째 줄', { x: 50, y: 80 })] }; const t = await say(x, '화면 읽어 줘'); assert.match(t, /넘기신 뒤 새로 나온 글이에요\. .*넷째 줄/); assert.doesNotMatch(t, /둘째|셋째/);
});
test('버튼이 어디 있는지: 자리와 가는 법을 말한다. 켜졌는지, 누를 수 없는지, 금액도', async () => {
  const x = await mk({ st: OVER }); const at = (t) => say(x, t);
  assert.equal(await at('확인 버튼 어디 있어'), '확인 버튼은 화면 아래쪽 오른쪽에 있어요. 닫기를 누르신 뒤 그 자리를 손가락으로 짚으면 톡백이 읽고, 두 번 탭하면 눌러져요.');
  assert.match(await at('검색창 어디 있어'), /검색어를 입력하세요 입력칸은 화면 맨 위에 있어요/); assert.match(await at('로켓배송만 보기 어디 있어'), /지금은 켜져 있어요/); assert.match(await at('바로 구매 버튼 어디 있어'), /바로 구매 버튼은 화면 맨 아래 오른쪽에 있어요\..*지금은 누를 수 없게 되어 있어요/); assert.match(await at('3,480원 어디 있어'), /3,480원이라는 글자는 화면 가운데 왼쪽에|3,480원이라는 글자는 화면 왼쪽 가운데에/);
  assert.match(await at('환불 버튼 어디 있어'), /이 화면에서 환불 버튼을 찾지 못했어요\. 화면을 아래로 넘기시면 나올 수도 있어요\. 누를 수 있는 것 알려 줘라고 하시면/); assert.match(await at('로그인 버튼으로 가 줘'), /톡백을 제가 옮겨 드리지는 못해요|찾지 못했어요/); assert.match(await at('확인 버튼으로 가 줘'), /톡백을 제가 옮겨 드리지는 못해요\. 확인 버튼은 화면 아래쪽 오른쪽에/);
  { const y = await mk({ st: OVER, reader: false }); assert.match(await say(y, '확인 버튼 어디 있어'), /확인 버튼은 화면 아래쪽 오른쪽에 있어요\. 닫기를 누르신 뒤 그 자리를 누르시면 돼요/); }
});
test('이름이 같은 버튼은 옆에 적힌 글로 가리고, 이름표 없는 버튼은 짐작이라고 하거나 그림의 글로 찾는다', async () => {
  const drawn = guessed(SHOP()); Object.assign(drawn.items[1], { label: '쿠폰 받기', drawn: true }); drawn.seen = true; const x = await mk({ st: OVER, screen: guessed(SHOP()), see: drawn });
  assert.match(await say(x, '담기 버튼 어디 있어'), /담기 버튼이 2개예요\. 차례로 두부 한 모 옆, 우유 1리터 옆이고, 화면 위쪽 오른쪽에 있어요/); assert.match(await say(x, '장바구니 버튼 어디 있어'), /이름표가 없는 버튼인데, 아마 장바구니예요\. 화면 맨 위 왼쪽에 있어요\. .*톡백이 버튼이라고만 읽을 수 있어요/); assert.match(await say(x, '결제 버튼 어디 있어'), /결제하기 버튼|결제 버튼/); assert.match(x.told(), /총 결제 금액 13,900원이라고 적혀 있어요\. 닫기를/); assert.ok(!x.log.includes('see'), '이름으로 찾았으면 그림까지 보지 않는다');
  assert.match(await say(x, '쿠폰 받기 버튼 어디 있어'), /이름표가 없는 버튼인데, 그림에 쿠폰 받기라고 적혀 있어요\. 화면 맨 위 가운데에 있어요/); assert.ok(x.log.includes('see'));
  assert.match(await say(x, '이름 없는 버튼 뭐 있어'), /이름표 없는 버튼이 2개 있어요\. 화면 맨 위 왼쪽, 아마 장바구니\. 화면 맨 위 가운데, 그림에 적힌 글은 쿠폰 받기\.[\s\S]*가서 누르시는 법을 알려 드려요/);
});
test('눌러 달라고 하시면 누르지 못한다고 하고 자리를 알려 드린다. 전체판은 켜는 길도 말한다', async () => {
  const x = await mk({ st: OVER }); assert.match(await say(x, '확인 눌러 줘'), /^제가 대신 누르지는 못해요\. 확인 버튼은 화면 아래쪽 오른쪽에 있어요/); assert.doesNotMatch(x.told(), /다른 앱 대신 쓰기/); assert.match(await say(x, '눌러 줘'), /버튼 이름을 말씀하시면 어디 있는지 알려 드려요/); assert.match(await say(x, '아래로 내려 줘'), /제가 대신 화면을 넘기지는 못해요\. 이 판 아래쪽을 두 손가락으로 위로 쓸면/);
  assert.match(await say(x, '팝업 닫아 줘'), /닫기 버튼을 찾지 못했어요\..*휴대폰의 뒤로 가기를 쓰시면 닫힐 수 있어요/);
  const y = await mk({ st: OVER, full: true }); assert.match(await say(y, '확인 눌러 줘'), /제가 대신 누르지는 못해요[\s\S]*다른 앱 대신 쓰기 켜 줘라고 하시면, 다음부터는 제가 대신 눌러 드릴 수 있어요/);
});
test('이름표도 단서도 없는 구석의 닫기, 맨 아래 버튼, 자리를 알려 주지 않는 앱', async () => {
  const x = await mk({ st: OVER, screen: { title: '광고', app: 'ad', items: [T(1, '겨울 특가', { x: 50, y: 40 }), B(2, '자세히 보기', { x: 50, y: 70, wide: true }), B(3, '', { small: true, x: 94, y: 20 })] } });
  assert.match(await say(x, '광고 닫는 버튼 어디 있어'), /이름표가 없는 작은 버튼이 화면 위쪽 오른쪽에 있어요\. 자리로 보아 닫기일 수 있어요\. .*톡백이 버튼이라고만 읽을 수 있어요/); assert.match(await say(x, '맨 아래 버튼 눌러 줘'), /제가 대신 누르지는 못해요\. 지금 화면 맨 아래에는 자세히 보기 버튼이 있어요\. 닫기를/);
  const y = await mk({ st: OVER, screen: { title: '가게', app: 'shop', items: [T(1, '두부'), B(2, '담기'), T(3, '우유'), B(4, '담기'), B(5, '카드로 결제'), B(6, '계좌로 결제')] } }); assert.match(await say(y, '담기 버튼 어디 있어'), /담기 버튼이 2개예요\. 닫기를 누르신 뒤 화면 맨 위에서 오른쪽으로 쓸어 넘기시면 2번째쯤에 나와요/);
  const z = await mk({ st: OVER, screen: { title: '가게', app: 'shop', items: [B(5, '카드로 결제', { x: 50, y: 40 }), B(6, '계좌로 결제', { x: 50, y: 70 })] } }); assert.match(await say(z, '결제 버튼 어디 있어'), /이름에 결제가 들어간 것이 2개예요\. 카드로 결제 버튼은 화면 한가운데, 계좌로 결제 버튼은 화면 아래쪽 가운데에 있어요/);
});
test('대화 앱에서는 말씀하신 이름만 되돌려 말하고, 모르고 물으신 이름은 먼저 여쭙는다', async () => {
  const scr = { title: '카카오톡', app: 'com.kakao.talk', items: [B(1, '박현주, 내일 병원 같이 가자', { x: 50, y: 30, wide: true }), B(2, '더보기, 새 알림', { x: 90, y: 95, wide: true })] }; { const x = await mk({ st: OVER, screen: scr }), t = await say(x, '박현주 어디 있어'); assert.match(t, /박현주 버튼은 화면 위쪽에 있어요/); assert.doesNotMatch(t, /병원/); }
  { const x = await mk({ st: OVER, screen: scr }), t = await say(x, '맨 아래 버튼 어디 있어'); assert.match(t, /지금 혼자/); assert.doesNotMatch(t, /더보기/); assert.match(await say(x, '혼자 있어'), /지금 화면 맨 아래에는 더보기 버튼이 있어요/); }
});
test('화면의 한쪽만, 끝까지, 메일 앱에서만: 말씀하신 만큼 읽는다', async () => {
  { const x = await mk({ st: OVER }); const t = await say(x, '화면 아래쪽 읽어 줘'); assert.match(t, /화면 아래쪽에 있는 글이에요\. 장바구니 담기 버튼\. 바로 구매 버튼, 지금은 못 눌러요\. 확인 버튼/); assert.doesNotMatch(t, /우유|검색어/); assert.match(t, /아래에 더 있어요/); assert.match(await say(x, '맨 위에 뭐가 있어'), /화면 맨 위에 있는 글이에요\. 검색어를 입력하세요 입력칸\. 장바구니 버튼/); }
  { const x = await mk({ st: OVER, screen: SHOP() }); assert.match(await say(x, '화면 맨 아래에 뭐라고 써 있어'), /화면 맨 아래에는 읽을 글이 없어요\. 화면 읽어 줘라고 하시면 전부 읽어 드려요/); }
  const long = { title: '공지', app: 'news', items: Array.from({ length: 6 }, (_, i) => T(i + 1, `${i + 1}번 글이에요. ${'가나다라마바사 '.repeat(9)}`, { x: 50, y: i * 15 })) };
  { const x = await mk({ st: OVER, reader: false, screen: long }); assert.match(await say(x, '화면 읽어 줘'), /자세한 내용이 \d개 있어요/); x.p.spoken.length = 0; await say(x, '다 읽어 줘'); const t = x.p.spoken.join(' '); assert.match(t, /6번 글/); assert.doesNotMatch(t, /1번 글/, '읽던 것을 마저 읽는다'); }
  { const x = await mk({ st: OVER, reader: false, screen: long }); await say(x, '다 읽어 줘'); assert.match(x.p.spoken.join(' '), /1번 글[\s\S]*6번 글/, '읽던 것이 없으면 화면을 끝까지 읽는다'); assert.equal(x.m.speaker.length, 'normal', '이번만이다'); }
  { const x = await mk({ st: OVER }); assert.doesNotMatch(await say(x, '메일 읽어 줘'), /쿠팡이에요/, '메일 앱이 아니면 받은 메일 이야기다'); const y = await mk({ st: OVER, screen: { title: 'Gmail', app: 'com.google.android.gm', items: [T(1, '회의 안내', { x: 50, y: 20 })] } }); await say(y, '메일 읽어 줘'); assert.match(await say(y, '혼자 있어'), /회의 안내/); }
});
test('대신 못 하는 것과 화면 이야기가 아닌 것을 가린다', async () => {
  const x = await mk({ st: OVER }); assert.match(await say(x, '홈으로 가 줘'), /제가 대신 홈 화면으로 가지는 못해요/); assert.match(await say(x, '전원 버튼 눌러 줘'), /그건 휴대폰에 있는 버튼이라 제가 대신 누르지는 못해요/); assert.match(await say(x, '뒤로 가기 눌러 줘'), /제가 대신 뒤로 가지는 못해요/); assert.match(await say(x, '화면에 나온 인증번호 읽어 줘'), /쿠팡이에요/);
  assert.match(await say(await mk({ st: ON }), '전원 버튼 눌러 줘'), /그건 휴대폰에 있는 버튼이라/); for (const t of ['초인종 눌러 줘', '엘리베이터 버튼 어떻게 눌러']) assert.doesNotMatch(await say(await mk({ st: OVER }), t), /찾지 못했어요|대신 누르지는/, t);
});
test('이 버튼 뭐야: 부르시기 직전에 톡백이 있던 것을 말한다', async () => {
  const what = async (focus) => say(await mk({ st: OVER, screen: SHOP(), focus }), '이 버튼 뭐야');
  assert.match(await what({ role: '버튼', label: '', hint: 'btn_cart', x: 10, y: 8, near: [], inside: [] }), /이름표가 없는 버튼이에요\. 아마 장바구니예요\. 만든 곳이 적어 둔 이름에서 짐작한 거예요/); assert.match(await what({ role: '버튼', label: '', hint: 'iv_0147', x: 50, y: 8, near: [], inside: ['쿠폰 받기'] }), /그림에 쿠폰 받기라고 적혀 있어요/); assert.match(await what({ role: '버튼', label: '담기', x: 80, y: 20 }), /담기 버튼이에요/);
  assert.match(await what(null), /톡백이 어느 버튼에 있었는지 알 수 없어요\. 그 버튼에 가신 다음 전원 버튼을 길게 눌러 저를 부르고 다시 물어봐 주세요/);
});
test('막아 둔 앱과, 휴대폰에서 꺼 둔 허용과, 비밀번호 칸을 나눠 말한다', async () => {
  for (const s of [{ title: '은행', app: 'bank', blocked: true, items: [] }, { title: '은행', app: 'bank', items: [], noshot: true }]) { const t = await say(await mk({ st: OVER, screen: s }), '화면 읽어 줘'); assert.match(t, /이 앱은 화면 읽기를 막아 두었어요\. 닫기를 누르신 뒤 톡백으로 들어 주세요/); assert.doesNotMatch(t, /아무것도|없어요/); }
  { const x = await mk({ st: { ...OVER, maker: 'samsung' }, screen: { title: '쿠팡', app: 'x', off: true, items: [] } }); assert.match(await say(x, '화면 읽어 줘'), /화면 읽기 허용이 꺼져 있어서 이 화면을 읽을 수 없어요\. 켜는 설정을 열어 드릴까요/); assert.match(await say(x, '네'), /화면 텍스트 분석과 화면 이미지 분석을 켜 주세요/); assert.ok(x.log.includes('settings')); }
  { const x = await mk({ st: OVER, screen: new Error('화면을 받지 못했습니다.') }); assert.match(await say(x, '화면 읽어 줘'), /화면을 받지 못했어요\. 화면 읽기 버튼을 한 번 더 눌러 주세요/); }
  { const x = await mk({ st: OVER, screen: { title: '로그인', app: 'x', items: [T(1, '로그인', { x: 50, y: 10 }), { id: 2, role: '입력칸', label: '비밀번호', password: true, value: 'secret12', tap: true, x: 50, y: 30 }, B(3, '들어가기', { x: 50, y: 50 })] } }); const t = await say(x, '화면 읽어 줘'); assert.match(t, /비밀번호/); assert.doesNotMatch(t, /secret12/); }
});
test('대화 앱의 화면은 소리 내기 전에 여쭙고, 컴퓨터가 아니라 휴대폰의 말로 답한다', async () => {
  const x = await mk({ st: OVER, screen: { title: '카카오톡', app: 'com.kakao.talk', items: [T(1, '박현주', { x: 20, y: 10 }), T(2, '내일 병원 같이 가자', { x: 20, y: 30 })] } }); assert.match(await say(x, '화면 읽어 줘'), /지금 혼자/); assert.doesNotMatch(x.told(), /병원/); assert.match(await say(x, '혼자 있어'), /내일 병원 같이 가자/);
  const y = await mk({ st: OVER }); assert.doesNotMatch(await say(y, '카톡 읽어 줘'), /병원/); assert.match(y.told(), /지금 화면은 쿠팡이에요\. 카카오톡이나 문자에서 읽고 싶은 대화방을 여신 뒤, 말로를 다시 불러 주세요/);
});
test('가전 버튼판은 말로 화면이 앞에 나온 뒤에 바꾼다. 그대로 두면 쓰시던 앱의 버튼을 누르시게 된다', async () => {
  const wash = { ...SAMPLE, name: '세탁기', sample: false }, go = async (st, full = false) => { const x = await mk({ st, full, eyes: {} }), at = []; await x.p.store.set('boards', [wash]); x.m.on((e) => { if (e.type === 'pad') at.push(x.st.front); }); return Object.assign(x, { at }); };
  { const x = await go(OVER); assert.match(await say(x, '세탁기 버튼판 열어 줘'), /세탁기 버튼판을 열게요/); await until(() => x.at.length); assert.deepEqual(x.at, [true]); assert.deepEqual(x.log, ['front']); }
  { const x = await go({ front: false }, true); await say(x, '세탁기 탈수 버튼 어디 있어'); await until(() => x.at.length); assert.deepEqual([x.at, x.log], [[true], ['front']], '전체판에서 접근성 버튼으로 부르셨을 때도 같다'); }
  { const x = await go({}); await say(x, '세탁기 버튼판 열어 줘'); await until(() => x.at.length); assert.deepEqual(x.log, [], '말로 화면에 계시면 그대로'); }
});
test('다른 앱 위에서 물으신 버튼은 그 앱의 화면부터 보고, 없으면 방금 보신 버튼판에서 찾는다', async () => {
  const x = await mk({ st: OVER, eyes: {}, screen: { title: '헬스장', app: 'gym', items: [B(1, '예약', { x: 50, y: 50 }), T(2, '오늘 비었어요', { x: 50, y: 30 })] } }); x.m.pad = { b: { ...SAMPLE, name: '세탁기', sample: false }, at: Date.now() };
  assert.match(await say(x, '예약 버튼 어디 있어'), /예약 버튼은 화면 한가운데에 있어요/); assert.ok(!x.log.includes('front')); assert.match(await say(x, '탈수 버튼 어디 있어'), /탈수는 헹굼과 예약 사이에 있어요/); await until(() => x.log.includes('front'));
  const y = await mk({ st: OVER, eyes: {}, screen: { title: 'ThinQ', app: 'com.lgeha.nuts', items: [T(1, '세탁기', { x: 50, y: 10 }), B(2, '탈수', { x: 50, y: 50 })] } }); assert.match(await say(y, '세탁기 탈수 버튼 어디 있어'), /탈수 버튼은 화면 한가운데에 있어요/); assert.match(await say(y, '세탁기 헹굼 버튼 어디 있어'), /세탁기 버튼은 아직 본 적이 없어요\. 지금 카메라로 볼까요/);
});
test('결제 버튼을 찾으시는데 고르는 항목이나 이름의 일부만 보이면, 그 버튼은 안 보인다고 말한다. 금액도 붙이지 않는다', async () => {
  const part = { title: '가게', app: 'shop', more: true, items: [T(1, '총 결제금액', { x: 20, y: 40 }), T(2, '13,900원', { x: 20, y: 44 }), B(3, '결제수단 변경', { x: 50, y: 80 })] }, x = await mk({ st: OVER, screen: part }), t = await say(x, '결제 버튼 어디 있어');
  assert.match(t, /^이 화면에서 결제 버튼을 찾지 못했어요\./); assert.match(t, /화면을 아래로 넘기시면 나올 수도 있어요/); assert.doesNotMatch(t, /13,900|총 결제금액/);
  const v = await say(await mk({ st: OVER, screen: { ...part, items: [...part.items.slice(0, 2), B(3, '결제 전 확인해 주세요', { x: 50, y: 80 })] } }), '결제 버튼 어디 있어'); assert.match(v, /^결제라는 버튼은 보이지 않고, 결제 전 확인해 주세요 버튼이 화면 아래쪽 가운데에 있어요\./); assert.match(v, /결제 버튼은 화면을 아래로 넘기시면 나올 수도 있어요/); assert.doesNotMatch(v, /13,900/);
  const y = await mk({ st: OVER, screen: { ...part, more: false, items: [{ id: 1, role: '라디오', label: '간편결제', tap: true, checked: false, x: 50, y: 50 }] } }), u = await say(y, '결제 버튼 눌러 줘'); assert.match(await say(y, '결제하기 눌러 줘'), /이 화면에서 결제하기를 찾지 못했어요/); assert.match(u, /대신 누르지는 못해요\. 결제라는 버튼은 보이지 않고, 간편결제 라디오 버튼이 화면 한가운데에 있어요/); assert.doesNotMatch(u, /나올 수도/);
  const z = await mk({ st: OVER, screen: { ...part, items: [...part.items, B(4, '결제하기', { x: 50, y: 95 })] } }); assert.match(await say(z, '결제 버튼 어디 있어'), /^결제하기 버튼은 화면 맨 아래.*에 있어요\. 총 결제금액 13,900원이라고 적혀 있어요/);
});
test('기본판의 사진 설명: 어시스턴트를 안 켜셨으면 설정을 바꾸게 하지 않고 공유 버튼으로 보내시는 법을, 켜셨으면 부르시는 법을 말한다', async () => {
  { const x = await mk(); assert.match(await say(x, '사진 설명해 줘'), /그 사진을 크게 연 뒤 공유 버튼을 누르고, 목록에서 말로를 고르세요/); assert.doesNotMatch(x.told(), /헤이 구글|어시스턴트/); }
  assert.match(await say(await mk({ st: ON }), '맨 아래 버튼 뭐야'), /그 버튼이 있는 앱을 여신 뒤 전원 버튼을 길게 누르시면 제가 들어요\. 그때 맨 아래 버튼 뭐야라고 하시면 무슨 버튼인지 알려 드려요/);
  { const x = await mk({ st: ON }); assert.match(await say(x, '사진 설명해 줘'), /그 사진이 있는 앱을 여신 뒤 전원 버튼을 길게 누르시면 제가 들어요\. 그때 사진 설명해 줘라고 하시면 설명해 드려요/); }
});
test('이 문자 사기야: 다른 앱 위에서는 보고 계신 글에서 의심되는 점을 말한다. 내용은 소리 내지 않고, 안전하다고도 하지 않는다', async () => {
  const sms = (...l) => ({ title: '메시지', app: 'com.google.android.apps.messaging', items: l.map((t, i) => T(i + 1, t, { x: 50, y: 20 + i * 10 })) }), PARCEL = '[Web발신] 고객님 택배 주소 불일치로 배송이 멈췄습니다. 확인 http://han.jin-kr.xyz/a';
  { const x = await mk({ st: OVER, screen: sms('1588-0000', PARCEL) }), t = await say(x, '이 문자 사기야?'); assert.match(t, /^메시지 화면의 글을 봤어요\. 의심되는 점이 있어요\. 택배나 벌금, 부고 같은 일로 인터넷 주소를 누르라고 해요\. 주소는 누르지 마시고/); assert.doesNotMatch(t, /han\.jin|불일치|1588|혼자/); assert.deepEqual(x.log, ['look']); }
  { const x = await mk({ st: OVER, screen: sms('택배가 문 앞에 도착했습니다', '네이버 지도 https://naver.me/abc') }), t = await say(x, '이거 사기 아니야?'); assert.match(t, /봤어요\. 인터넷 주소가 들어 있어요/); assert.doesNotMatch(t, /택배나 벌금/, '따로 온 두 글을 한 글로 섞지 않는다'); }
  { const x = await mk({ st: OVER, screen: sms('저녁 먹고 오니') }), t = await say(x, '이 문자 사기야?'); assert.match(t, /의심되는 점은 찾지 못했어요\. 그래도 안전하다는 뜻은 아니에요/); assert.doesNotMatch(t, /저녁/); }
  { const x = await mk({ st: OVER, screen: { title: '은행', app: 'bank', blocked: true, items: [] } }), t = await say(x, '이 문자 사기야?'); assert.match(t, /이 앱은 화면 읽기를 막아 두었어요/); assert.match(t, /1 3 9 4번이에요/); assert.doesNotMatch(t, /찾지 못했어요/, '보지 못한 글을 보았다고 하지 않는다'); }
  { const x = await mk({ st: OVER, screen: { title: '홈 화면', app: 'launcher', home: true, items: [B(1, '메시지')] } }), t = await say(x, '이 문자 사기야?'); assert.match(t, /지금은 홈 화면이에요\. 그 문자를 여신 뒤 말로를 다시 부르시고/); assert.doesNotMatch(t, /찾지 못했어요/); }
  assert.match(await say(await mk({ st: ON }), '이 문자 사기야?'), /그 문자를 여신 뒤 전원 버튼을 길게 누르시면 제가 들어요\. 그때 이 문자 사기야라고 하시면 의심되는 점을 말씀드려요\. 잘 모르는 번호로/);
  { const t = await say(await mk(), '이 문자 사기야?'); assert.match(t, /그 글을 길게 눌러 공유하고 말로를 고르시면/); assert.doesNotMatch(t, /어시스턴트/, '안 켜셨으면 설정을 바꾸게 하지 않는다'); }
  assert.match(await say(await mk({ st: OVER, screen: sms(PARCEL) }), '이 전화 사기야?'), /전화로 돈을 옮기라거나/);
});
test('버튼을 어떻게 누르냐고 물으시면 어디 있는지와 누르는 법을 말한다. 화면에 없는 기계나 건물의 버튼은 가로채지 않는다', async () => {
  const x = await mk({ st: OVER }); for (const t of ['확인 버튼 어떻게 눌러', '확인 버튼은 어떻게 눌러야 돼?', '확인 버튼 누르는 법 알려 줘', '확인 어떻게 눌러']) assert.match(await say(x, t), /^확인 버튼은 화면 아래쪽 오른쪽에 있어요\. 닫기를 누르신 뒤 그 자리를 손가락으로 짚으면 톡백이 읽고, 두 번 탭하면 눌러져요/, t);
  assert.match(await say(x, '환불 버튼 어떻게 눌러'), /이 화면에서 환불 버튼을 찾지 못했어요/); for (const t of ['엘리베이터 버튼 어떻게 눌러', '세탁기 버튼 어떻게 눌러', '버튼 누르는 법 알려 줘', '톡백에서 버튼 어떻게 눌러', '이 버튼 어떻게 눌러', '전화 어떻게 걸어']) assert.doesNotMatch(await say(await mk({ st: OVER }), t), /이 화면에서|화면 .*에 있어요/, t);
  for (const t of ['확인 버튼 어떻게 눌러', '확인 버튼 누르는 방법']) assert.deepEqual(aim.wants(t), { do: 'aim', name: '확인', noun: '버튼', sure: false, how: true }, t); assert.equal(aim.wants('확인 버튼 누르지 마'), null); assert.equal(aim.wants('사진 보내는 법 알려 줘'), null);
  { const y = await mk(); assert.doesNotMatch(await say(y, '결제 버튼 어떻게 눌러'), /어떻게(라는)? 버튼|어떻게라는/); }
});
test('어시스턴트를 말로로 바꾸신 분께는 구글 어시스턴트에게 물어보시라고 하지 않는다', async () => {
  for (const t of ['손전등 켜 줘', '여기가 어디야']) for (const st of [ON, OVER]) { assert.doesNotMatch(await say(await mk({ st }), t), /구글 어시스턴트|빅스비/, t); const g = await say(await mk({ st: { ...st, maker: 'samsung' } }), t); assert.match(g, /빅스비에게/); assert.doesNotMatch(g, /구글/); }
  assert.match(await say(await mk({ st: ON }), '손전등 켜 줘'), /알림창을 여시면 맨 위쪽 버튼 가운데 손전등이 있어요\. 알림창은 한 손가락을 오른쪽으로 쓸고, 떼지 않은 채 아래로 쓸면 열려요/); assert.match(await say(await mk({ st: ON }), '여기가 어디야'), /가까운 정류장 어디야라고 하시면[\s\S]*1 1 9 불러 줘/); assert.match(await say(await mk(), '손전등 켜 줘'), /빅스비나 구글 어시스턴트에게/, '바꾸지 않으셨으면 되는 길이다');
});
test('판을 닫는 말과, 다른 앱에서 AI 없이 물으신 것', async () => {
  { const x = await mk({ st: OVER }); await say(x, '닫아 줘'); assert.deepEqual(x.log, ['hide']); }
  for (const t of ['말로 꺼 줘', '말로 좀 닫아 줘', '됐어', '이제 됐어', '그만할래', '끝내 줘']) { const x = await mk({ st: OVER }); await say(x, t); assert.deepEqual(x.log, ['hide'], t); }
  for (const t of ['잠깐만', '기다려 봐', '하지 마', '아니 그거 보내지 말고', '방금 거 취소해 줘']) { const x = await mk({ st: OVER }); await say(x, t); assert.ok(!x.log.includes('hide'), t); } assert.match(await say(await mk({ st: ON }), '말로 꺼 줘'), /홈 화면으로 나가시면 말로는 쉬어요/);
  { const x = await mk({ st: OVER, reader: false }); let end; x.p.tts.speak = () => new Promise((r) => { end = r; }); x.p.tts.stop = async () => end?.(); x.m.hear('화면 읽어 줘').catch(() => {}); await until(() => end && x.m.busy); x.m.hear('그만').catch(() => {}); await wait(60); assert.ok(!x.log.includes('hide'), '읽던 것을 멈추라는 말씀이다'); end(); await until(() => !x.m.busy); x.m.hear('그만').catch(() => {}); await until(() => x.log.includes('hide')); }
  { const t = await say(await mk({ st: OVER }), '알림창 읽어 줘'); assert.doesNotMatch(t, /쿠팡/, '알림창은 부르신 때의 화면에 없다'); assert.match(t, /알림은 읽지 못해요/); }
  { const x = await mk({ st: OVER }); const t = await say(x, '이 화면 설명해 줘'); assert.match(t, /쿠팡이에요/); assert.match(t, /사진과 그림까지 설명 들으시려면 AI를 연결해야 해요/); assert.match(await say(x, '사진 설명해 줘'), /AI를 연결해야 쓰실 수 있어요/); }
  { const x = await mk({ st: OVER }); const t = await say(x, '이 화면에서 배송비가 얼마인지 알려 줘'); assert.match(t, /쿠팡이에요/); assert.match(t, /골라서 들으시려면 AI를 연결해야 해요/); }
});
test('떠 있을 때 AI에는 읽는 도구만 준다. 대신 눌렀다고 말하지 않게 한다', () => {
  const name = (t) => t.function?.name ?? t.name, tools = toolsFor({ kind: 'android', phone: { look() {}, see() {}, picture() {} } }).map(name), phone = tools.filter((n) => n.startsWith('phone_')); assert.deepEqual(phone.sort(), ['phone_look', 'phone_picture', 'phone_see']);
  const s = systemPrompt({ kind: 'android', phone: { look() {} } }, Date.now()); assert.match(s, /대신 누르거나 쓰거나 다른 앱을 열 수는 없다/); assert.match(s, /눌렀다거나 해 두었다고 말하지 않는다/);
  const out = { kind: 'android', phone: { look() {} }, outside: { dial() {}, sms() {} }, openApp() {} }, t = systemPrompt(out, Date.now()); assert.ok(toolsFor(out).map(name).includes('open_outside')); assert.match(t, /대신 누르거나 쓸 수는 없다\. 다른 앱은 open_outside로 열어 드리기만 한다/); assert.doesNotMatch(t, /다른 앱을 열 수는 없다/, '도구와 어긋나는 말을 하지 않는다');
  assert.ok(toolsFor({ kind: 'android', phone: { tap() {} } }).map(name).includes('phone_tap'));
});
test('받아쓰기가 없으면 글로 적으시라고 하고, 인터넷이 끊긴 것이면 이어 듣기를 끄지 않는다', async () => {
  for (const [error, re, keep] of [['none', /이 휴대폰의 받아쓰기를 쓸 수 없어요\. 글 입력란에 적어 주세요/, false], ['offline', /인터넷이 끊겨서 말씀을 알아듣지 못했어요/, true]]) { const x = await mk({ stt: { available: true, listen: async () => ({ error }) } }); x.m.autoListen = true; await x.m.listen(); assert.match(x.told(), re); assert.equal(x.m.autoListen, keep, error); }
});
test('들려드리는 말에 어색한 말이 없다', () => {
  for (const f of ['core/peek.js', 'core/aim.js']) for (const l of file(f).split('\n')) { if (/정규|re\(|^const [A-Z_]+ = \/|\/\^|BTN|NOUN|SAME/.test(l)) continue; const t = l.replace(/^\s*\/?\*.*|\/\*.*?\*\/|\/\/ .*/g, '').replace(/\/[^/\n]*단추[^/\n]*\//g, ''); if (/[가-힣]/.test(t)) for (const r of [ODD, BANNED]) assert.doesNotMatch(t, r, `${f}: ${t.trim().slice(0, 140)}`); }
});

test('기본판에는 접근성, 알림 읽기, 문자, 다른 앱 위에 그리기 권한이 들어가지 않는다', () => {
  const NO = /BIND_ACCESSIBILITY|BIND_NOTIFICATION|_SMS|SYSTEM_ALERT_WINDOW|PACKAGE_USAGE_STATS/, base = file('android/app/src/main/AndroidManifest.xml'); assert.doesNotMatch(base, NO); assert.ok(!fs.existsSync(new URL('../android/app/src/basic/AndroidManifest.xml', import.meta.url)), '기본판이 따로 더하는 것은 없다');
  assert.match(file('android/app/src/full/AndroidManifest.xml'), /BIND_ACCESSIBILITY_SERVICE/); const sh = file('tools/build-apk.sh'); for (const k of ['BIND_ACCESSIBILITY', 'BIND_NOTIFICATION', '_SMS', 'SYSTEM_ALERT_WINDOW', 'PACKAGE_USAGE_STATS']) assert.ok(sh.split('\n').some((l) => l.includes('aapt2') && l.includes('mallo-basic') && l.includes(k)), `만든 기본판에서도 확인한다: ${k}`);
});
test('어시스턴트 서비스는 안드로이드 12부터만 켜고, 휴대폰의 기본 받아쓰기로 뽑히지 않으며, 잠긴 화면에서는 부르지 않는다', () => {
  const m = file('android/app/src/main/AndroidManifest.xml'), block = (n) => m.match(new RegExp(`<service android:name="\\.${n}"[^>]*>`))?.[0] ?? ''; for (const n of ['Asst', 'AsstSession', 'Relay']) assert.match(block(n), /android:enabled="@bool\/asst"/, n); for (const n of ['Asst', 'AsstSession']) assert.match(block(n), /BIND_VOICE_INTERACTION/, n);
  assert.match(file('android/app/src/main/res/values/bools.xml'), /name="asst">false</); assert.match(file('android/app/src/main/res/values-v31/bools.xml'), /name="asst">true</); assert.match(file('android/app/src/main/res/xml/relay.xml'), /selectableAsDefault="false"/);
  const a = file('android/app/src/main/res/xml/asst.xml'); assert.match(a, /recognitionService="app\.mallo\.Relay"/); assert.match(a, /supportsAssist="true"/); assert.match(a, /supportsLaunchVoiceAssistFromKeyguard="false"/);
});
