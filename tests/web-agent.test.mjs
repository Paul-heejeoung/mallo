// 인터넷 화면에서 일할 때: 홈페이지가 띄운 창, 다 보지 않고 하는 말, 화면 글에 붙는 표시, 지침. 진짜 브라우저로 보는 것은 pages.e2e.mjs
import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import { checkAsk } from '../core/guard.js'; import { Agent, toolsFor, systemPrompt } from '../core/agent.js'; import { easy } from '../core/web-page.js'; import { fake, boot, until } from './fake.mjs';
const btn = (id, label, more = {}) => ({ id, role: '버튼', label, tap: true, ...more }), txt = (id, label) => ({ id, role: '글', label });
const page = (items, more = {}) => ({ title: '연습', url: 'https://a.kr/x', items, ...more }), ask = (text, more = {}) => ({ type: 'confirm', text, ok: false, now: true, ...more });
/** 홈페이지가 띄운 창은 화면 맨 앞에 붙어 온다 (web-page.js) */
const said = (l, items = [btn(1, '예약하기')], more = {}) => page([...l.map((x, i) => ({ id: -1 - i, role: { alert: '알림창', confirm: '확인창', prompt: '입력창' }[x.type], label: x.text })), ...items], { said: l, ...more });

/** 정해 둔 도구를 차례로 부른다. answer: 여쭘에 하시는 대답 */
async function play(web, plan, { answer = true, ...platform } = {}) {
  const asked = [], handed = [], out = [], notes = [], got = new Set(), again = []; let n = 0;
  const w = { open: async () => page([btn(1, '예약하기'), btn(2, '조회')]), look: async () => page([txt(1, '다시 읽은 화면')]), again: async (yes, id) => { again.push([[...yes], id]); return web.then?.(yes) ?? page([txt(1, '됐습니다')]); }, ...web };
  const ai = { chat: async (msgs) => { for (const m of msgs) if (m.role === 'tool' && !got.has(m.tool_call_id)) { got.add(m.tool_call_id); out.push(m.content); } const [name, a] = plan[n++] ?? ['finish', { summary: '끝.', private: false }]; return { tool_calls: [{ id: `c${n}`, function: { name, arguments: JSON.stringify(a ?? {}) } }] }; } };
  const agent = new Agent({ ai, platform: { web: w, ...platform }, ui: { progress: (t) => notes.push(t), ask: async (q) => { asked.push(q); return '네'; }, confirm: async (q) => { asked.push(q); return typeof answer === 'function' ? answer(q) : answer; }, handoff: async (t, at) => { handed.push([t, at]); } } });
  const end = await agent.run('해 줘'); return { asked, handed, out, notes, again, end, done: agent.done };
}
const OPEN = ['web_open', { url: 'https://a.kr' }], TAP = ['web_tap', { id: 1, about: '내일 10시 진료를 예약해요' }], LOOK = ['web_tap', { id: 2 }];

test('홈페이지의 확인창: 여쭙고 다시 누를 것, 직접 하실 것, 다시 누르면 안 되는 것', () => {
  const is = (want, o, list) => { for (const x of list) assert.equal(checkAsk(typeof x === 'string' ? ask(x) : x, o), want, x.text ?? x); }, press = { label: '신청하기' }, went = { ...press, sent: true };
  is('confirm', press, ['12월 26일 오전 10시로 예약하시겠습니까?', '정말 삭제하시겠습니까?', '로그인이 필요합니다. 로그인 페이지로 이동하시겠습니까?', '이미 신청하신 내역이 있습니다. 신청 내역으로 이동하시겠습니까?', '이미 예약되었습니다. 예약을 취소하시겠습니까?', '내용이 변경되었습니다. 저장하시겠습니까?', '약관에 동의하였습니다. 계속하시겠습니까?', '환불 수수료는 0원입니다. 취소하시겠습니까?', '결제를 취소하시겠습니까?', '대기 7번으로 접수됩니다. 신청하시겠습니까?', '30,000원 이상 무료배송입니다. 계속하시겠습니까?']);
  for (const o of [press, went]) is('handoff', o, ['등록된 카드로 5,960원이 결제됩니다. 진행하시겠습니까?', '결제하시겠습니까?', '취소 수수료 3,000원이 부과됩니다. 취소하시겠습니까?', '이체를 진행하시겠습니까?', '자동으로 5만원이 충전됩니다. 계속할까요?']);
  for (const o of [press, went]) is('ok', o, ['장바구니에 담았습니다. 장바구니로 이동하시겠습니까?', '상품이 장바구니에 담겼습니다. 바로 구매하시겠습니까?', '신청이 완료되었습니다. 신청 내역을 확인하시겠습니까?', '예약되었습니다. 문자로 받으시겠습니까?', '결제가 완료되었습니다. 예매 내역으로 이동하시겠습니까?']);
  const late = (text) => ({ ...ask(text), now: undefined }), sure = ['신청하시겠습니까?', '이대로 신청할까요?', '12월 26일 오전 10시로 예약하시겠습니까?', '신청 내용이 맞습니까?'], after = ['신청 내역으로 이동하시겠습니까?', '신청 내역을 확인하시겠습니까?', '장바구니로 이동하시겠습니까?', '앱에서 더 편하게 보시겠습니까?', '로그인 시간이 곧 끝납니다. 연장하시겠습니까?', '문자로 받으시겠습니까?'];
  is('confirm', went, sure); is('confirm', press, sure.map(late)); is('confirm', press, after); is('ok', went, after); is('ok', press, after.map(late)); // 이미 보냈거나 늦게 뜬 창은 그 일을 할지 묻는 것만 여쭙는다
  const past = [ask('신청하시겠습니까?', { ok: true })]; is('confirm', { ...press, past }, ['문자로 받으시겠습니까?']); is('ok', { ...press, past, moved: true }, ['문자로 받으시겠습니까?']); is('ok', { ...press, past: [{ type: 'alert', text: '신청되었습니다.', ok: true }] }, ['신청 내역을 확인하시겠습니까?']);
});
test('확인창이 뜨면 그 글을 그대로 여쭙고, 네라고 하신 글에만 확인으로 답한다', async () => {
  const q = '12월 26일 오전 10시로\n예약하시겠습니까?', web = { tap: async () => said([ask(q)]), then: () => said([ask(q, { ok: true })], [btn(4, '예약하기'), txt(5, '예약번호 A1024')]) };
  let r = await play(web, [OPEN, TAP]); assert.deepEqual(r.asked, ["내일 10시 진료를 예약해요. 금액은 화면에서 찾지 못했어요. '예약하기' 버튼을 누를까요?", "홈페이지에서 이렇게 물어요. '12월 26일 오전 10시로, 예약하시겠습니까?' 확인을 누를까요?"]);
  assert.deepEqual(r.again, [[[q], 1]]); assert.match(r.out[1], /확인창 "12월 26일 오전 10시로\s예약하시겠습니까\?" \(확인으로 답함\)\n\[4\] 버튼 "예약하기"\n\[5\] 글 "예약번호 A1024"/); assert.deepEqual(r.done, ['예약하기 버튼을 눌렀어요.']);
  r = await play(web, [OPEN, TAP], { answer: (t) => !/홈페이지/.test(t) }); assert.deepEqual(r.again, []); assert.match(r.out[1], /^홈페이지의 확인창에 사용자가 아니요라고 했습니다\. 취소로 답한 그대로이고, 그 일은 되지 않았습니다\./); assert.match(r.out[1], /\(취소로 답함\)/); assert.deepEqual(r.done, []);
  r = await play({ tap: async () => said([ask('010-1234-5678로 인증번호를 보내시겠습니까?')]) }, [OPEN, LOOK], { answer: false }); assert.deepEqual(r.asked, ["홈페이지에서 이렇게 물어요. '가린 전화번호로 인증번호를 보내시겠습니까?' 확인을 누를까요?"]); // 번호는 앞자리도 소리 내지 않는다
});
test('돈 이야기인 확인창과 글이 누를 때마다 바뀌는 확인창은 직접 하시게 넘긴다', async () => {
  let r = await play({ tap: async () => said([ask('등록된 카드로 5,960원이 결제됩니다. 진행하시겠습니까?')]) }, [OPEN, LOOK]); assert.deepEqual(r.asked, []); assert.deepEqual(r.again, []);
  assert.deepEqual(r.handed, [["홈페이지에서 이렇게 물어요. '등록된 카드로 5,960원이 결제됩니다. 진행하시겠습니까?' 돈이 나갈 수 있어서 직접 누르셔야 해요. 조회를 누르시면 이 물음이 다시 나와요.", 'web']]); assert.match(r.out[1], /사용자가 끝났다고 했습니다\.[\s\S]*다시 읽은 화면/);
  let n = 180; const tick = () => said([ask(`남은 시간 ${--n}초 안에 받으시겠습니까?`)]); r = await play({ tap: async () => tick(), then: tick }, [OPEN, LOOK]); assert.equal(r.asked.length, 1); assert.match(r.handed[0][0], /^홈페이지가 묻는 글이 누를 때마다 바뀌어서 제가 대신 답하지 못했어요\. 조회를 직접 눌러 주세요\.$/);
});
test('이미 된 일을 알리는 확인창이면 여쭙지도 다시 누르지도 않는다', async () => {
  const r = await play({ tap: async () => said([ask('장바구니에 담았습니다. 장바구니로 이동하시겠습니까?')]) }, [OPEN, LOOK]); assert.deepEqual([r.asked, r.again, r.handed], [[], [], []]); assert.match(r.out[1], /^확인창에는 취소로 답해 두었습니다\. 누른 일은 이미 됐을 수 있으니 같은 버튼을 또 누르지 말고/); assert.deepEqual(r.done, ['조회 버튼을 눌렀어요.']);
  const two = [ask('신청하시겠습니까?', { ok: true }), ask('문자로 받으시겠습니까?')], s = await play({ tap: async () => said([ask('신청하시겠습니까?')]), then: () => said(two, undefined, { did: true }) }, [OPEN, LOOK]); assert.equal(s.asked.length, 1); assert.equal(s.again.length, 1); // 앞의 확인으로 이미 보냈으면 뒤의 물음에 답하려고 또 보내지 않는다
});
test('조회를 기다리는 사이에 뜬 확인창도 여쭙되, 다른 쪽을 연 뒤에는 앞의 버튼을 다시 누르지 않는다', async () => {
  const late = { ...ask('화요일로 예약하시겠습니까?'), now: undefined }, web = { tap: async () => page([btn(1, '예약하기'), txt(2, '조회 중')]), look: async () => said([late]), then: () => said([{ ...late, ok: true }], [txt(1, '예약되었습니다')]) };
  let r = await play(web, [OPEN, TAP, ['web_look']]); assert.equal(r.asked[1], "홈페이지에서 이렇게 물어요. '화요일로 예약하시겠습니까?' 확인을 누를까요?"); assert.equal(r.again.length, 1); assert.match(r.out[2], /예약되었습니다/);
  r = await play(web, [OPEN, TAP, OPEN, ['web_look']]); assert.equal(r.asked.length, 1); assert.equal(r.again.length, 0); assert.match(r.out[3], /확인창 "화요일로 예약하시겠습니까\?" \(취소로 답함\)/);
});
test('엔터로 보낸 뒤에 뜬 확인창도 여쭙는다', async () => {
  const field = { id: 1, role: '입력칸', label: '문의 내용', tap: true }, web = { open: async () => page([field]), type: async () => said([ask('등록하시겠습니까?')], [field]), then: () => page([txt(1, '등록되었습니다')]) };
  const r = await play(web, [OPEN, ['web_type', { id: 1, text: '주차 되나요', submit: true }]]); assert.deepEqual(r.asked, ["'문의 내용' 칸의 내용을 보낼까요?", "홈페이지에서 이렇게 물어요. '등록하시겠습니까?' 확인을 누를까요?"]); assert.deepEqual(r.again, [[['등록하시겠습니까?'], null]]);
  assert.match(r.out[1], /^사용자가 네라고 했지만 그 확인창이 다시 뜨지 않아/); // 답하지 못했으면 됐다고 하지 않는다
});

test('엔터가 돈을 내는 버튼을 누를 수 있는 화면에서는 글만 쓴다. 보낼 때는 눌리는 버튼의 이름을 말한다', async () => {
  const sent = [], f = (label, more) => ({ id: 1, role: '입력칸', label, type: 'text', tap: true, ...more }), go = (...items) => play({ open: async () => page(items), type: async (id, t, submit) => { sent.push(submit); return page(items); } }, [OPEN, ['web_type', { id: 1, text: 'A1024', submit: true }]]);
  for (const l of [[f('쿠폰 번호', { enter: '5,960원 결제하기' })], [f('쿠폰 번호', { by: '적용' }), btn(2, '적용'), btn(3, '5,960원 결제하기')], [f('받는 분'), btn(2, '결제하기')]]) { const r = await go(...l); assert.deepEqual([r.asked, r.handed, sent.pop()], [[], [], false]); assert.match(r.out[1], /^글만 쓰고 보내지는 않았습니다\. 이 화면에는 돈이 나가는 버튼이 있어서[^\n]+\n<화면/); }
  let r = await go(f('이름', { enter: '민원 제출' })); assert.deepEqual([r.asked, sent.pop()], [["'이름' 칸의 내용을 보낼까요? '민원 제출' 버튼이 눌려요."], true]);
  r = await go(f('찾으시는 상품을 입력해 주세요', { by: '검색' }), btn(2, '결제하기')); assert.deepEqual([r.asked, sent.pop()], [[], true]); r = await go(f('예약 번호', { enter: '조회하기' })); assert.deepEqual([r.asked, sent.pop()], [[], true]); // 찾는 칸이면 그냥 보낸다
});
test('때가 되어 저절로 뜬 로그인 연장 창은 누른 일과 상관없다고 알린다', async () => {
  const r = await play({ tap: async () => said([{ ...ask('로그인 시간이 1분 남았습니다. 연장하시겠습니까?'), now: undefined }]) }, [OPEN, LOOK]); assert.deepEqual([r.asked, r.again], [[], []]); assert.match(r.out[1], /^로그인 시간이 다 되어 저절로 뜬 창입니다\./); assert.doesNotMatch(r.out[1], /또 누르지 말고/);
});
test('여쭐 때 무엇을 하는 것인지 알 만큼만 덧붙인다', async () => {
  const go = async (items, id) => (await play({ open: async () => page(items), tap: async () => page(items) }, [OPEN, ['web_tap', { id }]], { answer: false })).asked;
  assert.deepEqual(await go([txt(1, '배송비 3,000원'), txt(2, '상품 금액 2,980원'), btn(3, '5,980원 주문하기')], 3), ["'5,980원 주문하기' 버튼을 누를까요?"]); // 이름에 값이 있으면 다른 값을 늘어놓지 않는다
  assert.deepEqual(await go([btn(1, '민원 신청')], 1), ["'민원 신청' 버튼을 누를까요?"]); assert.deepEqual(await go([btn(1, '숙소 예약하기')], 1), ["금액은 화면에서 찾지 못했어요. '숙소 예약하기' 버튼을 누를까요?"]);
  assert.deepEqual(await go([{ id: 1, role: '제목', label: '나의 예약' }, txt(2, '12월 26일 오전 10시 내과'), btn(3, '취소')], 3), ["이 버튼 앞에 적힌 글은 나의 예약 12월 26일 오전 10시 내과예요. '취소' 버튼을 누를까요?"]);
  assert.deepEqual(await go([txt(1, '총 두부 1개'), txt(2, '이 시간으로 할까요? 12월 26일 10:30'), btn(3, '확인')], 3), ["화면에 '총 두부 1개 이 시간으로 할까요? 12월 26일 10:30'이라고 적혀 있어요. '확인' 버튼을 누를까요?"]);
});

test('화면 글에 덜 읽었다는 것, 막힌 칸, 달라진 것이 없다는 것이 적힌다', async () => {
  const s = page([{ id: 1, role: '입력칸', label: '가는 날', value: '2026-12-26', ro: true, tap: true }, btn(2, '예매', { col: '특실' }), { id: 3, role: '못 읽는 창', label: '우편번호 찾기' }], { more: true });
  const r = await play({ open: async () => s, tap: async () => page([btn(1, '예약하기')], { same: true }), scroll: async () => page([txt(1, '마지막 줄')], { end: true }), type: async () => page([btn(1, '보내기')], { bad: '이름(이 입력란을 작성하세요.)' }) }, [OPEN, ['web_tap', { id: 3 }], ['web_type', { id: 1, text: '내일' }], ['web_tap', { id: 1, about: '신청해요' }], ['web_scroll', { direction: 'down' }], ['web_look']]);
  assert.match(r.out[0], /주소="https:\/\/a\.kr\/x">\n\(일부만 읽음: 넘기면 더 있음\. 다 보기 전에는 없다거나 모두 몇 개라고 하지 않는다\)\n\[1\] 입력칸 "가는 날" 값="2026-12-26" \(쓰지 못하고 눌러서 고르는 칸\)\n\[2\] 버튼 "예매" 칸="특실"/); assert.match(r.out[0], /\(더 있음: 화면을 넘기면 보임\)\n<\/화면>$/);
  assert.match(r.out[1], /^실패: 다른 회사의 화면이라 읽지도 누르지도 못합니다\./); assert.match(r.out[2], /\n\(채워야 할 칸이 있어 넘어가지 못함: 이름\(이 입력란을 작성하세요\.\)\)\n/);
  assert.match(r.out[3], /\n\(방금 한 일로 화면에 달라진 것이 없음\./); assert.match(r.out[4], /마지막 줄"\n\(끝까지 넘겼음\)\n<\/화면>$/); assert.match(r.out[5], /다시 읽은 화면/);
  assert.match((await play({ open: async () => page([txt(1, '주소 고르기')], { kid: true }) }, [OPEN])).out[0], />\n\(홈페이지가 새 창으로 연 화면이다\. [^\n]*web_back으로 닫으면 앞 화면으로 돌아간다\)\n\[1\]/);
  const long = await play({ open: async () => page(Array.from({ length: 300 }, (_, i) => txt(i + 1, `안내 글 ${i} ${'가'.repeat(60)}`))) }, [OPEN]); assert.match(long.out[0], />\n\(일부만 읽음/); assert.match(long.out[0], /\(더 있음/); // 글자 수로 잘렸을 때도 말한다
});
test("앞부분만 보고 '없어요', '다섯 편이에요'라고 하면 한 번 돌려보낸다", async () => {
  const fin = (summary, details) => ['finish', { summary, ...(details ? { details } : {}), private: false }], list = [txt(1, '랄랄라약국')], cut = { open: async () => page(list, { more: true }) };
  let r = await play(cut, [OPEN, fin('지금 문 연 약국이 없어요.'), ['web_scroll', { direction: 'down' }], fin('랄랄라약국이 문을 열었어요.')].map((x) => x), { }); assert.match(r.out[1], /^아직 끝내지 않음: 마지막 화면은 일부만 읽은 것이라 더 있을 수 있다\./);
  r = await play({ ...cut, scroll: async () => page(list) }, [OPEN, fin('아침 기차는 다섯 편이에요.'), ['web_scroll', { direction: 'down' }], fin('아침 기차는 아홉 편이에요.')]); assert.match(r.out[1], /^아직 끝내지 않음/); assert.equal(r.end.summary, '아침 기차는 아홉 편이에요.'); assert.deepEqual(r.end.details, []); // 끝까지 본 뒤에는 그대로
  r = await play(cut, [OPEN, fin('문 연 약국은 확인되지 않았어요.'), fin('문 연 약국은 확인되지 않았어요.', ['휴일에는 129에 물어보세요.'])]); assert.deepEqual([r.end.summary, r.end.details], ['문 연 약국은 확인되지 않았어요.', ['끝까지 다 보지는 못했어요. 더 있을 수 있어요.', '휴일에는 129에 물어보세요.']]);
  const once = async (web, summary) => (await play(web, [OPEN, fin(summary)])).out.length === 1; // 돌려보내지 않으면 도구 답은 하나뿐이다
  for (const t of ['앞의 스무 곳만 봤는데, 그 안에는 문 연 약국이 없어요.', '첫 기차는 5시 13분이고, 값은 59,800원이에요.', '랄랄라약국이 지금 열린 곳이에요.', '내일 오전 10시로 예약했어요.']) assert.ok(await once(cut, t), t); assert.ok(!(await once(cut, '끝까지 봤는데 문 연 약국이 없어요.')));
  assert.ok(await once({}, '문 연 약국이 없어요.')); const menu = (label) => ({ open: async () => page([btn(1, label)]) }); assert.ok(!(await once(menu('기차 조회·예매 더보기'), '아침 기차는 다섯 편이에요.'))); assert.ok(await once(menu('서비스 더보기'), '아침 기차는 다섯 편이에요.')); assert.ok(await once(menu('뉴스 더보기'), '문 연 약국이 없어요.'));
  for (const t of ['로그인이 필요해서 볼 수 없어요.', '예약에는 문제 없어요.']) assert.ok(await once(cut, t), t); assert.ok(!(await once({ open: async () => page(Array.from({ length: 300 }, (_, i) => txt(i + 1, `안내 글 ${i} ${'가'.repeat(60)}`))) }, '문 연 약국이 없어요.'))); // 글자 수로 잘렸을 때도
  const app = async (summary) => { const s = { title: '가게', app: 'a.b', items: [btn(1, '더보기'), txt(2, '두부')], more: true }; return (await play({}, [['phone_look'], fin(summary)], { eyes: {}, phone: { look: async () => s } })).out.length === 1; };
  assert.ok(!(await app('이 앱에는 그 가게가 없어요.'))); assert.ok(await app('안 읽은 대화가 세 개 있어요.')); // 앱의 개수는 배지에 적혀 있을 때가 많다
});

test('지침: 기기에서 되는 것만 권하고, 찾는 법과 시각장애인용 제도를 알린다', () => {
  const at = new Date(2026, 11, 26, 10).getTime(), web = {}, mac = systemPrompt({ web }, at), phone = systemPrompt({ web, eyes: {}, kind: 'android' }, at), lens = systemPrompt({ web, camera: {} }, at), lite = systemPrompt({ lite: {}, camera: {} }, at);
  for (const t of [mac, phone]) { assert.match(t, /서울역 대전역 기차 시간표처럼 역 이름으로/); assert.match(t, /시각장애인이 쓰는 곳이 따로 있는지 먼저/); assert.match(t, /장애인 콜택시라고 하셔도 검색말에 시각장애인을 넣어/); assert.match(t, /때를 말씀하셨으면 출발 시각도 고른/); assert.match(t, /제가 골랐어요라고 밝힌다/); }
  assert.match(mac, /종이는 여기서 읽지 못한다[^\n]*휴대폰 말로에서 종이 읽어 줘라고/); assert.ok(!/종이는/.test(phone)); assert.match(lens, /종이 읽어 줘라고 하면 사진을 찍어/); assert.ok(!/종이는 여기서 읽지 못한다/.test(lens + lite)); assert.ok(!/기차 조회 칸|알림창/.test(lite)); assert.match(mac, /web_look을 또 부르지 않는다/);
  const names = (p) => toolsFor(p).map((x) => x.function.name); assert.ok(names({ web }).includes('web_look')); assert.ok(!names({ lite: {} }).includes('web_look'));
  const f = toolsFor({ web }).find((x) => x.function.name === 'finish'); assert.ok(!/다섯 편/.test(JSON.stringify(f))); // 좋은 예가 개수를 말하게 부추기지 않는다
  assert.match(f.function.parameters.properties.summary.description, /여럿이면 셋까지만/); assert.match(toolsFor({ web }).find((x) => x.function.name === 'web_search').function.parameters.properties.query.description, /서울 시각장애인 콜택시/);
});
test('하고 있는 일을 알리는 말도 쉬운 말로 바뀐다', async () => { const r = await play({}, [['web_open', { url: 'https://a.kr', note: '공식 누리집에서 번호를 보고 있어요' }]]); assert.deepEqual(r.notes, ['공식 홈페이지에서 번호를 보고 있어요']); });
test('네이버 지도는 글로 읽을 수 있는 주소로 바꿔 연다', () => {
  assert.equal(easy('https://map.naver.com/p/entry/place/38291391?c=15.00,0,0,0,dh'), 'https://m.place.naver.com/place/38291391/home'); assert.equal(easy('https://map.naver.com/p/search/수원역 약국'), `https://m.map.naver.com/search?query=${encodeURIComponent('수원역 약국')}`);
  assert.equal(easy(`https://map.naver.com/p/train/?trainPath=${encodeURIComponent('end-train/bridges/schedule-board/pc/home?dsId=3300128&asId=3300065&gDt=2026-12-26T07%3A00%3A00&lang=ko')}&c=15.00,0,0,0,dh`), 'https://pt.map.naver.com/end-train/bridges/schedule-board/pc/home?dsId=3300128&asId=3300065&gDt=2026-12-26T07%3A00%3A00&lang=ko'); // 기차 조회의 더보기
  for (const u of ['https://pt.map.naver.com/end-train/bridges/schedule-board/pc/home?dsId=1', 'https://map.naver.com/p/train/?trainPath=//evil.example/x', 'https://m.place.naver.com/place/38291391/home', 'https://search.naver.com/search.naver?query=a', '주소 아님']) assert.equal(easy(u), u);
});
test('휴대폰 앱의 검색칸: 쓰고 바로 검색을 누른다. 메시지 칸이면 보내기 전에 여쭌다', async () => {
  const did = [], items = [{ id: 1, role: '입력칸', label: '노선 검색' }, { id: 2, role: '입력칸', label: '메시지 입력' }], snap = () => ({ title: '버스 앱', items }), phone = { look: async () => snap(), tap: async () => snap(), type: async (...a) => { did.push(a); return snap(); } };
  assert.match(JSON.stringify(toolsFor({ kind: 'android', phone }).find((x) => x.function.name === 'phone_type').function.parameters.properties.submit), /키보드의 검색/);
  let r = await play({}, [['phone_look'], ['phone_type', { id: 1, text: '720-2', submit: true }], ['phone_type', { id: 1, text: '13' }]], { kind: 'android', phone }); assert.deepEqual(did, [[1, '720-2', true], [1, '13', false]]); assert.deepEqual(r.asked, []);
  did.length = 0; r = await play({}, [['phone_look'], ['phone_type', { id: 2, text: '지금 가요', submit: true }]], { kind: 'android', phone, answer: false }); assert.deepEqual(r.asked, ["'메시지 입력' 칸의 내용을 보낼까요?"]); assert.deepEqual(did, []);
});
// ── 직접 하실 차례. 진짜 앱처럼 인터넷 창(web)과 쓰시던 창(pc)이 함께 있는 기기로 본다
const rigs = []; after(() => Promise.all(rigs.map((m) => m.stop()))); // 떨어져도 일하던 두뇌를 멈춰야 시험이 끝난다
async function turn({ kind = 'android', reader = true, at = 'web' } = {}) {
  const did = [], step = (n, v) => async () => { did.push(n); return v; }, w = page([btn(1, '우편번호 찾기')]), s = { title: '크롬', window: '로그인', wid: 7, app: 'chrome', items: [btn(1, '로그인')] }, pc = { can: async () => ({ on: true, see: true }), ready: async () => true, look: async () => s, windows: async () => [] };
  const p = fake({ kind, web: { open: async () => w, look: async () => w, show: step('인터넷 창 열기'), hide: step('인터넷 창 치우기') }, reader: { on: () => reader, hold: async () => true }, ...(kind === 'desktop' ? { os: 'win32', pc, phone: pc, home: step('쓰시던 창으로', true) } : {}) }), m = await boot(p); m.autoListen = false; rigs.push(m);
  let n = 0, end = false; const plan = [...(at ? [at === 'pc' ? ['pc_look'] : OPEN] : []), ['handoff', { what: '우편번호는 직접 고르셔야 해요.' }]];
  m.ai = { p: { name: '시험' }, provider: 'custom', chat: async () => { const [name, a] = plan[n++] ?? ['finish', { summary: '끝났어요.', private: false }]; return { content: null, tool_calls: [{ id: `c${n}`, type: 'function', function: { name, arguments: JSON.stringify(a ?? {}) } }] }; } };
  m.hear('복지로에서 신청하는 곳 찾아서 열어 줘').finally(() => { end = true; }).catch(() => {}); await until(() => m.pending); const q = m.pending.question, hint = m.pending.hint;
  return { m, p, did, q, hint, end: () => end, async tell(t) { const was = m.pending; m.hear(t); await until(() => m.pending !== was); await new Promise((r) => setTimeout(r, 20)); } };
}
test('직접 하실 차례: 휴대폰의 창에는 맨 위에 돌아가기가 있고, 컴퓨터의 창은 닫으시면 돌아온다', async () => {
  let x = await turn(); assert.equal(x.q, '직접 하실 차례예요. 우편번호는 직접 고르셔야 해요. 열기를 누르면 그 화면이 나와요. 끝나면 맨 위에 있는 돌아가기를 누르세요.'); assert.deepEqual(x.did, []); await x.tell('열기'); assert.deepEqual(x.did, ['인터넷 창 열기']); await x.tell('다 했어요'); await until(x.end); assert.equal(x.did[1], '인터넷 창 치우기');
  x = await turn({ kind: 'desktop' }); assert.equal(x.q, '직접 하실 차례예요. 우편번호는 직접 고르셔야 해요. 열기를 누르면 그 화면이 나와요. 끝나면 그 창을 닫으세요.'); await x.tell('열기'); assert.deepEqual(x.did, ['인터넷 창 열기']); assert.equal(x.m.pending.hint, '다 했어요'); await x.tell('다 했어요'); await until(x.end); assert.equal(x.did[1], '인터넷 창 치우기');
});
test('직접 하실 차례: 쓰시던 창에서 하실 일이면 낭독기를 쓰셔도 그 창으로 모시고, 빈 인터넷 창을 열지 않는다', async () => {
  for (const reader of [true, false]) { const x = await turn({ kind: 'desktop', reader, at: 'pc' }); assert.match(x.q, /우편번호는 직접 고르셔야 해요\. 끝나면 말로를 다시 불러서 다 했어요라고 말씀해 주세요\.$/); assert.equal(x.hint, '그 창으로 가기, 다 했어요'); await x.tell('그 창으로 가기'); assert.deepEqual(x.did, ['쓰시던 창으로']); await x.tell('다 했어요'); await until(x.end); assert.ok(!x.did.includes('인터넷 창 열기')); }
  for (const kind of ['android', 'desktop']) { const x = await turn({ kind, at: null }); assert.match(x.q, /끝나면 다 했어요라고 말씀해 주세요\.$/); await x.tell('다 했어요'); await until(x.end); assert.ok(!x.did.includes('인터넷 창 열기'), '아직 본 화면이 없다'); }
});
test('직접 하실 차례에 그만두시면 인터넷 창을 치운다. 말로를 덮은 채로 남지 않는다', async () => {
  for (const kind of ['android', 'desktop']) for (const reader of [true, false]) { const x = await turn({ kind, reader }); if (x.hint === '열기') await x.tell('열기'); assert.deepEqual(x.did, ['인터넷 창 열기']); await x.m.stop(); await until(x.end); assert.deepEqual(x.did, ['인터넷 창 열기', '인터넷 창 치우기'], `${kind} ${reader}`); }
});
