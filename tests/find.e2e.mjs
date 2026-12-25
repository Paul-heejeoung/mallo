// 진짜 닫기 버튼 찾기: 눈으로도, 화면 낭독기로도 똑같이 되는지. 말로는 찾기만 하고 누르지 않는지. 밖으로 나가는 것이 없는지
import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
const ROOT = 'build/site', T = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png' };
const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', T[f.split('.').pop()] ?? 'application/octet-stream'); fs.createReadStream(f).pipe(s); });
await new Promise((r) => srv.listen(0, r)); const U = `http://localhost:${srv.address().port}/find.html`, axe = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8'), shots = process.env.SHOTS, bad = [];
const b = await chromium.launch({ channel: 'chrome' }), open = async (w, h, view = {}, opt = {}) => { const cx = await b.newContext({ viewport: { width: w, height: h }, permissions: ['clipboard-read', 'clipboard-write'], ...opt }), p = await cx.newPage(); p.on('pageerror', (e) => bad.push(`오류: ${e}`)); await p.addInitScript((v) => { localStorage.setItem('mallo.view', JSON.stringify(v)); navigator.share = undefined; }, view); p.out = []; p.on('request', (r) => p.out.push(r.url())); await p.goto(U); return p; };
const here = (p) => p.evaluate(() => { const e = document.activeElement, d = e.getAttribute('aria-describedby'); return { at: e.id || e.className, says: d ? document.getElementById(d).textContent : '' }; }), text = (p, s, want) => p.waitForFunction(([s, w]) => document.querySelector(s).textContent.includes(w), [s, want], { timeout: 4000 }).then(() => p.textContent(s));
const focused = (p, s) => p.waitForFunction((s) => document.activeElement?.matches(s), s, { timeout: 6000 });

const steps = {
  '눈으로: 큰 X는 그림이고, 작은 X가 진짜다': async () => {
    const p = await open(390, 800); await p.click('#ad-open'); await p.waitForTimeout(100);
    const box = await p.locator('.ad_image').boundingBox(); await p.mouse.click(box.x + box.width * 0.905, box.y + box.height * 0.117); assert.match(await text(p, '#ad-status', '광고가 눌렸어요'), /진짜였다면 가게가 열렸을/); assert.ok(await p.locator('#ad').evaluate((d) => d.open));
    const x = await p.locator('.ad_close').boundingBox(); await p.mouse.click(x.x + x.width / 2, x.y + x.height / 2); assert.equal((await here(p)).at, 'end-h'); assert.match(await p.textContent('#end-say'), /^혼자 찾으셨어요\. \d+초 걸렸어요\. 광고는 한 번 눌렸어요\./);
    p.out.length = 0; await p.click('#ad-tell'); await text(p, '#tell-say', '복사했어요'); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /^광고 창의 진짜 닫기 버튼, 저는 찾는 데 \d+초 걸렸어요\. 해 보실래요\? https?:\/\/\S+\/find\.html$/); assert.deepEqual(p.out, []);
  },
  '소리로: 버튼 다섯이 모두 "버튼"이고, 물어보면 그 자리로 간다': async () => {
    const p = await open(390, 800); await p.focus('#ad-open'); await p.keyboard.press('Enter'); await focused(p, '.ad_image');
    const heard = await p.locator('.ad').ariaSnapshot(); assert.equal((heard.match(/- button$/gm) ?? []).length, 5, heard); assert.doesNotMatch(heard, /닫기|이불|보러 가기/, '그림 속의 글은 들리지 않는다');
    for (let i = 0; i < 6; i++) await p.keyboard.press('Tab'); // 다섯 버튼을 지나 말로에게 물어보기로
    while ((await here(p)).at !== 'ad-ask') await p.keyboard.press('Shift+Tab'); p.out.length = 0; await p.keyboard.press('Enter'); await focused(p, '.ad_close');
    const h = await here(p); assert.equal(h.says, '이름표가 없는 버튼인데, 아마 닫기예요. 맞으면 누르세요.'); assert.ok(await p.locator('#ad').evaluate((d) => d.open), '말로는 누르지 않는다');
    await p.keyboard.press('Space'); assert.equal((await here(p)).at, 'end-h'); assert.match(await p.textContent('#end-say'), /^말로에게 한마디 하고 닫으셨어요\. 모두 \d+초예요\.$/); assert.deepEqual(p.out, [], '찾는 동안 밖으로 나가는 것이 없다');
    await p.click('#ad-again'); assert.equal(await p.locator('.aimed').count(), 0, '다시 하면 표시가 없다'); await p.keyboard.press('Escape'); assert.equal(await p.locator('#ad').evaluate((d) => d.open), false, '언제든 나갈 수 있다'); assert.match(await p.textContent('#end-say'), /왼쪽에 있는 아주 작은 X였어요/); assert.equal((await here(p)).at, 'end-h');
  },
  '연습 가게: 내려 가며 찾고, 금액을 읽고, 버튼 앞에서 멈춘다': async () => {
    const p = await open(390, 800); await p.click('#shop-open'); await focused(p, '#shop-h'); p.out.length = 0; await p.click('[data-q^="결제 버튼"]'); await focused(p, '.pay'); assert.equal((await here(p)).says, '아래에서 결제하기 버튼을 찾았어요. 총 결제금액 13,900원이라고 적혀 있어요. 맞으면 직접 누르세요.'); assert.equal(await p.textContent('#shop-status'), '');
    await p.keyboard.press('Enter'); assert.match(await text(p, '#shop-status', '결제하기를 누르셨어요'), /돈은 나가지 않아요\. 찾는 건 말로가, 누르는 건 본인이 하셨어요/);
    const ask = async (t) => { await p.evaluate(() => { document.querySelector('#sheet').scrollTop = 0; }); await p.fill('#shop-q', t); await p.press('#shop-q', 'Enter'); };
    await ask('결제하기 눌러 줘'); await focused(p, '.pay'); assert.match((await here(p)).says, /^결제하기 버튼은 돈이 나갈 수 있어서 제가 누르지 않아요\. 총 결제금액 13,900원이라고/);
    await ask('장바구니 버튼 어디 있어?'); await focused(p, '.btn_cart'); assert.match((await here(p)).says, /^이름표가 없는 버튼인데, 아마 장바구니예요/);
    await ask('변경 버튼 어디 있어'); assert.match(await text(p, '#shop-status', '어느 것으로 갈까요'), /배송지 변경, 수량 변경/); await p.click('#shop-pick button:has-text("수량 변경")'); await focused(p, '#sheet button'); assert.equal(await p.evaluate(() => document.activeElement.textContent), '수량 변경');
    await ask('환불 버튼 어디 있어'); await text(p, '#shop-status', '환불이라는 버튼은 찾지 못했어요'); await ask('날씨 알려 줘'); await text(p, '#shop-status', '여기서는 버튼 찾기를'); assert.deepEqual(p.out, []);
    await p.keyboard.press('Escape'); assert.equal((await here(p)).at, 'shop-open'); assert.equal(await p.locator('#shop').evaluate((d) => d.open), false);
  },
  '만드는 분께: 고칠 한 줄을 복사한다': async () => { const p = await open(1280, 800); await p.click('#fix-copy'); await text(p, '#fix-say', '복사했어요'); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '<button aria-label="광고 닫기">×</button>'); },
};
for (const [n, w, h, v, opt] of [['휴대폰', 390, 800, {}], ['작은 휴대폰, 큰 글자', 320, 640, { size: '2.5' }], ['컴퓨터', 1280, 800, {}], ['어두운 화면', 390, 800, { theme: 'dark' }, { colorScheme: 'dark' }], ['기기가 어두움', 390, 800, {}, { colorScheme: 'dark' }], ['검정 바탕에 노랑', 1280, 800, { theme: 'yellow', size: '1.35' }], ['크게 확대', 1280, 800, { zoom: '3' }], ['가로로 눕힘', 740, 360, {}], ['움직임 줄이기', 390, 800, {}, { reducedMotion: 'reduce' }]]) steps[`모양: ${n}`] = async () => {
  const p = await open(w, h, v, opt), look = async (id, name, okay) => {
    await p.evaluate(axe); const r = await p.evaluate(async (id) => (await window.axe.run(document.getElementById(id), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.flatMap((x) => x.nodes.map((y) => `${x.id} ${y.target}`)), id); const wrong = r.filter((x) => !okay.test(x)); assert.deepEqual(wrong, [], name);
    const over = await p.evaluate((id) => { const d = document.getElementById(id); return d.scrollWidth - d.clientWidth; }, id); assert.ok(over <= 1 || v.zoom, `${name}: 옆으로 ${over} 넘침`); if (shots) await p.screenshot({ path: `${shots}/find-${n}-${name}.png` });
  };
  await p.click('#ad-open'); await look('ad', '광고', /^(?:button-name|target-size) .*(?:ad_(?:image|like|close|more|share))/); // 광고의 버튼은 일부러 이름표를 뺐다
  await p.click('#ad-ask'); await focused(p, '.ad_close'); await p.waitForTimeout(500); await look('ad', '물은 뒤', /^(?:button-name|target-size) .*(?:ad_(?:image|like|close|more|share))/);
  const seen = await p.evaluate(() => { const q = document.querySelector('.ad_close').getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth; }); assert.ok(seen, '찾은 버튼이 화면에 보인다');
  await p.keyboard.press('Enter'); await p.click('#shop-open'); await look('shop', '가게', /^button-name .*btn_cart/); await p.click('[data-q^="결제 버튼"]'); await focused(p, '.pay'); await p.waitForTimeout(400); await look('shop', '결제 앞', /^button-name .*btn_cart/);
};
const got = await Promise.all(Object.entries(steps).map(async ([n, f]) => { try { await f(); return `통과 ${n}`; } catch (e) { bad.push(`${n}: ${e.message.slice(0, 700)}`); return `실패 ${n}`; } }));
await b.close(); srv.close(); console.log(got.join('\n')); if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; } else console.log(`전부 통과: ${got.length}가지`);
