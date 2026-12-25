// 다른 프로그램의 화면을 읽고 누르는 작은 도우미(hands/)와 이야기한다. 부탁도 답도 한 줄에 하나씩, JSON이다.
const { spawn } = require('node:child_process'), fs = require('node:fs'), readline = require('node:readline');

const NAMES = new Set(['ready', 'ask', 'skip', 'front', 'windows', 'go', 'look', 'tap', 'aim', 'type', 'key', 'scroll', 'see', 'picture', 'photo', 'point', 'raise', 'apps', 'say', 'quiet']);
class Hands {
  constructor(file, args = [], log = () => {}) { Object.assign(this, { file, args, log }); this.n = 0; this.wait = new Map(); }
  available() { return fs.existsSync(this.file); }
  /** 앱이 켜질 때 함께 켠다. 말로를 부르기 전에 쓰시던 창을 기억하려면 먼저 켜져 있어야 한다 */
  start() {
    if (this.child || !this.available()) return;
    const c = this.child = spawn(this.file, this.args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    readline.createInterface({ input: c.stdout }).on('line', (l) => {
      let m; try { m = JSON.parse(l); } catch { return; }
      const w = this.wait.get(m.id); if (!w) return; this.wait.delete(m.id); clearTimeout(w.t);
      m.ok ? w.ok(m.v ?? null) : w.no(new Error(m.why || '하지 못했습니다.'));
    });
    c.stdin.on('error', () => { /* 꺼지는 중에 쓴 것 */ }); c.stderr.on('data', (d) => this.log(`hands: ${String(d).slice(0, 300)}`));
    c.on('exit', () => this.#gone(c)); c.on('error', (e) => { this.log(`hands: ${e.message}`); this.#gone(c); });
  }
  #gone(c) {
    if (this.child !== c) return; this.child = null;
    for (const w of this.wait.values()) { clearTimeout(w.t); w.no(new Error('화면을 읽는 도우미가 멈췄습니다. 한 번 더 해 보세요.')); } this.wait.clear();
  }
  ask(what, o = {}, ms = 14000) {
    if (!NAMES.has(what)) return Promise.reject(new Error('없는 부탁입니다.'));
    this.start(); const c = this.child; if (!c) return Promise.reject(new Error('이 컴퓨터에서는 다른 프로그램의 화면을 읽을 수 없습니다.'));
    const id = ++this.n;
    return new Promise((ok, no) => {
      // 도우미는 8초 안에 답하기로 되어 있다. 그보다 훨씬 늦으면 멈춘 것이니 버리고, 다음 부탁 때 새로 켠다
      const t = setTimeout(() => { this.wait.delete(id); no(new Error('화면이 대답하지 않습니다.')); this.stop(); }, ms);
      this.wait.set(id, { ok, no, t }); c.stdin.write(`${JSON.stringify({ ...o, id, do: what })}\n`);
    });
  }
  stop() { const c = this.child; if (!c) return; this.#gone(c); c.kill(); }
}
module.exports = { Hands };
