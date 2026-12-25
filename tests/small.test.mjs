// 써 보다가 "못 해요"나 엉뚱한 답으로 끝나던 짧은 부탁들
import test from 'node:test';
import assert from 'node:assert/strict';
import * as screen from '../core/screen.js';
import * as aim from '../core/aim.js';
import { leak } from '../core/messages.js';
import { fake, boot, until } from './fake.mjs';

const B = (id, label, o = {}) => ({ id, role: '버튼', label, tap: true, ...o }), T = (id, label) => ({ id, role: '글', label });
const phone = async (items, after = [T(9, '오늘의 상품')]) => {
  const did = [], s = (l) => ({ title: '쇼핑', app: 'shop', items: l }); let now = items;
  const p = fake({ kind: 'android', full: true, phone: { ready: async () => true, look: async () => s(now), tap: async (id) => { did.push(['tap', id]); now = after; return s(now); }, back: async () => { did.push(['back']); now = after; return s(now); }, front: async () => false } });
  const m = await boot(p); return { p, m, did };
};
const say = async (x, t) => { x.p.clear(); const stop = x.m.hear(t).catch(() => {}); await until(() => x.m.pending || !x.m.busy && x.p.spoken.length); return x.p.all(); };
test('휴대폰에서도 광고와 팝업을 닫아 달라는 말을 알아듣는다', () => {
  for (const t of ['광고 닫아 줘', '광고 꺼 줘', '팝업 닫아 줘', '이 광고 없애 줘', '창 닫아 줘', '떠 있는 창 닫아 주세요']) assert.equal(screen.wants(t)?.do, 'dismiss', t);
  for (const t of ['유튜브 꺼 줘', '창문 닫아 줘', '앱 닫아 줘', '광고 닫는 법 알려 줘', '소리 꺼 줘', '알람 꺼 줘']) assert.notEqual(screen.wants(t)?.do, 'dismiss', t);
});
test('이름이 닫기인 버튼은 바로 닫고, 건너뛰기도 누른다', async () => {
  const x = await phone([T(1, '겨울 특가'), B(2, '자세히 보기'), B(3, '닫기')]); assert.match(await say(x, '광고 닫아 줘'), /^닫았어요\./); assert.deepEqual(x.did, [['tap', 3]]);
  const y = await phone([T(1, '광고'), B(4, '광고 건너뛰기')]); assert.match(await say(y, '광고 꺼 줘'), /^닫았어요\./); assert.deepEqual(y.did, [['tap', 4]]);
});
test('이름표가 없으면 여쭙고, 아니라고 하시면 누르지 않는다', async () => {
  const items = [T(1, '겨울 특가'), B(2, '이름 없는 버튼, 아마 닫기'), B(3, '구매하기')];
  const x = await phone(items); await say(x, '팝업 닫아 줘'); assert.match(x.m.pending.question, /이름표가 없는 버튼인데, 아마 닫기예요\. 누를까요/); assert.deepEqual(x.did, []); assert.match(await say(x, '아니요'), /누르지 않았어요/); assert.deepEqual(x.did, []);
  const y = await phone(items); await say(y, '팝업 닫아 줘'); assert.match(await say(y, '네'), /닫았어요/); assert.deepEqual(y.did, [['tap', 2]]);
});
test('닫기 버튼이 없으면 뒤로 가기를 누를지 여쭙는다. 말없이 화면을 나가지 않는다', async () => {
  const x = await phone([T(1, '겨울 특가'), B(2, '자세히 보기')]); await say(x, '창 닫아 줘'); assert.match(x.m.pending.question, /뒤로 가기를 누르면 닫힐 수 있어요\. 팝업이 아니면 보시던 화면에서 나가게 돼요/); assert.deepEqual(x.did, []); await say(x, '네'); assert.deepEqual(x.did, [['back']]);
});
test('맨 아래 버튼이 무엇인지 물으시면 그 이름을 말한다', () => {
  assert.deepEqual(aim.wants('맨 아래 버튼 뭐야'), { do: 'aim', name: '맨 아래', noun: '버튼', edge: 'bottom' }); assert.deepEqual(aim.wants('화면 맨 위에 있는 버튼은 뭐예요'), { do: 'aim', name: '맨 위', noun: '버튼', edge: 'top' }); assert.equal(aim.wants('맨 아래 글 뭐야')?.edge, undefined);
  for (const [t, e] of [['첫 번째 버튼 뭐야', 'top'], ['첫번째 버튼이 뭐야', 'top'], ['마지막 버튼 뭐야', 'bottom'], ['맨 끝에 있는 버튼은 뭐예요', 'bottom']]) assert.equal(aim.wants(t)?.edge, e, t);
  for (const t of ['두 번째 버튼 뭐야', '세탁기 첫 번째 버튼 뭐야', '첫 번째 뉴스 읽어 줘']) assert.equal(aim.wants(t)?.edge, undefined, t);
});
test('인증번호나 비밀번호를 남에게 보내 달라고 하시면, 사기일 수 있다고 먼저 알리고 여쭌다', async () => {
  for (const t of ['인증번호 딸한테 보내 줘', '인증번호 영희한테 카톡으로 보내 줘', '엄마한테 비밀번호 알려 줘', '카드 비밀번호 문자로 보내 줘', '은행 직원한테 인증번호 불러 줘']) assert.match(leak(t) ?? '', /사기일 때가 많아요/, t);
  for (const t of ['인증번호 읽어 줘', '딸한테 와이파이 비밀번호 보내 줘', '딸한테 비밀번호 알려 달라고 보내 줘', '엄마한테 전화번호 보내 줘', '비밀번호 바꿔 줘', '인증번호 온 거 알려 줘']) assert.equal(leak(t), null, t);
  const x = await phone([T(1, '화면')]); await say(x, '인증번호 딸한테 보내 줘'); assert.match(x.m.pending.question, /직접 전화해서 확인하세요\. 그래도 이어서 할까요/); assert.match(await say(x, '아니요'), /보내지 않을게요/); assert.equal(x.m.pending, null); assert.deepEqual(x.did, []);
  const y = await phone([T(1, '화면')]); await say(y, '인증번호 딸한테 보내 줘'); await say(y, '네'); assert.doesNotMatch(y.p.all(), /사기일 때가/, '여쭌 뒤에는 하시려던 일로 넘어간다');
});
const plain = async (over = {}) => { const did = [], p = fake({ kind: 'android', full: false, outside: { dial: async () => true }, openUrl: async (u) => { did.push(decodeURIComponent(u)); }, apps: async () => [{ name: '카카오 T' }], openApp: async (n) => (n === '카카오택시' ? (did.push(['open', n]), '카카오 T') : null), ...over }); return { p, m: await boot(p), did }; };
test('찾아야 아는 것을 AI 없이 물으시면 연결부터 권하지 않고, 여쭌 뒤에 네이버에서 찾은 화면을 연다', async () => {
  const x = await plain(); await say(x, '코스트코 내일 열어?'); assert.match(x.m.pending.question, /AI를 연결하시면 제가 찾아서 읽어 드려요\. 지금은 네이버에서 코스트코 영업시간을 찾은 화면을 열어 드릴 수 있어요\. 열까요/); assert.deepEqual(x.did, []);
  assert.match(await say(x, '네'), /네이버 화면이 열려요/); assert.deepEqual(x.did, ['https://search.naver.com/search.naver?query=코스트코 영업시간']);
  const y = await plain(); await say(y, '이마트 전화번호 알려 줘'); assert.match(await say(y, '아니요'), /열지 않을게요\. AI를 연결하시려면 AI 연결해 줘라고 하세요/); assert.deepEqual(y.did, []);
  const z = await plain(); await say(z, '김치찌개 끓이는 법 알려 줘'); assert.match(z.m.pending.question, /AI를 연결해야/, '찾기가 아니라 여쭙는 말은 그대로 AI가 할 일이다');
  const e = await plain({ openUrl: async () => { throw new Error('없음'); } }); await say(e, '코스트코 내일 열어?'); assert.match(await say(e, '네'), /인터넷 앱을 열지 못했어요/);
});
test('컴퓨터에서는 찾은 화면을 연 뒤, 지금 창 읽어 줘라고 하시라고 알린다', async () => {
  const pc = { ready: async () => false, front: async () => false }, x = await plain({ kind: 'desktop', full: undefined, outside: undefined, apps: undefined, phone: pc, pc }); await say(x, '코스트코 내일 열어?'); assert.match(await say(x, '네'), /지금 창 읽어 줘라고 하시면 읽어 드려요/); assert.equal(x.did.length, 1);
});
test('카카오택시처럼 앱 이름으로 부르시면 그 앱을 열고, 거기까지만 했다고 말한다', async () => {
  const x = await plain(); assert.match(await say(x, '카카오택시 불러 줘'), /카카오 T를 열었어요\. 가실 곳을 고르고 부르는 일은 그 앱에서 직접 하셔야 해요/); assert.deepEqual(x.did, [['open', '카카오택시']]);
  const y = await plain({ openApp: async () => null }); assert.match(await say(y, '우티 불러 줘'), /우티라는 앱을 찾지 못했어요\. 장애인 콜택시는/);
  const z = await plain(); await say(z, '택시 불러 줘'); assert.match(z.m.pending.question, /어디에 사세요/); assert.deepEqual(z.did, []);
});
test('소리와 진동의 뜻을 물으시면 하나씩 들려 드린다', async () => {
  for (const t of ['신호음이 무슨 뜻이야', '신호음이 뭐 뜻이야', '띵 소리는 무슨 뜻이야', '둥 소리가 뭐야', '방금 난 소리가 무슨 뜻이야', '진동이 무슨 뜻이야']) { const x = await plain(); x.p.clear(); x.m.hear(t).catch(() => {}); await until(() => x.p.spoken.length); assert.match(x.p.all(), /하나씩 들려 드릴게요/, t); x.m.stop(); }
  for (const t of ['무슨 소리야', '소리 크게 해 줘', '아이유 노래 뜻이 뭐야']) { const x = await plain(); x.p.clear(); x.m.hear(t).catch(() => {}); await until(() => x.p.spoken.length || x.m.pending || !x.m.busy); assert.doesNotMatch(x.p.all(), /하나씩 들려 드릴게요/, t); x.m.stop(); }
});
