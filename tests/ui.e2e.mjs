// 홈페이지를 진짜 브라우저로 연다: 접근성 자동 점검, 넘침, 보기 설정, 확대 이동 단추, 이음이 끊기지 않았는지, 쉬운 말
import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict'; import { BANNED } from '../core/words.js';
const ROOT = 'build/site', T = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', txt: 'text/plain; charset=utf-8', xml: 'application/xml' };
const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', T[f.split('.').pop()] ?? 'application/octet-stream'); fs.createReadStream(f).pipe(s); });
await new Promise((r) => srv.listen(0, r)); const U = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch({ channel: 'chrome' }); const axe = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8'); const shots = process.env.SHOTS; const bad = [];
const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html') && f !== '404.html');
const looks = [['pc', 1280, {}], ['phone', 390, {}], ['dark4', 1280, { theme: 'dark', size: '4' }], ['yellowslim', 1280, { theme: 'yellow', width: 'slim', size: '1.35' }], ['small', 320, { size: '2.5', theme: 'light' }], ['zoom', 1280, { zoom: '3' }], ['soft', 768, { theme: 'soft' }]];
await Promise.all(pages.map(async (f) => {
  const cx = await b.newContext({ colorScheme: 'light' }); const p = await cx.newPage(); p.on('pageerror', (e) => bad.push(`${f}: ${e}`)); await p.goto(U + f);
  if (f !== 'agents.html') { const t = await p.innerText('main'); const m = t.match(BANNED); if (m) bad.push(`${f}: 어려운 말 "${m[0]}"`); }
  for (const h of await p.$$eval('a[href]', (a) => a.map((x) => x.href))) { if (!h.startsWith(U)) continue; const u = new URL(h); const file = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname); if (!fs.existsSync(file)) bad.push(`${f}: 끊긴 이음 ${u.pathname}`); else if (u.hash && !fs.readFileSync(file, 'utf8').includes(`id="${u.hash.slice(1)}"`)) bad.push(`${f}: 없는 자리 ${u.hash}`); }
  for (const [n, w, v] of looks) {
    await p.setViewportSize({ width: w, height: 800 }); await p.evaluate((v) => localStorage.setItem('mallo.view', JSON.stringify(v)), v); await p.reload(); await p.evaluate(axe);
    await p.evaluate(() => { document.getElementById('viewset').open = true; });
    const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} ${x.nodes.slice(0, 2).map((y) => y.target + ' ' + (y.any[0]?.message ?? '')).join(' | ')}`));
    r.forEach((x) => bad.push(`${f} ${n}: ${x}`));
    if (!v.zoom && !(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))) bad.push(`${f} ${n}: 옆으로 넘침`);
    if (shots) { await p.evaluate(() => { document.getElementById('viewset').open = false; }); await p.screenshot({ path: `${shots}/site-${f.replace('.html', '')}-${n}.png` }); }
  }
  await cx.close();
}));
// 보기 설정과 이동 단추가 진짜로 움직이는지
const p = await b.newPage({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' }); await p.goto(U);
await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => document.activeElement.className), 'skip');
await p.locator('#viewset summary').click(); await p.selectOption('#v-zoom', '3'); const pos = () => p.evaluate(() => [document.getElementById('view').scrollLeft, document.getElementById('view').scrollTop]);
for (const [n, i, s] of [['오른쪽', 0, 1], ['아래', 1, 1], ['왼쪽', 0, -1], ['위', 1, -1]]) { const a = await pos(); await p.getByRole('button', { name: n, exact: true }).click(); await p.waitForTimeout(100); const c = await pos(); assert.ok((c[i] - a[i]) * s > 50, `${n} 단추`); }
await p.getByRole('button', { name: '끄기' }).click(); assert.equal(await p.evaluate(() => document.documentElement.hasAttribute('data-zoom')), false);
await p.selectOption('#v-size', '1.8'); await p.goto(`${U}install.html`); assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).fontSize), '32.4px');
const nojs = await (await b.newContext({ javaScriptEnabled: false })).newPage(); await nojs.goto(U); assert.equal(await nojs.locator('.get a').count(), 4);
await b.close(); srv.close(); if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; } else console.log(`전부 통과: ${pages.length}개 화면 × ${looks.length}가지 모양`);
