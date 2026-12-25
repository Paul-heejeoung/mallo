// 윈도우 손(mallo-hands.exe)을 진짜 윈도우에서 확인한다. 깃허브의 윈도우에서 돈다 (.github/workflows/win-hands.yml)
//   build/hands/hands-app.exe medium node tests/hands-win.e2e.mjs [이름이 들어간 시험만]
//   node tests/hands-win.e2e.mjs --shell   바탕 화면과 설정만. 깃허브의 윈도우는 이 둘을 관리자 권한으로 띄우므로 시험도 같은 높이에서 한다(집의 윈도우는 모두 보통 권한이다)
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import readline from 'node:readline'; import assert from 'node:assert/strict';
const EXE = path.resolve('build/hands/mallo-hands.exe'), APP = path.resolve('build/hands/hands-app.exe'), OUT = path.resolve('hands-out'), shell = process.argv.includes('--shell'), only = shell ? null : process.argv[2], WIN11 = Number(os.release().split('.')[2]) >= 22000;
const GONE = '화면이 바뀌었습니다. 화면을 다시 읽으세요.', MUTE = '프로그램이 대답하지 않습니다.', DARK = '컴퓨터 화면이 잠겨 있습니다.', ME = '손 시험';
fs.mkdirSync(OUT, { recursive: true }); const wait = (ms) => new Promise((r) => setTimeout(r, ms)), kids = new Set(), all = [], looks = [];
const until = async (f, what, ms = 15000) => { for (const t = Date.now(); ;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`기다려도 안 됨: ${what}`); await wait(150); } };
const run = (exe, args = []) => { const p = spawn(exe, args, { stdio: ['pipe', 'pipe', 'pipe'] }); kids.add(p); p.on('exit', () => kids.delete(p)); p.on('error', (e) => console.log(exe, e.message)); p.stdin.on('error', () => {}); return p; };

/** 한 줄 보내고 한 줄 받는 프로그램 */
class Pipe {
  constructor(exe, args) { this.p = run(exe, args); this.asks = []; this.got = []; this.err = ''; this.bytes = []; this.gone = new Promise((r) => this.p.on('exit', r)); this.p.stdout.on('data', (b) => this.bytes.push(b)); this.p.stderr.on('data', (b) => { this.err += b; }); readline.createInterface({ input: this.p.stdout, crlfDelay: Infinity }).on('line', (l) => { const f = this.late?.size && this.late.get(JSON.parse(l).id) || this.asks.shift(); if (f) f(l); else this.got.push(l); }); }
  line(ms = 30000) { return this.got.length ? Promise.resolve(this.got.shift()) : new Promise((r, no) => { const t = setTimeout(() => no(new Error('답이 오지 않음')), ms); this.asks.push((l) => { clearTimeout(t); r(l); }); }); }
  send(s) { this.p.stdin.write(`${s}\n`); return this.line(); }
  close() { this.p.stdin.end(); return this.gone; }
}
class Hands extends Pipe {
  constructor(skip) { super(EXE, skip ? ['--skip', String(skip)] : []); this.n = 0; this.late = new Map(); }
  async ask(what, o = {}) {
    const id = ++this.n, t = Date.now(), l = await this.send(JSON.stringify({ id, do: what, ...o })), a = JSON.parse(l); this.ms = Date.now() - t; all.push(l); fs.appendFileSync(path.join(OUT, 'answers.txt'), `\n${what} ${JSON.stringify(o)} ${this.ms}ms\n${l.replace(/"image":"[^"]{40,}"/g, '"image":"…"')}\n${this.err}`); this.err = '';
    assert.equal(a.id, id); assert.ok(this.ms < 8000, `${what}에 ${this.ms}ms`); if (what === 'look') looks.push([this.ms, a.v?.window ?? a.why, a.v?.items?.length]); return a;
  }
  /** 되는 일 */ async v(what, o) { const a = await this.ask(what, o); assert.ok(a.ok, `${what} ${JSON.stringify(o ?? '')}: ${a.why}`); if (a.v?.items) this.last = a.v; return a.v; }
  /** 안 된다고 말해야 하는 일 */ async no(what, o) { const a = await this.ask(what, o); assert.equal(a.ok, false, JSON.stringify(a.v)?.slice(0, 300)); return a.why; }
  /** 낭독기가 하던 말을 마칠 때까지. 이 답만은 다른 부탁과 나란히 기다린다 */ quiet(ms = 40000) { const id = ++this.n, t = Date.now(); return new Promise((r) => { this.late.set(id, (l) => { this.late.delete(id); all.push(l); const a = JSON.parse(l); r({ ...a.v, ok: a.ok, ms: Date.now() - t, at: Date.now() }); }); this.p.stdin.write(`${JSON.stringify({ id, do: 'quiet', ms })}\n`); }); }
  /** 이름으로 찾아 누르거나 쓴다 */ tap(label, role) { return this.v('tap', { item: find(this.last, label, role).id }); }
  type(label, text, o = {}) { return this.v('type', { item: find(this.last, label).id, text, ...o }); }
}
const eye = new Pipe(APP, ['eye']), see = async (...q) => JSON.parse(await eye.send(q.join('\t'))), front = async () => (await see('front')).hwnd;
const app = async (...a) => { const p = new Pipe(APP, a), w = JSON.parse(await p.line()); await wait(300); return Object.assign(p, w, { tell: async (...q) => { const v = JSON.parse(await p.send(q.join('\t') || 'state')); assert.ok(!v?.error, v?.error); return v; } }); };
const show = (n, s) => { fs.writeFileSync(path.join(OUT, `${n}.txt`), `${s.title} | ${s.app} | ${s.window} | more=${s.more}${s.locked ? ' locked' : ''}\n${s.items.map((e) => `[${e.id}] ${e.role} "${e.label}"${Object.entries(e).filter(([k]) => !['id', 'role', 'label'].includes(k)).map(([k, v]) => ` ${k}=${v}`).join('')}`).join('\n')}\n`); return s; };
const same = (x, label, role) => (label instanceof RegExp ? label.test(x.label) : x.label === label) && (!role || x.role === role);
const has = (s, label, role) => s.items.some((x) => same(x, label, role)), find = (s, label, role) => { const e = s.items.find((x) => same(x, label, role)); assert.ok(e, `화면(${s.window})에 없음: ${role ?? ''} ${label}\n  있는 것: ${s.items.slice(0, 70).map((x) => `${x.role} ${x.label}`).join(' / ')}`); return e; };
/** 그 항목에 대 놓기 */ const rest = (label, role, k = h) => k.ask('aim', { item: find(k.last, label, role).id });
/** 지금 초점이 있는 항목 */ const spot = async (k = h) => (await k.v('look')).items.filter((x) => x.focus && x.role !== '글').map((x) => x.label);
/** 대 놓았다는 답이 참말인지. 됐다고 했으면 알려 준 키로 정말 그것이 눌리고, 못 했다고 했으면 초점이 그대로여야 한다 */ const honest = async (label, role, works) => {
  const was = await spot(), a = await rest(label, role); console.log(`  ${label}에 대 놓기: ${a.ok ? a.key : '못 함'}`); if (!a.ok) { assert.equal(a.why, '그 자리로 옮기지 못했습니다.'); assert.deepEqual(await spot(), was, `${label}: 초점은 그대로`); return; }
  assert.deepEqual(await spot(), [label]); await see('press', a.key === 'space' ? 32 : 13); await until(works, `${label}: ${a.key}로 누르기`, 4000);
};
/** 두 글이 얼마나 같은지(0~1). 띄어쓰기는 보지 않는다 */
const alike = (a, b) => { const [x, y] = [a, b].map((s) => [...s.replace(/\s/g, '')]); let row = y.map((_, i) => i + 1); x.forEach((c, i) => { let left = i + 1, up = i; row = row.map((old, j) => { left = Math.min(old + 1, left + 1, up + (c === y[j] ? 0 : 1)); up = old; return left; }); }); return 1 - row.at(-1) / Math.max(x.length, y.length); };
const since = (mark) => fs.readFileSync(path.join(OUT, 'answers.txt'), 'utf8').split(mark).pop();
const file = (n) => n.replace(/[^\w가-힣]+/g, '-').slice(0, 40);
const skipped = []; let failed = 0, count = 0; const step = async (n, f, high = false) => {
  if (high !== shell || only && !n.includes(only)) return; const t = Date.now(); count++;
  try { await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); } catch (e) {
    failed++; console.log(`✖ ${n} (${Date.now() - t}ms)\n  ${String(e.stack ?? e).split('\n').slice(0, 14).join('\n  ')}`);
    await see('shot', path.join(OUT, `${file(n)}.png`)).catch(() => {}); if (h.last) show(`${file(n)}-마지막`, h.last); fs.writeFileSync(path.join(OUT, `${file(n)}-나무.txt`), String(await see('peek', await front()).catch((x) => x)));
  }
  for (const p of kids) if (p !== h.p && p !== eye.p) p.kill(); await wait(250); if (h.p.exitCode !== null) h = new Hands();
};
let h = new Hands();

await step('주고받기: UTF-8, BOM 없음, 한 줄에 하나', async () => {
  assert.deepEqual(Object.keys(await h.v('ready')), ['on', 'see', 'ocr']); assert.equal(await h.v('ask', { what: 'hands' }), null); assert.match(await h.no('춤추기'), /모르는 부탁/); assert.deepEqual(JSON.parse(await h.send('이건 JSON이 아님')), { id: null, ok: false, why: '부탁을 알아듣지 못했습니다.' });
  const b = Buffer.concat(h.bytes); assert.equal(b[0], 0x7b); assert.ok(!b.includes(0x0d)); assert.equal(b.at(-1), 0x0a); assert.equal(b.filter((x) => x === 0x0a).length, 4);
});
const korean = (await h.v('ready')).ocr; console.log(`  한국어 글자 읽기: ${korean ? '있음' : '없음 (영어로 길만 확인)'}`);

const form = async () => { const f = await app('form'); await h.v('go', { wid: f.hwnd, quiet: true }); assert.equal(await front(), f.hwnd); await h.v('look'); return f; };
await step('막 켜져 처음 묻는 말에 2초 넘게 걸려 답하는 프로그램도 읽는다', async () => {
  const w = await app('cold', '막 켜진 창'); await h.v('go', { wid: w.hwnd, quiet: true }); const s = await h.v('look'); console.log(`  늦게 깨어난 창: ${h.ms}ms`); assert.equal(s.window, '막 켜진 창'); assert.ok(has(s, '말씀', '입력칸')); await h.v('ready'); assert.match(since('막 켜진 창'), /again/, '정말 한 번 늦었는지');
});
await step('흔한 창 읽기', async () => {
  const f = await form(), s = show('form', h.last); fs.writeFileSync(path.join(OUT, 'form-나무.txt'), await see('peek', f.hwnd)); assert.deepEqual([s.title, s.app, s.window, s.wid, s.more], [ME, 'hands-app.exe', '말로 손 시험', f.hwnd, true]); assert.deepEqual(s.items.map((x) => x.id), s.items.map((_, i) => i + 1));
  assert.equal(find(s, '저장', '버튼').tap, true); assert.equal(find(s, '보내기', '버튼').disabled, true); const m = s.items.find((x) => x.hint === 'btnMystery'); assert.ok(m?.role === '버튼' && m.x > 25 && m.x < 45 && m.y > 5 && m.y < 20, JSON.stringify(m)); assert.ok(!('x' in find(s, '저장')) && !('hint' in find(s, '저장')));
  assert.equal(find(s, '소식 받기', '체크').checked, false); assert.equal(find(s, '택배', '라디오').checked, true); assert.equal(find(s, '직접 찾기', '라디오').checked, false); assert.ok(s.items.findIndex((x) => x.label === '받는 방법') < s.items.findIndex((x) => x.label === '택배'), '묶음 이름이 속보다 먼저');
  assert.equal(find(s, '이름', '입력칸').value, '홍길동'); assert.ok(!has(s, '이름', '글'), '칸 이름을 두 번 읽지 않는다'); assert.equal(find(s, '기본', '탭').checked, true); assert.ok(!('checked' in find(s, '고급', '탭'))); assert.ok(has(s, '기본 설정입니다.', '글') && !has(s, '고급 설정입니다.')); const c = find(s, '도시', '선택 상자'); assert.deepEqual([c.value, c.open], ['서울', false]);
  assert.ok(has(s, '사과', '선택지')); assert.equal(find(s, '문서', '항목').open, false); assert.ok(!has(s, '집안일')); assert.ok(has(s, '보고서.hwp, 2026-12-24, 24KB', '항목')); assert.ok(has(s, '사진 모음, 2026-12-20', '항목')); const i = s.items.findIndex((x) => x.role === '입력칸' && x.label === '메모'); assert.deepEqual(s.items.slice(i + 1, i + 3).map((x) => `${x.role} ${x.label}`), ['글 첫째 줄입니다.', '글 둘째 줄입니다.']); assert.ok(!('value' in s.items[i]));
  assert.equal(find(s, /^파일/, '메뉴').bar, true); assert.equal(find(s, '준비됨').bar, true); assert.ok(has(s, '도움말 보기', '링크')); assert.ok(has(s, '받는 중 45%', '글')); assert.equal(find(s, '소리 크기', '입력칸').value, '30'); assert.equal(find(s, '나이', '입력칸').value, '52'); assert.ok(has(s, '1번째 줄', '선택지') && !has(s, '900번째 줄') && has(s, '긴 목록', '목록')); assert.ok(!('tap' in find(s, '긴 목록', '목록'))); assert.ok(has(s, '안내 고칠 수 없는 글', '글'));
});
await step('비밀번호 칸: 값이 나오지 않고, 쓰지 않고, 그림을 주지 않는다', async () => {
  const f = await form(), e = find(h.last, '비밀번호', '입력칸'); assert.equal(e.password, true); assert.ok(!('value' in e)); assert.equal(await h.no('type', { item: e.id, text: '새 값' }), '비밀번호 칸에는 쓰지 않습니다.'); assert.equal((await f.tell()).secret, 'hunter2비밀값');
  for (const [w, o] of [['picture'], ['photo'], ['photo', { whole: true }]]) assert.deepEqual(await h.v(w, o), { title: ME, app: 'hands-app.exe', password: true }); const s = await h.v('see'); assert.ok(!s.items.some((x) => x.role === '이미지 글자' && /[●•*]{3}/.test(x.label)));
});
await step('누르기: 버튼, 체크, 라디오, 탭, 목록, 나무, 파일, 링크', async () => {
  const f = await form(); let s = await h.tap('저장', '버튼'); assert.ok(has(s, '저장한 횟수 1')); s = await h.tap('소식 받기'); assert.equal(find(s, '소식 받기').checked, true); s = await h.tap('직접 찾기'); assert.equal(find(s, '직접 찾기').checked, true); assert.equal(find(s, '택배').checked, false); s = await h.tap('고급', '탭'); assert.ok(has(s, '고급 설정입니다.') && !has(s, '기본 설정입니다.')); s = await h.tap('배', '선택지'); assert.equal(find(s, '배', '선택지').checked, true); assert.equal(await front(), f.hwnd);
  s = await h.tap('문서', '항목'); assert.equal(find(s, '문서').open, true); assert.ok(has(s, '집안일', '항목')); s = await h.tap('집안일'); s = await h.v('tap', { item: s.items.find((x) => x.hint === 'btnMystery').id }); s = await h.tap(/^장보기/, '항목'); s = await h.tap('도움말 보기'); assert.equal(await h.no('tap', { item: find(s, '보내기', '버튼').id }), '지금은 누를 수 없는 버튼입니다.');
  assert.deepEqual((await f.tell()).log, ['누름 저장', '소식 True', '방법 직접 찾기', '탭 고급', '과일 배', '나무 문서', '나무 집안일', '누름 btnMystery', '열기 장보기.txt', '링크']);
});
await step('이름이 바뀐 버튼은 누르지 않는다', async () => {
  const f = await form(), old = find(h.last, '듣기', '버튼').id, other = new Hands(); await other.v('look'); await other.tap('이름 바꾸기'); assert.equal(await h.no('tap', { item: old }), GONE); assert.equal(await h.no('tap', { item: 9999 }), GONE); assert.ok(!(await f.tell()).log.some((x) => /turn/.test(x))); await other.close();
});
await step('메뉴를 열고 고른다', async () => {
  const f = await form(); let s = show('form-menu', await h.tap(/^파일/, '메뉴')); const e = find(s, '불러오기', '메뉴'); assert.ok(!e.bar && s.items.indexOf(e) < 4, '열린 메뉴가 먼저'); assert.equal(s.items.filter((x) => x.label === '불러오기').length, 1); s = await h.tap('불러오기'); assert.ok(!has(s, '불러오기')); assert.deepEqual((await f.tell()).log.filter((x) => /메뉴/.test(x)), ['메뉴 불러오기']); s = await h.tap(/^보기/, '메뉴'); assert.equal(find(s, '큰 글자', '메뉴').checked, true); s = await h.v('key', { keys: 'esc' });
});
await step('대화 상자를 띄우는 버튼: 멈추지 않고, 이어서 읽고 누른다', async () => {
  const f = await form(); let s = show('form-dialog', await h.tap('모두 지우기')); assert.ok(h.ms < 5000, `${h.ms}ms`); assert.equal(s.window, '확인'); s = await h.v('look'); assert.ok(has(s, '정말 모두 지울까요?', '글') && !has(s, '저장')); s = await h.tap(/^(예|Yes)/, '버튼'); assert.equal(s.window, '말로 손 시험'); assert.deepEqual((await f.tell()).log, ['누름 모두 지우기', '대답 Yes']);
});
for (const [kind, names] of [['옛 방식', [['단추', '버튼'], ['도구', '버튼'], ['이음', '링크'], ['확인칸', '체크'], ['인쇄', '메뉴'], ['줄 하나', '항목']]], ['새 방식', [['단추', '버튼'], ['이음', '링크'], ['확인칸', '체크'], ['인쇄', '메뉴']]]]) await step(`${kind} 창에서 무엇을 눌러 상자가 떠도 바로 읽고 닫는다`, async () => {
  const w = await app('boxes', ...(kind === '새 방식' ? ['wpf'] : [])); await h.v('go', { wid: w.hwnd, quiet: true }); let s = await h.v('look'); fs.writeFileSync(path.join(OUT, `boxes-${kind}-나무.txt`), await see('peek', w.hwnd));
  for (const [name, role] of names) { if (role === '메뉴') s = await h.tap('차림', '메뉴'); s = await h.tap(name, role); assert.equal(s.window, '상자', `${name}: ${JSON.stringify(s).slice(0, 300)}`); assert.ok(h.ms < 4000, `${name} ${h.ms}ms`); assert.ok(has(s, '상자의 글', '글')); s = await h.tap(/^(확인|OK)$/, '버튼'); assert.equal(s.window, '상자 창', name); if (role === '체크') assert.equal(find(s, name, role).checked, true); }
  assert.deepEqual((await w.tell()).log, names.map(([n]) => n), '한 번씩만 눌렀다');
});
await step('선택 상자: 펼쳐 고르기, 이름으로 고르기, 없는 이름', async () => {
  const f = await form(); let s = show('form-combo', await h.tap('도시', '선택 상자')); assert.equal(find(s, '도시', '선택 상자').open, true); s = await h.tap('대구', '선택지'); assert.equal(find(s, '도시', '선택 상자').value, '대구'); s = await h.type('도시', '제주'); assert.equal(find(s, '도시', '선택 상자').value, '제주'); assert.equal(find(s, '도시', '선택 상자').open, false);
  const why = await h.no('type', { item: find(s, '도시').id, text: '평양' }); assert.ok(why.startsWith('그런 이름이 없습니다. 고를 수 있는 것: 서울, 부산, 대구'), why); assert.equal(why.split(',').length, 20); s = await h.v('look'); s = await h.type('받는 곳', '동네 가게'); assert.equal(find(s, '받는 곳', '선택 상자').value, '동네 가게'); s = await h.type('받는 곳', '회사'); assert.equal(find(s, '받는 곳', '선택 상자').value, '회사');
  const l = (await f.tell()).log; assert.ok(l.includes('도시 대구') && l.includes('도시 제주') && l.includes('받는 곳 글 동네 가게') && l.includes('받는 곳 고름 회사'), l.join());
});
await step('쓰기: 한 줄은 통째로, 여러 줄은 커서 자리에, 골라 둔 글도 지우지 않는다', async () => {
  const f = await form(); let s = await h.type('이름', '김말로 꿹뷁 😀 ABC'); assert.equal((await f.tell()).who, '김말로 꿹뷁 😀 ABC'); s = await h.type('이름', ''); assert.equal((await f.tell()).who, ''); await f.tell('caret', 'memo', 0, 4); s = await h.v('look'); s = await h.type('메모', ' 끼운 줄\n또 한 줄 한글 ABC 123 ');
  assert.equal((await f.tell()).memo, '첫째 줄 끼운 줄\r\n또 한 줄 한글 ABC 123 입니다.\r\n둘째 줄입니다.'); assert.ok(has(s, '첫째 줄 끼운 줄', '글') && has(s, '또 한 줄 한글 ABC 123 입니다.', '글') && has(s, '둘째 줄입니다.', '글')); assert.match(await h.no('type', { item: find(s, '저장', '버튼').id, text: '글' }), /쓸 수 있는 칸이 아닙니다/);
});
await step('넘기기: 긴 목록과 긴 글', async () => {
  const f = await form(), on = find(h.last, '긴 목록', '목록').id; let s = await h.v('scroll', { dir: 'down', on }); assert.ok(!has(s, '1번째 줄')); assert.ok(s.items.some((x) => /^(2|3)\d번째 줄$/.test(x.label))); s = await h.v('scroll', { dir: 'down' }); assert.ok(!has(s, '23번째 줄')); s = await h.v('scroll', { dir: 'up' }); s = await h.v('scroll', { dir: 'up' }); assert.ok(has(s, '1번째 줄')); s = await h.v('look'); s = await h.type('메모', Array.from({ length: 60 }, (_, i) => `${i + 1}째 긴 글`).join('\n')); assert.ok(has(s, /60째 긴 글/, '글') && !has(s, '5째 긴 글'), '커서가 있는 자리를 읽는다'); assert.equal((await f.tell()).log.length, 0);
});
await step('키보드와 숫자 칸', async () => {
  const f = await form(); await h.v('key', { keys: 'ctrl+s' }); await h.v('key', { keys: 'f5' }); await h.v('key', { keys: 'cmd+a' }); await h.v('key', { keys: 'alt+left' }); assert.equal(await h.no('key', { keys: 'ctrl+꿹' }), '모르는 키입니다.'); assert.deepEqual((await f.tell()).log, ['키 S, Control', '키 F5', '키 A, Control', '키 Left, Alt']);
  await f.tell('caret', 'memo', 0, 0); await h.v('key', { keys: 'tab' }); assert.equal((await f.tell()).active, 'city'); await h.v('key', { keys: 'Shift+Tab' }); assert.equal((await f.tell()).active, 'memo'); await h.v('key', { keys: 'ctrl+end' }); await h.v('key', { keys: 'enter' }); await h.v('key', { keys: 'ctrl+home' }); await h.v('key', { keys: 'delete' }); assert.equal((await f.tell()).memo, '째 줄입니다.\r\n둘째 줄입니다.\r\n');
  await h.v('look'); await h.type('소리 크기', '70'); assert.ok((await f.tell()).log.includes('소리 70')); const s = await h.type('나이', '60', { enter: true }); assert.equal(find(s, '나이', '입력칸').value, '60'); assert.ok((await f.tell()).log.includes('나이 60'));
});

await step('입력칸을 누르면 커서만 옮긴다', async () => {
  const f = await form(), at = async (label, name, role = '입력칸') => { const s = await h.tap(label, role), e = find(s, label, role); assert.equal(e.focus, true, `${label}: ${JSON.stringify(e)}`); assert.deepEqual(s.items.filter((x) => x.focus).map((x) => x.id), [e.id], '초점은 한 곳뿐'); if (name) assert.equal((await f.tell()).active, name); };
  await at('이름', 'who'); await at('메모', 'memo'); await at('비밀번호', 'secret'); await at('나이', 'age'); await at('소리 크기', 'volume'); await at('이름', 'who'); const t = await f.tell(); assert.deepEqual([t.who, t.secret, t.memo], ['홍길동', 'hunter2비밀값', '첫째 줄입니다.\r\n둘째 줄입니다.']); assert.deepEqual(t.log, [], '누르거나 바꾼 것이 없다'); assert.equal(find(h.last, '소리 크기').value, '30');
});
// 대 놓기: 누르지 않고 초점만 옮긴다. 누르는 것은 쓰는 분이 글쇠로 직접 한다. 알려 준 키를 진짜로 눌러 맞는지도 본다
await step('대 놓기: 버튼, 체크, 링크에 초점만 옮기고, 알려 준 키를 누르면 그때 눌린다', async () => {
  const f = await form(), mouse = await see('mouse'); await h.tap('이름', '입력칸');
  for (const [label, role, key, code, log] of [['저장', '버튼', 'space', 32, ['키 Space', '누름 저장']], ['소식 받기', '체크', 'space', 32, ['키 Space', '소식 True']], ['도움말 보기', '링크', 'enter', 13, ['링크']], ['저장', '버튼', 'space', 32, ['키 Space', '누름 저장']], ['도움말 보기', '링크', 'enter', 13, ['링크']]]) { // 링크는 초점을 잃고도 제게 있다고 한다. 다시 대 놓을 때도 정말 옮겨야 한다
    const a = await rest(label, role); assert.deepEqual([a.ok, a.key, a.v], [true, key, { ok: true, key }], `${label}: ${a.why}`); assert.deepEqual(await spot(), [label], '초점이 거기에만 있다'); await wait(400); assert.deepEqual((await f.tell()).log, [], `${label}: 대 놓기만 했는데 눌림`); await see('press', code); await wait(300); assert.deepEqual((await f.tell()).log, log, `${label}: ${key}로 누르기`);
  }
  let a = await rest('택배', '라디오'); assert.deepEqual([a.ok, a.key], [true, 'space'], a.why); a = await rest('비밀번호', '입력칸'); assert.deepEqual(a, { id: a.id, ok: true, v: { ok: true, key: null } }, '비밀번호 칸은 초점만. 값도, 누르는 키도 없다'); assert.equal((await f.tell()).active, 'secret'); assert.deepEqual(await see('mouse'), mouse, '마우스는 그대로');
  const me = await app('plain', '말로'), k = new Hands(me.pid); await k.v('raise', { hwnd: me.hwnd }); await k.v('look'); a = await rest('저장', '버튼', k); assert.equal(a.ok, true, a.why); assert.equal(await front(), f.hwnd, '말로가 앞에 있어도 그 창을 앞으로'); assert.deepEqual(await spot(k), ['저장']); assert.deepEqual((await f.tell()).log, []); await k.close();
});
await step('대 놓기: 초점을 받을 수 없거나 초점만 가도 값이 바뀌는 것은 못 했다고 하고, 아무것도 바꾸지 않는다', async () => {
  const f = await form(); await h.tap('이름', '입력칸'); for (const [label, role] of [['저장한 횟수 0', '글'], ['준비됨', '글'], ['받는 방법', '글'], ['보내기', '버튼'], ['직접 찾기', '라디오'], ['배', '선택지'], ['고급', '탭']]) { const a = await rest(label, role); assert.deepEqual([a.ok, a.why, 'v' in a], [false, '그 자리로 옮기지 못했습니다.', false], label); assert.deepEqual(await spot(), ['이름'], `${label}: 초점은 그대로`); }
  assert.equal(await h.no('aim', { item: 9999 }), GONE); assert.equal(await h.no('aim'), GONE); const t = await f.tell(); assert.deepEqual([t.active, t.log], ['who', []]);
});
await step('대 놓기: 메뉴와 도구 버튼도, 됐다고 하면 정말 그것이 눌리고 아니면 초점이 그대로다', async () => {
  const f = await form(); await h.tap('이름', '입력칸'); await honest('파일(F)', '메뉴', async () => has(await h.v('look'), '인쇄', '메뉴')); const t = await f.tell(); assert.deepEqual([t.active, t.log.filter((x) => x !== '키 Return')], ['who', []]);
  let w = await app('boxes'); await h.v('go', { wid: w.hwnd, quiet: true }); await h.v('look'); const base = h.last.window; await honest('도구', '버튼', async () => (await h.v('look')).window !== base);
  w = await app('wpf'); await h.v('go', { wid: w.hwnd, quiet: true }); await h.v('look'); await honest('파일', '메뉴', async () => has(await h.v('look'), '새 글', '메뉴')); assert.deepEqual((await w.tell()).log, []);
});
await step('대 놓기: 새 방식 창(WPF)', async () => {
  const w = await app('wpf'); await h.v('go', { wid: w.hwnd, quiet: true }); await h.v('look'); for (const [label, role, key, code, log] of [['굵게', '버튼', 'space', 32, '굵게 True'], ['미세 먼지', '링크', 'enter', 13, '링크'], ['알림 켜기', '체크', 'space', 32, '알림 True'], ['통로', '라디오', 'space', 32, '자리 통로']]) {
    const a = await rest(label, role); assert.deepEqual([a.ok, a.key], [true, key], `${label}: ${a.why}`); assert.deepEqual(await spot(), [label]); await wait(300); assert.deepEqual((await w.tell()).log, [], `${label}: 대 놓기만 했는데 눌림`); await see('press', code); await wait(300); assert.deepEqual((await w.tell()).log, [log]);
  }
  for (const [label, role] of [[/^오늘은 날씨가 맑고/, '글'], ['둘째 탭', '탭']]) { const a = await rest(label, role); assert.equal(a.ok, false, String(label)); assert.deepEqual(await spot(), ['통로']); } assert.equal(find(h.last, '첫 탭', '탭').checked, true); assert.deepEqual((await w.tell()).log, []);
});
await step('새 방식 창(WPF)', async () => {
  const w = await app('wpf'); await h.v('go', { wid: w.hwnd, quiet: true }); let s = show('wpf', await h.v('look')); fs.writeFileSync(path.join(OUT, 'wpf-나무.txt'), await see('peek', w.hwnd)); assert.equal(s.window, '새 방식 창'); const p = s.items.find((x) => x.password); assert.ok(p?.label === '비밀번호' && !('value' in p)); assert.ok(has(s, /^오늘은 날씨가 맑고/, '글')); assert.ok(has(s, '미세 먼지', '링크')); assert.equal(find(s, '굵게', '버튼').checked, false); assert.equal(find(s, '제목', '입력칸').value, '한 줄 칸'); assert.ok(has(s, '가나다', '글') && has(s, '라마바', '글')); assert.equal(find(s, '첫 탭', '탭').checked, true); assert.ok(has(s, '첫 탭의 내용')); assert.ok(has(s, '1, 손님 1', '항목') && !has(s, /손님 400$/)); assert.equal(s.more, true);
  for (const x of ['제목', '비밀번호', '본문', '제목']) { s = await h.tap(x, '입력칸'); assert.deepEqual(s.items.filter((e) => e.focus).map((e) => e.label), [x], '커서가 그 칸에만 있다'); }
  s = await h.tap('굵게'); assert.equal(find(s, '굵게').checked, true); assert.equal(find(s, '알림 켜기', '체크').checked, false); s = await h.tap('알림 켜기', '체크'); assert.equal(find(s, '알림 켜기', '체크').checked, true); s = await h.tap('알림 켜기', '체크'); assert.equal(find(s, '알림 켜기', '체크').checked, false); assert.equal(find(s, '창가', '라디오').checked, true); s = await h.tap('통로', '라디오'); assert.deepEqual([find(s, '창가', '라디오').checked, find(s, '통로', '라디오').checked], [false, true]); s = await h.type('제목', '새 제목 한글'); s = await h.type('본문', '끼움\n둘째 끼움'); s = show('wpf-combo', await h.tap('도시', '선택 상자')); s = await h.tap('부산', '선택지'); assert.equal(find(s, '도시', '선택 상자').value, '부산'); s = await h.type('도시', '제주'); assert.equal(find(s, '도시', '선택 상자').value, '제주'); assert.equal(await h.no('type', { item: find(s, '도시', '선택 상자').id, text: '평양' }), '그런 이름이 없습니다. 고를 수 있는 것: 서울, 부산, 제주');
  s = await h.v('look'); s = show('wpf-menu', await h.tap('파일', '메뉴')); s = await h.tap('새 글', '메뉴'); s = await h.tap('둘째 탭', '탭'); assert.ok(has(s, '둘째 탭의 내용')); s = await h.tap('미세 먼지', '링크'); s = await h.tap('2, 손님 2', '항목'); s = await h.tap('확인', '버튼'); assert.equal(s.window, '알림'); assert.ok(has(s, '저장했습니다.')); s = await h.v('key', { keys: 'enter' }); assert.equal(s.window, '새 방식 창');
  const t = await w.tell(); assert.equal(t.제목, '새 제목 한글'); assert.match(t.본문, /끼움\r?\n둘째 끼움/); assert.equal(t.본문.replace(/끼움\r?\n둘째 끼움/, '').replace(/\r/g, ''), '가나다\n라마바'); assert.deepEqual(t.log, ['굵게 True', '알림 True', '알림 False', '자리 통로', '도시 부산', '도시 제주', '메뉴 새 글', '링크', '열기 손님 2', '확인', '알림 닫힘']);
});
await step('이름표 없는 그림 창: 찍어서 읽고 누른다', async () => {
  const w = await app('drawn'); await h.v('go', { wid: w.hwnd, quiet: true }); let s = await h.v('look'); assert.ok(!has(s, /예매|Busan/)); s = show('drawn', await h.v('see')); assert.equal(s.seen, true); if (korean) for (const t of ['기차표 예매 안내', '서울에서 부산까지 오전 9시에 떠납니다.', '시간표 보기']) { const [best, label] = s.items.filter((x) => x.role === '이미지 글자').map((x) => [alike(x.label, t), x.label]).sort((a, b) => b[0] - a[0])[0]; console.log(`  글자 읽기: ${t} → ${label} (${Math.round(best * 100)}%)`); assert.ok(best >= 0.8, `${t} → ${label}`); } assert.ok(has(s, /Seoul.*Busan/i, '이미지 글자'));
  const m = await see('mouse'), p = await h.v('picture'); if (korean) { const e = find(s, /시간표\s?보기/, '이미지 글자'); assert.ok(Math.abs(e.x - 50) < 6 && Math.abs(e.y - 78) < 8, JSON.stringify(e)); s = await h.v('tap', { item: e.id }); assert.equal(s.seen, true); assert.deepEqual((await w.tell()).log, ['그림 단추']); } await h.v('point', { x: 50, y: 78 }); assert.deepEqual((await w.tell()).log, ['그림 단추']); assert.deepEqual(await see('mouse'), m, '마우스는 제자리로');
  const l = p.lines.find((x) => /010-?1234/.test(x.t.replace(/\s/g, ''))); assert.ok(l && l.x > 0 && l.x < 0.5 && l.y > 0.2 && l.y < 0.5 && l.w > 0.1 && l.w < 0.6, JSON.stringify(p.lines)); const j = Buffer.from(p.image, 'base64'); fs.writeFileSync(path.join(OUT, 'picture.jpg'), j); assert.equal(j.readUInt16BE(0), 0xffd8); const f = await h.v('photo'); assert.equal(f.whole, true); assert.ok(f.image.length > 1000);
});
// 저시력이신 분은 화면을 150%, 200%로 키워 쓰신다. 배율을 모르는 옛 프로그램은 윈도우가 그림째 늘려 보여 주므로 자리가 어긋나기 쉽다
await step('화면을 150%로 키워도 제자리를 읽고 누른다', async () => {
  const now = await see('zoom', 150); await wait(3000); if (now !== 150) { skipped.push(`화면 배율 150%: 이 컴퓨터의 화면은 ${now}%까지만 된다`); return; } const k = new Hands(); try {
    for (const [name, ...old] of [['배율을 아는 창'], ['배율을 모르는 창', '옛']]) {
      const w = await app('drawn', ...old); await k.v('go', { wid: w.hwnd, quiet: true }); await k.v('look'); let s = show(`drawn-150-${name}`, await k.v('see')); fs.writeFileSync(path.join(OUT, `drawn-150-${name}.jpg`), Buffer.from((await k.v('picture')).image, 'base64')); await see('shot', path.join(OUT, `drawn-150-${name}.png`)); const e = find(s, /Seoul.*Busan/, '이미지 글자'); assert.ok(e.x > 12 && e.x < 42 && Math.abs(e.y - 35) < 8, `${name} ${JSON.stringify(e)}`); if (korean) { await k.tap(/시간표\s?보기/, '이미지 글자'); } else await k.v('point', { x: 50, y: 78 }); assert.deepEqual((await w.tell()).log, ['그림 단추'], name); w.p.kill();
      const f = await app('form', ...old); await k.v('go', { wid: f.hwnd, quiet: true }); s = show(`form-150-${name}`, await k.v('look')); const m = s.items.find((x) => x.hint === 'btnMystery'); assert.ok(m.x > 25 && m.x < 45 && m.y > 5 && m.y < 20, `${name} ${JSON.stringify(m)}`); await k.tap(/^보고서/, '항목'); await k.tap('이름', '입력칸'); await k.v('point', { x: m.x, y: m.y }); assert.deepEqual((await f.tell()).log, ['열기 보고서.hwp', '누름 btnMystery'], name); f.p.kill();
    }
  } finally { await see('zoom', 100); await wait(3000); await k.close(); }
});
await step('말로가 앞에 있으면 그 뒤의 창을 읽고, 말로를 앞으로 가져온다', async () => {
  const f = await form(), me = await app('plain', '말로'), k = new Hands(me.pid); assert.equal(await k.v('raise', { hwnd: me.hwnd }), true); assert.equal(await front(), me.hwnd); let s = await k.v('look'); assert.equal(s.window, '말로 손 시험'); assert.equal(await front(), me.hwnd, '읽기만 했는데 앞 창이 바뀜'); s = await k.tap('저장', '버튼'); assert.ok(has(s, '저장한 횟수 1')); assert.equal(await front(), me.hwnd, '버튼은 뒤에서 누른다'); assert.ok(!(await k.v('windows')).some((x) => x.wid === me.hwnd));
  for (let i = 0; i < 5; i++) { await see('press', 16); await k.v('go', { wid: f.hwnd, quiet: true }); assert.equal(await front(), f.hwnd); if (i === 2) { await see('fold', me.hwnd); await wait(500); } await see('press', 16); /* 쓰는 분이 막 글쇠를 눌렀다. 그 뒤에는 윈도우가 자리를 더 꼭 지킨다 */ assert.equal(await k.v('raise', { hwnd: me.hwnd }), true); assert.equal(await front(), me.hwnd, `가져오기 ${i}`); }
  await k.v('skip', { pids: [] }); assert.equal((await k.v('front')).window, '말로'); await k.v('skip', { pids: [me.pid, f.pid] }); assert.ok(!/말로/.test((await k.v('front')).window)); assert.equal(await k.v('raise', { hwnd: 1 }), false); await k.close();
});
await step('창 목록과 옮겨 가기', async () => {
  const f = await form(), w = await app('plain', '둘째 창'); await h.v('go', { wid: w.hwnd, quiet: true }); let l = await h.v('windows'); fs.writeFileSync(path.join(OUT, 'windows.json'), JSON.stringify([l, await see('windows')], null, 1)); assert.deepEqual([l[0].window, l[0].front, l[0].app, l[0].title], ['둘째 창', true, 'hands-app.exe', ME]); assert.equal(l.filter((x) => x.front).length, 1); assert.ok(l.some((x) => x.wid === f.hwnd)); assert.ok(l.every((x) => x.window && x.title && x.window !== 'Program Manager'), JSON.stringify(l));
  await see('fold', f.hwnd); await wait(400); l = await h.v('windows'); assert.ok(l.some((x) => x.wid === f.hwnd), '접힌 창도 목록에 있다'); const s = await h.v('go', { wid: f.hwnd }); assert.equal(s.window, '말로 손 시험'); assert.equal(await front(), f.hwnd); w.p.kill(); await w.gone; assert.equal(await h.no('go', { wid: w.hwnd }), '그 창은 이미 닫혔습니다.');
});
await step('옛 프로그램의 창: 이름이 같고 크기가 없는 주인 창이 뒤에 있어도 진짜 창을 읽는다', async () => {
  const f = await app('old', '옛 장부'); await h.v('go', { wid: f.hwnd, quiet: true }); let s = await h.v('look'); assert.deepEqual([s.wid, s.window], [f.hwnd, '옛 장부']); s = await h.type('말씀', '외상 3만 원'); assert.equal(find(s, '말씀', '입력칸').value, '외상 3만 원'); assert.deepEqual((await h.v('windows')).filter((x) => x.window === '옛 장부').map((x) => x.wid), [f.hwnd]); assert.equal((await see('windows')).filter((x) => x.title === '옛 장부').length, 2, '주인 창이 정말 있다'); f.p.kill();
});
await step('시작 메뉴가 열려 있어도 말로를 앞으로 가져온다', async () => { const me = await app('plain', '말로'), k = new Hands(me.pid); await k.v('raise', { hwnd: me.hwnd }); await k.v('key', { keys: 'win' }); await until(async () => (await front()) !== me.hwnd, '시작 메뉴 열기', 5000); console.log(`  시작 메뉴: ${JSON.stringify(await see('front'))}`); assert.equal(await k.v('raise', { hwnd: me.hwnd }), true); assert.equal(await front(), me.hwnd); await k.close(); });
// 관리자 권한 창이 앞에 있고 거기서 막 글쇠를 누르셨으면, 윈도우는 보통 권한 프로그램이 앞으로 나서는 것을 모두 막는다(열한 가지 길을 재 봤다). 했다고 거짓말하지 않는지와, 그 창이 사라지면 되는지를 본다
await step('관리자 권한 창은 locked라고 말하고, 말로를 그 앞으로 가져오지 못하면 못 했다고 말한다', async () => {
  const me = await app('plain', '말로'), k = new Hands(me.pid); fs.writeFileSync('high.flag', ''); try { const w = await until(async () => (await see('windows')).find((x) => x.title === '관리자 창'), '관리자 창 뜨기'); await until(async () => (await front()) === w.hwnd, '관리자 창이 앞에 오기', 5000); const s = await k.v('look'); assert.deepEqual([s.window, s.locked, s.items], ['관리자 창', true, []]); assert.match(await k.no('key', { keys: 'enter' }), /관리자 권한/); fs.writeFileSync('high.key', ''); await until(() => !fs.existsSync('high.key'), '관리자 창에서 글쇠 누르기', 5000); await wait(200); const up = await k.v('raise', { hwnd: me.hwnd }); console.log(`  관리자 권한 창 앞으로 가져오기: ${up} (${k.ms}ms)`); assert.equal(up, (await front()) === me.hwnd, '정말 앞에 왔을 때만 true'); assert.ok(k.ms < 4000); } finally { fs.rmSync('high.flag', { force: true }); } await until(async () => !(await see('windows')).some((x) => x.title === '관리자 창'), '관리자 창 닫힘'); await see('press', 16); assert.equal(await k.v('raise', { hwnd: me.hwnd }), true); assert.equal(await front(), me.hwnd); await k.close();
});

// ── 멈추는 프로그램 ──
const slow = async () => { const w = await app('slow'); await h.v('go', { wid: w.hwnd, quiet: true }); await h.v('look'); return w; };
const BUSY = { title: ME, app: 'hands-app.exe', window: '', items: [], more: false, busy: true };
for (const [name, go, mark] of [['누르기', () => h.tap('보내기', '버튼'), '보냄'], ['쓰기', () => h.type('받는 사람', '김말로', { enter: true }), '씀'], ['키', () => h.v('key', { keys: 'f9' }), '키']]) await step(`${name} 뒤에 멈추면 busy로 답하고, 한 번만 한다`, async () => {
  const w = await slow(), f = await app('plain', '다른 창'); await h.v('go', { wid: w.hwnd, quiet: true }); assert.deepEqual(await go(), BUSY); assert.equal(await h.no('look'), MUTE); const s = await h.v('go', { wid: f.hwnd }); assert.equal(s.window, '다른 창'); const l = (await w.tell()).log; assert.deepEqual(l.filter((x) => x === mark), [mark], l.join());
});
await step('넘긴 뒤에 멈추면 busy', async () => { const w = await slow(), on = find(h.last, '긴 목록', '목록').id; await w.tell('sly', '켜기'); assert.deepEqual(await h.v('scroll', { dir: 'down', on }), BUSY); assert.ok((await w.tell()).log.includes('넘김')); });
await step('답을 먼저 보낸 뒤 뒤늦게 깨어나도 더 누르지 않는다', async () => {
  const w = await slow(), item = find(h.last, '느린 상자', '선택 상자').id; await w.tell('syrup', '켜기'); assert.equal(await h.no('type', { item, text: '10째', enter: true }), MUTE); assert.ok(h.ms > 7000, `기다리다가 답을 먼저 보낸 것인지 ${h.ms}ms`); await wait(6000); await w.tell('syrup', '끄기'); assert.deepEqual((await w.tell()).log, [], '늦게 깨어나 고르거나 누른 것이 없다'); await h.v('ready'); assert.match(since('"느린 창"'), /late/, '뒤늦게 깨어난 일이 정말 있었는지'); let s = await h.v('look'); assert.equal(find(s, '느린 상자').value, undefined); s = await h.type('느린 상자', '10째'); assert.equal(find(s, '느린 상자').value, '10째'); await h.tap('세기'); assert.deepEqual((await w.tell()).log, ['고름 10째', '셈'], '그 뒤의 부탁은 한 번씩만 한다');
});
await step('뒤늦게 끝난 읽기가 항목 번호를 바꾸지 않는다', async () => {
  const w = await slow(), f = await app('form'); await h.v('go', { wid: w.hwnd, quiet: true }); await w.tell('sly', '켜기'); const a = await h.ask('look'); assert.deepEqual([a.ok, a.why], [false, MUTE]); await h.v('go', { wid: f.hwnd, quiet: true }); await h.v('look'); const item = find(h.last, '저장', '버튼').id; await wait(6000); const s = await h.v('tap', { item }); assert.match(since('"느린 창"'), /late/, '뒤늦은 읽기가 정말 있었는지'); assert.ok(has(s, '저장한 횟수 1'));
});
for (const deep of [false, true]) await step(`대답 없는 창${deep ? '(화면을 물으면 멈춤)' : ''}이 앞에 있어도 답하고, 다음 부탁을 받는다`, async () => {
  const f = await app('form'), w = await app('hang', ...(deep ? ['속'] : [])); await wait(1600); await h.v('go', { wid: f.hwnd, quiet: true }); if (deep) await h.v('go', { wid: w.hwnd, quiet: true }); else assert.deepEqual(await h.v('go', { wid: w.hwnd }), BUSY); const a = await h.ask('look'); assert.deepEqual([a.ok, a.why], [false, MUTE]); assert.equal((await h.v('ready')).on, true);
  if (!deep) { await h.ask('key', { keys: 'enter' }); await see('press', 13); await wait(6500); console.log(`  멈춘 지 오래된 창: ${JSON.stringify(await see('front'))}`); assert.equal((await h.v('front')).window, '멈춘 창'); assert.equal(await h.no('look'), MUTE); assert.equal(await h.no('see'), MUTE); } const s = await h.v('go', { wid: f.hwnd }); assert.equal(s.window, '말로 손 시험'); assert.equal(await front(), f.hwnd);
});
await step('표준 입력을 닫으면 끝난다', async () => {
  const a = new Hands(); await a.v('ready'); let t = Date.now(); await a.close(); assert.ok(Date.now() - t < 1500, `${Date.now() - t}ms`); const w = await app('hang', '속'); await h.v('go', { wid: w.hwnd, quiet: true }); const b = new Hands(); await b.v('ready'); b.p.stdin.write('{"id":9,"do":"look"}\n'); await wait(300); t = Date.now(); await b.close(); assert.ok(Date.now() - t < 4500, `${Date.now() - t}ms`);
});

// ── 진짜 프로그램 ──
const front2 = (re, what) => until(async () => { const x = await see('front'); return re.test(`${x.title} ${x.exe}`) && x; }, what, 40000), /** 새로 뜬 창에 윈도우가 앞자리를 내주지 않을 때가 있다. 말로가 하듯 앞으로 가져온다 */ bring = async (re, what) => { const w = await until(async () => (await see('windows')).find((x) => re.test(`${x.title} ${x.exe}`)), what, 40000); await h.v('go', { wid: w.hwnd, quiet: true }); }, kill = (exe) => new Promise((r) => { const p = spawn('taskkill', ['/f', '/t', '/im', exe]); p.on('exit', r); });
await step('메모장: 읽기는 티가 나지 않고, 한글을 커서 자리에 넣고, 저장을 묻는 상자를 읽고 누른다', async () => {
  run('notepad.exe'); const w = (await front2(/notepad/i, '메모장 뜨기')).hwnd; await wait(1500); let s = show('notepad', await h.v('look')); fs.writeFileSync(path.join(OUT, 'notepad-나무.txt'), await see('peek', w)); const box = () => { const e = h.last.items.find((x) => x.role === '입력칸' && !x.bar); assert.ok(e, '글 칸'); return e.id; }; assert.equal(s.app, 'notepad.exe');
  s = show('notepad-typed', await h.v('type', { item: box(), text: '안녕하세요. 말로입니다.\n둘째 줄 꿹뷁 😀' })); assert.ok(has(s, '안녕하세요. 말로입니다.', '글') && has(s, '둘째 줄 꿹뷁 😀', '글')); await see('select', w, 3, 5); const now = async () => [await see('front'), await see('edit', w), await see('mouse')], was = await now(); for (let i = 0; i < 5; i++) await h.v('look'); await h.v('see'); assert.deepEqual(await now(), was, '읽기만 했는데 달라짐'); assert.deepEqual([was[1].start, was[1].end], [3, 5]);
  await h.v('look'); await h.v('type', { item: box(), text: '[끼움]' }); assert.match((await see('edit', w)).text.replace(/\r\n?/g, '\n'), /^안녕하\[?세?요?\[끼움\](세요)?\. 말로입니다\.\n둘째 줄 꿹뷁 😀$/); s = show('notepad-ask', await h.v('key', { keys: WIN11 && s.items.some((x) => x.role === '탭') ? 'ctrl+w' : 'alt+f4' })); assert.ok(!has(s, /^(Popup|팝업)$/), '속이 빈 껍데기 이름은 읽지 않는다'); s = await h.tap(/저장 안 함|Don.t Save/i, '버튼'); await until(async () => !(await see('windows')).some((x) => x.hwnd === w), '메모장 닫힘');
});
await kill('notepad.exe');
await step('메모장: 글꼴 상자에서 크기를 고르고, 저장하는 상자에 이름을 써서 저장한다', async () => {
  const to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'save-')), '장보기.txt'); run('notepad.exe'); await front2(/notepad/i, '메모장 뜨기'); await wait(1500); let s = await h.v('look'); s = await h.v('type', { item: s.items.find((x) => x.role === '입력칸' && !x.bar).id, text: '우유와 두부' });
  if (has(s, /^(Format|서식)/, '메뉴')) { await h.tap(/^(Format|서식)/, '메뉴'); s = show('font', await h.tap(/^(Font|글꼴)/, '메뉴')); assert.match(s.window, /^(Font|글꼴)/); s = await h.type(/^(Size|크기)/, '20'); assert.equal(find(s, /^(Size|크기)/, '선택 상자').value, '20'); s = await h.tap(/^(Cancel|취소)/, '버튼'); assert.match(s.window, /Notepad|메모장/); }
  await h.v('key', { keys: 'ctrl+s' }); await wait(1500); s = show('save', await h.v('look')); assert.match(s.window, /^(Save As|다른 이름으로 저장)/i); const name = s.items.find((x) => /^(File name|파일 이름)/i.test(x.label) && /입력칸|선택 상자/.test(x.role)); assert.ok(name, '이름 칸'); await h.v('type', { item: name.id, text: to }); await h.tap(/^(Save|저장)/, '버튼'); await until(() => fs.existsSync(to), '파일이 생김'); assert.match(fs.readFileSync(to, 'utf8'), /^\ufeff?우유와 두부/); await wait(500); s = await h.v('look'); assert.match(s.window, /장보기/);
});
await kill('notepad.exe');
await step('탐색기: 폴더와 파일을 읽고 연다', async () => {
  const dir = path.join(os.tmpdir(), '말로 시험 폴더'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.join(dir, '안쪽 폴더'), { recursive: true }); fs.writeFileSync(path.join(dir, '편지.txt'), '편지입니다.'); fs.writeFileSync(path.join(dir, '안쪽 폴더', '속.txt'), '속에 있는 글입니다.'); run('explorer.exe', [dir]); await bring(/말로 시험 폴더/, '탐색기 뜨기'); await wait(2500);
  let s = show('explorer', await h.v('look')); fs.writeFileSync(path.join(OUT, 'explorer-나무.txt'), await see('peek', s.wid)); assert.equal(s.app, 'explorer.exe'); assert.ok(has(s, /^편지(\.txt)?, /, '항목')); assert.ok(!has(s, /^(Back|New), /, '버튼'), '도구 모음은 버튼이 아니다'); s = show('explorer-in', await h.tap(/^안쪽 폴더/, '항목')); assert.match(s.window, /안쪽 폴더/); const me = await app('plain', '말로'), k = new Hands(me.pid); await k.v('raise', { hwnd: me.hwnd }); s = await k.v('look'); assert.match(s.window, /안쪽 폴더/); s = await k.tap(/^속/, '항목');
  await wait(2500); s = show('explorer-file', await k.v('look')); console.log(`  파일을 연 뒤 앞 창: ${JSON.stringify(await see('front'))}`); assert.ok(has(s, '속에 있는 글입니다.', '글')); await k.close(); await see('close', (await see('windows')).find((x) => /안쪽 폴더/.test(x.title))?.hwnd ?? 0);
});
await kill('notepad.exe');
await step('윈도우 설정: 읽고, 들어가고, 스위치를 켜고 끈다', async () => {
  const open = async (url) => { run('explorer.exe', [url]); await until(async () => /Settings|설정/.test((await see('front')).title), '설정 뜨기', 40000); await wait(4000); return h.v('look'); };
  let s = show('settings', await open('ms-settings:')); fs.writeFileSync(path.join(OUT, 'settings-나무.txt'), await see('peek', s.wid)); assert.ok(s.items.filter((x) => !x.bar).length > 5); assert.equal(s.title, 'Settings'); assert.equal(find(s, /^Close/, '버튼').bar, true); assert.ok(!has(s, 'System', '메뉴')); const e = s.items.find((x) => /^(System|시스템)/.test(x.label) && x.tap && !x.bar); assert.ok(e, '시스템'); await h.v('tap', { item: e.id }); await wait(1500); s = show('settings-in', await h.v('look')); assert.ok(has(s, /Display|Sound|디스플레이/)); s = await h.tap(/^(Find a setting|Search box|설정 검색)/, '입력칸'); assert.ok(s.items.some((x) => x.role === '입력칸' && x.focus), '찾는 칸으로 커서'); await kill('SystemSettings.exe'); await wait(1000);
  s = show('settings-colors', await open('ms-settings:colors')); assert.ok(!s.items.some((x, i) => x.role === '선택지' && s.items[i - 1].role === '선택 상자' && s.items[i - 1].open === false), '접힌 상자의 값을 두 번 읽지 않는다'); const free = () => s.items.find((x) => x.role === '스위치' && !x.disabled)?.label; for (const page of ['multitasking', 'clipboard', 'easeofaccess-keyboard']) if (!free()) { await kill('SystemSettings.exe'); await wait(1000); s = show(`settings-${page}`, await open(`ms-settings:${page}`)); } const name = free(); assert.ok(name, '스위치'); console.log(`  스위치: ${name}`); let a = await rest(name, '스위치'); assert.deepEqual([a.ok, a.key], [true, 'space'], a.why); assert.deepEqual(await spot(), [name]); s = h.last; const was = find(s, name, '스위치').checked; s = await h.tap(name, '스위치'); assert.equal(find(s, name, '스위치').checked, !was); s = await h.tap(name, '스위치'); assert.equal(find(s, name, '스위치').checked, was);
}, true);
if (shell) await kill('SystemSettings.exe');
await step('바탕 화면: win+d로 가서 아이콘을 읽고 연다', async () => {
  const dir = path.join(os.homedir(), 'Desktop', '말로 바탕 폴더'); fs.mkdirSync(dir, { recursive: true }); try {
    const f = await app('plain', '다른 창'); await h.v('go', { wid: f.hwnd, quiet: true }); let s = show('desktop', await h.v('key', { keys: 'win+d' })); assert.ok(!s.none); assert.deepEqual([s.title, s.window, s.app], ['바탕 화면', '바탕 화면', 'explorer.exe']); assert.equal(find(s, '말로 바탕 폴더', '항목').tap, true); assert.ok(s.items.filter((x) => x.role === '항목').length > 1); assert.equal((await h.v('front')).title, '바탕 화면');
    await h.tap('말로 바탕 폴더', '항목'); await until(async () => /말로 바탕 폴더/.test((await see('front')).title), '폴더 열림', 15000); await wait(1000); s = await h.v('look'); assert.match(s.window, /말로 바탕 폴더/); await see('close', await front()); await wait(800);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}, true);

// ── 인터넷 창: 이 컴퓨터 안의 한국어 화면. 화면이 스스로 겪은 일을 알려 준다 ──
const web = []; const PAGE = `<!doctype html><html lang=ko><meta charset=utf-8><title>말로네 가게</title><body style="font-family:Malgun Gothic"><h1>오늘의 소식</h1><p>안녕하세요. <b>굵은 글씨</b>와 <a href="#a" onclick="say('링크')">배송 안내</a>가 섞인 <i>한 문단</i>입니다.</p><h2><a href="#b">공지 사항</a></h2>
<label>이름 <input id=who oninput="say('이름 '+value)"></label><br><label>비밀번호 <input id=pw type=password value=topsecret></label><br><label>도시 <select id=city onchange="say('도시 '+value)"><option>서울<option>부산<option>제주</select></label><br><label><input type=checkbox onchange="say('동의 '+checked)"> 약관에 동의</label>
<p><textarea aria-label=문의 rows=4 oninput="say('문의 '+value)">처음 글</textarea></p><div contenteditable role=textbox aria-multiline=true aria-label=댓글 style="border:1px solid;min-height:40px" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();say('보냄')}" oninput="say('댓글 '+innerText)">있던 말</div><button onclick="say('주문');this.nextElementSibling.textContent='주문했습니다.'">주문하기</button><p role=status>아직입니다.</p><button role=switch aria-checked=false onclick="ariaChecked=ariaChecked!=='true';say('스위치 '+ariaChecked)">알림 받기</button><label><input type=radio name=r checked> 택배로</label><label><input type=radio name=r onchange="say('방문')"> 방문해서</label> <a href="/two">다음 화면</a><button aria-label="닫기" disabled>x</button><img alt="빨간 사과" width=40 height=40 src="data:image/gif;base64,R0lGODlhAQABAIAAAP8AAAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw=="><script>const say=(s)=>{fetch('/said',{method:'POST',body:s,keepalive:true})}</script>`;
const BIG = (n) => `<!doctype html><html lang=ko><meta charset=utf-8><title>긴 글</title><h1>긴 글 모음</h1>${Array.from({ length: n }, (_, i) => `<div><h3>${i + 1}번 글</h3><p>이것은 <a href="#${i}">${i + 1}번째 링크</a>가 들어 있는 조금 긴 문단입니다. 여러 줄에 걸쳐 이어집니다.</p><button>담기 ${i + 1}</button></div>`).join('')}`;
const TWO = `<!doctype html><html lang=ko><meta charset=utf-8><title>둘째 화면</title><h1>둘째 화면입니다</h1>${'<p>가운데 글</p>'.repeat(80)}<p>맨 아래 글</p>`, LIVE = `<!doctype html><html lang=ko><meta charset=utf-8><title>말로 흉내</title><h1>말로 흉내</h1><button>말하기</button><p role=status></p><script>setInterval(async()=>{const t=await(await fetch('/next')).text();if(t){document.querySelector('[role=status]').textContent=t;fetch('/said',{method:'POST',body:'띄움'})}},60)</script>`; let next = '';
let hits = 0; const site = http.createServer((q, r) => { if (q.url === '/' && q.method === 'GET') hits++; if (q.method === 'POST') { let b = ''; q.on('data', (x) => { b += x; }).on('end', () => { web.push(b); r.end(); }); return; } r.setHeader('content-type', 'text/html; charset=utf-8'); if (q.url === '/next') { r.end(next); next = ''; return; } r.end({ '/': PAGE, '/two': TWO, '/big': BIG(1500), '/huge': BIG(6000), '/live': LIVE, '/canvas': '<!doctype html><html lang=ko><meta charset=utf-8><title>그림판</title><canvas width=300 height=200></canvas>' }[q.url] ?? ''); }).listen(0, '127.0.0.1'); await new Promise((r) => site.once('listening', r)); const at = `http://127.0.0.1:${site.address().port}`;
const browse = async (name, exe, path1, url, title) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-')); run(path1, [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-sync', '--new-window', url]); const w = await until(async () => (await see('windows')).find((x) => title.test(x.title) && `${x.exe}.exe` === exe), `${name} 뜨기`, 40000); await h.v('go', { wid: w.hwnd, quiet: true }); assert.equal(await front(), w.hwnd); return w; };
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
for (const [name, exe, path1] of [['엣지', 'msedge.exe', EDGE], ['크롬', 'chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe']]) {
  const open = (url, title) => browse(name, exe, path1, url, title);
  await step(`${name}: 한국어 화면을 읽고, 누르고, 쓴다`, async () => {
    web.length = 0; const w = await open(at, /말로네 가게/); await wait(1500); let s = show(`${exe}-1`, await h.v('look')); console.log(`  첫 look ${h.ms}ms`); await wait(1000); s = show(`${exe}`, await h.v('look')); fs.writeFileSync(path.join(OUT, `${exe}-나무.txt`), await see('peek', w.hwnd)); assert.match(s.window, /말로네 가게/); assert.equal(s.app, exe);
    const doc = () => h.last.items.filter((x) => !x.bar), focus = () => h.last.items.filter((x) => x.focus && x.role !== '글').map((x) => x.label), line = doc().map((x) => `${x.role} ${x.label}`); assert.ok(line.includes('제목 오늘의 소식'), line.join(' / ')); assert.ok(line.some((x) => /^글 안녕하세요\. 굵은 글씨와$/.test(x)) && line.includes('링크 배송 안내') && line.some((x) => /^글 가 섞인 한 문단입니다\.$/.test(x)), line.join(' / ')); assert.ok(line.includes('링크 공지 사항')); assert.ok(line.includes('글 빨간 사과')); assert.equal(doc().find((x) => x.label === '닫기')?.disabled, true);
    const p = doc().find((x) => x.password); assert.ok(p && /비밀번호/.test(p.label) && !('value' in p)); assert.deepEqual(await h.v('picture'), { title: s.title, app: exe, password: true }); await h.v('key', { keys: 'ctrl+f' }); assert.equal((await h.v('picture')).password, true, '찾는 칸이 떠 있어도 비밀번호 칸을 안다'); await h.v('key', { keys: 'esc' }); const me = await see('front'); s = await h.v('look'); for (const x of ['이름', '비밀번호', '문의', '댓글']) { s = await h.tap(x, '입력칸'); assert.deepEqual(focus(), [x], '커서가 그 칸에만 있다'); } s = await h.type('이름', '김말로 꿹'); s = await h.type('도시', '부산'); assert.equal(find(s, '도시', '선택 상자').value, '부산'); assert.match(await h.no('type', { item: find(s, '도시', '선택 상자').id, text: '평양' }), /고를 수 있는 것: 서울, 부산, 제주$/); s = await h.v('look'); s = await h.tap('약관에 동의', '체크'); assert.equal(find(s, '약관에 동의').checked, true); assert.equal(find(s, '알림 받기', '스위치').checked, false); s = await h.tap('알림 받기', '스위치'); assert.equal(find(s, '알림 받기', '스위치').checked, true); assert.equal(find(s, '택배로', '라디오').checked, true); s = await h.tap('방문해서', '라디오'); assert.deepEqual([find(s, '택배로', '라디오').checked, find(s, '방문해서', '라디오').checked], [false, true]);
    s = await h.type('문의', '더한 글\n다음 줄\t끝 😀'); s = await h.type('댓글', '더한 말\n다음 줄\t끝 😀'); assert.equal(find(s, '댓글', '입력칸').focus, true, '쓰는 사이에 다른 칸으로 넘어가지 않는다'); await wait(300); assert.ok(!web.includes('보냄'), '줄을 바꿨을 뿐인데 보내짐'); s = await h.type('댓글', '', { enter: true }); await wait(300); assert.equal(web.filter((x) => x === '보냄').length, 1, 'enter를 부탁한 때만 보낸다'); s = await h.tap('배송 안내', '링크'); s = await h.tap('주문하기', '버튼'); assert.ok(has(s, '주문했습니다.', '글')); await wait(500); assert.equal((await see('front')).hwnd, me.hwnd); const last = (k) => web.findLast((x) => x.startsWith(k)); assert.equal(last('이름'), '이름 김말로 꿹'); assert.equal(last('도시'), '도시 부산'); assert.equal(last('동의'), '동의 true'); assert.equal(last('스위치'), '스위치 true'); assert.ok(web.includes('방문')); assert.ok(web.includes('링크')); assert.equal(web.filter((x) => x === '주문').length, 1); for (const [k, was, now] of [['문의', /처음 글/, /더한 글\n다음 줄 끝 😀/], ['댓글', /있던 말/, /더한 말\n+다음 줄 끝 😀/]]) assert.ok(web.some((x) => x.startsWith(k) && was.test(x) && now.test(x)), JSON.stringify(web.filter((x) => x.startsWith(k)).slice(-4))); assert.match(await h.no('type', { item: h.last.items.find((x) => x.password).id, text: 'x' }), /비밀번호 칸/);
  });
  await kill(exe);
  await step(`${name}: 웹 화면에서도 누르지 않고 대 놓기만 하고, 화면 밖으로 밀려났으면 보이게 한다`, async () => {
    web.length = 0; await open(at, /말로네 가게/); await wait(1500); await h.v('look'); for (const [label, role, key, code, said] of [['주문하기', '버튼', 'space', 32, '주문'], ['배송 안내', '링크', 'enter', 13, '링크'], ['약관에 동의', '체크', 'space', 32, '동의 true'], ['알림 받기', '스위치', 'space', 32, '스위치 true']]) {
      const a = await rest(label, role); assert.deepEqual([a.ok, a.key], [true, key], `${label}: ${a.why}`); assert.deepEqual(await spot(), [label]); await wait(400); assert.deepEqual(web, [], `${label}: 대 놓기만 했는데 눌림`); await see('press', code); await until(() => web.length, `${label}: ${key}로 누르기`, 5000); await wait(200); assert.deepEqual(web.splice(0), [said]);
    }
    await h.v('look'); let a = await rest('오늘의 소식', '제목'); assert.equal(a.ok, false); assert.deepEqual(await spot(), ['알림 받기'], '초점은 그대로'); a = await rest('비밀번호', '입력칸'); assert.deepEqual(a, { id: a.id, ok: true, v: { ok: true, key: null } }); assert.deepEqual(web, []);
    const bar = h.last.items.find((x) => /^(Reload|Refresh)$/.test(x.label)).label, had = hits; await honest(bar, '버튼', () => hits > had); await wait(400); assert.ok(hits - had < 2, '한 번만 새로 고침'); await kill(exe); await open(`${at}/big`, /긴 글/); await wait(2500); await h.v('look'); const id = find(h.last, '담기 1', '버튼').id; await see('press', 35); await wait(1000); a = await h.ask('aim', { item: id }); assert.deepEqual([a.ok, a.key], [true, 'space'], a.why); assert.deepEqual(await spot(), ['담기 1'], '화면 안으로 다시 들어왔다');
  });
  await kill(exe);
  await step(`${name}: 뒤로 가기, 맨 위와 맨 아래, 찾기, 새 탭과 새 창`, async () => {
    const w = await open(at, /말로네 가게/), key = (keys) => h.v('key', { keys }), tabs = () => h.last.items.filter((x) => x.role === '탭').length; await wait(1500); await h.v('look'); let s = await h.tap('다음 화면', '링크'); await wait(700); s = await h.v('look'); assert.match(s.window, /둘째 화면/); assert.ok(has(s, '둘째 화면입니다', '제목') && !has(s, '맨 아래 글')); s = await key('ctrl+end'); assert.ok(has(s, '맨 아래 글', '글') && !has(s, '둘째 화면입니다')); s = await key('ctrl+home'); assert.ok(has(s, '둘째 화면입니다', '제목') && !has(s, '맨 아래 글'));
    s = show(`${exe}-find`, await key('ctrl+f')); let on = s.items.filter((x) => x.focus && x.role === '입력칸'); assert.equal(on.length, 1, '찾는 칸에 커서'); assert.match(on[0].label, /find|찾기/i); assert.match(s.window, /둘째 화면/); assert.ok(has(s, '둘째 화면입니다', '제목'), '찾는 칸이 떠 있어도 화면을 읽는다'); assert.equal((await h.v('windows')).filter((x) => x.app === exe).length, 1, '찾는 칸은 따로 된 창이 아니다'); s = show(`${exe}-found`, await h.type(/find|찾기/i, '맨 아래', { enter: true })); assert.ok(has(s, '맨 아래 글', '글') && !has(s, '둘째 화면입니다'), '찾은 데로 넘어가고, 그 자리를 읽는다'); await key('esc'); s = await key('alt+left'); assert.match(s.window, /말로네 가게/); const n = tabs(); assert.ok(n > 0); s = await key('ctrl+t'); await wait(500); s = show(`${exe}-tab`, await h.v('look')); assert.equal(tabs(), n + 1); on = s.items.filter((x) => x.focus && x.role === '입력칸'); assert.equal(on.length, 1, '주소 칸에 커서'); s = await key('ctrl+w'); assert.equal(tabs(), n); assert.match(s.window, /말로네 가게/); s = await key('ctrl+n'); await until(async () => (await front()) !== w.hwnd, '새 창', 5000);
  });
  await kill(exe);
  await step(`${name}: 읽을 것이 없는 화면(그림판뿐)에서는 도구만 도구라고 알려 주고, 두 번째부터는 기다리지 않는다`, async () => {
    await open(`${at}/canvas`, /그림판/); await wait(2500); let s = await h.v('look'); console.log(`  그림판뿐: 첫 look ${h.ms}ms${s.busy ? ' (아직 바쁨)' : ''}`); if (s.busy) { assert.deepEqual(s.items, []); s = await h.v('look'); } assert.ok(s.items.length > 3 && s.items.every((x) => x.bar), s.items.filter((x) => !x.bar).map((x) => `${x.role} ${x.label}`).join(' / ')); s = await h.v('look'); assert.ok(h.ms < 1500, `${h.ms}ms`); assert.ok(!s.busy); await kill(exe);
  });
  for (const [url, much] of [['/big', '글 1500덩이'], ['/huge', '글 6000덩이']]) await step(`${name}: 큰 화면(${much})도 2.5초 안에 읽고, 넘긴다`, async () => {
    await open(at + url, /긴 글/); await wait(3000); let a = await h.ask('look'); const first = h.ms; if (url === '/huge' && (!a.ok || a.v.busy)) { console.log(`  ${much}: 첫 답은 아직 준비 중 (${first}ms)`); assert.ok(a.ok ? !a.v.items.length : a.why === MUTE); await wait(2500); } /* 조각 6만 개는 인터넷 창이 속을 내놓는 데만 4~6초가 걸린다. 다 되기 전이면 도구만 읽어 주지 말고 아직이라고 해야 한다 */ else assert.ok(a.ok && has(a.v, '1번 글', '제목'), `첫 답에 화면의 글이 있다: ${a.why ?? a.v.items.map((x) => x.label)}`); const t = []; let s; for (let i = 0; i < 5; i++) { s = await h.v('look'); t.push(h.ms); } show(`${exe}-big`, s); console.log(`  ${much}: 첫 look ${first}ms, 이어서 ${t.join(', ')}ms, ${s.items.length}개`); if (url === '/big') assert.ok(Math.max(first, ...t) < 2500, `가장 늦은 것 ${Math.max(first, ...t)}ms`); /* 6000덩이(조각 6만 개)는 인터넷 창이 속을 처음 내놓는 데만 3초가 넘고, 그 직후에는 창이 바빠 한 번쯤 튄다. 그래서 다섯 번의 가운데 값을 본다 */ else assert.ok(t.toSorted((a, b) => a - b)[2] < 2500, `가운데 ${t}`); assert.ok(has(s, '1번 글', '제목') && !has(s, '900번 글')); assert.equal(s.more, true); s = await h.v('scroll', { dir: 'down' }); assert.ok(!has(s, '1번 글')); assert.ok(h.ms < 5000); await kill(exe);
  });
  await kill(exe);
}
// ── 켜져 있는 화면 낭독기의 목소리로 말하기, 그 말이 끝나기를 기다리기 ──
await step('낭독기가 없으면 말하지도 기다리지도 않고 null', async () => { assert.deepEqual(await h.v('say', { text: '아무도 듣지 않습니다.' }), { by: null }); assert.ok(h.ms < 2500); const q = await h.quiet(20000); assert.deepEqual([q.ok, q.by], [true, null]); assert.ok(q.ms < 1000, `${q.ms}ms`); });
// 옛 판도 함께 본다. 2026.2보다 앞의 판은 차례가 오기 전에 말이 끊기면 기다리던 부탁을 잊는다
const SHORT = '오늘 오후 세 시에 병원 예약이 있습니다. 집에서 두 시 반에 나서면 넉넉합니다.', LONG = `${SHORT} 비가 온다고 하니 우산을 챙기시고, 지난번에 받은 처방전도 가방에 넣어 주세요. 준비되면 말씀해 주세요.`;
for (const [dir, name] of [['nvda', '엔브이디에이'], ['old/nvda', '엔브이디에이 옛 판']]) if (!shell && fs.existsSync(`${dir}/nvda.exe`)) {
  let ear; const read = (text, t) => { const l = ear.since(t), a = l.find((e) => e.k === '말' && e.text.includes(text)); return { from: a?.t, end: a && l.find((e) => e.n === a.n && ['끝', '끊김'].includes(e.k)) }; }; // 그 글을 읽기 시작한 때와, 다 읽었거나 끊긴 때
  await step(`${name}의 목소리로 말하고, 초점은 그대로 두고, 읽기만 할 때는 아무 말도 나오지 않는다`, async () => {
    const { startNvda } = await import('./nvda/win.mjs'); const f = await form(); ear = await startNvda(dir, path.join(OUT, file(dir)));
    await h.v('go', { wid: f.hwnd, quiet: true }); await wait(6000); const was = await see('front'); let t = Date.now(); assert.deepEqual(await h.v('say', { text: '저장 버튼을 눌렀어요. 꿹 ABC' }), { by: 'nvda' }); await wait(2500); const said = ear.since(t).filter((e) => e.k === '말').map((e) => e.text); assert.ok(said.some((x) => /저장 버튼을 눌렀어요\. 꿹 ABC/.test(x)), JSON.stringify(ear.since(t))); assert.deepEqual(await see('front'), was); assert.ok(!ear.since(t).some((e) => ['초점', '앞창'].includes(e.k)), '초점이 움직임');
    await wait(4000); t = Date.now(); for (let i = 0; i < 4; i++) await h.v('look'); await h.v('see'); await h.v('windows'); await wait(2500); assert.deepEqual(ear.since(t), [], '읽기만 했는데 낭독기가 겪은 일이 있음');
  });
  await step(`${name}가 대 놓은 항목을 읽고, 알려 준 키를 누르면 눌린다`, async () => {
    const f = await form(); await h.tap('이름', '입력칸'); await ear.settle(Date.now()); for (const [label, role, key, code, log] of [['저장', '버튼', 'space', 32, '누름 저장'], ['도움말 보기', '링크', 'enter', 13, '링크'], ['소식 받기', '체크', 'space', 32, '소식 True']]) {
      const t = Date.now(), a = await rest(label, role); assert.deepEqual([a.ok, a.key], [true, key], a.why); await ear.settle(t); const said = ear.since(t).filter((e) => e.k === '말').map((e) => e.text); console.log(`  ${label}에 대 놓기 → 들린 말: ${said.join(' / ')}`); assert.ok(said.some((x) => x.includes(label)), JSON.stringify(ear.since(t)).slice(0, 600)); assert.deepEqual((await f.tell()).log, []); await see('press', code); await wait(400); assert.deepEqual((await f.tell()).log.filter((x) => !x.startsWith('키 ')), [log]);
    }
  });
  await step(`${name}가 하던 말을 마칠 때까지 기다리고, 그동안 다른 부탁을 받는다`, async () => {
    await form(); await ear.settle(Date.now()); const took = []; await h.v('look'); const plain = h.ms;
    for (const text of [SHORT, LONG]) {
      const t = Date.now(); assert.deepEqual(await h.v('say', { text }), { by: 'nvda' }); const q = h.quiet(); let over = false; q.then(() => { over = true; }); for (let i = 0; i < 2; i++) { await h.v('look'); assert.ok(h.ms < plain * 1.5 + 300, `기다리지 않을 때 look ${plain}ms, 기다리는 동안 ${h.ms}ms`); } assert.equal(over, false, '말이 끝나기 전에 돌아옴');
      if (text === LONG) { await h.tap('저장', '버튼'); assert.equal(over, false, '말이 끝나기 전에 돌아옴'); } const a = await q, { end } = read(text, t); assert.equal(a.by, 'nvda'); assert.equal(end?.k, '끝', '끝까지 읽었는지'); took.push(`${text.length}자: 말 ${end.t - t}ms, 답 ${a.at - t}ms`); assert.ok(a.at >= end.t && a.at - end.t < 800, took.at(-1));
    }
    console.log(`  ${took.join(' / ')}`); let t = Date.now(), q = h.quiet(); await wait(300); await h.v('say', { text: SHORT }); let a = await q; assert.ok(a.by === 'nvda' && a.at >= read(SHORT, t).end?.t, '글이 0.3초 늦게 닿아도 끝까지 기다린다'); a = await h.quiet(); assert.ok(a.by === 'nvda' && a.ms < 1500, `할 말이 없으면 곧 돌아온다 ${a.ms}ms`);
    t = Date.now(); await h.v('say', { text: LONG }); q = h.quiet(); await wait(2000); const cut = Date.now(); await see('press', 17); a = await q; assert.equal(read(LONG, t).end?.k, '끊김'); console.log(`  쓰는 분이 Ctrl로 끊은 뒤 ${a.at - cut}ms`); assert.ok(a.by === 'nvda' && a.at - cut < 1500);
    await h.v('say', { text: LONG }); a = await h.quiet(2000); assert.equal(a.by, null); assert.ok(a.ms >= 2000 && a.ms < 3000, `${a.ms}ms`); await see('press', 17);
  });
  await step(`${name}가 인터넷 창에 띄운 알림 글을 다 읽을 때까지 기다리고, 대 놓은 버튼을 읽는다`, async () => { // 말로의 화면도 크롬과 같은 뼈대로 그린다
    await browse('엣지', 'msedge.exe', EDGE, `${at}/live`, /말로 흉내/); await wait(2500); await ear.settle(Date.now()); const lag = [];
    for (const text of [SHORT, LONG]) { const t = Date.now(); next = text; const a = await h.quiet(), { from, end } = read(text, t); assert.equal(a.by, 'nvda'); assert.equal(end?.k, '끝', JSON.stringify(ear.since(t)).slice(0, 600)); lag.push(from - t); assert.ok(a.at >= end.t && a.at - end.t < 800, `말 끝 ${end.t - t}ms, 답 ${a.at - t}ms`); await wait(1000); }
    console.log(`  글을 띄우고 읽기 시작할 때까지 ${lag.join(', ')}ms`); await h.v('look'); const t = Date.now(), a = await rest('말하기', '버튼'); assert.deepEqual([a.ok, a.key], [true, 'space'], a.why); await ear.settle(t); const said = ear.since(t).filter((e) => e.k === '말').map((e) => e.text); console.log(`  웹 버튼에 대 놓기 → 들린 말: ${said.join(' / ')}`); assert.ok(said.some((x) => x.includes('말하기')), JSON.stringify(ear.since(t)).slice(0, 600));
  });
  await kill('msedge.exe'); ear?.quit(); await wait(1500);
}
site.close();

console.log(`\nlook 걸린 시간\n${looks.map(([ms, w, n]) => `  ${ms}ms ${n ?? '-'}개 ${w}`).join('\n')}`);
await step('비밀번호 값은 어떤 답에도 없다', async () => { const s = all.join('\n'); for (const x of ['hunter2', '비밀값', 'topsecret']) assert.ok(!s.includes(x), x); });
await step('화면이 잠기면 읽지도 누르지도 말하지도 않는다', async () => {
  const f = await form(), item = find(h.last, '저장', '버튼').id; assert.equal(await see('lock'), true); const t = Date.now(); let dark; while (!(dark = (await h.ask('look')).why === DARK) && Date.now() - t < 15000) await wait(50); if (!dark) { assert.equal(process.arch, 'arm64', '잠기지 않음'); assert.equal(await see('locked'), false); skipped.push('화면 잠금: 깃허브의 ARM 윈도우는 잠그라고 해도 잠기지 않는다'); return; } /* 깃허브의 ARM 윈도우는 1초 만에 저절로 풀리기도 한다. 알자마자 이어서 묻는다 */ for (const [w, o] of [['look'], ['tap', { item }], ['key', { keys: 'enter' }], ['see'], ['picture'], ['windows'], ['say', { text: '비밀' }]]) assert.equal(await h.no(w, o), DARK, w); assert.equal((await h.v('ready')).on, true); assert.deepEqual((await f.tell()).log, []);
});
await h.close(); await eye.close(); if (skipped.length) console.log(`확인하지 못한 것: ${skipped.join(' / ')}`); console.log(failed ? `✖ ${count}가지 가운데 ${failed}가지 실패` : `전부 통과 (${count}가지${skipped.length ? `, 확인하지 못한 것 ${skipped.length}가지` : ''})`); process.exit(failed ? 1 : 0);
