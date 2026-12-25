// 휴대폰이 가진 화면(전화, 문자, 연락처, 길 안내)으로 잇는 길. 말씀드린 다음에 열고, 걸고 보내는 것은 본인이 누르신다
import test from 'node:test'; import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs';
import { wants, good, spell, near, bright, gil, taxi } from '../core/outside.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 한마디 하고, 말로가 다 하거나 새로 여쭐 때까지 */
const say = async (m, t) => { const was = m.pending; let end = false; m.hear(t).finally(() => { end = true; }).catch(() => {}); await until(() => m.pending && m.pending !== was || end && !m.busy); await wait(8); };
const AT = new Date(2026, 11, 25, 14).getTime();
/** did: 연 화면과, 그 바로 앞에 하신 말 */
export const mk = async ({ at = AT, pick = { name: '엄마', num: '010-1234-5678' }, ok = true, lux = 100, out = {}, ...o } = {}) => {
  const did = [], list = [], act = (k, r = ok) => async (...a) => { did.push([k, ...a]); p.before = p.spoken.at(-1) ?? ''; return typeof r === 'function' ? r() : r; };
  const p = fake({ kind: 'android', full: false, outside: { dial: act('dial'), sos: act('sos'), sms: act('sms'), pick: act('pick', () => pick), light: act('light', () => lux), ...out }, openUrl: act('url', null), openApp: async (n) => { did.push(['app', n]); return n; },
    eyes: { open: act('camera', {}), snap: async () => ({ light: 100, image: '' }), frame: async () => ({ light: 100, lines: [] }), light: async () => {}, close: async () => {} }, alarms: { list: async () => ({ list, exact: true, allowed: true }), add: async (a) => { list.push({ id: `a${list.length}`, ...a }); return { exact: true, allowed: true }; }, drop: async () => {} }, ...o });
  const m = await boot(p, { now: () => at, snapMs: 1 }); m.autoListen = false; return { p, m, did, list };
};
const all = async (m, ...l) => { for (const t of l) await say(m, t); };

test('전화: 여러 말투에서 받으실 분과 번호를 알아듣는다', () => {
  const who = { 엄마: '엄마한테 전화해 줘|엄마에게 전화 걸어 줘|엄마한테 전화 좀 걸어 줘|엄마한테 전화|엄마한테 전화해|엄마 전화해 줘|엄마랑 통화하고 싶어|전화해 줘 엄마한테|말로야 엄마한테 전화해 줘|지금 엄마한테 전화해 줘|빨리 엄마한테 전화해 줘|엄마한테 전화를 걸어 주세요|엄마 핸드폰으로 전화해 줘|엄마 휴대폰에 전화해 줘|엄마 번호로 전화 걸어 줘|엄마한테 지금 전화해 줘|엄마한테 다시 전화해 줘|엄마하고 통화할래|엄마랑 통화 좀 하고 싶은데|엄마한테 전화해야 돼|엄마한테 전화할게|오늘 엄마한테 전화해 줘|엄마한테전화해줘',
    딸: '딸한테 전화해', '우리 딸': '우리 딸한테 전화 걸어 줄래', 큰딸: '큰딸한테 전화 연결해 줘', '김 과장님': '김 과장님께 전화해 주세요', '동네 약국': '동네 약국에 전화해 줘', 집: '집에 전화해 줘|집으로 전화해 줘', '박영수 씨': '박영수 씨한테 전화 걸어 줘', 수원시청: '수원시청에 전화해 줘', '둘째 딸': '둘째 딸한테 전화해 줘', 활동지원사님: '활동지원사님한테 전화 걸어 줘', 서울대병원: '서울대병원에 전화 걸어 줘', 아빠: '아빠한테 전화 한 통 해 줘' };
  for (const [w, l] of Object.entries(who)) for (const t of l.split('|')) { const r = wants(t); assert.equal(r?.do, 'call', t); assert.equal(r.who, w, t); assert.equal(r.num, null, t); }
  for (const t of ['전화 좀 걸어 줘', '전화할래', '전화하고 싶어', '전화 걸어 줘']) { const r = wants(t); assert.equal(r?.do, 'call', t); assert.equal(r.who, null, t); }
  for (const t of ['그 번호로 전화해 줘', '방금 온 번호로 전화해 줘', '그 사람한테 전화해 줘']) assert.equal(wants(t)?.that, true, t);
  const num = { '01012345678': '010-1234-5678로 전화해 줘|010 1234 5678 전화해 줘|01012345678에 전화 걸어 줘|공일공 일이삼사 오육칠팔로 전화해 줘|010-1234-5678로 전화|공일공에 일이삼사에 오육칠팔로 전화 걸어 줘|010.1234.5678로 전화 걸어 줘|전화번호 010-1234-5678로 전화해 줘|+82 10-1234-5678로 전화해 줘|0 1 0 1 2 3 4 5 6 7 8로 전화해 줘|엄마 번호는 010-1234-5678로 전화해 줘', 16004477: '1600-4477에 전화해 줘', 114: '114에 전화해 줘|일일사에 전화해 줘', '021234567': '02-123-4567로 전화 걸어 줘', '0311234567': '031-123-4567번으로 전화해 줘', 129: '129에 전화 연결해 줘' };
  for (const [n, l] of Object.entries(num)) for (const t of l.split('|')) { const r = wants(t); assert.equal(r?.do, 'call', t); assert.equal(r.num, n, t); assert.ok(!r.bad, t); }
  for (const t of ['010-1234-567로 전화해 줘', '010-1234-56789로 전화해 줘', '12345로 전화해 줘']) assert.equal(wants(t)?.bad, true, t);
  for (const t of ['내일 3시에 엄마한테 전화해 줘', '10분 뒤에 엄마한테 전화해 줘', '이따 엄마한테 전화해 줘', '세 시에 딸한테 전화해 줘', '저녁에 엄마한테 전화해 줘', '나중에 엄마한테 전화해 줘', '회의 끝나면 전화해 줘']) assert.ok(wants(t)?.later, t);
  for (const [t, o] of [['딸이랑 영상 통화하고 싶어', '영상 통화'], ['엄마한테 카톡으로 전화해 줘', '카카오톡 전화'], ['카톡으로 엄마한테 전화해 줘', '카카오톡 전화']]) assert.equal(wants(t)?.other, o, t);
  assert.ok(good('01012345678') && good('16004477') && good('114') && good('021234567') && !good('0101234567') && !good('12345'));
  assert.equal(spell('16004477'), '1 6 0 0, 4 4 7 7'); assert.equal(spell('0311234567'), '0 3 1, 1 2 3, 4 5 6 7'); assert.equal(spell('01012345678'), null, '휴대폰 번호는 소리 내지 않는다');
});
test('문자, 택시, 버스와 길, 방의 불을 알아듣는다', () => {
  for (const [t, n, w] of [['010-1234-5678로 지금 간다고 문자 보내 줘', '01012345678', '지금 간다'], ['010-1234-5678에 문자 보내 줘', '01012345678', null], ['01012345678로 문자 써 줘', '01012345678', null], ['문자로 010-1234-5678에 늦는다고 보내 줘', '01012345678', '늦는다'], ['공일공 일이삼사 오육칠팔로 문자 보내 줘', '01012345678', null]]) { const r = wants(t); assert.equal(r?.do, 'sms', t); assert.equal(r.num, n, t); assert.equal(r.text, w, t); }
  for (const [t, w] of [['엄마한테 문자 써 줘', '엄마'], ['문자 써 줘', null], ['딸한테 문자 좀 써 줘', '딸'], ['문자 쓰고 싶어', null]]) { const r = wants(t); assert.equal(r?.do, 'sms', t); assert.equal(r.who, w, t); }
  for (const t of ['복지콜 불러 줘', '복지콜에 전화해 줘', '택시 불러 줘', '택시 좀 불러 줘', '콜택시 불러 줘', '장애인 콜택시 불러 줘', '택시 불러 줘 집으로', '택시 잡아 줘', '장콜 불러 줘', '택시 부르고 싶어', '복지콜로 전화 걸어 줘', '콜택시 전화해 줘', '택시 한 대 불러 줘', '복지콜 좀 불러 줄래']) { assert.equal(wants(t)?.do, 'taxi', t); assert.ok(!wants(t).tell, t); }
  for (const t of ['복지콜 번호 알려 줘', '복지콜 전화번호 뭐야', '장애인 콜택시 전화번호 알려 줘']) assert.equal(wants(t)?.tell, true, t);
  for (const t of ['버스 언제 와', '버스 언제 와요', '62-1번 버스 언제 와', '지하철 언제 와', '버스 몇 분 남았어', '버스 도착 시간 알려 줘', '여기 버스 언제 와', '119번 버스 언제 와', '버스 정류장 어디야', '근처 지하철역 어디야', '길 안내해 줘', '버스 어디쯤 왔어', '버스 언제 오는지 알려 줘']) assert.equal(wants(t)?.do, 'near', t);
  for (const [t, w] of [['강남역 가는 길 알려 줘', '강남역'], ['강남역 어떻게 가', '강남역'], ['강남역은 어떻게 가', '강남역'], ['강남역까지 길 안내해 줘', '강남역'], ['서울대병원 가는 길 알려 줘', '서울대병원'], ['강남역 가는 버스 알려 줘', '강남역'], ['시청역까지 걸어서 가는 길 알려 줘', '시청역'], ['종로3가 어떻게 가', '종로3가'], ['집에 가는 길 알려 줘', null]]) { const r = wants(t); assert.equal(r?.do, 'way', t); assert.equal(r.to, w, t); }
  for (const t of ['불 켜져 있어?', '방에 불 켜져 있어?', '불 꺼져 있어?', '불 켜졌어?', '불 껐는지 봐 줘', '거실 불 켜져 있어?', '방이 어두워?', '방이 밝아?', '여기 어두워?', '불 껐어?', '집에 불 켜져 있어?', '지금 밝아?', '지금 어두워', '어두워?']) assert.equal(wants(t)?.do, 'light', t); for (const t of ['어두워', '밝아', '화면이 어두워', '지금 화면 어두워?', '지금 마음이 어두워']) assert.notEqual(wants(t)?.do, 'light', t);
  assert.equal(gil(null), 'https://gildongmu.dodoplanet.space/ko?panel=nearby'); assert.equal(gil('강남역'), `https://gildongmu.dodoplanet.space/ko?q=${encodeURIComponent('강남역')}`);
  assert.equal(taxi('서울').num, '16004477'); assert.equal(taxi('수원').num, '16660420'); assert.equal(taxi('부산'), null, '확인하지 못한 번호는 말하지 않는다');
});
test('버스와 길: 앞뒤의 사정을 떼고 갈 곳 이름만 남긴다. 이름이 아닌 곳은 AI에게 맡긴다', () => {
  for (const t of ['근처 버스 알려 줘', '주변 버스 알려 줘', '근처 버스 정보 알려 줘', '근처 버스 뭐 있어', '지금 오는 버스 뭐야', '근처에 오는 버스 알려 줘', '무슨 버스 와', '몇 번 버스 와', '여기 무슨 버스 와?', '근처 지하철 알려 줘', '길 알려 줘', '지하철역 어떻게 가', '가까운 버스 정류장 어떻게 가', '집 앞 버스 알려 줘']) assert.equal(wants(t)?.do, 'near', t);
  for (const [t, w] of [['가는 길 알려 줘', null], ['빨리 가는 길 알려 줘', null], ['강남역 가야 되는데 어떻게 가', '강남역'], ['강남역 가야 돼 길 알려 줘', '강남역'], ['혼자 병원 가야 하는데 어떻게 가', '병원'], ['비 오는데 시청역까지 어떻게 가', '시청역'], ['강남역 가려고 하는데 어떻게 가', '강남역'], ['서울대병원에 가고 싶은데 어떻게 가', '서울대병원'], ['내일 수원시청 가야 되는데 어떻게 가', '수원시청'], ['강릉 바다 가려면 어떻게 가', '강릉 바다']]) { const r = wants(t); assert.equal(r?.do, 'way', t); assert.equal(r.to, w, t); }
  for (const [t, w] of [['엄마 집 가는 길 알려 줘', '엄마 집'], ['우리 딸 집에 어떻게 가', '딸 집'], ['친정 가는 길 알려 줘', '친정'], ['집으로 돌아가는 길 알려 줘', '집'], ['우리 집 가는 길 알려 줘', '집']]) { const r = wants(t); assert.equal(r?.do, 'way', t); assert.equal(r.to, null, t); assert.equal(r.mine, w, t); }
  for (const [t, d] of [['엄마한테 전화해 줄 수 있어?', 'call'], ['엄마에게 전화를 해 주시겠어요?', 'call'], ['복지콜 불러 줄 수 있어?', 'taxi'], ['강남역 가는 길 알려 줄 수 있어요?', 'way']]) assert.equal(wants(t)?.do, d, t);
  for (const t of ['딸이 보낸 주소로 가는 길 알려 줘', '엄마가 보내 준 주소로 어떻게 가', '약속 장소로 가는 길 알려 줘', '엄마가 말한 곳 어떻게 가', '강남역에 있는 병원 가는 길 알려 줘', '월요일마다 가는 버스 알려 줘', '이 버스 몇 번이야', '무슨 버스 타야 돼', '내일 오는 버스 알려 줘']) assert.equal(wants(t), null, t);
  for (const t of ['이동지원센터 전화해 줘', '교통약자 이동지원센터에 전화해 줘', '장애인 생활이동지원센터 전화해 줘']) assert.equal(wants(t)?.do, 'taxi', t);
});
test('다른 말이 섞인 전화 부탁은 AI가 받는다. AI가 없으면 누구에게 걸지 여쭌다', async () => {
  for (const t of ['식당 전화번호 찾아서 전화해 줘', '화면에 있는 전화번호로 전화해 줘', '두부 사는 거 기억해 주고 딸한테 전화해 줘']) {
    const { p, m, did } = await mk(), got = brain(m, ['open_outside', { what: 'call', to: '02-345-6789', who: '한우식당' }]); await say(m, t); assert.equal(got.length, 1, t); assert.match(p.all(), /한우식당, 0 2, 3 4 5, 6 7 8 9번으로 전화 화면을 열까요\?/); await say(m, '아니요'); assert.deepEqual(did, []);
    const b = await mk(); await say(b.m, t); assert.match(b.p.all(), /누구에게 전화할까요\?/, t); await say(b.m, '그만');
  }
});
test('뭐라고 보낼지 여쭌 뒤에 하신 말은 전화 부탁이 아니라 보낼 글이다', async () => {
  const { p, m, did } = await mk({ share: async () => true }); await all(m, '엄마한테 문자 써 줘', '도착하면 전화해 줘'); assert.deepEqual(did, [['pick'], ['sms', '01012345678', '도착하면 전화해 줘']]); assert.doesNotMatch(p.all(), /누구에게 전화할까요|전화 화면/);
});
test('비슷하지만 다른 말은 가로채지 않는다', () => {
  for (const t of ['엄마한테 전화했다고 카톡 보내 줘', '소방서 전화번호 알려 줘', '112에 전화하면 돈 들어?', '전화 끊어 줘', '전화 받아 줘', '전화 왔어?', '전화 앱 열어 줘', '엄마한테 전화하라고 알려 줘', '엄마한테 전화 왔어?', '내가 전화할게', '엄마가 전화했어', '딸한테 전화하라고 보내 줘', '전화 요금 얼마야', '전화 안 돼', '전화하지 마', '엄마한테 전화하지 마', '다시 전화해야 되나', '엄마한테 전화해야 하나', '엄마한테 전화해야 할까', '엄마한테 전화해서 늦는다고 말해 줘', '전화', '스피커폰으로 전화해 줘', '전화번호 알려 줘', '점자 도서관 전화번호 찾아 줘', '은행에서 전화 왔어', '보이스피싱 전화 같아', '문자 읽어 줘', '문자 지워 줘', '문자 보내 줘', '엄마한테 지금 간다고 문자 보내 줘', '택시비 얼마야', '택시 어디까지 왔어', '카카오택시 열어 줘', '택시 예약 취소해 줘', '장애인 콜택시 신청 방법 알려 줘', '버스 왔어', '지하철이 안 와', '고속버스 언제 와', '버스표 예매해 줘', '기차 언제 와', '택배 언제 와', '부산 가는 길 알려 줘', '부산 가는 기차 찾아 줘', '서울역에서 강남역 가는 길 알려 줘', '화장실 가는 길 알려 줘', '불 꺼 줘', '불 켜 줘', '화면이 어두워', '불이야', '불났어', '불고기 만드는 법 알려 줘', '눈이 어두워', '엄마 전화번호 알려 줘', '010-1234-5678 저장해 줘', '내 번호는 010-1234-5678이야', '부재중 전화 있어', '복지콜이 뭐야', '강남역 맛집 찾아 줘', '강남역 몇 시까지 해', '이거 어떻게 써', '사이가 어떻게 가', '인생이 어떻게 가', '시간이 어떻게 가는지 모르겠어', '전화 연결이 안 돼', '회의 통화 요약해 줘', '엄마 목소리로 전화해 줘', '이 번호 스팸이야 010-1234-5678', '일이삼사오', '밥 먹고 전화할게', '길동무가 뭐야', '약국 어디야', '살아가는 법 알려 줘', '설정으로 가는 법 알려 줘']) assert.equal(wants(t), null, t);
});
test('기기에 그 화면이 없으면 받지 않는다. 웹 버전은 걸기 버튼만 드린다', async () => {
  for (const t of ['엄마한테 전화해 줘', '복지콜 불러 줘', '버스 언제 와', '불 켜져 있어?', '문자 써 줘']) assert.equal(wants(t, {}), null, t);
  const web = { outside: { tel: true }, openUrl: async () => {} }; assert.equal(wants('010-1234-5678로 전화해 줘', web)?.do, 'call'); assert.equal(wants('문자 써 줘', web), null); assert.equal(wants('불 켜져 있어?', web), null);
  const { p, m, did } = await mk({ kind: 'web', lite: true, link: true, eyes: null, alarms: null, outside: { tel: true } });
  await all(m, '010-1234-5678로 전화해 줘'); assert.deepEqual(p.events.filter((e) => e.type === 'link').map((e) => [e.label, e.url]), [['전화 걸기', 'tel:01012345678']]); assert.match(p.all(), /화면의 전화 걸기 버튼을 누르시면 걸려요/);
  p.clear(); await all(m, '엄마한테 전화해 줘'); assert.match(p.all(), /연락처를 볼 수 없어요\. 전화할 번호를 말씀해 주세요/); await all(m, '그만');
  p.events.length = 0; p.clear(); await all(m, '119 불러 줘'); assert.equal(p.events.find((e) => e.type === 'link')?.url, 'tel:119'); assert.match(p.all(), /1 1 9에 전화 걸기 버튼을 누르세요/); assert.deepEqual(did, []);
});

test('번호로 전화: 어떻게 걸리는지 먼저 말하고, 번호를 채운 전화 화면을 연다. 스스로 걸지 않는다', async () => {
  const { p, m, did } = await mk(); await all(m, '1600-4477에 전화해 줘'); assert.deepEqual(did, [['dial', '16004477']]);
  assert.equal(p.before, '1 6 0 0, 4 4 7 7번으로 전화 화면을 열게요. 통화 버튼을 누르시면 걸려요.'); assert.equal(p.all(), p.before, '연 뒤에는 말하지 않는다');
  p.clear(); did.length = 0; await all(m, '010-1234-5678로 전화해 줘'); assert.deepEqual(did, [['dial', '01012345678']]); assert.equal(p.all(), '말씀하신 번호로 전화 화면을 열게요. 통화 버튼을 누르시면 걸려요.', '휴대폰 번호는 소리 내지 않는다');
});
test('이름으로 전화: 연락처에서 고르시게 하고, 고르신 이름을 말한 뒤 연다', async () => {
  const { p, m, did } = await mk(); await all(m, '엄마한테 전화해 줘'); assert.deepEqual(did, [['pick'], ['dial', '01012345678']]);
  assert.equal(p.spoken[0], '저는 연락처를 볼 수 없어서, 받는 분은 직접 고르셔야 해요. 연락처가 열리면 엄마를 찾아 고르세요.'); assert.equal(p.before, '엄마를 고르셨어요. 전화 화면을 열게요. 통화 버튼을 누르시면 걸려요.');
  p.clear(); await all(m, '딸한테 전화해 줘'); assert.equal(p.spoken[0], '연락처가 열리면 딸을 찾아 고르세요.', '긴 설명은 처음 한 번만');
  const kept = JSON.stringify(await Promise.all(['out.pick', 'about', 'memory', 'last'].map((k) => p.store.get(k)))); assert.doesNotMatch(kept, /엄마|0101234/, '고르신 이름과 번호를 적어 두지 않는다');
  const x = await mk({ pick: null }); await all(x.m, '엄마한테 전화해 줘'); assert.deepEqual(x.did, [['pick']]); assert.match(x.p.spoken.at(-1), /고르지 않으셔서 전화 화면은 열지 않았어요/);
  const y = await mk({ pick: false }); await all(y.m, '엄마한테 전화해 줘'); assert.match(y.p.spoken.at(-1), /연락처를 열지 못했어요\. 번호를 말씀하시면/);
});
test('번호가 하나 빠졌거나 누구인지 모르면 여쭌다. 엉뚱한 분께 걸지 않는다', async () => {
  const { p, m, did } = await mk(); await all(m, '010-1234-567로 전화해 줘'); assert.match(m.pending.question, /번호가 모자라거나 더 있어요/); await all(m, '010-1234-5678'); assert.deepEqual(did, [['dial', '01012345678']]);
  did.length = 0; await all(m, '전화 걸어 줘'); assert.match(m.pending.question, /누구에게 전화할까요/); await all(m, '엄마요'); assert.deepEqual(did, [['pick'], ['dial', '01012345678']]);
  did.length = 0; p.clear(); await all(m, '전화 걸어 줘', '아니'); assert.deepEqual(did, []); assert.match(p.all(), /하지 않을게요/);
  p.clear(); await all(m, '전화 걸어 줘', '지금 몇 시야'); await until(() => /오후 2시/.test(p.all())); assert.deepEqual(did, [], '다른 부탁을 하시면 그것을 한다');
  p.clear(); await all(m, '그 번호로 전화해 줘'); assert.match(m.pending.question, /어느 번호인지 제가 몰라요/); await all(m, '그만'); assert.equal(m.pending, null);
});
test('전화 화면을 못 열면 열었다고 하지 않고, 못 하는 전화는 못 한다고 먼저 말한다', async () => {
  const { p, m } = await mk({ ok: false }); await all(m, '114에 전화해 줘'); assert.match(p.spoken.at(-1), /전화 화면을 열지 못했어요/);
  const x = await mk(); await all(x.m, '엄마한테 카톡으로 전화해 줘'); assert.match(x.p.spoken[0], /^카카오톡 전화는 제가 열지 못해서, 보통 전화로 할게요/); assert.equal(x.did.at(-1)[0], 'dial');
});
test('때맞춰 걸어 달라시면, 못 한다고 하고 그때 알려 드린다', async () => {
  const { p, m, did, list } = await mk(); await all(m, '내일 3시에 엄마한테 전화해 줘'); assert.match(m.pending.question, /^시간에 맞춰 전화를 걸어 드리지는 못해요\. 대신 내일 오후 3시에 엄마한테 전화하라고 알려 드릴까요\?/); await all(m, '네'); assert.equal(list.length, 1); assert.match(list[0].say, /엄마한테 전화/); assert.deepEqual(did, []);
  p.clear(); await all(m, '이따 엄마한테 전화해 줘'); assert.match(m.pending.question, /못해요\. 대신 그때 알려 드릴 수 있어요\. 몇 시에 알려 드릴까요/); await all(m, '일곱 시'); assert.match(m.pending?.question ?? '', /오후 7시에 엄마한테 전화하라고 알려 드릴까요/); await all(m, '네'); assert.equal(list.length, 2);
});
test('119와 112: 무엇을 하는 중이든 여쭙지도 기다리지도 않고 전화 화면부터 열고, 한 문장만 말한다', async () => {
  for (const [t, n] of [['119 불러 줘', '119'], ['불이야', '119'], ['경찰 불러 줘', '112'], ['119에 전화해 줘', '119']]) { const { p, m, did } = await mk(); await all(m, t); assert.deepEqual(did.map((x) => x.slice(0, 2)), [['sos', n]], t); assert.equal(p.before, '', '말하기 전에 연다'); assert.deepEqual(p.spoken, [`${n.split('').join(' ')}를 눌러 두었으니, 통화 버튼만 누르세요.`], t); }
  const { p, m, did } = await mk(); await all(m, '엄마한테 문자 써 줘'); assert.ok(m.pending, '여쭙는 중'); p.clear(); await all(m, '119 불러 줘'); assert.equal(did.at(-1)[0], 'sos'); assert.equal(m.pending, null); assert.deepEqual(p.spoken, ['1 1 9를 눌러 두었으니, 통화 버튼만 누르세요.'], '멈췄다는 말로 늦추지 않는다');
  const x = await mk({ ok: false }); await all(x.m, '119 불러 줘'); assert.match(x.p.all(), /전화 화면을 열지 못했어요\. 휴대폰의 전화 앱에서 1 1 9를 누르시거나, 옆에 계신 분께/);
  const y = await mk({ reader: { on: () => true, hold: async () => true, quiet: async () => true } }); await all(y.m, '119 불러 줘'); await until(() => y.p.events.some((e) => e.type === 'focus')); assert.equal(y.p.events.find((e) => e.type === 'focus').keep, true, '전화 화면이 덮으면, 돌아오셨을 때 다시 읽는다'); assert.match(y.did[0][2], /통화 버튼만/, '화면 낭독기가 전화 화면 위에서도 읽게 글을 함께 넘긴다');
  y.p.events.length = 0; await all(y.m, '지금 몇 시야'); await until(() => y.p.events.some((e) => e.type === 'focus')); assert.equal(y.p.events.find((e) => e.type === 'focus').keep, undefined, '다음 말까지 되풀이하지 않는다');
});
test('화면 낭독기를 쓰시면 안내를 다 읽은 다음에 연다. 그 사이 그만이라고 하시면 열지 않는다', async () => {
  const quiet = []; const reader = { on: () => true, hold: async () => true, quiet: () => new Promise((r) => quiet.push(r)) };
  const { m, did } = await mk({ reader }); m.hear('1600-4477에 전화해 줘'); await until(() => quiet.length === 1); await wait(20); assert.deepEqual(did, []); quiet.pop()(true); await until(() => did.length === 1); assert.equal(did[0][0], 'dial'); assert.equal(m.out, true, '전화 화면이 앞에 있는 동안 마이크를 다시 켜지 않는다');
  const x = await mk({ reader }); quiet.length = 0; x.m.hear('1600-4477에 전화해 줘'); await until(() => quiet.length === 1); await x.m.hear('그만'); quiet.forEach((f) => f(true)); await wait(40); assert.deepEqual(x.did, []);
});
test('문자: 쓸 글을 읽어 드리고, 받는 분을 고르시게 한 뒤 문자 화면을 연다. 보냈다고 하지 않는다', async () => {
  const { p, m, did } = await mk(); await all(m, '010-1234-5678로 지금 간다고 문자 보내 줘'); assert.deepEqual(did, [['sms', '01012345678', '지금 간다']]); assert.equal(p.all(), '지금 간다, 이렇게 써서 말씀하신 번호로 문자 화면을 열게요. 보내기 버튼을 누르셔야 보내져요.');
  did.length = 0; p.clear(); await all(m, '엄마한테 문자 써 줘'); assert.match(m.pending.question, /엄마에게 뭐라고 보낼까요/); await all(m, '늦는다고 해'); assert.deepEqual(did, [['pick'], ['sms', '01012345678', '늦는다']]); assert.match(p.before, /^엄마를 고르셨어요\. 문자 화면을 열게요\. 보내기 버튼을 누르셔야 보내져요\.$/); assert.doesNotMatch(p.all(), /보냈어요/);
  did.length = 0; p.clear(); await all(m, '010-1234-5678로 카톡 보내 줘'); assert.match(m.pending.question, /카카오톡은 전화번호로 보낼 수 없어요\. 문자로 보낼까요/); await all(m, '아니요'); assert.deepEqual(did, []); assert.match(p.all(), /보내지 않았어요/);
  const x = await mk({ pick: null }); await all(x.m, '엄마한테 문자 써 줘', '지금 가'); assert.match(x.p.spoken.at(-1), /아무것도 보내지 않았어요/);
});
test('이름으로 문자: 기본판에서도, 온 문자가 없어도 쓸 수 있다. 온 문자가 있으면 거기에 답장한다', async () => {
  const { p, m, did } = await mk({ share: async (...a) => { did.push(['share', ...a]); return false; } }); await all(m, '엄마한테 지금 간다고 문자 보내 줘'); assert.deepEqual(did, [['pick'], ['sms', '01012345678', '지금 간다']]); assert.match(p.spoken[0], /^지금 간다, 이렇게 써 둘게요\. .*연락처가 열리면 엄마를 찾아 고르세요/);
  did.length = 0; p.clear(); await all(m, '문자 보내 줘'); assert.match(m.pending.question, /누구에게 문자를 보낼까요/); await all(m, '딸'); assert.match(m.pending.question, /딸에게 뭐라고 보낼까요/); await all(m, '지금 가'); assert.deepEqual(did, [['pick'], ['sms', '01012345678', '지금 가']]);
  did.length = 0; p.clear(); await all(m, '엄마한테 지금 간다고 카톡 보내 줘', '네'); assert.match(m.pending.question, /카카오톡이 없어요\. 대신 문자로 보낼까요/); await all(m, '네'); assert.deepEqual(did.map((x) => x[0]), ['share', 'pick', 'sms']);
  p.clear(); await all(m, '문자 읽어 줘'); assert.match(p.all(), /^말로 기본판이라 온 문자를 대신 읽지 못해요\. 앱을 열면 톡백으로 들으실 수 있어요\. 문자 앱을 열어 드릴까요\?/);
  const sent = [], talk = { id: 's', app: '메시지', kind: 'sms', who: '엄마', group: false, fresh: true, canReply: true, items: [{ from: '엄마', text: '어디니', time: AT - 60000 }] }, L = (on, l) => ({ ready: async () => on, list: async () => l, reply: async (id, x) => { sent.push([id, x]); return true; }, openSettings: async () => { did.push(['settings']); } });
  const a = await mk({ full: true, messages: L(true, []) }); await all(a.m, '엄마한테 지금 간다고 문자 보내 줘'); assert.deepEqual(a.did.map((x) => x[0]), ['pick', 'sms'], '온 문자가 없을 때');
  const b = await mk({ full: true, messages: L(false, []) }); await all(b.m, '엄마한테 지금 간다고 문자 보내 줘'); assert.deepEqual(b.did.map((x) => x[0]), ['pick', 'sms'], '알림 권한이 없을 때');
  const c = await mk({ full: true, messages: L(true, [talk]) }); await all(c.m, '엄마한테 지금 간다고 문자 보내 줘'); assert.match(c.m.pending.question, /엄마에게 문자로, 지금 간다, 이렇게 보낼까요/); await all(c.m, '네'); assert.deepEqual(sent, [['s', '지금 간다']]); assert.deepEqual(c.did, []);
});
test('택시: 서울과 경기의 확인한 번호만 말하고, 모르는 곳은 모른다고 한다', async () => {
  const { p, m, did } = await mk(); await all(m, '복지콜 불러 줘'); assert.deepEqual(did, [['dial', '16004477']]); assert.equal(p.before, '서울 시각장애인 복지콜은 1 6 0 0, 4 4 7 7번이에요. 먼저 등록하신 분만 부를 수 있어요. 전화 화면을 열게요. 통화 버튼을 누르시면 걸려요.');
  did.length = 0; p.clear(); await all(m, '택시 불러 줘'); assert.match(m.pending.question, /어디에 사세요/); await all(m, '수원이요'); assert.deepEqual(did, [['dial', '16660420']]); assert.match(p.before, /^경기도 교통약자 콜택시는 1 6 6 6, 0 4 2 0번이에요\. 전화 화면을/);
  const x = await mk(); await all(x.m, '콜택시 불러 줘', '부산'); assert.deepEqual(x.did, []); assert.match(x.p.all(), /부산의 장애인 콜택시 번호는 제가 아직 몰라요/); await say(x.m, '아니요'); assert.deepEqual(x.did, []); x.p.clear(); await all(x.m, '복지콜 번호 알려 줘'); assert.deepEqual(x.did, []); assert.match(x.p.all(), /1 6 0 0, 4 4 7 7번이에요/);
});
test('버스와 길: 계신 곳이 그 홈페이지로 간다고 처음 한 번 여쭙고, 할 일을 다 말한 뒤 연다', async () => {
  const { p, m, did } = await mk(); await all(m, '버스 언제 와'); assert.match(m.pending.question, /계신 곳의 위치와 찾으시는 곳 이름이 그 홈페이지로 가요\. 열어 드릴까요/); await all(m, '네'); assert.deepEqual(did, [['url', gil(null)]]); assert.equal(p.before, '길동무를 열게요. 위치를 물으면 허용을 누르고, 내 주변 버스 도착 정보 버튼을 누르세요. 말로로 돌아오시려면 뒤로 가세요.');
  did.length = 0; p.clear(); await all(m, '강남역 가는 길 알려 줘'); assert.deepEqual(did, [['url', gil('강남역')]]); assert.match(p.before, /목록에서 강남역을 고르고, 여기까지 길찾기 버튼을 누르면/);
  did.length = 0; await all(m, '집에 가는 길 알려 줘'); assert.match(m.pending.question, /집이 어디인지 제가 몰라요\. 가까운 역이나 건물 이름/); await all(m, '수원역이요'); assert.deepEqual(did, [['url', gil('수원역')]]);
  const x = await mk(); await all(x.m, '버스 언제 와', '아니요'); assert.deepEqual(x.did, []); await all(x.m, '버스 언제 와'); assert.ok(x.m.pending, '아니라고 하셨으면 다음에 또 여쭌다'); await all(x.m, '그만');
});
test('방의 불: 밝기를 재서 말하고, 낮에는 햇빛일 수 있다고 한다. 센서가 없으면 카메라로 본다', async () => {
  const night = new Date(2026, 11, 25, 22).getTime(); const { p, m, did } = await mk({ at: night }); await all(m, '불 켜져 있어?'); assert.deepEqual(did, [['light']]); assert.match(p.all(), /지금 계신 곳은 밝아요\. 불이 켜져 있는 것 같아요/);
  const x = await mk({ at: night, lux: 0 }); await all(x.m, '방에 불 껐는지 봐 줘'); assert.match(x.p.all(), /어두워요\. 불은 꺼져 있는 것 같아요/); const y = await mk({ lux: null }); await all(y.m, '방이 어두워?'); assert.equal(y.did.at(-1)[0], 'camera'); assert.match(y.p.all(), /밝아요\. 낮이라 햇빛일 수도 있어서/);
  assert.match(bright({ light: 30 }, night), /조금 어두워요/); assert.match(bright({ light: 10 }, night), /불은 꺼져 있는 것 같아요/); assert.match(bright({ lux: 20 }, night), /조금 어두워요/);
});
/** 시계 앱 흉내. set: 맞춰 둔 때들. dead: 알았다고 하고 맞추지 않는 시계 */
const clockApp = ({ set = [], dead = false, none = false, now = AT } = {}) => { const got = []; return { got, set, out: { clock: async (o) => { got.push(o); if (none) return false; if (dead) return true; const d = new Date(now); d.setHours(o.hour, o.minute, 0, 0); while (d.getTime() <= now || o.days && !o.days.includes(d.getDay() + 1)) d.setDate(d.getDate() + 1); set.push(d.getTime()); return true; }, nextAlarm: async () => (set.length ? Math.min(...set) : null), showAlarms: async () => { got.push('show'); return true; } } }; };
test('깨우는 알람은 휴대폰 시계 앱에 맞추고, 정말 맞춰졌는지 확인한 다음에만 맞췄다고 한다', async () => {
  const go = async (o, ...l) => { const k = clockApp(o), x = await mk({ out: k.out, ...(o?.more ?? {}) }); x.m.clockMs = 2; const q = []; for (const t of l) { await say(x.m, t); if (x.m.pending) q.push(x.m.pending.question); } return { ...x, k, q }; };
  { const { p, k, q, list } = await go({}, '내일 7시에 깨워 줘', '네'); assert.match(q[0], /^휴대폰 시계 앱에 내일 오전 7시 알람을 맞출까요\?/); assert.deepEqual(k.got, [{ hour: 7, minute: 0, days: null }]); assert.equal(list.length, 0, '말로 알림을 또 맞추지 않는다'); assert.match(p.spoken.at(-1), /^맞췄어요\. 내일 오전 7시에 휴대폰 시계 앱 알람이 울려요\. 끄거나 지우는 것은 시계 앱에서 하시면 돼요\.$/); }
  for (const [t, w, d] of [['일곱 시 알람 맞춰 줘', '오늘 오후 7시', null], ['알람 7시로 맞춰 줘', '오늘 오후 7시', null], ['매일 아침 7시에 깨워 줘', '매일 오전 7시', [1, 2, 3, 4, 5, 6, 7]], ['평일 아침 6시 반 알람 맞춰 줘', '평일마다 오전 6시 30분', [2, 3, 4, 5, 6]], ['월요일마다 7시에 깨워 줘', '매주 월요일 오전 7시', [2]], ['30분 뒤에 깨워 줘', '오늘 오후 2시 30분', null]]) { const { k, q, p } = await go({}, t, '맞춰 줘'); assert.ok(q[0].startsWith(`휴대폰 시계 앱에 ${w} 알람을 맞출까요?`), `${t}: ${q[0]}`); assert.deepEqual(k.got[0].days, d, t); assert.match(p.spoken.at(-1), /^맞췄어요/, t); }
  { const { k, q } = await go({}, '내일 7시에 깨워 줘', '아니 여덟 시로', '네'); assert.match(q[1], /내일 오전 8시 알람을 맞출까요/); assert.equal(k.got[0].hour, 8); }
  { const { k, p } = await go({}, '내일 7시에 깨워 줘', '아니요'); assert.deepEqual(k.got, []); assert.match(p.spoken.at(-1), /맞추지 않았어요/); }
  { const { p, q, list, m } = await go({ dead: true }, '내일 7시에 깨워 줘', '네'); assert.match(q[1], /^시계 앱에 알람을 맞추지 못했어요\. 대신 말로 알림으로, 내일 오전 7시에 일어나시라고 깨워 드릴까요\? 알람처럼 계속 울리지 않고, 알림 소리가 한 번 나요/); assert.doesNotMatch(p.all(), /맞췄어요/, '확인하지 못한 것을 됐다고 하지 않는다'); await all(m, '네'); assert.equal(list.length, 1); }
  { const { q } = await go({ none: true }, '내일 7시에 깨워 줘', '네'); assert.match(q[1], /시계 앱에 알람을 맞추지 못했어요/); }
  { const { p } = await go({ set: [AT + 3600000] }, '내일 7시에 깨워 줘', '네'); assert.match(p.spoken.at(-1), /맞춰 달라고 했어요\. 그런데 그보다 먼저 울리는 알람이 있어서, 잘 맞춰졌는지는 확인하지 못했어요/); }
  { const { p, k } = await go({ set: [new Date(2026, 11, 26, 7).getTime()] }, '내일 7시에 깨워 줘', '네'); assert.match(p.spoken.at(-1), /이미 맞춰져 있어요/); assert.deepEqual(k.got, []); }
});
test('시계 앱으로 안 되는 것과 할 일이 있는 것은 말로 알림이고, 다르게 울린다고 말한다', async () => {
  const k = clockApp(), { p, m, list } = await mk({ out: k.out }); m.clockMs = 2;
  await all(m, '모레 7시에 깨워 줘'); assert.match(m.pending.question, /^시계 앱에는 하루 안에 시작하는 알람만 맞출 수 있어요\. 대신 말로 알림으로, 모레 오전 7시에 일어나시라고 깨워 드릴까요\? 알람처럼 계속 울리지 않고/); await all(m, '네'); assert.equal(list.length, 1);
  await all(m, '7시에 약 먹으라고 알람 맞춰 줘'); assert.match(m.pending.question, /오늘 오후 7시에 약 드시라고|오늘 오후 7시에 약 먹으라고/); assert.match(m.pending.question, /알람처럼 계속 울리지 않고, 알림 소리가 한 번 나요/); await all(m, '네'); assert.equal(list.length, 2);
  await all(m, '10분 뒤에 알려 줘'); assert.doesNotMatch(m.pending.question, /알람처럼/); await all(m, '네'); await all(m, '10분 타이머 맞춰 줘'); await all(m, '아니요'); assert.deepEqual(k.got, []); assert.doesNotMatch(p.all(), /시계 앱에 .*맞출까요/);
});
test('시계 앱의 알람: 다음 것이 언제인지 말하고, 지우거나 바꾸는 것은 시계 앱을 열어 드린다', async () => {
  const k = clockApp({ set: [new Date(2026, 11, 26, 6, 30).getTime()] }), { p, m, list } = await mk({ out: k.out });
  await all(m, '내 알람 몇 시야'); assert.equal(p.all(), '말로에 맞춰 둔 알림은 없어요. 시계 앱의 다음 알람은 내일 오전 6시 30분이에요.');
  { const x = await mk({ kind: 'android', alarms: { list: async () => ({ list: [] }) }, outside: { nextAlarm: async () => null, clock: async () => true, showAlarms: async () => true } }); await all(x.m, '내 알람 몇 시야'); assert.equal(x.p.all(), '말로에 맞춰 둔 알림은 없어요. 시계 앱에도 울릴 알람이 없어요.'); }
  p.clear(); await all(m, '알람 지워 줘'); assert.match(m.pending.question, /시계 앱의 다음 알람은 내일 오전 6시 30분이에요\. 시계 앱의 알람은 제가 지울 수 없어요\. 시계 앱을 열어 드릴까요/); await all(m, '네'); assert.deepEqual(k.got, ['show']); assert.match(p.spoken.at(-1), /목록에서 알람을 골라 끄거나 지우시면 돼요/);
  k.got.length = 0; await all(m, '알람 8시로 바꿔 줘'); assert.match(m.pending.question, /제가 바꿀 수 없어요/); await all(m, '아니요'); assert.deepEqual(k.got, []);
  list.push({ id: 1, at: AT + 6 * 3600000, every: null, say: '약 드실 시간이에요.' }); p.clear(); await all(m, '약 알람 지워 줘'); assert.match(m.pending.question, /약 드시라고 알려 드리는 알림을 지울까요/, '말로에 있는 것은 말로가 지운다'); await all(m, '아니요'); await all(m, '6시 반 알람 지워 줘'); assert.match(m.pending.question, /시계 앱을 열어 드릴까요/); await all(m, '아니요'); await all(m, '알림 지워 줘'); assert.match(m.pending.question, /약 드시라고/); await all(m, '아니요');
  k.set.length = 0; list.length = 0; p.clear(); await all(m, '알람 지워 줘'); assert.equal(p.all(), '말로에 맞춰 둔 알림은 없어요. 시계 앱에도 울릴 알람이 없어요.');
});
test('휴대폰이 무음이거나 진동이면, 말로 알림이 어떻게 오는지 사실대로 말한다', async () => {
  for (const [r, w] of [['silent', /지금 휴대폰이 무음이에요\. 그때도 무음이면 소리도 진동도 없으니, 소리를 켜 두세요/], ['vibrate', /지금 휴대폰이 진동이에요\. 그때도 진동이면 소리 없이 진동만 와요/], ['dnd', /방해 금지가 켜져 있어요/]]) { const { p, m } = await mk({ alarms: { list: async () => ({ list: [] }), add: async () => ({ exact: true, allowed: true, ringer: r }) } }); await all(m, '10분 뒤에 약 먹으라고 알려 줘', '네'); assert.match(p.all(), w, r); }
  const { p, m } = await mk({ alarms: { list: async () => ({ list: [] }), add: async () => ({ exact: true, allowed: true, ringer: 'normal' }) } }); await all(m, '10분 뒤에 약 먹으라고 알려 줘', '네'); assert.doesNotMatch(p.all(), /무음|진동/);
});
test('앱을 못 찾으면 비슷한 이름을 권하고, 고르신 것을 연다', async () => {
  const go = async (list, over = {}) => { const opened = [], x = await mk({ apps: async () => list.map((name) => ({ name })), openApp: async (n) => { if (!list.includes(n)) return null; opened.push(n); return n; }, ...over }); return { ...x, opened }; }, L = ['KB스타뱅킹', '신한 슈퍼SOL', '카카오톡', '유튜브', '토스'];
  { const { m, opened, p } = await go(L); await all(m, '은행 앱 열어 줘'); assert.equal(m.pending.question, '은행 앱은 KB스타뱅킹, 신한 슈퍼SOL, 토스예요. 어느 것을 열까요?'); assert.deepEqual(p.events.filter((e) => e.type === 'ask').at(-1).choices, ['KB스타뱅킹', '신한 슈퍼SOL', '토스']); assert.deepEqual(opened, [], '짐작해서 열지 않는다'); await all(m, '신한'); assert.deepEqual(opened, ['신한 슈퍼SOL']); assert.match(p.spoken.at(-1), /신한 슈퍼SOL을 열었어요/); }
  for (const [a, w] of [['두 번째 거', '신한 슈퍼SOL'], ['KB스타뱅킹', 'KB스타뱅킹'], ['마지막 거 열어 줘', '토스'], ['토스로 열어 줘', '토스'], ['유튜브', '유튜브']]) { const { m, opened } = await go(L); await all(m, '은행 열어 줘', a); assert.deepEqual(opened, [w], a); }
  for (const a of ['아니요', '됐어']) { const { m, opened, p } = await go(L); await all(m, '은행 열어 줘', a); assert.deepEqual(opened, [], a); assert.match(p.spoken.at(-1), /열지 않았어요/, a); }
  { const { m, opened, p } = await go(L); await all(m, '유투브 열어 줘'); assert.equal(m.pending.question.replace(/ 네, 아니요로.*/, ''), '유투브라는 앱은 없어요. 비슷한 이름으로 유튜브가 있어요. 열까요?'); await all(m, '네'); assert.deepEqual(opened, ['유튜브']); assert.match(p.spoken.at(-1), /유튜브를 열었어요/); }
  { const { m, p } = await go(L); await all(m, '멜론 열어 줘'); assert.equal(p.all(), '멜론이라는 앱을 찾지 못했어요. 휴대폰에 다른 이름으로 있을 수 있으니, 앱 이름을 그대로 말씀해 주세요.'); assert.ok(!m.pending); }
  { const { m, p } = await go(L); await all(m, '라디오 틀어 줘'); assert.match(p.all(), /^라디오를 들려주는 앱을 찾지 못했어요\. .*방송국 앱의 이름을 그대로 말씀해 주세요/); }
  { const { m, opened } = await go([...L, 'KBS KONG', 'SBS 고릴라']); await all(m, '라디오 틀어 줘'); assert.match(m.pending.question, /라디오를 들을 만한 앱은 KBS KONG, SBS 고릴라예요/); await all(m, '고릴라'); assert.deepEqual(opened, ['SBS 고릴라']); }
  { const { m, opened, p } = await go(L); await all(m, '유튜브 열어 줘'); assert.deepEqual(opened, ['유튜브']); assert.equal(p.all(), '유튜브를 열었어요.'); }
  { const { m, p } = await go(L, { apps: async () => { throw new Error('x'); } }); await all(m, '멜론 열어 줘'); assert.match(p.all(), /찾지 못했어요/); }
});
test('비슷한 앱 이름을 찾는다', () => {
  const L = ['KB스타뱅킹', '신한 슈퍼SOL', 'NH스마트뱅킹', 'SmartThings', '카카오톡', '카카오뱅크', '토스', '유튜브', '멜론', '네이버', '네이버 지도', '티맵', '배달의민족', '전화', 'Chrome', '삼성 인터넷'];
  assert.deepEqual(near('은행', L), ['KB스타뱅킹', '신한 슈퍼SOL', 'NH스마트뱅킹']); assert.deepEqual(near('신한은행', L), ['신한 슈퍼SOL']); assert.equal(near('유투브', L)[0], '유튜브'); assert.equal(near('네이버지도', L)[0], '네이버 지도'); assert.deepEqual(near('하나은행', L), []); assert.deepEqual(near('라디오', L), []);
});
test('웹 버전: 휴대폰에서만 전화 걸기 버튼을 드린다', () => assert.match(readFileSync(new URL('../ui/platform-web.js', import.meta.url), 'utf8'), /outside: \/Android\|iPhone\/\.test\(navigator\.userAgent\) \? \{ tel: true \} : undefined/));

// ── AI의 도구 open_outside: 인터넷에서 읽은 번호와 글일 수 있다. 무엇을 여는지 말하고 여쭌 뒤에만 연다 ──
import { toolsFor } from '../core/agent.js';
/** AI가 차례로 부를 도구. got: 그때마다 AI가 받은 대화 전체 */
const brain = (m, ...plan) => { const got = []; let n = 0; m.ai = { provider: 'gemini', p: { name: '구글' }, chat: async (msgs) => { got.push(JSON.stringify(msgs)); const [name, a] = plan[n++] ?? ['finish', { summary: '끝났어요.', private: false }]; return { content: null, tool_calls: [{ id: `c${n}`, type: 'function', function: { name, arguments: JSON.stringify(typeof a === 'function' ? a(msgs) : a) } }] }; } }; return got; };
const FIND = '수원시청에서 여권 만드는 법 찾아 보고 전화도 하게 해 줘';
test('AI 도구: 기기에서 되는 것만, 목록의 맨 끝에 있다', () => {
  const o = { dial() {}, sms() {}, pick() {} }, f = (p) => { const t = toolsFor(p, null).at(-1).function; return t.name === 'open_outside' ? t.parameters.properties.what.enum : null; }, a = { kind: 'android', outside: o, openUrl() {}, openApp() {} };
  assert.deepEqual(f(a), ['call', 'sms', 'way', 'app']); assert.deepEqual(f({ ...a, phone: { open() {} }, messages: {} }), ['call', 'sms', 'way'], '앱을 여는 도구가 따로 있으면 앱은 그 도구로 연다'); assert.deepEqual(f({ ...a, phone: { look() {} } }), ['call', 'sms', 'way', 'app'], '화면을 읽기만 할 수 있으면 앱은 여기서 연다'); assert.deepEqual(f({ outside: { tel: true }, link: true }), ['call', 'way']); assert.equal(f({ openApp() {}, openUrl() {}, phone: {}, pc: {} }), null, '컴퓨터');
});
test('AI가 찾은 번호: 누구의 몇 번인지 말하고 여쭌 뒤에 전화 화면을 연다', async () => {
  const { p, m, did } = await mk(), got = brain(m, ['open_outside', { what: 'call', to: '031-228-2114', who: '수원시청' }], ['finish', { summary: '수원시청 전화 화면을 열었어요.', private: false }]);
  await say(m, FIND); assert.match(p.all(), /수원시청, 0 3 1, 2 2 8, 2 1 1 4번으로 전화 화면을 열까요\?/); assert.deepEqual(did, [], '여쭙기 전에는 열지 않는다'); await say(m, '네');
  assert.deepEqual(did, [['dial', '0312282114']]); assert.equal(p.before, '전화 화면을 열게요. 통화 버튼을 누르시면 걸려요.'); assert.match(got.at(-1), /전화 화면을 열었습니다\. 통화 버튼은 사용자가 누릅니다/); assert.match(got[0], /전화했다거나 보냈다고 말하지 않는다/);
});
test('AI가 찾은 번호: 아니라고 하시면 열지 않고, AI도 그렇게 안다', async () => {
  const { p, m, did } = await mk(), got = brain(m, ['open_outside', { what: 'call', to: '031-228-2114' }]); await all(m, FIND, '아니요'); assert.deepEqual(did, []); assert.match(got.at(-1), /사용자가 하지 말라고 했습니다/); assert.match(p.all(), /끝났어요/);
});
test('AI에게는 말씀하신 번호가 가려져 가고, 화면을 열 때 이 휴대폰에서 되돌린다', async () => {
  const { p, m, did } = await mk(), hide = (msgs) => ({ what: 'call', to: msgs.at(-1).content.match(/\[가림:[^\]]+\]/)[0], who: '김철수' }), got = brain(m, ['open_outside', hide]);
  await say(m, '010-9876-5432가 어느 통신사 번호인지 찾아 보고 그리로 전화도 하게 해 줘'); assert.match(p.all(), /김철수, 휴대폰 번호로 전화 화면을 열까요\?/); await say(m, '네'); assert.deepEqual(did, [['dial', '01098765432']]); for (const g of got) assert.doesNotMatch(g, /9876/); assert.doesNotMatch(p.all(), /9876|9 8 7 6/);
  const b = await mk(), back = brain(b.m, ['open_outside', { what: 'call', to: '[가림:전화번호7]' }]); await say(b.m, FIND); assert.doesNotMatch(b.p.all(), /열까요|가린 정보/); assert.match(back.at(-1), /가린 글을 되돌리지 못했습니다/); assert.deepEqual(b.did, []);
});
test('이용료가 더 나오는 번호는 그렇다고 말하고, 모양이 틀린 번호는 여쭙지도 않는다', async () => {
  const a = await mk(); brain(a.m, ['open_outside', { what: 'call', to: '060-700-1234', who: '무료 상담' }]); await say(a.m, FIND); assert.match(a.p.all(), /무료 상담, 0 6 0, 7 0 0, 1 2 3 4번으로 전화 화면을 열까요\? 0 6 0으로 시작하는 번호는 통화료 말고 이용료가 더 나와요\./); await say(a.m, '아니요'); assert.deepEqual(a.did, []);
  const b = await mk(), got = brain(b.m, ['open_outside', { what: 'call', to: '031-228-211' }]); await say(b.m, FIND); assert.deepEqual(b.did, []); assert.doesNotMatch(b.p.all(), /열까요/); assert.match(got.at(-1), /전화번호의 모양이 맞지 않습니다/);
});
test('AI가 이름만 알면 연락처에서 고르시게 하고, 고르신 이름과 번호는 AI에게 가지 않는다', async () => {
  const { p, m, did } = await mk({ pick: { name: '박영희', num: '010-5555-6666' } }), got = brain(m, ['open_outside', { what: 'sms', to: '영희', text: '내일 두 시에 봐요' }]); await say(m, '영희랑 만날 만한 카페 찾아 보고 문자도 쓰게 해 줘'); assert.match(p.all(), /영희에게 내일 두 시에 봐요, 이렇게 써서 문자 화면을 열까요\?/);
  await say(m, '네'); assert.deepEqual(did, [['pick'], ['sms', '01055556666', '내일 두 시에 봐요']]); for (const g of got) assert.doesNotMatch(g, /박영희|5555/); assert.match(got.at(-1), /문자 화면에 글을 써 두었습니다/);
});
test('AI가 고르게 했는데 고르지 않으시면 열지 않고, AI에게 열지 않았다고 한다', async () => { const { m, did } = await mk({ pick: null }), got = brain(m, ['open_outside', { what: 'call', to: '영희' }]); await all(m, FIND, '네'); assert.deepEqual(did, [['pick']]); assert.match(got.at(-1), /열지 않았습니다/); });
test('AI의 길 안내: 처음에는 위치가 간다고 여쭙고, 그다음부터는 어디 가는 길인지 여쭙는다. 주소를 넣을 때는 따로 여쭙는다', async () => {
  const { p, m, did } = await mk(), way = ['open_outside', { what: 'way', to: '수원시청' }]; brain(m, way); await say(m, FIND); assert.match(p.all(), /계신 곳의 위치와 찾으시는 곳 이름이 그 홈페이지로 가요\. 열어 드릴까요\?/); await say(m, '네'); assert.deepEqual(did, [['url', gil('수원시청')]]);
  p.clear(); brain(m, way); await say(m, FIND); assert.match(p.all(), /길동무에서 수원시청 가는 길을 열까요\?/); await say(m, '아니요'); assert.equal(did.length, 1);
  p.clear(); brain(m, ['open_outside', (msgs) => ({ what: 'way', to: JSON.stringify(msgs.at(-1)).match(/\[가림:[^\]]+\]/)[0] })]); await say(m, '경기도 수원시 팔달구 효원로 241, 101동 1502호로 가는 법 찾아 보고 길도 열어 줘'); assert.match(p.all(), /길 안내 홈페이지에 집 주소를 넣을까요\?/); await say(m, '아니요'); assert.equal(did.length, 1);
});
test('AI의 앱 열기: 여쭙고 열고, 없는 이름이면 비슷한 이름을 권한다', async () => {
  const { p, m, did } = await mk(); brain(m, ['open_outside', { what: 'app', to: '멜론' }]); await say(m, '요즘 인기 있는 노래 찾아 보고 노래 앱도 켜 줘'); assert.match(p.all(), /멜론을 열까요\?/); assert.deepEqual(did, []); await say(m, '네'); assert.deepEqual(did, [['app', '멜론']]);
});
test('웹 버전에서 AI가 찾은 번호: 누르시면 걸리는 버튼을 드린다', async () => {
  const { p, m, did } = await mk({ kind: 'web', lite: true, link: true, eyes: null, alarms: null, outside: { tel: true } }), got = brain(m, ['open_outside', { what: 'call', to: '031-228-2114', who: '수원시청' }]); await say(m, FIND); assert.deepEqual(p.events.filter((e) => e.type === 'link'), []); await say(m, '네');
  assert.deepEqual(p.events.filter((e) => e.type === 'link').map((e) => [e.label, e.url]), [['수원시청에 전화 걸기', 'tel:0312282114']]); assert.match(got.at(-1), /화면에 전화 걸기 버튼을 놓았습니다/); assert.deepEqual(did, []);
});
test('AI가 “집”으로 가는 길을 열려고 하면 집이 어디인지 여쭙고, 이름이 조금 틀린 앱은 비슷한 이름을 권한다', async () => {
  const a = await mk(); await a.p.store.set('gil.ok', true); brain(a.m, ['open_outside', { what: 'way', to: '우리 집' }]); await say(a.m, FIND); assert.match(a.p.all(), /집이 어디인지 제가 몰라요\. 가까운 역이나 건물 이름을 말씀해 주세요/); assert.deepEqual(a.did, []); await say(a.m, '수원역이요'); assert.deepEqual(a.did, [['url', gil('수원역')]]);
  const did = [], b = await mk({ openApp: async (n) => { did.push(n); return n === '유튜브' ? n : null; }, apps: async () => ['유튜브', '카카오톡'] }), got = brain(b.m, ['open_outside', { what: 'app', to: '유투브' }]); await all(b.m, '요즘 인기 있는 노래 찾아 보고 노래 앱도 켜 줘', '네'); assert.match(b.p.all(), /유투브라는 앱은 없어요\. 비슷한 이름으로 유튜브가 있어요\. 열까요\?/); await say(b.m, '네'); assert.equal(did.at(-1), '유튜브'); assert.match(got.at(-1), /유튜브 앱을 열었습니다/);
});
test('도움말이 전화, 문자, 가는 길, 복지콜, 공유를 알려 주고, 거기 적힌 보기는 그대로 부탁하시면 정말로 그 화면이 열린다. 전화 화면이 없는 컴퓨터에서는 말하지 않는다', async () => {
  const help = async (m) => { let h = ''; const off = m.on((e) => { if (e.type === 'answer') h = JSON.stringify(e); }); await say(m, '도움말'); off(); assert.match(h, /말로 시키시면 대신 해 드려요/); return h; };
  const h = await help((await mk()).m); assert.match(h, /전화를 걸고 문자를 보내는 버튼은 직접 누르셔야 해요/); assert.match(h, /공유 버튼을 누르고, 목록에서 말로를 고르시면/);
  for (const [t, more, want] of [['엄마한테 전화해 줘', [], ['dial', '01012345678']], ['문자 보내 줘', ['엄마', '지금 간다'], ['sms', '01012345678', '지금 간다']], ['강남역 가는 길 알려 줘', ['네'], ['url', gil('강남역')]], ['복지콜 불러 줘', [], ['dial', '16004477']]]) {
    assert.ok(h.includes(t), t); const x = await mk(); await all(x.m, t, ...more); if (x.m.pending) assert.fail(`${t}: ${x.m.pending.question}`); assert.deepEqual(x.did.filter(([k]) => k !== 'pick').at(-1), want, t);
  }
  const c = await boot(fake({ kind: 'desktop', phone: undefined, messages: undefined, eyes: undefined, alarms: undefined })); assert.doesNotMatch(await help(c), /전화해 줘|공유 버튼/);
});
test('번호를 모르는 지역의 콜택시: 여쭌 뒤 찾은 화면을 연다. AI가 있으면 AI가 찾고, 웹에서는 찾는 버튼을 드린다. 모르는 번호를 지어내지 않는다', async () => {
  const url = `https://search.naver.com/search.naver?query=${encodeURIComponent('부산 장애인 콜택시 전화번호')}`;
  const a = await mk(); await all(a.m, '장애인 콜택시 불러 줘', '부산'); assert.match(a.m.pending.question, /부산의 장애인 콜택시 번호는 제가 아직 몰라요\. 네이버에서 찾은 화면을 열어 드릴까요/); assert.deepEqual(a.did, []); await say(a.m, '네'); assert.deepEqual(a.did, [['url', url]]); assert.match(a.p.before, /네이버 화면이 열려요/, '연 다음이 아니라 열기 전에 말한다');
  const b = await mk(); await all(b.m, '장애인 콜택시 불러 줘', '부산', '아니요'); assert.deepEqual(b.did, []); assert.match(b.p.all(), /네, 하지 않을게요/);
  const e = await mk({ openUrl: async () => { throw Error('없음'); } }); await all(e.m, '장애인 콜택시 불러 줘', '부산', '네'); assert.match(e.p.spoken.at(-1), /인터넷 앱을 열지 못했어요/);
  const c = await mk(), got = brain(c.m, ['open_outside', { what: 'call', to: '051-123-4567', who: '부산 콜택시' }]); await all(c.m, '장애인 콜택시 불러 줘', '부산'); assert.match(c.m.pending.question, /인터넷에서 찾아볼까요/); await say(c.m, '네'); assert.match(c.m.pending.question, /0 5 1, 1 2 3, 4 5 6 7번으로 전화 화면을 열까요/); await say(c.m, '네'); assert.deepEqual(c.did, [['dial', '0511234567']]); assert.ok(got.length);
  const w = await mk({ kind: 'web', lite: true, link: true, eyes: null, alarms: null, outside: { tel: true } }); brain(w.m, ['finish', { summary: '없음' }]); await all(w.m, '장애인 콜택시 불러 줘', '부산'); assert.equal(w.m.pending, null, '웹의 AI는 찾지 못하므로 여쭙지 않는다'); assert.deepEqual(w.p.events.filter((e) => e.type === 'link').map((e) => [e.label, e.url]), [['네이버에서 부산 장애인 콜택시 전화번호 찾기', url]]); assert.match(w.p.all(), /화면의 네이버에서 부산 장애인 콜택시 전화번호 찾기 버튼을 누르시면/); assert.doesNotMatch(w.p.all(), /전화 화면/);
});
test('전체판: AI가 전화 화면을 연 것이 마지막 일이면 말로가 그 화면을 다시 덮지 않고, 끝났다는 알림도 띄우지 않는다. 그 뒤에 다른 앱을 만졌으면 말로로 돌아온다', async () => {
  const CALL = ['open_outside', { what: 'call', to: '031-228-2114', who: '수원시청' }], END = ['finish', { summary: '수원시청 전화 화면을 열었어요.', private: false }], scr = { app: '날씨', title: '날씨', items: [{ id: 1, role: '글', label: '맑음', tap: false }] };
  const run = async (plan, answer = '네', more = null) => {
    const back = [], note = [], phone = { ready: async () => true, look: async () => scr, open: async () => scr, apps: async () => [], finish: async () => { back.push(1); } }, x = await mk({ full: true, phone, reader: { on: () => true, hold: async () => true, quiet: async () => true }, notice: { show: async (k) => { if (k === 'done') note.push(k); }, allowed: async () => true } });
    brain(x.m, ...plan); await say(x.m, FIND); if (x.m.pending) await say(x.m, answer); const first = back.length, told = note.length; if (more) { brain(x.m, ...more); await say(x.m, '사람은 왜 하품을 하는지 설명해 줘'); } return { did: x.did, back: first, note: told, later: back.length - first };
  };
  const a = await run([CALL, END], '네', [['finish', { summary: '졸려서 그래요.', private: false }]]); assert.deepEqual(a.did, [['dial', '0312282114']]); assert.equal(a.back, 0, '전화 화면을 덮지 않는다'); assert.equal(a.note, 0, '전화 화면 위에 끝났다는 알림을 띄우지 않는다'); assert.equal(a.later, 1, '다음 부탁은 원래대로 말로로 돌아온다');
  const b = await run([CALL, ['phone_open', { name: '날씨' }], END]); assert.equal(b.back, 1, '다른 앱을 만진 뒤에는 말로로 돌아온다'); assert.equal(b.note, 1, '그때는 끝났다고 알린다');
  const c = await run([CALL, END], '아니요'); assert.deepEqual(c.did, []); assert.equal(c.back, 1, '열지 않았으면 말로로 돌아온다');
  const d = await run([['phone_open', { name: '날씨' }], CALL, END]); assert.equal(d.back, 0, '다른 앱을 본 뒤에 연 전화 화면도 덮지 않는다');
});
test('콜택시: 지역 이름을 먼저 말씀하시면 다시 여쭙지 않고, 가실 곳을 붙이셔도 알아듣는다. 다른 앱 이름이나 나중 일은 아니다', async () => {
  for (const [t, city] of [['부산 콜택시 불러 줘', '부산'], ['부산 장애인 콜택시 불러 줘', '부산'], ['수원에서 콜택시 불러 줘', '수원'], ['수원시 콜택시 불러 줘', '수원'], ['경기도 콜택시 불러 줘', '경기도'], ['경기도 광주 콜택시 불러 줘', '경기도'], ['경기도 수원 택시 불러 줘', '수원'], ['서울 콜택시 불러 줘', '서울'], ['해남군 장애인 콜택시 불러 줘', '해남'], ['청도 콜택시 불러 줘', '청도'], ['제주도 택시 불러 줘', '제주'], ['전라남도 장애인 콜택시 불러 줘', '전라남도'], ['부산 복지콜 불러 줘', '부산']]) { const w = wants(t); assert.equal(w?.do, 'taxi', t); assert.equal(w.city, city, t); assert.ok(!w.tell, t); }
  { const w = wants('대구 장애인 콜택시 전화번호 알려 줘'); assert.deepEqual([w?.do, w?.tell, w?.city], ['taxi', true, '대구']); }
  for (const t of ['강남역까지 콜택시 불러 줘', '병원 가게 택시 불러 줘', '집에 갈 택시 불러 줘', '집으로 택시 불러 줘', '수원역 앞으로 택시 불러 줘', '병원에 가야 되니까 콜택시 불러 줘', '여기 콜택시 불러 줘', '이 근처 택시 불러 줘', '우리 집 앞에 택시 불러 줘']) { const w = wants(t); assert.equal(w?.do, 'taxi', t); assert.equal(w.city, undefined, t); }
  for (const t of ['카카오 택시 불러 줘', '카카오로 택시 불러 줘', '카카오 콜택시 불러 줘', '내일 병원에 갈 택시 불러 줘', '3시까지 택시 불러 줘', '주말에 택시 불러 줘', '아침에 택시 불러 줘', '엄마도 택시 불러 줘', '도착시 택시 불러 줘', '병원까지 택시비 얼마야', '부산 택시 요금 알려 줘', '부산까지 얼마나 걸려', '택시 부르지 마', '강남역까지 택시 부르지 마', '버스 말고 택시 타고 싶다고 엄마한테 보내 줘']) assert.notEqual(wants(t)?.do, 'taxi', t);
  const a = await mk(); await all(a.m, '수원 콜택시 불러 줘'); assert.deepEqual(a.did, [['dial', '16660420']], '어디 사시는지 다시 여쭙지 않는다'); assert.equal(await a.p.store.get('city') ?? null, null, '다른 곳에 가 계실 수도 있으니 사는 곳으로 적지 않는다');
  const b = await mk(); await all(b.m, '부산 복지콜 불러 줘'); assert.match(b.m.pending.question, /^부산의 장애인 콜택시 번호는 제가 아직 몰라요/, '서울 번호를 드리지 않는다'); assert.deepEqual(b.did, []);
  const c = await mk(); await all(c.m, '콜택시 불러 줘', '나주요'); assert.match(c.m.pending.question, /^나주의 장애인 콜택시 번호는 제가 아직 몰라요/, '목록에 없는 곳도 한 번에 듣는다'); await say(c.m, '네'); assert.deepEqual(c.did, [['url', `https://search.naver.com/search.naver?query=${encodeURIComponent('나주 장애인 콜택시 전화번호')}`]]);
  const d = await mk(); await all(d.m, '콜택시 불러 줘', '경기도 광주요'); assert.deepEqual(d.did, [['dial', '16660420']], '전라도 광주로 듣지 않는다'); assert.equal(await d.p.store.get('city') ?? null, null, '날씨를 전라도 광주로 답하게 하지 않는다');
  const e = await mk(); await all(e.m, '콜택시 불러 줘', '경기도 수원에 살아요'); assert.deepEqual(e.did, [['dial', '16660420']]); assert.equal(await e.p.store.get('city'), '수원');
});
test('길 찾기: 무엇을 타고 어떻게 가실지는 갈 곳 이름에 넣지 않는다', () => {
  for (const t of ['강남역까지 지하철 타고 가는 길 알려 줘', '강남역까지 지하철로 가는 길 알려 줘', '버스 타고 강남역 가는 길 알려 줘', '지하철 타고 강남역까지 가는 길 알려 줘', '강남역까지 택시 타고 가는 길 알려 줘', '강남역까지 대중교통으로 가는 길', '강남역까지 혼자 가는 길 알려 줘', '강남역까지 제일 빠른 길 알려 줘', '강남역 가장 빠른 길 알려 줘', '강남역으로 빨리 가는 길 알려 줘', '강남역까지 혼자서 걸어서 가는 길 알려 줘', '강남역까지 안전하게 가는 길 알려 줘']) assert.deepEqual(wants(t), { do: 'way', to: '강남역' }, t);
  assert.deepEqual(wants('수원 버스 터미널 가는 길 알려 줘'), { do: 'way', to: '수원 버스 터미널' }, '이름에 든 버스는 떼지 않는다'); assert.equal(wants('우리 집까지 제일 빠른 길 알려 줘')?.mine, '집');
  assert.deepEqual(wants('제일 빠른 길 알려 줘'), { do: 'way', to: null }, '갈 곳을 말씀하지 않으셨다'); assert.notEqual(wants('부산까지 기차 타고 가는 길 알려 줘')?.do, 'way', '먼 길은 길동무의 몫이 아니다');
});
