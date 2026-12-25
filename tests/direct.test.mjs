// 따로 허락받지 않고 기기가 바로 하는 일: 다른 앱의 소리, 손전등, 진동과 벨소리, 꼭 맞는 설정 화면, 유튜브에서 찾기
import test from 'node:test';
import assert from 'node:assert/strict';
import { wants as desk } from '../core/desk.js';
import { wants, main, page, bare } from '../core/direct.js';
import { fake, boot, until } from './fake.mjs';

const say = async (m, t) => { m.hear(t).catch(() => {}); await until(() => !m.busy && !m.queue.length || m.pending, 3000).catch(() => {}); await new Promise((r) => setTimeout(r, 30)); };
/** 가짜 휴대폰. ring은 지금 소리 상태, sw는 설정 화면의 스위치 */
function droid({ full = false, ring = {}, music = true, sw = false, items, torch = true, stuck = false, title = null, again = false, ...over } = {}) {
  const did = [], st = { mode: 'normal', vol: 5, max: 7, quiet: false, ...ring }; let page = null, on = sw;
  const direct = {
    media: async (k) => { did.push(`소리 ${k}`); const was = music; music = k === 'pause' ? stuck : music; return { was, now: music, title, again }; }, torch: async (v) => { did.push(`불 ${v}`); return torch; },
    ring: async () => ({ ...st }), mode: async (to) => { did.push(`모드 ${to}`); if (!stuck) st.mode = to; return { ...st }; }, louder: async (w, d) => { const was = st.vol; st.vol = Math.max(1, Math.min(7, st.vol + d)); did.push(`크기 ${w} ${d}`); return { ...st, was, now: st.vol, top: 7 }; },
    setting: async (p, a) => { did.push(`설정 ${p}${a ? ` ${a}` : ''}`); page = p; return a ?? p; }, calls: async () => { did.push('통화 기록'); return true; }, app: async (n) => (['카카오톡', '유튜브', '신한은행'].includes(n) ? n : null),
  };
  const phone = full ? { ready: async () => true, look: async () => ({ title: '설정', app: 'com.android.settings', items: items?.(on) ?? [{ id: 1, role: '글', label: '연결' }, { id: 2, role: '스위치', label: '사용 안함', checked: on, tap: true }] }), tap: async (id) => { did.push(`누름 ${id}`); if (!stuck) on = !on; return {}; }, back: async () => ({ items: [] }), front: async () => false, finish: async () => { did.push('돌아옴'); } } : undefined;
  const p = fake({ kind: 'android', full, direct, apps: async () => ['카카오톡', '유튜브', '가계부'].map((name) => ({ name })), openApp: async (n) => { did.push(`앱 ${n}`); return ['유튜브', '카카오톡', '씽큐'].includes(n) ? n : null; }, openUrl: async (u) => { did.push(`주소 ${decodeURIComponent(u)}`); }, ...(phone ? { phone } : {}), ...over });
  return { p, did, st, page: () => page };
}
const go = async (t, o) => { const d = droid(o), m = await boot(d.p); m.flipMs = 1; d.p.clear(); for (const one of [].concat(t)) await say(m, one); return { ...d, m, all: d.p.all() }; };

test('알아듣기: 말 전체가 그 부탁일 때만 받는다', () => {
  const pf = { kind: 'android', direct: { media: 1, torch: 1, ring: 1, mode: 1, louder: 1, setting: 1, calls: 1 }, apps: 1, openUrl: 1 }, is = (t, o) => assert.deepEqual(Object.fromEntries(Object.keys(o).map((k) => [k, wants(t, pf)?.[k]])), o, t);
  for (const t of ['노래 꺼 줘', '음악 좀 멈춰', '유튜브 소리 꺼 줘', '틀어 놓은 노래 꺼 줘', '라디오 그만', '듣던 거 멈춰 줘', '나오는 소리 꺼 줘', '트로트 그만 틀어', '노래 일시정지해 줘']) is(t, { do: 'media', key: 'pause' });
  for (const t of ['듣던 거 이어서 틀어 줘', '노래 다시 틀어 줘', '아까 그 노래 틀어 줘', '음악 계속 틀어 줘']) is(t, { do: 'media', key: 'play' });
  for (const [t, key] of [['다음 곡', 'next'], ['다음 노래 틀어 줘', 'next'], ['유튜브 다음 영상 틀어 줘', 'next'], ['이전 곡으로 넘겨 줘', 'prev'], ['지난 노래 틀어 줘', 'prev']]) is(t, { do: 'media', key });
  for (const [t, on] of [['손전등 켜 줘', true], ['후레시 좀 켜 봐', true], ['플래시 꺼 줘', false], ['휴대폰 불빛 켜 줘', true]]) is(t, { do: 'torch', on });
  for (const [t, to] of [['진동으로 해 줘', 'vibrate'], ['진동 모드로 바꿔 줘', 'vibrate'], ['벨소리 꺼 줘', 'vibrate'], ['무음으로 해 줘', 'silent'], ['진동 모드 꺼 줘', 'normal'], ['벨소리 켜 줘', 'normal'], ['무음 풀어 줘', 'normal']]) is(t, { do: 'mode', to });
  for (const [t, what, up] of [['벨소리 키워 줘', 'ring', true], ['전화 소리 작게 해 줘', 'ring', false], ['알림 소리 크게 해 줘', 'notice', true], ['유튜브 소리 줄여 줘', 'media', false]]) is(t, { do: 'louder', what, up });
  for (const t of ['벨소리가 안 나', '전화가 와도 소리가 안 나', '지금 진동이야?']) is(t, { do: 'ringing' });
  for (const [t, p] of [['와이파이 켜 줘', 'wifi'], ['블루투스 꺼 줘', 'bluetooth'], ['비행기 모드 해제해 줘', 'airplane'], ['화면 밝기 올려 줘', 'display'], ['방해 금지 모드 켜 줘', 'dnd']]) is(t, { do: 'set', page: p });
  for (const [t, act] of [['카톡 알림 꺼 줘', '꺼'], ['카톡 알림 안 오게 해 줘', '꺼'], ['유튜브 알림 켜 줘', '켜'], ['카톡 알림 소리 안 나게 해 줘', '해']]) is(t, { do: 'notify', act });
  for (const t of ['노래 좀 골라 줘', '손전등 앱 어떤 게 좋아', '진동이 뭐야', '와이파이 비밀번호가 뭐야', '엄마한테 노래 꺼 달라고 카톡 보내 줘', '티비 소리 줄여 줘', '소리 꺼 줘', '톡백 꺼 줘', '톡백 켜 줘', '비밀번호 바꿔 줘', '단톡방 알림 꺼 줘', '불 켜 줘', '노래방 찾아 줘', '다음', '전화 좀 받아 줘']) assert.equal(wants(t, pf), null, t);
  assert.equal(wants('임영웅 노래 틀어 줘', pf)?.do, 'play'); assert.equal(wants('임영웅 노래 틀어 줘', pf, true), null, 'AI가 있으면 골라서 트는 일은 AI에게');
  assert.equal(wants('노래 꺼 줘', { kind: 'web', lite: {} }), null, '웹은 받지 않는다');
});

test('다른 앱의 소리: 정말 멈췄는지 보고 말한다', async () => {
  let r = await go('노래 꺼 줘'); assert.deepEqual(r.did, ['소리 pause']); assert.match(r.all, /소리를 멈췄어요/);
  r = await go('노래 꺼 줘', { music: false }); assert.match(r.all, /나오는 소리가 없는 것 같아요/); assert.doesNotMatch(r.all, /멈췄어요/);
  r = await go('노래 꺼 줘', { stuck: true }); assert.match(r.all, /아직 나는 것 같아요/); assert.doesNotMatch(r.all, /소리를 멈췄어요/);
  r = await go('다음 곡'); assert.match(r.all, /다음으로 넘겼어요\.(?! 제목)/); r = await go('다음 곡', { title: '사랑은 늘\n도망가' }); assert.match(r.all, /다음으로 넘겼어요\. 제목은 사랑은 늘 도망가예요/); r = await go('노래 다시 틀어 줘', { music: false }); assert.match(r.all, /다시 틀지는 못했어요\. .*유튜브 열어 줘처럼요/); r = await go('노래 꺼 줘'); assert.doesNotMatch(r.all, /다시 들으시려면/, '다시 틀 수 있을 때만 다시 틀 수 있다고 한다'); r = await go('노래 꺼 줘', { again: true }); assert.match(r.all, /다시 들으시려면 노래 다시 틀어 줘라고/);
});
test('손전등: 켜고, 못 켜면 못 켰다고 말한다', async () => {
  let r = await go('손전등 켜 줘'); assert.deepEqual(r.did, ['불 true']); assert.match(r.all, /켰어요/);
  r = await go('손전등 켜 줘', { torch: null }); assert.match(r.all, /쓸 불이 없어요/); r = await go('손전등 켜 줘', { torch: false }); assert.match(r.all, /바꾸지 못했어요/);
});
test('진동과 벨소리: 무음 대신 진동을 권하고, 안 울리는 까닭을 찾아 준다', async () => {
  let r = await go('진동으로 해 줘'); assert.deepEqual(r.did, ['모드 vibrate']); assert.match(r.all, /진동으로 바꿨어요/);
  r = await go(['무음으로 해 줘', '응']); assert.equal(r.st.mode, 'vibrate'); r = await go(['무음으로 해 줘', '아니']); assert.deepEqual(r.did, ['설정 sound'], '무음은 직접 바꾸시게 화면만 연다');
  r = await go('진동으로 해 줘', { stuck: true }); assert.match(r.all, /바꾸지 못했어요/); assert.ok(r.did.includes('설정 sound'));
  r = await go(['벨소리가 안 나', '응'], { ring: { mode: 'vibrate' } }); assert.match(r.all, /진동으로 되어 있어서/); assert.equal(r.st.mode, 'normal');
  r = await go('벨소리가 안 나', { ring: { quiet: true } }); assert.match(r.all, /방해 금지가 켜져 있어요/); r = await go(['벨소리가 안 나', '응'], { ring: { vol: 1 } }); assert.match(r.all, /아주 작게/); assert.equal(r.st.vol, 2);
  r = await go('벨소리 키워 줘'); assert.match(r.all, /7단계 가운데 6단계예요/); r = await go('벨소리 키워 줘', { ring: { vol: 7 } }); assert.match(r.all, /이미 가장 커요/);
  r = await go('벨소리 켜 줘', { ring: { mode: 'vibrate', quiet: true } }); assert.match(r.all, /나게 바꿨어요.*방해 금지/s);
});
test('설정 스위치: 전체판은 눌러 드리고, 바뀐 것을 보고 말한다', async () => {
  let r = await go('와이파이 켜 줘', { full: true }); assert.deepEqual(r.did, ['설정 wifi', '누름 2', '돌아옴']); assert.match(r.all, /와이파이를 켰어요/);
  r = await go('와이파이 켜 줘', { full: true, sw: true }); assert.deepEqual(r.did, ['설정 wifi', '돌아옴'], '이미 켜져 있으면 누르지 않는다'); assert.match(r.all, /이미 켜져 있어요/);
  r = await go('와이파이 켜 줘', { full: true, stuck: true }); assert.match(r.all, /아직 바뀌지 않았어요/); assert.doesNotMatch(r.all, /켰어요/);
  { // 휴대폰이 한 번 더 묻는 창: 대신 고르지 않고 읽어 드린다
    const d = droid({ full: true, sw: true }), look = d.p.phone.look; let ask = false; d.p.phone.tap = async (id) => { d.did.push(`누름 ${id}`); ask = true; return {}; }; d.p.phone.look = async () => (ask ? { title: '설정', app: 'com.google.android.gms', items: [{ id: 1, role: '글', label: '위치를 끌까요?' }, { id: 2, role: '글', label: '길 찾기가 안 될 수 있어요' }, { id: 3, role: '버튼', label: '취소', tap: true }, { id: 4, role: '버튼', label: '끄기', tap: true }] } : look());
    const m = await boot(d.p); m.flipMs = 1; d.p.clear(); await say(m, '위치 꺼 줘'); assert.deepEqual(d.did, ['설정 location', '누름 2']); assert.match(d.p.all(), /한 번 더 묻고 있어요\. 위치를 끌까요\? 길 찾기가 안 될 수 있어요\. 버튼은 취소, 끄기예요\./);
  }
  { const d = droid({ full: true }); d.p.direct.setting = async () => 'home'; const m = await boot(d.p); m.flipMs = 1; d.p.clear(); await say(m, '와이파이 켜 줘'); assert.match(d.p.all(), /설정을 열었어요\. 와이파이는 .+ 안에 있어요/); }
  r = await go('와이파이 켜 줘', { full: true, items: (on) => [{ id: 5, role: '스위치', label: '자동으로 연결', checked: on, tap: true }] }); assert.ok(!r.did.some((x) => /누름/.test(x)), '다른 스위치는 누르지 않는다'); assert.match(r.all, /찾지 못해서 누르지 않았어요/);
  { // 순정 안드로이드: 블루투스 스위치는 두 단계 안쪽에 있다
    let deep = 0, on = false; const did = [], b = (id, label) => ({ id, role: '버튼', label, tap: true }), views = () => [[b(1, '새 기기와 페어링'), b(2, '연결 환경설정, 블루투스, Android Auto')], [b(3, '블루투스'), b(4, '통화 전송, 인터넷 공유')], [{ id: 5, role: '스위치', label: '블루투스 사용', checked: on, tap: true }]][deep];
    const d = droid({ full: true }), look = d.p.phone.look; d.p.phone.look = async () => { const s = await look(); return s.self ? s : { ...s, items: views() }; }; d.p.phone.tap = async (id) => { did.push(id); if (id === 2 || id === 3) deep++; if (id === 5) on = !on; return {}; };
    const m = await boot(d.p); m.flipMs = 1; d.p.clear(); await say(m, '블루투스 켜 줘'); assert.deepEqual(did, [2, 3, 5]); assert.match(d.p.all(), /블루투스를 켰어요/);
  }
  r = await go('블루투스 꺼 줘', { full: true, sw: true }); assert.match(r.all, /끌까요\?/); assert.deepEqual(r.did, [], '여쭙기 전에는 아무것도 하지 않는다');
  r = await go(['비행기 모드 켜 줘', '아니'], { full: true }); assert.deepEqual(r.did, []); r = await go(['카톡 알림 꺼 줘', '응'], { full: true, sw: true, messages: { ready: async () => true, list: async () => [], openSettings: async () => {} } }); assert.match(r.all, /저도 읽어 드리지 못해요/); assert.ok(r.did.includes('누름 2'));
  r = await go('신한은행 알림 꺼 줘', { full: true, sw: true }); assert.match(r.all, /돈이 나가도 바로 모르실/); r = await go('카드 결제 알림 꺼 줘', { full: true }); assert.match(r.all, /앱을 찾지 못했어요/); assert.deepEqual(r.did, []);
});
test('설정 화면: 기본판은 꼭 맞는 화면을 열고, 무엇을 누를지 알려 준다', async () => {
  let r = await go('와이파이 켜 줘'); assert.deepEqual(r.did, ['설정 wifi']); assert.match(r.all, /맨 위의 스위치/); assert.doesNotMatch(r.all, /켰어요/);
  r = await go('이어폰 연결해 줘'); assert.deepEqual(r.did, ['설정 bluetooth']); assert.match(r.all, /연결할 기기의 이름/); r = await go('이어폰 끊어 줘'); assert.match(r.all, /끊으실 기기의 이름/);
  r = await go('소리 설정 열어 줘'); assert.deepEqual(r.did, ['설정 sound']); assert.match(r.all, /소리 설정 화면을 열게요/); r = await go('알림 설정 열어 줘', { alarms: { list: async () => [], set: async () => true } }); assert.deepEqual(r.did, ['설정 notify'], '알람을 맞춰 달라는 말이 아니다'); r = await go('톡백 설정 열어 줘', { full: true }); assert.deepEqual(r.did, ['설정 access']); assert.match(r.all, /접근성 설정 화면을 열게요\. 톡백은 그 안에 있어요/);
  r = await go('와이파이 설정 열어 줘', { full: true }); assert.deepEqual(r.did, ['설정 wifi'], '열어 달라고만 하시면 누르지 않는다'); r = await go('카톡 알림 설정 열어 줘'); assert.deepEqual(r.did, ['설정 notify 카카오톡']); assert.match(r.all, /알림 설정 화면을 열게요/); assert.deepEqual(['알림 설정해 줘', '말로 설정 열어 줘', '목소리 설정 열어 줘', '글자 크기 설정'].map((t) => wants(t, { kind: 'android', direct: { setting: 1 } })), [null, null, null, null]);
  r = await go('부재중 전화 있어?'); assert.deepEqual(r.did, ['통화 기록']); r = await go(['무슨 앱 있어?', '다음']); assert.match(r.all, /앱이 3개 있어요/); assert.match(r.all, /가계부, 유튜브, 카카오톡/);
  { const apps = async () => ['KBS KONG', 'SBS 고릴라', '유튜브'].map((name) => ({ name })), openApp = (did) => async (n) => { did.push(`앱 ${n}`); return n; };
    const radio = async (t, over = {}) => { const did = [], d = droid(over); Object.assign(d.p, over.none ? {} : { apps, openApp: openApp(did) }, over.none ? {} : { openUrl: async (u) => { did.push(decodeURIComponent(u)); } }); const m = await boot(d.p); d.p.clear(); for (const one of [].concat(t)) await say(m, one); return [over.none ? d.did : did, d.p.all()]; };
    let [did, all] = await radio(['라디오 틀어 줘', '고릴라']); assert.deepEqual(did, ['앱 SBS 고릴라']); assert.match(all, /라디오를 들을 만한 앱은 KBS KONG, SBS 고릴라예요/); [did] = await radio('KBS 라디오 틀어 줘'); assert.deepEqual(did, ['앱 KBS KONG'], '방송국을 말씀하시면 여쭙지 않고 연다');
    [did] = await radio('라디오 틀어 줘', { none: true }); assert.deepEqual(did, ['주소 https://www.youtube.com/results?search_query=라디오 생방송'], '앱이 없으면 유튜브 생방송'); [did] = await radio('MBC 라디오 틀어 줘'); assert.deepEqual(did, ['https://www.youtube.com/results?search_query=MBC 라디오 생방송']); }
  r = await go('임영웅 노래 틀어 줘'); assert.deepEqual(r.did, ['주소 https://www.youtube.com/results?search_query=임영웅 노래']);
});
test('스위치 고르기: 이름이 맞는 맨 위의 것 하나', () => {
  const s = (label, x = {}) => ({ role: '스위치', label, checked: false, id: label, ...x });
  assert.equal(main({ items: [{ role: '글', label: '와이파이' }, s('Wi-Fi 사용'), s('네트워크 알림')] }, 'wifi').id, 'Wi-Fi 사용'); assert.equal(main({ items: [s('Wi‑Fi')] }, 'wifi')?.id, 'Wi‑Fi'); assert.equal(main({ items: [s('사용 중', { checked: true })] }, 'bluetooth').id, '사용 중');
  assert.equal(main({ items: [s('자동으로 켜기'), s('네트워크 알림')] }, 'wifi'), null); assert.equal(main({ items: [s('와이파이', { disabled: true })] }, 'wifi'), null); assert.equal(main({ items: [s('와이파이', { checked: undefined })] }, 'wifi'), null, '켜졌는지 모르는 것은 누르지 않는다');
  const b = (label) => ({ role: '버튼', label, id: label }); assert.deepEqual([main({ items: [b('지금 사용 설정')] }, 'dnd').checked, main({ items: [b('지금 사용 중지')] }, 'dnd').checked, main({ items: [b('지금 사용 설정')] }, 'wifi')], [false, true, null], '순정 안드로이드의 방해 금지는 버튼이다');
  assert.equal(page('버즈')[0], 'bluetooth'); assert.equal(page('뭔가')[0], 'home');
});
test('AI를 연결하지 않은 전체판과 컴퓨터: 연결만 권하지 않고 지금 되는 길을 알려 준다', async () => {
  let r = await go(['불 켜 줘', '씽큐'], { full: true }); assert.match(r.all, /씽큐나 삼성 스마트싱스 앱을 열어 드릴 수 있어요/); assert.ok(r.did.includes('앱 씽큐'));
  r = await go('여기가 어디야', { full: true }); assert.doesNotMatch(r.all, /AI를 연결/); r = await go('나 약 먹었나', { full: true }); assert.match(r.all, /두 번 드시면 위험/); r = await go('테레비 소리 줄여 줘', { full: true }); assert.match(r.all, /테레비 소리를 줄이려면/);
  const pc = async (os, t) => { const did = [], p = fake({ os, callKey: async () => ({ key: null, all: [] }), setting: async (x) => { did.push(x); return x !== 'home'; }, openUrl: async (u) => { did.push(decodeURIComponent(u)); }, pc: {}, phone: { ready: async () => false, front: async () => false } }), m = await boot(p); p.clear(); await say(m, t); return [p.all(), did]; };
  { const [all, did] = await pc('win32', '소리 설정 열어 줘'); assert.deepEqual(did, ['sound']); assert.match(all, /소리 설정 화면을 열었어요/); } assert.deepEqual((await pc('darwin', '컴퓨터 설정 열어 줘'))[1], ['home']);
  assert.deepEqual((await pc('win32', '와이파이 켜 줘'))[1], ['wifi']); assert.deepEqual((await pc('darwin', '카톡 알림 꺼 줘'))[1], ['notify']); assert.match((await pc('win32', '임영웅 노래 틀어 줘'))[1][0], /youtube.*임영웅 노래$/);
  assert.match((await pc('win32', '화면 캡처해 줘'))[0], /프린트 스크린/); assert.match((await pc('darwin', '화면 캡처해 줘'))[0], /커맨드, 시프트, 3/); assert.match((await pc('win32', '핸드폰 와이파이 켜 줘'))[0], /휴대폰에 설치한 말로/); assert.match((await pc('darwin', '노래 꺼 줘'))[0], /스페이스 바/);
  for (const t of ['여기가 어디야', '전화 끊어 줘', '물 떠 줘', '사진 찍어 줘', '화면이 멈췄어', '손전등 켜 줘', '단톡방 알림 꺼 줘']) for (const os of ['win32', 'darwin']) assert.doesNotMatch((await pc(os, t))[0], /AI를 연결해야|때맞춰/, `${os} ${t}`);
  assert.match((await pc('win32', '컴퓨터 꺼 줘'))[0], /제가 끄지 않아요.*윈도우 키와 X.*시스템 종료에서 엔터/); assert.match((await pc('darwin', '컴퓨터 다시 시작해 줘'))[0], /애플 메뉴에 재시동이 있어요/); assert.match((await pc('win32', '노트북 잠가 줘'))[0], /윈도우 키와 L을/); assert.match((await go('컴퓨터 꺼 줘')).all, /컴퓨터에 설치한 말로에게/); assert.equal(desk('컴퓨터 켤 때 같이 켜 줘').do, 'startup', '켤 때 같이 켜 달라는 말은 끄라는 말이 아니다');
  assert.equal(bare('오늘 기차 시간 알려 줘', { kind: 'desktop', os: 'win32' }), null, '모르는 말은 지금 길로 간다');
});
test('고쳐 들은 말로도 길을 찾는다: "카카오택시 불러 주이소"', async () => {
  const d = droid(), m = await boot(Object.assign(d.p, { openApp: async (n) => { d.did.push(`앱 ${n}`); return n; }, outside: { dial: async () => true, sms: async () => true, light: async () => null } })); d.p.clear();
  await say(m, '카카오택시 불러 주이소'); assert.ok(d.did.some((x) => /^앱 카카오/.test(x)), d.did.join()); assert.doesNotMatch(d.p.all(), /AI를 연결해야/);
});
