// "이 문자 사기야?"라고 물으시면 그 문자를 보고 의심되는 점을 말한다. 안전하다는 말은 어떤 글에도 하지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { scam, signs, trap, verdict } from '../core/messages.js';
import { fake, boot, until } from './fake.mjs';

const AT = new Date(2026, 11, 26, 14, 0).getTime(), MIN = 60000;
test('사기인지 묻는 말만 알아듣는다', () => {
  for (const [t, of] of [['이 문자 사기야?', 'sms'], ['이거 보이스피싱이야', null], ['방금 온 문자 사기 같아', 'sms'], ['이거 사기 아니야?', null], ['지금 온 전화 보이스피싱이야?', 'call'], ['이 카톡 피싱인가요', 'kakao'], ['이거 스미싱인지 봐 줘', null], ['방금 온 문자 진짜야', 'sms'], ['이 문자 믿어도 돼?', 'sms'], ['혹시 이거 사기야?', null], ['이 링크 안전해?', 'sms'], ['사기 전화 같아', 'call'], ['이 문자 이상한 거 아니야', undefined]])
    if (of !== undefined) assert.deepEqual(scam(t), { of }, t);
  for (const t of ['사기 문자 신고하는 방법', '보이스피싱 예방하는 법 알려 줘', '엄마한테 이 문자 사기라고 말해 줘', '문자 읽어 줘', '사기당했어', '진짜 배고파', '이거 진짜 맛있어', '문자 왔어', '사기가 뭐야', '이 버튼 뭐야', '이 약 진짜야']) assert.equal(scam(t), null, t);
  assert.match(trap('택배 문자 왔는데 눌러도 되나'), /누르지 마세요/);
});
test('흔한 사기 문자에서 의심되는 점을 찾는다', () => {
  const has = (t, ...re) => { const l = signs(t); for (const r of re) assert.ok(l.some((x) => r.test(x)), `${t} → ${l.join(' / ')}`); assert.ok(l.length <= 2); };
  has('[Web발신][국제발신] 카드 해외결제 980,000원 승인완료. 본인 아닐 시 문의 070-1234-5678', /돈이 나갔다면서/);
  has('[CJ대한통운] 주소불일치로 배송보류 중입니다. 확인 http://bit.ly/3xYz', /인터넷 주소를 누르라고/);
  has('엄마 나 폰 액정 깨져서 이 번호로 문자해 줘', /휴대폰이 고장/);
  has('엄마 급해서 그런데 구글 기프트카드 15만원만 사서 번호 보내줘', /기프트카드/);
  has('서울중앙지검 검사입니다. 고객님 명의가 범죄에 연루되어 수사 중입니다', /겁을 줘요/);
  has('[교통민원24] 과태료 미납 안내 https://gov24.top/ab 금일 중 납부', /인터넷 주소를 누르라고/);
  has('저금리 대환대출 대상자로 선정되셨습니다. 상담 02-123-4567', /싸게 빌려준다고/);
  has('본인확인을 위해 받으신 인증번호를 알려주세요', /알려 달라고/);
  has('보안 강화를 위해 아래 앱을 설치하세요', /앱을 설치/);
  assert.deepEqual(signs('http://abc.xyz/1'), ['인터넷 주소가 들어 있어요']);
});
test('보통 문자에는 의심된다고 하지 않는다. 그래도 안전하다고는 하지 않는다', () => {
  for (const t of ['[Web발신] 신한카드 승인 홍*동 12,000원 일시불 스타벅스 누적 340,000원', '엄마 저녁에 갈게', '[Web발신] [행복치과] 내일 오후 3시 예약입니다', '인증번호 [482913]를 입력해 주세요. 타인에게 알려주지 마세요', '고객님의 상품이 문 앞에 배송되었습니다', '이번 주 토요일에 시간 돼?']) assert.deepEqual(signs(t), [], t);
  const s = verdict('엄마 저녁에 갈게', '3분 전', '문자'); assert.equal(s, '3분 전에 온 문자를 봤어요. 의심되는 점은 찾지 못했어요. 그래도 안전하다는 뜻은 아니에요. 돈이나 번호를 달라고 하면, 원래 알던 번호로 먼저 확인하세요.');
  assert.doesNotMatch(s, /안전해요|안심/);
});
const talk = (id, kind, who, text, ago, o = {}) => ({ id, app: kind, kind, who, group: false, fresh: true, canReply: true, items: [{ from: who, text, time: AT - ago * MIN }], ...o });
const phone = async (list, over = {}) => { const p = fake({ kind: 'android', full: true, messages: { ready: async () => true, list: async () => list, reply: async () => true, openSettings: async () => {} }, ...over }); const m = await boot(p, { now: () => AT }); p.clear?.(); return { p, m }; };
const CARD = talk('a', 'sms', '070-1234-5678', '카드 해외결제 980,000원 승인완료. 본인 아닐 시 문의 070-1234-5678', 3), MOM = talk('b', 'kakao', '엄마', '저녁 먹었니', 1);
test('앱에서: 물으신 갈래의 가장 최근 것을 보고, 보낸 분과 내용은 소리 내지 않는다', async () => {
  const { p, m } = await phone([MOM, CARD]); await m.hear('이 문자 사기야?'); assert.match(p.all(), /^3분 전에 온 문자를 봤어요\. 의심되는 점이 있어요\. 돈이 나갔다면서 전화하라고 해요\. 거기 적힌 번호 말고 원래 알던 번호로 직접 확인하세요\. 사기인지 물어보실 곳은 1 3 9 4번이에요\./); assert.doesNotMatch(p.all(), /980|070|엄마/);
  p.clear(); await m.hear('이거 보이스피싱이야'); assert.match(p.all(), /^1분 전에 온 카카오톡을 봤어요\. 의심되는 점은 찾지 못했어요\. 그래도 안전하다는 뜻은 아니에요/);
  p.clear(); await m.hear('방금 온 전화 보이스피싱이야?'); assert.match(p.all(), /바로 끊으세요/);
});
test('앱에서: 볼 문자가 없거나 볼 수 없으면 그렇다고 말하고 조심할 점을 말한다', async () => {
  const none = await phone([]); await none.m.hear('이 문자 사기야?'); assert.match(none.p.all(), /알림으로 온 문자가 없어서 보지 못했어요\. 잘 모르는 번호로 온 문자의 주소는 누르지 마세요/);
  const off = await phone([CARD], { messages: { ready: async () => false, list: async () => [], reply: async () => true, openSettings: async () => {} } }); await off.m.hear('이 문자 사기야?'); assert.match(off.p.all(), /1 3 9 4번이에요/); assert.doesNotMatch(off.p.all(), /봤어요/);
  const base = await phone([], { full: false, messages: null }); await base.m.hear('이 문자 사기야?'); assert.match(base.p.all(), /^말로 기본판이라 온 문자를 바로 보지 못해요\. 그 글을 길게 눌러 공유하고 말로를 고르시면/);
});
