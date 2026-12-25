import test from 'node:test'; import assert from 'node:assert/strict';
import { wants, gearName, like, find, where, lines, names, count, boxes, sift, Sheet, scan, SAMPLE } from '../core/board.js';
import { fake, boot, until } from './fake.mjs'; import { PANELS, truth, shots, grade } from './board-sim.mjs';

// ── 알아듣기 ────────────────────────────
const YES = [['세탁기 버튼 읽어 줘', 'read', '세탁기'], ['세탁기 버튼 뭐 있어?', 'read', '세탁기'], ['이 세탁기에 무슨 버튼 있어', 'read', '세탁기'], ['세탁기 버튼판 만들어 줘', 'read', '세탁기'], ['세탁기 버튼 다시 읽어 줘', 'read', '세탁기'], ['우리 집 세탁기 버튼 좀 알려 줘', 'read', '세탁기'], ['전자 레인지 버튼 읽어 줘', 'read', '전자레인지'], ['에어컨 리모콘 버튼 읽어 줘', 'read', '에어컨 리모컨'], ['리모컨 버튼 뭐뭐 있어', 'read', '리모컨'], ['티비 리모컨 버튼 읽어줘', 'read', 'TV 리모컨'], ['밥솥 글자 읽어 줘', 'read', '밥솥'], ['세탁기 조작부 읽어 줘', 'read', '세탁기'], ['세탁기 버튼 이름 알려줘', 'read', '세탁기'], ['세탁기 버튼 배치 익히고 싶어', 'read', '세탁기'], ['엘리베이터 버튼 읽어 줘', 'read', '엘리베이터'],
  ['인덕션 버튼 읽어 줘', 'read', '인덕션'], ['도어락 버튼 읽어 줘', 'read', '도어락'],
  ['세탁기 탈수 어디 있어', 'where', '세탁기'], ['세탁기 탈수 버튼 어디 있어?', 'where', '세탁기'], ['세탁기에서 표준 버튼 찾아 줘', 'where', '세탁기'], ['세탁기 켜는 버튼 어디 있어', 'where', '세탁기'], ['전자레인지 시작 버튼 어딨어', 'where', '전자레인지'], ['엘리베이터 3층 버튼 어디 있어', 'where', '엘리베이터'], ['세탁기 예약은 어디야', 'where', '세탁기'], ['세탁기 통세척 버튼 몇 번째야', 'where', '세탁기'], ['밥솥 취사 버튼 위치 알려 줘', 'where', '밥솥'],
  ['세탁기 버튼판 열어 줘', 'open', '세탁기'], ['버튼판 열어 줘', 'open'], ['세탁기 버튼판 지워 줘', 'drop', '세탁기'], ['저장한 버튼판 뭐 있어', 'list'], ['세탁기 동작 버튼에 스티커 붙였어', 'mark', '세탁기'], ['전자레인지 시작 버튼 위에 점자 스티커 붙였어', 'mark', '전자레인지']];
const NO = ['세탁기 어디서 사', '세탁기 고장 났어', '냉장고에 우유 있어?', '냉장고 우유 어디 있어', '에어컨 켜 줘', '세탁기 사용법 알려 줘', '세탁기 얼마야', '리모컨 어디 있어', '에어컨 리모컨 어디 있어', '스마트싱스에서 세탁기 전원 버튼 눌러 줘', '화면 버튼 읽어 줘', '결제 버튼 어디 있어', '세탁기 돌아가고 있어?', '씽큐에서 세탁기 버튼 찾아 줘', '세탁기 청소 방법 알려 줘', '엘리베이터 어디 있어', '건조기 추천해 줘', '보일러 꺼 줘', '세탁소 어디 있어', '라디오 틀어 줘', '티비 채널 뭐 있어', '전화기 어디 있어', '내일 세탁기 온대', '세탁기 버튼이 안 눌려', '세탁기 버튼 읽지 마'];
test('버튼판에 대한 말을 알아듣고, 가전 이야기라고 다 가로채지 않는다', () => {
  for (const [t, d, g] of YES) { const w = wants(t); assert.equal(w?.do, d, t); assert.equal(w.gear, g, t); }
  for (const t of NO) assert.equal(wants(t), null, t);
  assert.equal(wants('인덕션 버튼 읽어 줘').risk, 'hot'); assert.equal(wants('정수기 버튼 알려 줘').risk, 'hot'); assert.equal(wants('도어락 버튼 읽어 줘').risk, 'never'); assert.equal(wants('혈압계 버튼 읽어 줘').risk, 'never'); assert.equal(wants('세탁기 버튼 읽어 줘').risk, undefined);
  assert.equal(wants('세탁기 켜는 버튼 어디 있어').name, '전원'); assert.equal(gearName('전자 레인지'), '전자레인지'); assert.equal(gearName('티비 리모콘'), 'TV 리모컨');
});
test('방금 보신 버튼판이 있으면 기계 이름 없이 물으셔도 듣는다. 판에 없는 말은 다른 일로 넘긴다', () => {
  for (const t of ['탈수 어디 있어', '예약은?', '그럼 헹굼은 어디야', '통세척 버튼 어디 있어']) { assert.equal(wants(t, { open: SAMPLE })?.do, 'where', t); assert.equal(wants(t), null, t); }
  for (const t of ['날씨는?', '화장실 어디 있어', '엄마한테 전화해 줘', '결제 버튼 어디 있어', '근처 약국은?', '다음', '뉴스는?']) assert.equal(wants(t, { open: SAMPLE }), null, t);
});

// ── 여러 장을 한 판으로 ───────────────────────
test('기울고 흔들리고 군데군데 놓친 사진 여러 장으로도 바로 옆 버튼을 틀리게 말하지 않는다', () => {
  for (const p of Object.keys(PANELS)) for (const [n, o, most] of [[6, {}, 0.02], [6, { tilt: 35, roll: 15 }, 0.02], [8, { miss: 0.4, wrong: 0.12 }, 0.035]]) {
    let read = 0, all = 0, bad = 0; for (let seed = 1; seed <= 30; seed++) { const s = new Sheet(); for (const f of shots(p, n, { seed, ...o })) s.add(f.lines, f.r); const g = grade(s.rows(), truth(p)); read += g.read; all += g.all; bad += g.bad; }
    assert.ok(read / all > 0.93, `${p} ${JSON.stringify(o)}: 읽은 비율 ${(read / all).toFixed(3)}`); assert.ok(bad / read <= most, `${p} ${JSON.stringify(o)}: 틀린 비율 ${(bad / read).toFixed(3)}`);
  }
});
const at = (t, x, y, w = 0.1, o = {}) => ({ t, x: x - w / 2, y, w, h: 0.03, a: 0, c: 0.9, ...o }), F = (...lines) => ({ light: 120, r: 4 / 3, lines });
const WASH = [at('표준', 0.15, 0.2), at('이불', 0.4, 0.2), at('급속', 0.65, 0.2), at('물 온도', 0.15, 0.45, 0.14), at('헹굼', 0.4, 0.45), at('탈수', 0.65, 0.45), at('전원', 0.15, 0.7), at('동작', 0.65, 0.7), at('LG', 0.5, 0.05)];
test('한 줄로 붙어 읽힌 이름은 나누고, 두 줄로 적힌 이름은 잇고, 만든 곳 이름은 뺀다', () => {
  const s = new Sheet(), row = { t: '표준 이불 급속', x: 0.1, y: 0.2, w: 0.6, h: 0.03, a: 0, c: 0.9, e: [['표준', 0.1, 0.2, 0.1, 0.03], ['이불', 0.35, 0.2, 0.1, 0.03], ['급속', 0.6, 0.2, 0.1, 0.03]] };
  for (let i = 0; i < 5; i++) s.add([row, at('동작', 0.15, 0.6), at('일시정지', 0.15, 0.635, 0.14), at('10초', 0.65, 0.6), at('SAMSUNG', 0.4, 0.05), at('통세척 3초간 누름', 0.4, 0.75, 0.3)], 4 / 3);
  const r = s.rows().map((x) => x.map((c) => c.t)); assert.deepEqual(r[0], ['표준', '이불', '급속']); assert.deepEqual(r[1].filter(Boolean), ['동작 일시정지', '10초']); assert.ok(!r.flat().some((t) => /SAMSUNG|누름/.test(t ?? '')));
});
test('버튼이 고르지 않게 놓인 판: 아는 만큼만 말한다', () => {
  // 가상 폰의 글자 읽기가 진짜로 돌려준 자리(가짜 드럼 세탁기 그림). 남은 시간이 나오는 창도 있다
  const T = (t, x, y, w, h, c = 0.7) => ({ t, x, y, w, h, a: 0, c }), l = [T('전원', 0.096, 0.282, 0.043, 0.017), T('표준', 0.206, 0.261, 0.044, 0.017), T('이불', 0.208, 0.302, 0.039, 0.019), T('울/섬세', 0.19, 0.343, 0.074, 0.02), T('급속', 0.207, 0.385, 0.043, 0.019), T('통세척', 0.328, 0.261, 0.065, 0.018), T('삶음', 0.339, 0.302, 0.044, 0.019), T('물온도', 0.397, 0.516, 0.067, 0.018), T('0:48', 0.469, 0.277, 0.132, 0.034), T('헹굼', 0.525, 0.515, 0.045, 0.019, 0.31), T('탈수', 0.639, 0.516, 0.043, 0.019), T('세제 자동 투입', 0.726, 0.284, 0.101, 0.013), T('동작/일시정지', 0.775, 0.376, 0.142, 0.018), T('예약', 0.749, 0.516, 0.044, 0.019)];
  const s = new Sheet(); for (let i = 0; i < 5; i++) s.add(sift(l), 4 / 3); const b = { name: '세탁기', rows: s.rows() }, w = (t) => where(b, t).summary;
  assert.equal(w('헹굼'), '헹굼은 물온도와 탈수 사이에 있어요.', '자신 없게 읽힌 글자도 기계에 흔한 이름이면 받는다'); assert.match(w('이불'), /^이불은 전원과 삶음 사이에 있어요\. 위에는 표준이, 아래에는 울\/섬세가 있어요/); assert.match(w('급속'), /^급속은 동작\/일시정지에서 왼쪽으로 멀리 떨어져 있어요/);
  assert.ok(!names(b).some((t) => /\d/.test(t) || t === '시간 표시창')); assert.match(lines(b).join(' '), /시간 표시창, 조금 떨어져서 세제 자동 투입/); assert.doesNotMatch(names(b).map(w).join(' '), /몇|[두세네]\s?(칸|군데)/);
  const m = { ...b, mark: '동작/일시정지' }; assert.match(where(m, '표준').summary, /스티커 붙이신 동작\/일시정지 버튼에서 왼쪽 위예요\./); // 고르지 않은 판에서는 칸을 세지 않는다
  for (const r of boxes(b.rows)) assert.ok(Math.abs(r.reduce((n, x) => n + x.w, 0) - 1) < 0.06); assert.equal(boxes(b.rows).find((r, i) => b.rows[i].some((c) => c.t === '물온도'))[0].i, undefined, '왼쪽이 빈 줄은 앞을 비워 둔다');
});
test('말은 이웃으로 한다. 몇째 줄 몇째 칸이라고 하지 않는다', () => {
  assert.equal(where(SAMPLE, '헹굼').summary, '헹굼은 물 온도와 탈수 사이에 있어요. 바로 위에는 이불이 있어요.'); assert.equal(where(SAMPLE, '탈수').summary, '탈수는 헹굼과 예약 사이에 있어요. 위에는 울 섬세가, 아래에는 잠금이 있어요.'); assert.deepEqual(where(SAMPLE, '헹굼').at, [1, 1]);
  assert.match(where(SAMPLE, '시작').summary, /^시작이라는 글자는 없고, 같은 일을 하는 동작 일시정지 버튼이 있어요\./); assert.match(where(SAMPLE, '삶음').summary, /읽지 못했어요/); assert.equal(where(SAMPLE, '삶음').at, undefined);
  const m = { ...SAMPLE, mark: '전원' }; assert.match(where(m, '헹굼').summary, /스티커 붙이신 전원 버튼에서 위로 한 줄, 오른쪽으로 한 칸쯤이에요\.$/); assert.match(where(m, '전원').summary, /스티커를 붙이신 그 버튼이에요/);
  assert.match(where(SAMPLE, '통세척').details.join(' '), /3초간 누름이라고 적혀 있어요/);
  for (const t of [...lines(SAMPLE), where(SAMPLE, '헹굼').summary, where(m, '헹굼').summary]) assert.doesNotMatch(t, /[첫두세네]\s?번째|\d번째/); assert.equal(count(SAMPLE), names(SAMPLE).length); assert.ok(like('탈수', '탈슈') > 0.6); assert.equal(find(SAMPLE, '없는이름'), null);
});
test('엘리베이터의 층은 숫자로 찾는다', () => { const b = { name: '엘리베이터', rows: [[{ t: '3', x: 0.3 }, { t: '4', x: 0.7 }], [{ t: '1', x: 0.3 }, { t: '2', x: 0.7 }], [{ t: 'B1', x: 0.3 }, { t: '열림', x: 0.7 }]] }; assert.equal(find(b, '삼 층').c.t, '3'); assert.equal(find(b, '3층').c.t, '3'); assert.equal(find(b, '지하 1층').c.t, 'B1'); assert.equal(find(b, '십삼 층'), null); });

// ── 앱에서 ─────────────────────────────
const cam = (frames, log = []) => { let i = 0; return { log, open: async () => { log.push('open'); return { flash: false }; }, close: async () => { log.push('close'); }, light: async () => {}, snap: async () => ({ light: 100, image: 'x' }), frame: async () => { await new Promise((r) => setTimeout(r, 1)); return typeof frames === 'function' ? frames(i++) : frames[Math.min(i++, frames.length - 1)]; } }; };
const mk = async (o = {}, opt = {}) => { const p = fake({ kind: 'android', eyes: cam([F(...WASH)]), ...o }), m = await boot(p, { seeLimit: 4000, ...opt }); m.autoListen = false; return { p, m }; };
/** 물으시면 순서대로 답한다. 되물음이 남으면 멈추지 않고 알려 준다 */
const say = async (m, p, t, ...answers) => { const q = m.hear(t); for (const a of answers) { await until(() => m.pending, 6000); m.hear(a); await until(() => !m.pending || m.pending.asked !== a, 100).catch(() => {}); } let late; await Promise.race([q, new Promise((_, no) => { late = setTimeout(() => no(new Error(`끝나지 않음: ${t} / ${m.pending ? '되물음' : ''} ${p.all().slice(-200)}`)), 9000); })]).finally(() => clearTimeout(late)); return p.all(); };
test('세탁기 버튼을 읽어 저장하고, 화면을 버튼판으로 바꾸고, 다음부터는 카메라 없이 자리를 말한다', async () => {
  const { p, m } = await mk(); let t = await say(m, p, '세탁기 버튼 읽어 줘');
  assert.match(t, /두 뼘쯤 천천히 떼어 주세요/); assert.match(t, /버튼 이름 8개를 읽고 저장했어요/); assert.match(t, /눌러도 기계가 돌아가지 않아요/); assert.deepEqual(p.eyes.log, ['open', 'close']);
  const e = p.events.filter((x) => x.type === 'pad'); assert.equal(e.length, 1); assert.deepEqual(e[0].board.rows.map((r) => r.map((c) => c.t).filter(Boolean)), [['표준', '이불', '급속'], ['물 온도', '헹굼', '탈수'], ['전원', '동작']]); assert.equal(e[0].at, undefined);
  p.clear(); t = await say(m, p, '탈수 어디 있어'); assert.match(t, /탈수는 헹굼 바로 오른쪽이에요\. 위에는 급속이, 아래에는 동작이 있어요/); assert.deepEqual(p.events.filter((x) => x.type === 'pad').at(-1).at, [1, 2]); assert.equal(p.eyes.log.length, 2, '카메라를 다시 켜지 않는다');
  p.clear(); t = await say(m, p, '세탁기 동작 버튼에 스티커 붙였어'); assert.match(t, /동작 버튼에 스티커를 붙이셨다고 기억할게요/); p.clear(); t = await say(m, p, '세탁기 표준 버튼 어디 있어'); assert.match(t, /스티커 붙이신 동작 버튼에서 위로 두 줄, 왼쪽으로 두 칸쯤이에요/);
  p.clear(); t = await say(m, p, '저장한 버튼판 뭐 있어'); assert.match(t, /1개 있어요\. 세탁기예요/); p.clear(); t = await say(m, p, '기억한 것 알려 줘'); assert.match(t, /가전 버튼판도 1개 있어요/);
  p.clear(); t = await say(m, p, '세탁기 버튼판 지워 줘', '네'); assert.match(t, /지웠어요/); assert.deepEqual(await p.store.get('boards'), []); p.clear(); t = await say(m, p, '탈수 어디 있어').catch(() => p.all()); assert.doesNotMatch(t, /헹굼 바로/);
});
test('저장해 둔 것이 있으면 여쭙고 열고, 다시 읽으라고 하시면 다시 읽는다. 붙이신 스티커는 잊지 않는다', async () => {
  const { p, m } = await mk(); await say(m, p, '세탁기 버튼 읽어 줘'); await say(m, p, '전원에 스티커 붙였어'); p.clear();
  let t = await say(m, p, '세탁기 버튼 읽어 줘', '네'); assert.match(t, /저장해 둔 세탁기 버튼판이 있어요/); assert.equal(p.eyes.log.length, 2); assert.equal(p.events.filter((x) => x.type === 'pad').length, 2);
  p.clear(); t = await say(m, p, '세탁기 버튼 다시 읽어 줘'); assert.equal(p.eyes.log.length, 4); assert.doesNotMatch(t, /사진은 저장하지 않아요/, '두 번째부터는 짧게 안내한다'); assert.equal((await p.store.get('boards'))[0].mark, '전원');
  p.clear(); await say(m, p, '기억한 것 모두 지워 줘', '네'); assert.ok(!(await p.store.get('boards'))?.length);
});
test('뜨거운 기계와 비밀번호를 누르는 기계는 자리를 알려 주지 않는다', async () => {
  const { p, m } = await mk(); let t = await say(m, p, '인덕션 버튼 읽어 줘', '아니요'); assert.match(t, /데거나 켜질 수 있어서, 자리는 알려 드리지 않아요/); assert.match(t, /볼록 스티커/); assert.deepEqual(p.eyes.log, []); assert.ok(!p.events.some((x) => x.type === 'pad'));
  p.clear(); t = await say(m, p, '도어락 버튼 읽어 줘'); assert.match(t, /버튼판을 만들지 않아요/); assert.deepEqual(p.eyes.log, []); p.clear(); t = await say(m, p, '정수기 온수 버튼 어디 있어', '아니요'); assert.match(t, /자리는 알려 드리지 않아요/);
});
test('버튼을 못 읽었으면 못 읽었다고 하고 저장하지 않는다. 그만하시면 카메라를 끈다', async () => {
  let x = await mk({ eyes: cam([F(at('전원', 0.3, 0.3), at('LG 트롬', 0.5, 0.6))]) }, { seeLimit: 700 }); let t = await say(x.m, x.p, '세탁기 버튼 읽어 줘'); assert.match(t, /하나밖에 읽지 못했어요/); assert.ok(!(await x.p.store.get('boards'))?.length); assert.ok(!x.p.events.some((e) => e.type === 'pad'));
  x = await mk({ eyes: cam([F()]) }, { seeLimit: 20000 }); const q = x.m.hear('세탁기 버튼 읽어 줘'); await until(() => x.p.eyes.log.includes('open')); x.m.stop(); await q; assert.deepEqual(x.p.eyes.log, ['open', 'close']); assert.ok(!x.p.events.some((e) => e.type === 'pad'));
  x = await mk({ eyes: { ...cam([]), open: async () => { throw new Error('카메라를 쓸 수 있는 권한이 없습니다.'); } } }); t = await say(x.m, x.p, '세탁기 버튼 읽어 줘'); assert.match(t, /카메라 권한이 필요해요/);
});
test('카메라가 없으면: 컴퓨터는 휴대폰에서 된다고 하고, 웹 버전은 연습 세탁기를 연다', async () => {
  let p = fake({ kind: 'desktop', pc: true }), m = await boot(p); m.autoListen = false; assert.match(await say(m, p, '세탁기 버튼 읽어 줘'), /휴대폰 말로에서 할 수 있어요/); assert.ok(!p.events.some((e) => e.type === 'pad'));
  p = fake({ kind: 'web' }); m = await boot(p); m.autoListen = false; let t = await say(m, p, '세탁기 버튼 읽어 줘'); assert.match(t, /연습 세탁기를 보여 드릴게요/); assert.equal(p.events.find((e) => e.type === 'pad').board.name, '연습 세탁기'); p.clear(); t = await say(m, p, '탈수는 어디 있어'); assert.match(t, /탈수는 헹굼과 예약 사이에 있어요/); assert.doesNotMatch(t, /카메라/); assert.ok(!(await p.store.get('boards'))?.length, '연습용은 저장하지 않는다');
});
test('지금 화면에 그 버튼이 있으면 스마트홈 앱의 버튼으로 듣는다', async () => {
  const see = { app: 'com.lgeha.nuts', title: 'ThinQ', more: false, items: [{ id: 1, role: '글', label: '세탁기', x: 50, y: 10 }, { id: 2, role: '버튼', label: '탈수', tap: true, x: 50, y: 50 }] }, aimed = [];
  const { p, m } = await mk({ phone: { ready: async () => true, look: async () => see, aim: async (id) => { aimed.push(id); return { ok: true }; }, mark: async (id) => { aimed.push(id); return { ok: true }; } } });
  const t = await say(m, p, '세탁기 탈수 버튼 어디 있어'); assert.doesNotMatch(t, /카메라/); assert.match(t, /탈수/); assert.deepEqual(p.eyes.log, []);
});
test('여러 장을 읽는 동안: 비스듬히 들면 바로 세우고, 어두우면 불을 켠다', async () => {
  const side = WASH.map((l) => ({ ...l, x: l.y, y: 1 - l.x - l.w, w: l.h, h: l.w, a: 90 })), turns = [], lit = []; let dark = true, n = 0; const said = [];
  const rows = await scan({ eyes: { open: async () => ({ flash: true }), close: async () => {}, light: async (b) => { lit.push(b); dark = false; }, frame: async (t) => { turns.push(t); n++; return { light: dark ? 10 : 120, r: 4 / 3, lines: t === 270 ? WASH : side }; } }, say: (t) => said.push(t), tick() {}, stopped: () => n > 60, gap: 1, limit: 5000 });
  assert.deepEqual(lit, [true]); assert.ok(turns.includes(270)); assert.deepEqual(rows[0].map((c) => c.t).filter(Boolean), ['표준', '이불', '급속']); assert.deepEqual(said, [], '첫 안내를 읽는 동안에는 끼어들지 않는다');
});
