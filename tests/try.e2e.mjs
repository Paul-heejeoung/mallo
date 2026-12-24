// 체험판을 진짜 브라우저로 끝까지 써 본다: 시작, 읽기, 주변 묻기, 가리기, 답장, 안 되는 일, 접근성, 넘침
import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
const T = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png' }, URL0 = process.argv[2];
const srv = http.createServer((q, s) => { const f = path.join('build/site', new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', T[f.split('.').pop()] ?? 'text/plain'); s.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, r)); const U = URL0 ?? `http://localhost:${srv.address().port}/try/`, b = await chromium.launch({ channel: 'chrome' }), axe = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8'), SH = process.env.SHOTS;
await Promise.all([['phone', 390, 844, 'light'], ['dark', 390, 844, 'dark'], ['pc', 1280, 800, 'light'], ['small', 320, 640, 'light']].map(async ([n, width, height, colorScheme]) => {
  const p = await (await b.newContext({ viewport: { width, height }, colorScheme, bypassCSP: true })).newPage(), er = []; p.on('pageerror', (e) => er.push(String(e))); p.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && er.push(m.text()));
  await p.addInitScript(() => { speechSynthesis.getVoices = () => []; }); await p.goto(U); await p.evaluate(axe);
  const check = async (at) => { const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} ${x.nodes[0].target}`)); assert.deepEqual(v, [], `${n} ${at}`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${n} ${at} 넘침`); if (SH) await p.screenshot({ path: `${SH}/try-${n}-${at}.png` }); };
  const said = (re) => p.waitForFunction((s) => (window.__said ?? []).some((t) => new RegExp(s).test(t)), re.source, { timeout: 25000 }).catch(async () => { throw new Error(`${n}: "${re.source}" 없음. 한 말: ${JSON.stringify(await p.evaluate(() => window.__said))}`); });
  const tell = async (t) => { await p.fill('#text', t); await p.click('#write button'); }, pick = (t) => p.locator('#choices button', { hasText: t }).first().click();
  await check('start'); await p.click('#begin'); await said(/체험판이에요/); await tell('카카오톡 읽어 줘'); await said(/지금 혼자, 아니면/); await check('ask'); await pick('혼자'); await said(/두부/); await check('read');
  await tell('답장해 줘'); await said(/뭐라고 보낼까요/); await tell('두 모 사 갈게'); await said(/이렇게 보낼까요/); await tell('네'); await said(/보냈어요\. 체험판이라 진짜로/);
  for (const [q, re] of [['약 봉투 읽어 줘', /카메라를 쓰지 않아요/], ['부산 가는 기차표 찾아 줘', /체험판에서 하지 못해요/], ['인공지능 이어 줘', /인공지능 잇기는/], ['업데이트해 줘', /가장 새 판/], ['연금 들어왔는지 문자 좀 봐 줘', /국민연금/]]) { await p.waitForTimeout(300); await tell(q); await said(re); }
  if (n === 'phone') { await tell('오늘 서울 날씨'); await said(/서울.*도/); }
  assert.deepEqual(er, [], n);
}));
// 화면 낭독기로 듣기: 말로는 소리를 내지 않고, 답마다 초점이 그 답으로 간다
{ const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await p.goto(U); await p.click('#begin-reader'); const at = (re) => p.waitForFunction((s) => new RegExp(s).test(document.activeElement.textContent) && document.activeElement.closest('#log'), re.source, { timeout: 20000 });
  await at(/체험판이에요/); await p.fill('#text', '카카오톡 읽어 줘'); await p.click('#write button'); await at(/지금 혼자/); await p.locator('#choices button', { hasText: '혼자' }).first().click(); await at(/엄마, 10분/); assert.match(await p.innerText('#log'), /두부/); assert.deepEqual(await p.evaluate(() => window.__said ?? []), []); }
await b.close(); srv.close(); console.log('체험판 통과: 네 가지 모양');
