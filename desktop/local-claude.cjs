// 이 컴퓨터에 깔려 있고 이미 로그인된 클로드 코드에게 일을 맡긴다. 만든 사람이 자기 컴퓨터에서 시험할 때만 쓴다.
// 공개판에서는 켜지지 않는다: 저장소의 devClaude 표시가 있어야 나타난다.
const { spawn } = require('node:child_process'); const fs = require('node:fs'), path = require('node:path'), os = require('node:os');

function find() {
  const h = os.homedir(), w = process.platform === 'win32', n = w ? ['claude.exe', 'claude.cmd'] : ['claude'];
  let nvm = []; try { nvm = fs.readdirSync(path.join(h, '.nvm/versions/node')).sort().reverse().map((v) => path.join(h, '.nvm/versions/node', v, 'bin')); } catch { /* 없음 */ }
  for (const d of [path.join(h, '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', ...nvm, ...(process.env.PATH ?? '').split(path.delimiter)]) for (const f of n) { const p = path.join(d, f); if (fs.existsSync(p)) return p; }
  return null;
}
const RULE = `

도구 쓰는 법: 매번 도구 하나를 고른다. 답은 아래 모양의 JSON 한 줄뿐이다. 다른 글, 설명, 코드 표시를 붙이지 않는다.
{"tool":"도구이름","args":{...}}
도구 목록:
`;
class LocalClaude {
  constructor(cwd) { this.cwd = cwd; }
  available() { return !!find(); }
  #start(system, model) {
    this.stop(); const bin = find(); if (!bin) throw new Error('claude not found');
    fs.mkdirSync(this.cwd, { recursive: true });
    const env = { ...process.env, PATH: [path.dirname(bin), process.env.PATH ?? ''].join(path.delimiter) }; delete env.CLAUDECODE; delete env.CLAUDE_CODE_ENTRYPOINT;
    const p = spawn(bin, ['-p', '--model', model, '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--system-prompt', system, '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'], { cwd: this.cwd, env, windowsHide: true });
    let buf = ''; this.err = '';
    p.stderr.on('data', (d) => { this.err = (this.err + d).slice(-500); });
    p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let j; try { j = JSON.parse(l); } catch { continue; } if (j.type === 'result') { const w = this.wait; this.wait = null; j.is_error ? w?.[1](new Error(String(j.result ?? j.subtype))) : w?.[0](j.result ?? ''); } } });
    p.on('close', () => { const w = this.wait; if (this.p === p) { this.p = null; this.wait = null; w?.[1](new Error(this.err || 'closed')); } });
    this.p = p; this.sent = 0;
  }
  stop() { const p = this.p; this.p = null; this.wait?.[1](new Error('stopped')); this.wait = null; p?.kill(); }
  #send(text) {
    return new Promise((ok, no) => {
      const t = setTimeout(() => { this.stop(); }, 90000);
      this.wait = [(v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }];
      this.p.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`);
    });
  }
  async chat({ messages, tools, model }) {
    const [sys, ...rest] = messages;
    const system = sys.content + (tools?.length ? RULE + tools.map((t) => JSON.stringify(t.function)).join('\n') : '');
    const id = JSON.stringify(rest.find((m, i) => m.role === 'user' && rest[i + 1]?.role !== 'assistant') ?? rest[0]).slice(0, 400) + model;
    if (!this.p || this.id !== id || rest.length <= this.sent) { this.#start(system, model); this.id = id; }
    const news = rest.slice(this.sent).filter((m, i) => !(this.sent && i === 0 && m.role === 'assistant'));
    this.sent = rest.length;
    const text = news.map((m) => (m.role === 'user' ? `[사용자] ${Array.isArray(m.content) ? m.content.filter((x) => x.type === 'text').map((x) => x.text).join(' ') : m.content}` : m.role === 'assistant' ? `[말로] ${m.content ?? JSON.stringify(m.tool_calls?.map((c) => c.function))}` : `[도구 결과]\n${m.content}`)).join('\n\n');
    // 그림이 있으면 그림까지 보낸다
    const pics = news.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((x) => x.type === 'image_url').map((x) => /^data:(image\/\w+);base64,(.*)$/s.exec(x.image_url.url)).filter(Boolean).map(([, media_type, data]) => ({ type: 'image', source: { type: 'base64', media_type, data } }));
    let out = await this.#send(pics.length ? [...pics, { type: 'text', text }] : text);
    for (let i = 0; tools?.length && i < 2; i++) {
      const j = pick(out);
      if (j?.tool) return { content: null, tool_calls: [{ id: `c${Date.now()}`, type: 'function', function: { name: j.tool, arguments: JSON.stringify(j.args ?? {}) } }] };
      out = await this.#send('JSON 한 줄로만 다시 답하세요. {"tool":"...","args":{...}}');
    }
    const j = tools?.length ? pick(out) : null;
    return j?.tool ? { content: null, tool_calls: [{ id: `c${Date.now()}`, type: 'function', function: { name: j.tool, arguments: JSON.stringify(j.args ?? {}) } }] } : { content: out };
  }
}
/** 글 속에서 첫 번째로 온전한 JSON 하나를 꺼낸다 */
function pick(s) {
  const a = s.indexOf('{'); if (a < 0) return null;
  let d = 0, q = false, e = false;
  for (let i = a; i < s.length; i++) { const c = s[i]; if (e) { e = false; continue; } if (c === '\\') { e = true; continue; } if (c === '"') q = !q; if (q) continue; if (c === '{') d++; if (c === '}' && --d === 0) { try { return JSON.parse(s.slice(a, i + 1)); } catch { return null; } } }
  return null;
}
module.exports = { LocalClaude, pick };
