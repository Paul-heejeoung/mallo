// 진짜 윈도우에서 NVDA를 켜고, 키보드만으로 앱을 쓰고, 들린 말을 시각과 함께 모으는 도구.
import { spawn, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import readline from 'node:readline'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const flat = (s) => s.replace(/\s+/g, ' ').trim();
/** 파워셸로 한 가지를 하고 나온 글을 돌려준다. 깃허브의 ARM 윈도우에서는 파워셸이 켜지다가 죽을 때가 있어 한 번 더 해 본다 */
export const ps = (c, again = true) => { try { return execFileSync('pwsh', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); ${c}; exit 0`], { encoding: 'utf8' }).trim(); } catch (e) { if (!again) throw e; return ps(c, false); } };

/** 손: 진짜 키 입력, 앞에 있는 창, 화면 찍기 */
export class Hands {
  constructor() {
    this.p = spawn('pwsh', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, 'hands.ps1')], { stdio: ['pipe', 'pipe', 'inherit'] }); this.n = 0; this.waits = new Map(); this.typed = [];
    this.ready = new Promise((ok, no) => { this.p.once('exit', (c) => no(new Error(`손이 꺼졌다 ${c}`))); readline.createInterface({ input: this.p.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return console.log('손:', l); } if (m.ready) return ok(); const w = this.waits.get(m.id); this.waits.delete(m.id); if (w) m.error ? w.no(new Error(m.error)) : w.ok(m.ok); }); }); this.ready.catch(() => {});
  }
  async do(what, more = {}) { await this.ready; const id = ++this.n; return new Promise((ok, no) => { this.waits.set(id, { ok, no }); this.p.stdin.write(`${JSON.stringify({ id, do: what, ...more }).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`); }); }
  key(key) { return this.do('key', { key }); }
  async text(text) { const from = Date.now(); await this.do('text', { text }); this.typed.push([from, Date.now() + 150]); }
  /** 글자를 진짜 자판 키로 친다. NVDA가 웹 글을 읽는 중이라고 여기면 이 키를 가로챈다 */
  async type(s, gap = 60) { const from = Date.now(); for (const c of s) { await this.key(c === ' ' ? 'space' : c); await wait(gap); } this.typed.push([from, Date.now() + 150]); }
  /** 그 프로그램의 글 쓰는 칸에 지금 적혀 있는 글과 커서 자리 {text, from, to} */
  written(app = 'notepad') { return this.do('written', { app }).catch((e) => ({ error: e.message })); }
  front() { return this.do('front'); }
  /** 앞 창이 바뀌는 순간을 적기 시작한다. {k: 알림(윈도우가 바뀌었다고 알림) 또는 바뀜(정말 바뀜), win, front(그때 정말 앞에 있었는지)} */
  async watch(file) { await this.do('watch', { file }); this.file = file; }
  /** 말로 화면의 글이 바뀌었다고 윈도우에 알리는 것(글이 들어옴, 나타남, 이름이 바뀜, 알림 칸이 바뀜)을 적는다. 까닭을 찾을 때만 */
  eye(file) { return this.do('eye', { file }); }
  fronts(from) { try { return fs.readFileSync(this.file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.t >= from); } catch { return []; } }
  close() { this.p.stdin.end(); }
}

/** 귀: NVDA가 읽은 말(시작, 끝, 끊긴 자리)과 겪은 일 */
export class Ear {
  constructor(file) { this.file = file; this.all = []; this.at = 0; this.rest = Buffer.alloc(0); }
  read() {
    let size = 0; try { size = fs.statSync(this.file).size; } catch { return this.all; }
    if (size > this.at) {
      const fd = fs.openSync(this.file, 'r'), b = Buffer.alloc(size - this.at); fs.readSync(fd, b, 0, b.length, this.at); fs.closeSync(fd); this.at = size;
      const s = Buffer.concat([this.rest, b]), end = s.lastIndexOf(10) + 1; this.rest = s.subarray(end);
      for (const l of s.subarray(0, end).toString('utf8').split('\n')) if (l) this.all.push(JSON.parse(l));
    }
    return this.all;
  }
  since(t) { return this.read().filter((e) => e.t >= t); }
  /** 읽던 말이 끝나고 quiet 동안 조용할 때까지 */
  async settle(from, { least = 1200, quiet = 1800, most = 60000 } = {}) {
    for (;;) {
      const now = Date.now(), l = this.since(from).filter((e) => ['말', '끝', '끊김', '시킴'].includes(e.k)), open = new Set();
      for (const e of l) { if (e.k === '말') open.add(e.n); if (e.k === '끝' || e.k === '끊김') open.delete(e.n); }
      if (now - from > most) return false;
      if (now - from >= least && !open.size && now - (l.at(-1)?.t ?? from) >= quiet) return true;
      await wait(100);
    }
  }
  /** 들린 말. cut이 있으면 거기까지만 들렸다. lost는 읽으려다 한마디도 못 한 말 */
  heard(from, { to = Infinity, typed = [] } = {}) {
    const typing = (e) => e.text?.length <= 8 && typed.some(([a, b]) => e.t >= a && e.t <= b), l = this.since(from).filter((e) => e.t < to && !typing(e)), out = []; // 글자를 치는 동안 한 글자씩 읽는 말은 뺀다
    for (const e of l) {
      if (e.k === '말' && flat(e.text)) { const end = this.all.find((x) => x.n === e.n && (x.k === '끝' || x.k === '끊김') && x.t >= e.t); out.push({ at: e.t - from, text: flat(e.text), took: end ? end.t - e.t : null, ...(end?.k === '끊김' ? { cut: flat(end.heard) } : {}) }); }
      if (e.k === '효과음') out.push({ at: e.t - from, sound: e.name });
      if (e.k === '앞창') out.push({ at: e.t - from, came: `${flat(e.name ?? '') || '(이름 없음)'} [${e.app}]` });
    }
    const said = l.filter((e) => e.k === '말').map((e) => flat(e.text)); const lost = l.filter((e) => e.k === '시킴' && flat(e.text) && !said.includes(flat(e.text))).map((e) => flat(e.text));
    return { out, lost };
  }
  focus() { return this.read().findLast((e) => e.k === '초점'); }
}

/** 정식 NVDA(들고 다니는 판)를 한국말로 켠다. 목소리 자리에 귀를 끼운다. plain은 보통 권한으로 낮춰 켤 때(hands-app.exe) */
export async function startNvda(dir, out, { ms = 130, lang = 'ko', plain } = {}) {
  const conf = path.join(out, 'nvda-config'), file = path.join(out, 'ear.jsonl'); fs.rmSync(conf, { recursive: true, force: true }); fs.mkdirSync(path.join(conf, 'scratchpad'), { recursive: true });
  fs.cpSync(path.join(here, 'ear'), path.join(conf, 'scratchpad'), { recursive: true });
  fs.writeFileSync(path.join(conf, 'nvda.ini'), `schemaVersion = 25
[general]
	language = ${lang}
	showWelcomeDialogAtStartup = False
	playStartAndExitSounds = False
	saveConfigurationOnExit = False
[update]
	autoCheck = False
	startupNotification = False
	askedAllowUsageStats = True
[addonStore]
	automaticUpdates = disabled
[speech]
	synth = malloEar
[development]
	enableScratchpadDir = True
`);
  const p = spawn(plain ?? path.join(dir, 'nvda.exe'), [...(plain ? ['medium', path.join(dir, 'nvda.exe')] : []), '-c', conf, '-f', path.join(out, 'nvda.log'), '-l', '15'], { stdio: 'ignore', env: { ...process.env, MALLO_EAR: file, MALLO_EAR_MS: String(ms) } }); p.on('error', (e) => console.log('NVDA', e));
  const ear = new Ear(file); for (let i = 0; i < 300 && !ear.read().some((e) => e.k === '켜짐'); i++) await wait(200);
  if (!ear.all.some((e) => e.k === '켜짐')) throw new Error('NVDA가 켜지지 않는다');
  ear.quit = () => { try { execFileSync(path.join(dir, 'nvda.exe'), ['-q'], { timeout: 15000 }); } catch { p.kill(); } };
  return ear;
}

/** 앱 안을 들여다본다. 플레이라이트는 창이 늘 앞에 있는 척하게 만들어서 쓰지 않는다 */
export async function inside(port, pick = (t) => t.type === 'page') {
  let t; for (let i = 0; i < 100 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(pick); } catch { /* 아직 */ } if (!t) await wait(300); }
  if (!t) throw new Error('앱 안을 볼 수 없다');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let n = 0; const waits = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data), w = waits.get(m.id); waits.delete(m.id); if (w) w(m); };
  return { async eval(js) { const id = ++n, m = await new Promise((ok, no) => { waits.set(id, ok); setTimeout(() => no(new Error('앱 안에서 15초 동안 답이 없다. 꺼졌거나 멈췄다')), 15000).unref(); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: js, awaitPromise: true, returnByValue: true } })); }); if (m.error || m.result.exceptionDetails) throw new Error(JSON.stringify(m.error ?? m.result.exceptionDetails).slice(0, 400)); return m.result.result.value; }, close: () => ws.close() };
}

/** 단계마다 무엇을 했고 무엇이 들렸는지 적는 공책 */
export class Book {
  constructor(out, ear, hands) { Object.assign(this, { out, ear, hands, lines: [], n: 0, data: [] }); }
  say(t) { this.lines.push(t); console.log(t); fs.writeFileSync(path.join(this.out, 'nvda-app.txt'), this.lines.join('\n')); }
  head(t) { this.say(`\n## ${t}`); }
  /** act를 하고, 조용해질 때까지 들은 것을 적는다 */
  async step(name, act, o = {}) {
    const t0 = Date.now(); await wait(20); let err; try { await act?.(); } catch (e) { err = e; }
    const calm = await this.ear.settle(t0, o); const { out, lost } = this.ear.heard(t0, { typed: this.hands.typed }), f = this.ear.focus(), front = await this.hands.front().catch(() => ({}));
    this.say(`\n[${++this.n}] ${name}${err ? ` (오류: ${err.message})` : ''}${calm ? '' : ' (끝까지 조용해지지 않음)'}`);
    if (!out.some((h) => h.text)) this.say('    (아무 말도 들리지 않음)');
    for (const h of out) this.say(`    +${(h.at / 1000).toFixed(1)}초 ${h.sound ? `(효과음 ${h.sound})` : h.came ? `(앞에 온 창 ${h.came})` : `${h.text}${h.cut != null ? `  ✂ 끊김. 들린 데까지: "${h.cut}"` : ''}`}`);
    if (lost.length) this.say(`    읽으려다 못 한 말: ${lost.join(' / ')}`);
    const moved = this.hands.fronts(t0), late = (e) => `+${((e.t - t0) / 1000).toFixed(2)}초`; if (moved.some((e) => e.k === '알림' && !e.front)) this.say(`    앞 창이 바뀌었다는 알림이 정말 바뀌기 전에 나갔음: ${moved.map((e) => `${late(e)} ${e.k === '바뀜' ? '정말 바뀜' : e.front ? '알림' : '알림(아직 아님)'} ${e.win}`).join(' → ')}`);
    const keys = this.ear.since(t0).filter((e) => e.k === '키'); if (keys.length && keys.length < 5) this.say(`    NVDA가 받은 글쇠: ${keys.map((e) => `${e.name} → ${e.script ?? '그대로 넘김'}`).join(', ')}`);
    this.say(`    앞 창: ${front.title || '(제목 없음)'} [${front.app}] · NVDA 초점: ${flat(f?.name ?? '') || '(이름 없음)'} [${f?.role}, ${f?.app}${f?.browse == null ? '' : f.browse ? ', 브라우즈 모드' : ', 포커스 모드'}]`);
    const r = { name, heard: out.filter((x) => x.text), lost, focus: f, front, t0 }; this.data.push(r); fs.writeFileSync(path.join(this.out, 'nvda-app.json'), JSON.stringify(this.data, null, 1)); if (err && !o.soft) throw err; return r;
  }
  async shot(name) { await this.hands.do('shot', { file: path.resolve(this.out, `${name}.png`) }).catch((e) => this.say(`    (화면을 못 찍음: ${e.message})`)); }
}
/** 바로 가기 파일을 만든다. 실행 창에는 259글자까지만 들어간다 */
export function link(name, exe, args) { const f = path.resolve(`${name}.lnk`); ps(`$l = (New-Object -ComObject WScript.Shell).CreateShortcut('${f}'); $l.TargetPath = '${path.resolve(exe)}'; $l.Arguments = '${args}'; $l.Save()`); return f; }
/** 시작 단추 옆 실행 창으로 연다. 사람이 연 것처럼 새 창이 앞으로 온다. 시험하는 곳의 실행 창은 무엇이든 관리자 권한으로 열어서, hands.plain(hands-app.exe)이 있으면 보통 권한으로 낮춰 연다 */
export async function run(hands, line, { as = hands.plain } = {}) { if (as) line = link('run', as, `medium ${line}`); await hands.key('win+r'); await wait(1200); await hands.text(line); await wait(300); await hands.key('enter'); }
/** 메모장을 연다. 막 켜진 윈도우에서는 실행 창이 늦게 뜨기도 한다 */
export async function notepad(hands) {
  for (let i = 0; i < 4; i++) { await run(hands, 'notepad'); await wait(3500); if (hands.plain) await hands.do('raise', { app: 'notepad' }).catch(() => {}); if (/notepad/i.test((await hands.front()).app)) return; await hands.key('esc'); await wait(1500); }
  throw new Error('메모장이 열리지 않음');
}
