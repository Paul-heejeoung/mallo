// 윈도우 손(mallo-hands.exe)을 진짜 윈도우에서 확인한다. 깃허브의 윈도우에서 돈다 (.github/workflows/win-hands.yml)
//   build/hands/hands-app.exe medium node tests/hands-win.e2e.mjs [이름이 들어간 시험만]
import { spawn, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import readline from 'node:readline'; import assert from 'node:assert/strict';
const EXE = path.resolve('build/hands/mallo-hands.exe'), APP = path.resolve('build/hands/hands-app.exe'), OUT = path.resolve('hands-out'), only = process.argv[2], NEW = Number(os.release().split('.')[2]) >= 22000;
fs.mkdirSync(OUT, { recursive: true }); const wait = (ms) => new Promise((r) => setTimeout(r, ms)), kids = new Set(), all = [], slow = [];
const until = async (f, m, ms = 15000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}`); await wait(200); } };

/** 한 줄 보내고 한 줄 받는 프로그램 */
class Pipe {
  constructor(exe, args) { this.p = spawn(exe, args); kids.add(this.p); this.wait = []; this.got = []; this.err = ''; this.bytes = []; this.gone = new Promise((r) => this.p.on('exit', r)); this.p.stdin.on('error', () => {}); this.p.stdout.on('data', (b) => this.bytes.push(b)); this.p.stderr.on('data', (b) => { this.err += b; }); readline.createInterface({ input: this.p.stdout, crlfDelay: Infinity }).on('line', (l) => { const f = this.wait.shift(); if (f) f(l); else this.got.push(l); }); }
  line(ms = 12000) { return this.got.length ? Promise.resolve(this.got.shift()) : new Promise((r, no) => { const t = setTimeout(() => no(new Error('답이 오지 않음')), ms); this.wait.push((l) => { clearTimeout(t); r(l); }); }); }
  send(s) { this.p.stdin.write(`${s}\n`); return this.line(); }
}
class Hands extends Pipe {
  constructor(skip) { super(EXE, skip ? ['--skip', String(skip)] : []); this.n = 0; }
  async ask(what, o = {}) { const id = ++this.n, t = Date.now(), l = await this.send(JSON.stringify({ id, do: what, ...o })); const a = JSON.parse(l); a.ms = Date.now() - t; all.push(l); assert.equal(a.id, id); assert.ok(a.ms < 8000, `${what} ${a.ms}ms`); fs.appendFileSync(path.join(OUT, 'answers.txt'), `${what} ${JSON.stringify(o)} ${a.ms}ms\n${l.replace(/"image":"[^"]{40,}"/, '"image":"…"')}\n${this.err}`); this.err = ''; if (what === 'look') slow.push([a.ms, a.v?.window ?? a.why, a.v?.items?.length]); return a; }
  /** 되는 일 */ async v(what, o) { const a = await this.ask(what, o); assert.ok(a.ok, `${what} ${JSON.stringify(o ?? '')}: ${a.why}`); this.ms = a.ms; return a.v; }
  /** 안 된다고 말해야 하는 일 */ async no(what, o) { const a = await this.ask(what, o); assert.equal(a.ok, false, JSON.stringify(a.v)?.slice(0, 200)); return a.why; }
}
const eye = new Pipe(APP, ['eye']), see = async (...q) => JSON.parse(await eye.send(q.join('\t')));
const app = async (...a) => { const p = new Pipe(APP, a), w = JSON.parse(await p.line()); await until(async () => (await see('front')).hwnd === w.hwnd, `${a} 창이 앞에 뜨기`).catch(() => {}); return Object.assign(p, w, { tell: async (...q) => JSON.parse(await p.send(q.join('\t') || 'state')), close: () => { p.p.stdin.end(); return p.gone; } }); };
const show = (n, s) => fs.writeFileSync(path.join(OUT, `${n}.txt`), `${s.title} | ${s.app} | ${s.window} | more=${s.more} ${s.locked ? 'locked' : ''}\n${s.items.map((e) => `[${e.id}] ${e.role} "${e.label}"${Object.entries(e).filter(([k]) => !['id', 'role', 'label'].includes(k)).map(([k, v]) => ` ${k}=${v}`).join('')}`).join('\n')}\n`);
const find = (s, label, role) => { const e = s.items.find((x) => (label instanceof RegExp ? label.test(x.label) : x.label === label) && (!role || x.role === role)); assert.ok(e, `화면에 없음: ${label} ${role ?? ''}\n${s.items.slice(0, 60).map((x) => `${x.role} ${x.label}`).join(' / ')}`); return e; };
const has = (s, label, role) => s.items.some((x) => (label instanceof RegExp ? label.test(x.label) : x.label === label) && (!role || x.role === role));
let failed = 0, count = 0; const step = async (n, f) => {
  if (only && !n.includes(only)) return; const t = Date.now(); count++;
  try { await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); } catch (e) { failed++; console.log(`✖ ${n} (${Date.now() - t}ms)\n  ${String(e.stack ?? e).split('\n').slice(0, 9).join('\n  ')}`); await see('shot', path.join(OUT, `${n.replace(/[^\w가-힣]+/g, '-').slice(0, 40)}.png`)).catch(() => {}); }
};
const FIXED = '화면이 바뀌었습니다. 화면을 다시 읽으세요.', MUTE = '프로그램이 대답하지 않습니다.';

let h = new Hands(); let form;
await step('주고받기: UTF-8, BOM 없음, 한 줄에 하나', async () => {
  assert.deepEqual(await h.v('ready'), { on: true, see: true, ocr: true }); assert.equal(await h.v('ask', { what: 'hands' }), null); const b = Buffer.concat(h.bytes); assert.equal(b[0], 0x7b); assert.ok(!b.includes(0x0d)); assert.equal(b.at(-1), 0x0a);
  assert.equal(JSON.parse(await h.send('이건 JSON이 아님')).ok, false); assert.match(await h.no('춤추기'), /모르는 부탁/);
});
form = await app('form');
const F = async () => { await h.v('go', { wid: form.hwnd, quiet: true }); return h.v('look'); };
await step('흔한 창 읽기', async () => {
  const s = await F(); show('form', s); assert.equal(s.window, '말로 손 시험'); assert.equal(s.title, '손 시험'); assert.equal(s.app, 'hands-app.exe'); assert.equal(s.wid, form.hwnd); assert.deepEqual(s.items.map((x) => x.id), s.items.map((_, i) => i + 1));
  assert.equal(find(s, '저장', '버튼').tap, true); assert.equal(find(s, '보내기', '버튼').disabled, true); const m = s.items.find((x) => x.hint === 'btnMystery'); assert.ok(m && m.role === '버튼' && m.x > 20 && m.x < 50 && m.y < 25, JSON.stringify(m));
  assert.equal(find(s, '소식 받기', '체크').checked, false); assert.equal(find(s, '택배', '라디오').checked, true); assert.equal(find(s, '직접 찾기', '라디오').checked, false); assert.ok(has(s, '받는 방법', '글')); assert.equal(find(s, '이름', '입력칸').value, '홍길동');
  assert.equal(find(s, '기본', '탭').checked, true); assert.ok(has(s, '고급', '탭')); assert.ok(has(s, '기본 설정입니다.')); assert.equal(find(s, '도시', '선택 상자').value, '서울'); assert.ok(has(s, '사과', '선택지')); assert.equal(find(s, '문서', '항목').open, false); assert.ok(has(s, /^보고서\.hwp, 2026-12-24, 24KB$/, '항목'));
  const i = s.items.findIndex((x) => x.role === '입력칸' && x.label === '메모'); assert.deepEqual(s.items.slice(i + 1, i + 3).map((x) => `${x.role} ${x.label}`), ['글 첫째 줄입니다.', '글 둘째 줄입니다.']); assert.ok(!('value' in s.items[i]));
  assert.equal(find(s, /파일/, '메뉴').bar, true); assert.ok(has(s, '도움말 보기', '링크')); assert.ok(has(s, /받는 중 45%/, '글')); assert.equal(find(s, /소리 크기/, '입력칸').value, '30'); assert.equal(s.more, true); assert.ok(has(s, '1번째 줄', '선택지')); assert.ok(!has(s, '900번째 줄')); assert.ok(has(s, /긴 목록/, '목록')); assert.ok(has(s, /고칠 수 없는 글/, '글'));
});
await step('비밀번호 칸: 값이 나오지 않고, 쓰지 않고, 그림을 주지 않는다', async () => {
  const s = await F(), e = find(s, '비밀번호', '입력칸'); assert.equal(e.password, true); assert.ok(!('value' in e)); assert.match(await h.no('type', { item: e.id, text: '새 값' }), /비밀번호 칸에는 쓰지 않습니다/); assert.equal((await form.tell()).secret, 'hunter2비밀값');
  for (const [w, o] of [['picture'], ['photo'], ['photo', { whole: true }]]) assert.deepEqual(await h.v(w, o), { title: '손 시험', app: 'hands-app.exe', password: true });
});
await step('누르기: 버튼, 체크, 라디오, 탭, 목록, 나무', async () => {
  let s = await F(); await form.tell(); s = await h.v('tap', { item: find(s, '저장', '버튼').id }); assert.ok(has(s, '저장한 횟수 1')); s = await h.v('tap', { item: find(s, '소식 받기').id }); assert.equal(find(s, '소식 받기', '체크').checked, true); s = await h.v('tap', { item: find(s, '직접 찾기').id }); assert.equal(find(s, '직접 찾기').checked, true); assert.equal(find(s, '택배').checked, false);
  s = await h.v('tap', { item: find(s, '고급', '탭').id }); assert.ok(has(s, '고급 설정입니다.')); assert.ok(!has(s, '기본 설정입니다.')); s = await h.v('tap', { item: find(s, '배', '선택지').id }); assert.equal(find(s, '배', '선택지').checked, true); s = await h.v('tap', { item: find(s, '문서', '항목').id }); assert.equal(find(s, '문서', '항목').open, true); assert.ok(has(s, '집안일', '항목'));
  s = await h.v('tap', { item: s.items.find((x) => x.hint === 'btnMystery').id }); s = await h.v('tap', { item: find(s, /^장보기\.txt/, '항목').id }); s = await h.v('tap', { item: find(s, '도움말 보기').id });
  assert.deepEqual((await form.tell()).log, ['누름 저장', '소식 True', '방법 직접 찾기', '탭 고급', '과일 배', '나무 문서', '누름 btnMystery', '열기 장보기.txt', '링크']); assert.match(await h.no('tap', { item: find(s, '보내기', '버튼').id }), /지금은 누를 수 없는/);
});
await step('이름이 바뀐 버튼은 누르지 않는다', async () => {
  let s = await F(); const old = find(s, '듣기', '버튼').id, b = find(s, '이름 바꾸기').id; const other = new Hands(); const t = await other.v('look'); await other.v('tap', { item: find(t, '이름 바꾸기').id }); assert.equal(await h.no('tap', { item: old }), FIXED); assert.equal(await h.no('tap', { item: 9999 }), FIXED); assert.ok(!(await form.tell()).log.some((x) => /turn/.test(x))); void b; other.p.stdin.end(); await other.gone;
});
await step('메뉴를 열고 고른다', async () => {
  let s = await F(); await form.tell(); s = await h.v('tap', { item: find(s, /^파일/, '메뉴').id }); show('form-menu', s); const e = find(s, '불러오기', '메뉴'); assert.ok(!e.bar); assert.ok(s.items.indexOf(e) < 6, '열린 메뉴가 먼저'); s = await h.v('tap', { item: e.id }); assert.ok(!has(s, '불러오기')); assert.deepEqual((await form.tell()).log.filter((x) => /메뉴/.test(x)), ['메뉴 불러오기']);
});
await step('대화 상자를 띄우는 버튼: 멈추지 않고 이어서 읽고 누른다', async () => {
  let s = await F(); await form.tell(); s = await h.v('tap', { item: find(s, '모두 지우기').id }); assert.ok(h.ms < 6000); show('form-dialog', s); assert.equal(s.window, '확인'); assert.ok(has(s, /정말 모두 지울까요/)); assert.ok(!has(s, '저장')); s = await h.v('look'); const e = find(s, /^(예|Yes)/, '버튼'); s = await h.v('tap', { item: e.id }); assert.equal(s.window, '말로 손 시험'); assert.ok((await form.tell()).log.includes('대답 Yes'));
});
await step('선택 상자: 펼쳐 고르기, 이름으로 고르기, 없는 이름', async () => {
  let s = await F(); await form.tell(); s = await h.v('tap', { item: find(s, '도시', '선택 상자').id }); show('form-combo', s); assert.equal(find(s, '도시', '선택 상자').open, true); s = await h.v('tap', { item: find(s, '대구', '선택지').id }); assert.equal(find(s, '도시', '선택 상자').value, '대구');
  s = await h.v('type', { item: find(s, '도시', '선택 상자').id, text: '제주' }); assert.equal(find(s, '도시', '선택 상자').value, '제주'); const why = await h.no('type', { item: find(s, '도시', '선택 상자').id, text: '평양' }); assert.match(why, /^그런 이름이 없습니다\. 고를 수 있는 것: 서울, 부산, 대구/); assert.equal(why.split(',').length, 20);
  s = await h.v('type', { item: find(s, '받는 곳', '선택 상자').id, text: '동네 가게' }); assert.equal(find(s, '받는 곳', '선택 상자').value, '동네 가게'); const l = (await form.tell()).log; assert.ok(l.includes('도시 대구') && l.at(-1) === '받는 곳 동네 가게' && l.includes('도시 제주'), l.join());
});
await step('쓰기: 한 줄은 통째로, 여러 줄은 커서 자리에, 고른 글도 지우지 않는다', async () => {
  let s = await F(); await h.v('type', { item: find(s, '이름', '입력칸').id, text: '김말로 꿹뷁 😀' }); assert.equal((await form.tell()).who, '김말로 꿹뷁 😀'); await form.tell('caret', 'memo', 9, 0); s = await F();
  s = await h.v('type', { item: find(s, '메모', '입력칸').id, text: '끼운 줄\n또 한 줄 한글 ABC 123' }); let m = (await form.tell()).memo; assert.equal(m, '첫째 줄입니다.\r끼운 줄\r\n또 한 줄 한글 ABC 123\n둘째 줄입니다.'.replace('\r끼', '\r\n끼').replace('123\n', '123\r\n').replace('\r\n끼운', '\r끼운'), JSON.stringify(m));
});
await step('넘기기: 긴 목록', async () => {
  let s = await F(); const id = find(s, /긴 목록/, '목록').id; s = await h.v('scroll', { dir: 'down', on: id }); assert.ok(!has(s, '1번째 줄')); assert.ok(s.items.some((x) => /^(2|3)\d번째 줄$/.test(x.label))); s = await h.v('scroll', { dir: 'down' }); s = await h.v('scroll', { dir: 'up' }); s = await h.v('scroll', { dir: 'up' }); assert.ok(has(s, '1번째 줄'));
});
await step('키보드', async () => { await F(); await form.tell(); await h.v('key', { keys: 'ctrl+s' }); await h.v('key', { keys: 'f5' }); await h.v('key', { keys: 'shift+tab' }); const l = (await form.tell()).log; assert.ok(l.includes('키 S, Control') && l.includes('키 F5'), l.join()); assert.match(await h.no('key', { keys: 'ctrl+꿹' }), /모르는 키/); });
await step('숫자 칸', async () => { let s = await F(); await h.v('type', { item: find(s, /소리 크기/, '입력칸').id, text: '70' }); assert.ok((await form.tell()).log.includes('소리 70')); s = await F(); const e = find(s, /나이/, '입력칸'); await h.v('type', { item: e.id, text: '60', enter: true }); assert.ok((await form.tell()).log.includes('나이 60')); });

await step('새 방식 창(WPF)', async () => {
  const w = await app('wpf'); let s = await h.v('look'); show('wpf', s); assert.equal(s.window, '새 방식 창'); assert.ok(!JSON.stringify(s).includes('비밀값77')); const p = s.items.find((x) => x.password); assert.ok(p && p.label === '비밀번호'); assert.ok(has(s, /오늘은 날씨가 맑고/)); assert.ok(has(s, '미세 먼지', '링크')); assert.equal(find(s, '굵게', '버튼').checked, false); assert.equal(find(s, '제목', '입력칸').value, '한 줄 칸'); assert.ok(has(s, '가나다', '글') && has(s, '라마바', '글')); assert.equal(find(s, '첫 탭', '탭').checked, true); assert.ok(has(s, '첫 탭의 내용')); assert.ok(has(s, /1, 손님 1$/, '항목')); assert.ok(!has(s, /손님 400$/));
  s = await h.v('tap', { item: find(s, '굵게').id }); assert.equal(find(s, '굵게').checked, true); s = await h.v('type', { item: find(s, '제목', '입력칸').id, text: '새 제목 한글' }); s = await h.v('type', { item: find(s, '본문', '입력칸').id, text: '끼움' }); s = await h.v('tap', { item: find(s, '도시', '선택 상자').id }); show('wpf-combo', s); s = await h.v('tap', { item: find(s, '부산', '선택지').id }); s = await h.v('look'); assert.equal(find(s, '도시', '선택 상자').value, '부산'); s = await h.v('type', { item: find(s, '도시', '선택 상자').id, text: '제주' }); assert.equal(find(s, '도시', '선택 상자').value, '제주'); assert.match(await h.no('type', { item: find(s, '도시', '선택 상자').id, text: '평양' }), /고를 수 있는 것: 서울, 부산, 제주/);
  s = await h.v('look'); s = await h.v('tap', { item: find(s, '파일', '메뉴').id }); show('wpf-menu', s); s = await h.v('tap', { item: find(s, '새 글', '메뉴').id }); s = await h.v('tap', { item: find(s, '둘째 탭', '탭').id }); assert.ok(has(s, '둘째 탭의 내용')); s = await h.v('tap', { item: find(s, /손님 2$/, '항목').id }); s = await h.v('tap', { item: find(s, '확인', '버튼').id }); assert.equal(s.window, '알림'); assert.ok(has(s, '저장했습니다.')); s = await h.v('key', { keys: 'enter' }); assert.equal(s.window, '새 방식 창');
  const t = await w.tell(); assert.equal(t.제목, '새 제목 한글'); assert.ok(/끼움/.test(t.본문) && t.본문.replace('끼움', '').replace(/\r/g, '') === '가나다\n라마바', JSON.stringify(t.본문)); for (const x of ['굵게 True', '도시 부산', '도시 제주', '메뉴 새 글', '열기 손님 2', '확인', '알림 닫힘']) assert.ok(t.log.includes(x), `${x} 없음: ${t.log}`); await w.close();
});
await step('이름표 없는 그림 창: 찍어서 읽고 누른다', async () => {
  const w = await app('drawn'); let s = await h.v('look'); assert.ok(!has(s, /예매/)); s = await h.v('see'); show('drawn', s); assert.equal(s.seen, true); assert.ok(has(s, /기차표\s?예매\s?안내/, '이미지 글자')); assert.ok(has(s, /부산까지/)); const e = find(s, /시간표\s?보기/, '이미지 글자'); assert.ok(Math.abs(e.x - 50) < 6 && Math.abs(e.y - 78) < 8, JSON.stringify(e)); const m = await see('mouse'); s = await h.v('tap', { item: e.id }); assert.equal(s.seen, true); assert.deepEqual((await w.tell()).log, ['그림 단추']); assert.deepEqual(await see('mouse'), m);
  await h.v('point', { x: 50, y: 78 }); assert.deepEqual((await w.tell()).log, ['그림 단추']); const p = await h.v('picture'); assert.equal(p.title, '손 시험'); const l = p.lines.find((x) => /010-?1234/.test(x.t)); assert.ok(l && l.x > 0 && l.x < 0.5 && l.y > 0.2 && l.y < 0.5 && l.w > 0.1 && l.w < 0.6, JSON.stringify(l)); const j = Buffer.from(p.image, 'base64'); fs.writeFileSync(path.join(OUT, 'picture.jpg'), j); assert.equal(j.readUInt16BE(0), 0xffd8); const f = await h.v('photo'); assert.equal(f.whole, true); await w.close();
});
await step('말로가 앞에 있으면 그 뒤의 창을 읽고, 말로를 앞으로 가져온다', async () => {
  await F(); const me = await app('plain', '말로'); const k = new Hands(me.pid); assert.equal((await see('front')).hwnd, me.hwnd); let s = await k.v('look'); assert.equal(s.window, '말로 손 시험'); assert.equal((await see('front')).hwnd, me.hwnd, '읽기만 했는데 앞 창이 바뀜'); s = await k.v('tap', { item: find(s, '저장', '버튼').id }); assert.equal((await see('front')).hwnd, me.hwnd, '버튼은 뒤에서 누른다'); assert.equal(s.window, '말로 손 시험'); assert.ok(!(await k.v('windows')).some((x) => x.wid === me.hwnd));
  for (let i = 0; i < 4; i++) { await k.v('go', { wid: form.hwnd, quiet: true }); assert.equal((await see('front')).hwnd, form.hwnd); if (i === 2) await see('fold', me.hwnd); assert.equal(await k.v('raise', { hwnd: me.hwnd }), true); assert.equal((await see('front')).hwnd, me.hwnd, `가져오기 ${i}`); }
  await k.v('skip', { pids: [] }); assert.equal((await k.v('front')).window, '말로'); await k.v('skip', { pids: [me.pid, form.pid] }); assert.notEqual((await k.v('front')).window, '말로 손 시험'); assert.equal(await k.v('raise', { hwnd: 1 }), false); k.p.stdin.end(); await k.gone; await me.close();
});
await step('창 목록과 옮겨 가기', async () => {
  const w = await app('plain', '둘째 창'); let l = await h.v('windows'); fs.writeFileSync(path.join(OUT, 'windows.json'), JSON.stringify([l, await see('windows')], null, 1)); assert.equal(l[0].window, '둘째 창'); assert.equal(l[0].front, true); assert.equal(l.filter((x) => x.front).length, 1); const f = l.find((x) => x.wid === form.hwnd); assert.ok(f && f.app === 'hands-app.exe'); assert.ok(!l.some((x) => /Program Manager|^$/.test(x.window)), JSON.stringify(l)); await see('fold', form.hwnd); await wait(400); l = await h.v('windows'); assert.ok(l.some((x) => x.wid === form.hwnd), '접힌 창도 목록에 있다'); const s = await h.v('go', { wid: form.hwnd }); assert.equal(s.window, '말로 손 시험'); assert.equal((await see('front')).hwnd, form.hwnd); await w.close(); assert.match(await h.no('go', { wid: w.hwnd }), /이미 닫혔/);
});
for (const deep of [false, true]) await step(`대답 없는 창${deep ? ' (화면을 물으면 멈춤)' : ''}이 앞에 있어도 답하고, 다음 부탁을 받는다`, async () => {
  const w = await app('hang', ...(deep ? ['속'] : [])); await wait(1500); const a = await h.ask('look'); assert.ok(a.ms < 8000); if (!deep) assert.equal(a.why, MUTE); assert.equal((await h.v('ready')).on, true); assert.equal((await h.v('front')).window, '멈춘 창'); const s = await h.v('go', { wid: form.hwnd }); assert.equal(s.window, '말로 손 시험'); w.p.kill(); await w.gone;
});
await step('표준 입력을 닫으면 끝난다', async () => {
  const a = new Hands(); await a.v('ready'); let t = Date.now(); a.p.stdin.end(); await a.gone; assert.ok(Date.now() - t < 2000, `${Date.now() - t}ms`); const w = await app('hang', '속'), b = new Hands(); await b.v('ready'); b.p.stdin.write('{"id":9,"do":"look"}\n'); await wait(300); t = Date.now(); b.p.stdin.end(); await b.gone; assert.ok(Date.now() - t < 4500, `${Date.now() - t}ms`); w.p.kill(); await w.gone;
});

await step('메모장: 읽기는 티가 나지 않고, 한글을 커서 자리에 넣고, 저장을 묻는 상자를 읽고 누른다', async () => {
  const p = spawn('notepad.exe'); kids.add(p); let s = await until(async () => { const x = (await h.ask('look')).v; return x && /Notepad|메모장/.test(x.window) && x; }, '메모장 뜨기'); show('notepad', s); const w = s.wid, e = s.items.find((x) => x.role === '입력칸' && !x.bar); assert.ok(e, '글 칸'); assert.equal(s.app, 'notepad.exe');
  s = await h.v('type', { item: e.id, text: '안녕하세요. 말로입니다.\n둘째 줄 꿹뷁 😀' }); show('notepad-typed', s); assert.ok(has(s, '안녕하세요. 말로입니다.', '글') && has(s, '둘째 줄 꿹뷁 😀', '글')); await see('select', w, 3, 5); const was = [await see('front'), await see('edit', w), await see('mouse')]; for (let i = 0; i < 5; i++) await h.v('look'); assert.deepEqual([await see('front'), await see('edit', w), await see('mouse')], was); assert.equal(was[1].start, 3); assert.equal(was[1].end, 5);
  s = await h.v('look'); await h.v('type', { item: s.items.find((x) => x.role === '입력칸' && !x.bar).id, text: '[끼움]' }); assert.match((await see('edit', w)).text, /^안녕하세요?\[끼움\]/); assert.match((await see('edit', w)).text.replace(/\r\n?|\n/g, '\n'), /^안녕하세요?\[끼움\]요?\. 말로입니다\.\n둘째 줄 꿹뷁 😀$/);
  s = await h.v('key', { keys: 'alt+f4' }); show('notepad-ask', s); const no = find(s, /저장 안 함|Don.t Save/i, '버튼'); s = await h.v('tap', { item: no.id }); await until(async () => !(await see('windows')).some((x) => x.hwnd === w), '메모장 닫힘');
});
console.log(`\nlook 걸린 시간\n${slow.map(([ms, w, n]) => `  ${ms}ms ${n ?? '-'}개 ${w}`).join('\n')}`);
await step('비밀번호 값은 어떤 답에도 없다', async () => { const s = all.join('\n'); for (const x of ['hunter2', '비밀값', 'topsecret']) assert.ok(!s.includes(x), x); });
fs.writeFileSync(path.join(OUT, 'all-answers.txt'), all.map((l) => l.replace(/"image":"[^"]{40,}"/, '"image":"…"')).join('\n'));
h.p.stdin.end(); eye.p.stdin.end(); for (const k of kids) k.kill(); console.log(failed ? `✖ ${count}가지 가운데 ${failed}가지 실패` : `전부 통과 (${count}가지)`); process.exit(failed ? 1 : 0);
void execFileSync; void http; void NEW;
