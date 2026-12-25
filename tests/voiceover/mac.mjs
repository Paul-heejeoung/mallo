// 깃허브의 맥에서 보이스오버를 켜고, 키보드만으로 앱을 쓰고, 들린 말을 시각과 함께 모으는 도구. 적는 모양은 tests/nvda/win.mjs와 맞춘다.
// 귀가 둘이다. (1) 보이스오버가 내놓은 글(content of last phrase) (2) 스피커로 나간 소리를 녹음해 다시 글로 옮긴 것. 글은 나왔는데 소리가 끊긴 때를 가리려고 둘 다 적는다.
import { spawn, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import readline from 'node:readline'; import { createRequire } from 'node:module';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const sh = (c, o = {}) => { try { return execFileSync('/bin/bash', ['-c', c], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'], ...o }).trim(); } catch (e) { return `(실패 ${e.status ?? e.signal ?? ''}) ${flat(e.stdout)} ${flat(e.stderr)}`.trim(); } };
const sec = (ms) => (ms / 1000).toFixed(1);

/** 손: 진짜 키 입력, 앞에 있는 프로그램, 보이스오버가 내놓은 글 (hand.swift) */
export class Hands {
  constructor(args = [], bin = 'build/vo-hand') {
    this.p = spawn(path.resolve(bin), args, { stdio: ['pipe', 'pipe', 'inherit'] }); this.n = 0; this.waits = new Map(); this.typed = []; this.all = [];
    this.ready = new Promise((ok, no) => {
      this.p.once('exit', (c) => { const e = new Error(`손이 꺼졌다 ${c}`); no(e); for (const w of this.waits.values()) w.no(e); this.waits.clear(); });
      readline.createInterface({ input: this.p.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return console.log('손:', l); } if (m.ready) return ok(m); if (m.k) return void this.all.push(m); const w = this.waits.get(m.id); this.waits.delete(m.id); if (w) m.error != null ? w.no(new Error(m.error)) : w.ok(m.ok); });
    }); this.ready.catch(() => {});
  }
  async do(what, more = {}) { await this.ready; const id = ++this.n; return new Promise((ok, no) => { this.waits.set(id, { ok, no }); this.p.stdin.write(`${JSON.stringify({ id, do: what, ...more })}\n`); }); }
  key(key, more) { return this.do('key', { key, ...more }); }
  async text(text, more) { const from = Date.now(); await this.do('text', { text, ...more }); this.typed.push([from, Date.now() + 400]); }
  front() { return this.do('front').catch((e) => ({ app: `(못 봄: ${e.message})` })); }
  close() { this.p.stdin.end(); }
}

/** 스피커로 나간 소리. 소리를 블랙홀(가짜 소리 장치)로 돌려 두고 그대로 받는다. 아무것도 안 나면 값이 정확히 0이라 소리의 처음과 끝을 알 수 있다 */
export class Sound {
  constructor(file, device = 'BlackHole 2ch') {
    this.file = file; this.n = 0; this.lows = []; this.parts = []; this.rest = Buffer.alloc(0); this.err = ''; this.fd = fs.openSync(file, 'w+'); fs.writeSync(this.fd, Buffer.alloc(44));
    this.p = spawn('sox', ['-q', '--buffer', '2048', '-t', 'coreaudio', device, '-t', 'raw', '-r', '16000', '-e', 'signed-integer', '-b', '16', '-c', '1', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
    this.p.on('error', (e) => { this.err += e; }); this.p.stderr.on('data', (b) => { this.err += b; }); this.p.stdout.on('data', (b) => this.#take(b));
  }
  #take(b) {
    const t = Date.now(); b = Buffer.concat([this.rest, b]); const use = b.length - (b.length % 640); this.rest = b.subarray(use); if (!use) return; fs.writeSync(this.fd, b.subarray(0, use), 0, use, 44 + this.n * 2);
    this.lows.push([t, t - (this.n + use / 2) / 16]); while (this.lows[0][0] < t - 4000) this.lows.shift(); const zero = Math.min(...this.lows.map((x) => x[1]));
    for (let i = 0; i < use; i += 640, this.n += 320) {
      let loud = 0; for (let j = i; j < i + 640; j += 2) loud = Math.max(loud, Math.abs(b.readInt16LE(j))); if (loud < 120) continue;
      const a = zero + this.n / 16, l = this.parts.at(-1); if (l && a - l.b < 320) { l.b = a + 20; l.j = this.n + 320; l.loud = Math.max(l.loud, loud); } else this.parts.push({ a, b: a + 20, i: this.n, j: this.n + 320, loud });
    }
  }
  last() { return this.parts.at(-1)?.b ?? 0; }
  samples(i, j) { const n = Math.max(0, Math.min(j, this.n) - i), b = Buffer.alloc(n * 2); fs.readSync(this.fd, b, 0, b.length, 44 + i * 2); const o = new Float32Array(n); for (let k = 0; k < n; k++) o[k] = b.readInt16LE(k * 2) / 32768; return o; }
  async stop() { this.p.kill('SIGINT'); await wait(300); const h = Buffer.alloc(44), n = this.n * 2; h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(16000, 24); h.writeUInt32LE(32000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40); fs.writeSync(this.fd, h, 0, 44, 0); }
}

/** 녹음한 소리를 다시 글로 옮긴다. 말로에 들어 있는 소리 알아듣기 모델을 쓴다. 글자마다 언제 났는지도 돌려준다 */
export function writer(dir) {
  if (!fs.existsSync(path.join(dir, 'model.int8.onnx'))) return null;
  const sherpa = createRequire(import.meta.url)('sherpa-onnx-node'), f = (n) => path.join(dir, n);
  const r = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { senseVoice: { model: f('model.int8.onnx'), language: 'ko', useInverseTextNormalization: 0 }, tokens: f('tokens.txt'), numThreads: 3, provider: 'cpu', debug: 0 } });
  return (sound, from, to) => { // from, to: 시각. 그사이에 난 소리를 이어진 덩어리마다 옮긴다
    const out = []; for (const p of sound.parts.filter((x) => x.b > from && x.a < to)) {
      for (let i = p.i; i < p.j; i += 320000) {
        const j = Math.min(p.j, i + 320000), pad = 3200, a = Math.max(0, i - pad), st = r.createStream(); st.acceptWaveform({ sampleRate: 16000, samples: sound.samples(a, j + pad) }); r.decode(st); const x = r.getResult(st), at = p.a - (p.i - a) / 16;
        const chars = []; (x.tokens ?? []).forEach((c, k) => { if (!/^<\|/.test(c)) chars.push([c.replace(/▁/g, ' '), at + (x.timestamps?.[k] ?? 0) * 1000]); });
        out.push({ a: p.a + (i - p.i) / 16, b: p.a + (j - p.i) / 16, loud: p.loud, text: flat((x.text ?? '').replace(/<\|[^|]*\|>/g, '')), chars });
      }
    } return out;
  };
}

/** 귀: 보이스오버가 내놓은 글과 실제로 난 소리를 함께 본다 */
export class Ear {
  constructor(hands, sound) { Object.assign(this, { hands, sound }); }
  since(t) { return this.hands.all.filter((e) => e.t >= t); }
  /** 말이 끝나고 quiet 동안 조용할 때까지 */
  async settle(from, { least = 1200, quiet = 1800, most = 60000 } = {}) {
    for (;;) {
      const now = Date.now(), p = this.hands.all.findLast((e) => e.k === '말'), last = Math.max(from, this.sound.last(), p ? p.t + (this.sound.parts.length ? 0 : p.text.length * 110) : 0);
      if (now - from > most) return false; if (now - from >= least && now - last >= quiet) return true; await wait(60);
    }
  }
  heard(from, to = Infinity) {
    const typing = (e) => e.text.length <= 8 && this.hands.typed.some(([a, b]) => e.t >= a && e.t <= b); // 글자를 치는 동안 한 글자씩 읽는 말은 뺀다
    return { out: this.since(from).filter((e) => e.t < to && e.k === '말' && flat(e.text) && !typing(e)).map((e) => ({ at: e.t - from, text: flat(e.text) })), apps: this.since(from).filter((e) => e.t < to && e.k === '앞').map((e) => ({ at: e.t - from, app: e.app })) };
  }
}

const running = () => { try { return !!execFileSync('/usr/bin/pgrep', ['-x', 'VoiceOver']).length; } catch { return false; } };
/** 보이스오버를 사람처럼 커맨드 F5로 켠다. 안 켜지면 앱을 연다 */
export async function startVO(hands, note = console.log) {
  const t = Date.now(); let how = '커맨드 F5'; await hands.key('cmd+f5'); for (let i = 0; i < 30 && !running(); i++) await wait(200);
  if (!running()) { note(`    커맨드 F5로는 켜지지 않음. 떠 있는 창: ${(await hands.do('windows')).slice(0, 6).join(' / ')}`); how = 'open'; sh('open -a /System/Library/CoreServices/VoiceOver.app'); for (let i = 0; i < 50 && !running(); i++) await wait(200); }
  let e; for (let i = 0; i < 100; i++) { try { await hands.do('last'); e = null; break; } catch (x) { e = x; await wait(300); } }
  if (e) throw new Error(`보이스오버가 대답하지 않는다: ${e.message}`); await hands.do('hear'); note(`    보이스오버: ${how}로 켬, ${sec(Date.now() - t)}초 뒤에 대답함. voiceOverOnOffKey=${sh('/usr/bin/defaults read com.apple.universalaccess voiceOverOnOffKey')}`);
}
export async function stopVO(hands) { await hands.do('hear', { on: false }).catch(() => {}); await hands.key('cmd+f5').catch(() => {}); for (let i = 0; i < 20 && running(); i++) await wait(200); }

/** 앱 안을 들여다본다. 플레이라이트는 창이 늘 앞에 있는 척하게 만들어서 쓰지 않는다 */
export async function inside(port, pick = (t) => t.type === 'page') {
  let t; for (let i = 0; i < 100 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(pick); } catch { /* 아직 */ } if (!t) await wait(300); }
  if (!t) throw new Error('앱 안을 볼 수 없다');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let n = 0; const waits = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data), w = waits.get(m.id); waits.delete(m.id); if (w) w(m); };
  return { async eval(js) { const id = ++n, m = await new Promise((ok) => { waits.set(id, ok); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: js, awaitPromise: true, returnByValue: true } })); }); if (m.error || m.result.exceptionDetails) throw new Error(JSON.stringify(m.error ?? m.result.exceptionDetails).slice(0, 400)); return m.result.result.value; }, close: () => ws.close() };
}

/** 단계마다 무엇을 했고 무엇이 들렸는지 적는 공책. 귀로 들은 것은 다 끝난 뒤에 소리를 글로 옮겨 채운다 */
export class Book {
  constructor(out, name, ear, hands) { Object.assign(this, { out, name, ear, hands, lines: [], n: 0, data: [] }); }
  #save() { fs.writeFileSync(path.join(this.out, `${this.name}.txt`), this.lines.filter((x) => typeof x === 'string').join('\n')); fs.writeFileSync(path.join(this.out, `${this.name}.json`), JSON.stringify(this.data, null, 1)); }
  say(t) { this.lines.push(t); console.log(t); this.#save(); }
  head(t) { this.say(`\n## ${t}`); }
  /** act를 하고, 조용해질 때까지 들은 것을 적는다 */
  async step(name, act, o = {}) {
    const t0 = Date.now(); let err; try { await act?.(t0); } catch (e) { err = e; }
    const calm = await this.ear.settle(t0, o), t1 = Date.now(), { out, apps } = this.ear.heard(t0), front = await this.hands.front(), s = this.ear.sound.parts.filter((p) => p.b > t0 && p.a < t1);
    this.say(`\n[${++this.n}] ${name}${err ? ` (오류: ${err.message})` : ''}${calm ? '' : ' (끝까지 조용해지지 않음)'}`);
    if (!out.length) this.say('    (보이스오버가 새로 내놓은 글이 없음)');
    for (const h of out) this.say(`    +${sec(h.at)}초 ${h.text}`);
    this.say(`    소리가 난 때: ${s.map((p) => `${sec(Math.max(0, p.a - t0))}~${sec(p.b - t0)}초`).join(', ') || '없음'}`);
    this.lines.push({ t0, t1, i: this.data.length }); // 귀로 들은 것이 들어갈 자리
    this.say(`    앞: ${apps.length ? `${apps.map((a) => `+${sec(a.at)}초 ${a.app}`).join(', ')} -> ` : ''}${front.app} "${front.window ?? ''}" · 초점: ${front.name || flat(front.value).slice(0, 40) || '(이름 없음)'} [${front.role ?? ''}]${front.caret ? ` 커서 ${front.caret}` : ''}`);
    const r = { name, heard: out, apps, sounds: s.map((p) => [Math.round(p.a - t0), Math.round(p.b - t0)]), front, t0, t1, ...(err ? { error: err.message } : {}) }; this.data.push(r); this.#save(); if (err && !o.soft) throw err; return r;
  }
  shot(name) { const r = sh(`screencapture -x "${path.resolve(this.out, `${name}.png`)}"`, { timeout: 15000 }); if (r) this.say(`    (화면을 못 찍음: ${r})`); }
  /** 녹음한 소리를 글로 옮겨 단계마다 채워 넣는다 */
  finish(write) {
    this.lines = this.lines.map((x) => { if (typeof x === 'string') return x; if (!write) return '    귀로 들은 것: (소리를 글로 옮기는 모델이 없음)'; const w = write(this.ear.sound, x.t0, x.t1); this.data[x.i].ears = w.map((p) => ({ from: Math.round(p.a - x.t0), to: Math.round(p.b - x.t0), text: p.text, chars: p.chars.map(([c, t]) => [c, Math.round(t - x.t0)]) })); return `    귀로 들은 것: ${w.map((p) => `(${sec(p.a - x.t0)}~${sec(p.b - x.t0)}초) ${p.text || '(말이 아닌 소리)'}`).join(' ') || '없음'}`; });
    this.#save(); console.log(`\n${'═'.repeat(20)} 귀로 들은 것까지 채운 공책 ${'═'.repeat(20)}\n${this.lines.join('\n')}`);
  }
}
/** 텍스트 편집기에 글을 열고, 커서를 첫 줄 끝에 둔다 */
export async function memo(hands, dir, text = '오늘 할 일을 적습니다.\n둘째 줄입니다.\n셋째 줄입니다.\n') {
  const f = path.resolve(dir, '메모.txt'); if (!fs.existsSync(f)) fs.writeFileSync(f, text); sh(`open -a TextEdit "${f}"`);
  for (let i = 0; i < 40; i++) { await wait(300); const v = await hands.front(); if (v.bundle === 'com.apple.TextEdit' && v.role === 'AXTextArea') return v; } throw new Error(`텍스트 편집기가 열리지 않음: ${JSON.stringify(await hands.front())}`);
}

const letter = (c) => /[가-힣a-z0-9]/i.test(c);
/** 답이 소리로 얼마나 들렸는지. 들린 글자와 답의 글자를 나란히 맞춰, 언제부터 들렸고 어디가 빠졌는지 본다 */
export function match(text, ears, { late = 2.5 } = {}) {
  const want = [...text].filter(letter), raw = ears.flatMap((p) => [...(p.chars?.length ? p.chars.flatMap(([c, t]) => [...c].map((x) => [x, t])) : [...p.text].map((c, i, a) => [c, p.from + ((p.to - p.from) * i) / a.length])), [' ', p.to]]);
  const best = (got) => { // 가장 잘 맞는 한 대목 (글자가 맞으면 2점, 틀리거나 건너뛰면 깎는다)
    const S = [new Float32Array(got.length + 1)]; let top = [0, 0, 0];
    want.forEach((c, i) => { const r = new Float32Array(got.length + 1), u = S[i]; for (let j = 1; j <= got.length; j++) { r[j] = Math.max(0, u[j - 1] + (got[j - 1][0] === c ? 2 : -0.6), u[j] - 0.4, r[j - 1] - 0.4); if (r[j] > top[0]) top = [r[j], i + 1, j]; } S.push(r); });
    const hit = []; for (let [, i, j] = top; i > 0 && j > 0 && S[i][j] > 0;) { const same = got[j - 1][0] === want[i - 1], v = S[i][j]; if (Math.abs(v - (S[i - 1][j - 1] + (same ? 2 : -0.6))) < 1e-3) { if (same) hit.unshift([i - 1, got[j - 1]]); i--; j--; } else if (Math.abs(v - (S[i - 1][j] - 0.4)) < 1e-3) i--; else j--; }
    return hit;
  };
  const got = raw.map((x, k) => [...x, k]).filter(([c]) => letter(c)), hit = best(got), cover = hit.length / want.length, line = (l) => flat(l.map(([c]) => c).join(''));
  let run = 0; hit.reduce((n, x, i) => { n = i && x[0] === hit[i - 1][0] + 1 ? n + 1 : 1; run = Math.max(run, n); return n; }, 0); // 우연히 같은 글자가 아니라 이어서 맞은 길이
  if (run < 4) return { verdict: '안 들림', cover, at: null, lost: '', twice: false, before: line(raw), after: '' };
  const a = hit[0], b = hit.at(-1), rest = got.filter((x) => x[2] < a[1][2] || x[2] > b[1][2]), lost = [a[0] > 2 && `앞 "${want.slice(0, a[0]).join('')}"`, b[0] < want.length - 3 && `뒤 "${want.slice(b[0] + 1).join('')}"`].filter(Boolean).join(', '), at = +(a[1][1] / 1000).toFixed(1);
  return { verdict: cover < 0.75 ? '잘림' : at > late ? '늦게 들림' : '들림', cover: +cover.toFixed(2), at, lost, twice: best(rest).length / want.length > 0.5, before: line(raw.slice(0, a[1][2])), after: line(raw.slice(b[1][2] + 1)) };
}
