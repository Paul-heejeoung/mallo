// 연습 페이지를 진짜 브라우저에 띄우고 core/web-page.js와 core/agent.js로 읽고 눌러 보는 틀.
// CORE=다른 폴더/core 로 고치기 전 코드와 견줄 수 있다.
import { chromium } from 'playwright'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const HERE = import.meta.dirname, CORE = process.env.CORE ? path.resolve(process.env.CORE) : path.join(HERE, '../../core');
export const { makeWeb } = await import(`${CORE}/web-page.js`); export const { Agent } = await import(`${CORE}/agent.js`); export const guard = await import(`${CORE}/guard.js`);

/** 연습 서버 둘. 두 번째는 다른 회사의 화면 흉내다(출처가 다르다). hits에 들어온 요청이 남는다 */
export async function serve(routes = {}, dir = process.env.PAGES ?? HERE) {
  const hits = [], got = (u, q, body) => `<!doctype html><meta charset=utf-8><title>열린 창</title><h1>열린 창</h1><p>방식 ${q.method}</p><p>받은 내용 ${decodeURIComponent((body || u.search).replace(/\+/g, ' ')) || '(없음)'}</p>`;
  const on = async (q, s) => {
    let body = ''; for await (const d of q) body += d;
    hits.push({ m: q.method, url: decodeURIComponent(q.url), body: decodeURIComponent(body.replace(/\+/g, ' ')) });
    const u = new URL(q.url, 'http://x'), r = { '/got': got, ...routes }[u.pathname], f = path.join(dir, path.basename(u.pathname));
    s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8');
    if (r) return s.end(await r(u, q, body));
    if (/\.(html|js)$/.test(f) && fs.existsSync(f)) return s.end(fs.readFileSync(f, 'utf8').replaceAll('%OTHER%', `http://127.0.0.1:${b.address().port}`));
    s.statusCode = 404; s.end('<title>없음</title>없는 쪽');
  };
  const a = http.createServer(on), b = http.createServer(on); for (const x of [a, b]) await new Promise((r) => x.listen(0, r));
  return { url: (p) => `http://localhost:${a.address().port}/${p}`, hits, close: () => { a.close(); b.close(); } };
}

/** kind: android = 쪽 자신의 세계, 휴대폰 크기. desktop = 격리된 세계, 컴퓨터 크기. 확인창에는 Web.java와 main.cjs처럼 답한다 */
export async function device(kind = 'android') {
  const br = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const ctx = await br.newContext(kind === 'android' ? { viewport: { width: 400, height: 860 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'ko-KR', userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S921N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/148.0.0.0 Mobile Safari/537.36' } : { viewport: { width: 1100, height: 850 }, locale: 'ko-KR' });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  const errors = []; let said = [], yes = []; page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', async (d) => {
    const type = d.type(), text = d.message(); if (type === 'beforeunload') return d.accept();
    const at = type === 'confirm' ? yes.indexOf(text) : -1; if (at >= 0) yes.splice(at, 1);
    said.push({ type, text, ok: at >= 0 }); await (type === 'alert' || at >= 0 ? d.accept() : d.dismiss());
  });
  const frameId = (await cdp.send('Page.getFrameTree')).frameTree.frame.id; let loading = false, world = null;
  cdp.on('Page.frameStartedLoading', (e) => { if (e.frameId === frameId) loading = true; }); cdp.on('Page.frameStoppedLoading', (e) => { if (e.frameId === frameId) loading = false; });
  cdp.on('Runtime.executionContextsCleared', () => { world = null; }); cdp.on('Page.frameNavigated', (e) => { if (e.frame.id === frameId) world = null; });
  const run = async (js) => {
    const p = { expression: js, returnByValue: true, userGesture: false };
    try { if (kind === 'desktop') p.contextId = world ??= (await cdp.send('Page.createIsolatedWorld', { frameId, worldName: 'mallo' })).executionContextId; const r = await cdp.send('Runtime.evaluate', p); return r.exceptionDetails ? null : r.result.value ?? null; } catch { world = null; return null; }
  };
  const native = { load: async (u) => { loading = true; await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 15000 }); }, run, loading: async () => loading, back: async () => { await page.goBack().catch(() => {}); }, show: async () => {}, hide: async () => {}, said: async () => { const l = said; said = []; return l; }, answer: async (l) => { yes = [...l]; } };
  return { kind, page, native, errors, web: makeWeb(native), close: () => br.close() };
}

/** 화면의 항목을 한 줄씩. "버튼 예매 (켜짐)" */
export const list = (s) => s.items.map((e) => `${e.role} ${e.label}${e.value ? `=${e.value}` : ''}${e.col ? ` <${e.col}>` : ''}${e.checked != null ? (e.checked ? ' (켜짐)' : ' (꺼짐)') : ''}${e.disabled ? ' (못 누름)' : ''}`);
/** 이름으로 항목 찾기. 글이면 똑같은 것, 정규식이면 맞는 것 */
export const find = (s, l, role) => { const e = s.items.find((x) => (l instanceof RegExp ? l.test(x.label) : x.label === l) && (!role || x.role === role)); if (!e) throw new Error(`화면에 ${l} 없음: ${list(s).slice(0, 40).join(' | ')}`); return e.id; };

/** AI 흉내: 정해 둔 차례대로 도구를 부른다. 함수면 지금 화면을 보고 정한다. answer는 여쭘에 하시는 대답이다 */
export async function play(d, request, plan, { answer = true } = {}) {
  const asked = [], handed = [], out = [], got = new Set(); let n = 0, agent, end = null;
  const ai = { chat: async (msgs) => {
    for (const m of msgs) if (m.role === 'tool' && !got.has(m.tool_call_id)) { got.add(m.tool_call_id); out.push(String(m.content)); }
    const p = plan[n++], s = agent.screens?.web, c = (typeof p === 'function' ? await p({ id: (l, r) => find(s, l, r), last: out.at(-1), s }) : p) ?? ['finish', { summary: '끝.', private: false }];
    return { tool_calls: [{ id: `c${n}`, function: { name: c[0], arguments: JSON.stringify(c[1] ?? {}) } }] };
  } };
  agent = new Agent({ ai, platform: { kind: d.kind, web: d.web }, services: null, ui: { progress() {}, ask: async (q) => { asked.push(q); return '네'; }, confirm: async (q) => { asked.push(q); return typeof answer === 'function' ? answer(q) : answer; }, handoff: async (w) => { handed.push(w); } } });
  end = await agent.run(request); return { asked, handed, out, agent, end, done: agent.done };
}
