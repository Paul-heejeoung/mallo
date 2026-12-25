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
});
test('인증번호나 비밀번호를 남에게 보내 달라고 하시면, 사기일 수 있다고 먼저 알리고 여쭌다', async () => {
  for (const t of ['인증번호 딸한테 보내 줘', '인증번호 영희한테 카톡으로 보내 줘', '엄마한테 비밀번호 알려 줘', '카드 비밀번호 문자로 보내 줘', '은행 직원한테 인증번호 불러 줘']) assert.match(leak(t) ?? '', /사기일 때가 많아요/, t);
  for (const t of ['인증번호 읽어 줘', '딸한테 와이파이 비밀번호 보내 줘', '딸한테 비밀번호 알려 달라고 보내 줘', '엄마한테 전화번호 보내 줘', '비밀번호 바꿔 줘', '인증번호 온 거 알려 줘']) assert.equal(leak(t), null, t);
  const x = await phone([T(1, '화면')]); await say(x, '인증번호 딸한테 보내 줘'); assert.match(x.m.pending.question, /직접 전화해서 확인하세요\. 그래도 이어서 할까요/); assert.match(await say(x, '아니요'), /보내지 않을게요/); assert.equal(x.m.pending, null); assert.deepEqual(x.did, []);
  const y = await phone([T(1, '화면')]); await say(y, '인증번호 딸한테 보내 줘'); await say(y, '네'); assert.doesNotMatch(y.p.all(), /사기일 때가/, '여쭌 뒤에는 하시려던 일로 넘어간다');
});
