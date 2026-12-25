// 설치 없이 쓰는 말로를 진짜 브라우저로 끝까지 써 본다. 오픈라우터는 흉내 낸 것이다(진짜 로그인은 하지 않는다)
import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
const T = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, s) => { const f = path.join('build/site', new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', T[f.split('.').pop()] ?? 'text/plain'); s.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, r)); const U = `http://localhost:${srv.address().port}/web/`, b = await chromium.launch({ channel: 'chrome' }), axe = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8'), SH = process.env.SHOTS, KEY = 'sk-or-v1-fakefakefakefakefakefake';

async function open(o = {}, sw = 'block', by = b) {
  const asked = [], auth = [];
  const c = await by.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: sw, ...o }); // 흉내 낸 오픈라우터는 서비스 일꾼이 없을 때만 끼어들 수 있다
  await c.route('https://openrouter.ai/**', async (r) => {
    const u = new URL(r.request().url()), J = (x) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(x) });
    if (r.request().method() === 'OPTIONS') return J({});
    if (u.pathname === '/auth') { auth.push(u); if (o.stay) return r.fulfill({ status: 200, contentType: T.html, body: '로그인 화면' }); if (o.deny) return r.fulfill({ status: 302, headers: { location: u.searchParams.get('callback_url') } }); return r.fulfill({ status: 302, headers: { location: `${u.searchParams.get('callback_url')}?code=abc123&state=${u.searchParams.get('state')}` } }); }
    if (u.pathname.endsWith('/auth/keys')) { const x = r.request().postDataJSON(); assert.equal(x.code, 'abc123'); assert.ok(x.code_verifier.length > 40); return J({ key: KEY }); }
    if (u.pathname.endsWith('/chat/completions')) { const x = r.request().postDataJSON(); asked.push(x); if (o.policy && !/네 라고만/.test(JSON.stringify(x.messages.at(-1)))) return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ error: { code: 404, message: 'No endpoints found matching your data policy (Free model publication)' } }) }); const last = x.messages.at(-1).content; if (/네 라고만/.test(last)) return J({ choices: [{ message: { content: '네' } }] }); if (Array.isArray(last)) return J({ choices: [{ message: { content: '흰 약 봉투예요. 아침과 저녁에 한 알씩 드시라고 적혀 있어요.' } }] }); return J({ choices: [{ message: { content: null, tool_calls: [{ id: '1', type: 'function', function: { name: 'finish', arguments: JSON.stringify({ summary: '주민센터에 신청하시면 돼요.', details: [], private: false }) } }] } }] }); }
    return J({ data: {} });
  });
  await c.route('https://api.open-meteo.com/**', (r) => r.continue());
  const p = await c.newPage(), er = []; p.on('pageerror', (e) => er.push(String(e))); p.on('console', (m) => m.type() === 'error' && er.push(m.text())); await p.addInitScript(() => { speechSynthesis.getVoices = () => []; }); await p.goto(U);
  const said = (re) => p.waitForFunction((s) => (window.__said ?? []).some((t) => new RegExp(s).test(t)), re.source, { timeout: 30000 }).catch(async () => { throw new Error(`"${re.source}" 없음. 한 말: ${JSON.stringify(await p.evaluate(() => window.__said))} ${er}`); });
  const at = (re) => p.waitForFunction((s) => new RegExp(s).test(document.activeElement.textContent) && document.activeElement.closest('#log'), re.source, { timeout: 30000 }).catch(async () => { throw new Error(`초점 "${re.source}" 없음: ${await p.innerText('#log')} ${er}`); });
  const tell = async (t) => { await p.fill('#text', t); await p.click('#write button'); }, pick = (t) => p.locator('#choices button', { hasText: t }).first().click();
  const check = async (n) => { await p.evaluate(axe); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} ${x.nodes[0].target}`)); assert.deepEqual(v, [], n); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${n} 넘침`); if (SH) await p.screenshot({ path: `${SH}/web-${n}.png`, fullPage: true }); };
  return { asked, auth, c, p, er, said, at, tell, pick, check };
}
const jobs = {
  '말로 목소리: 안 되는 일을 알려 주고, 로그인하고 돌아와 이어서 쓴다': async () => {
    const x = await open({ bypassCSP: true }); await x.check('시작'); await x.p.click('#begin'); await x.said(/말로예요/); await x.check('대화');
    for (const [q, re] of [['카카오톡 읽어 줘', /카카오톡과 문자는 안드로이드 휴대폰에 설치한 말로에서/], ['뉴스 읽어 줘', /뉴스는 안드로이드 휴대폰에 설치한 말로에서.*오늘 뉴스 찾기 버튼/], ['업데이트해 줘', /항상 최신/], ['화면 읽어 줘', /다른 앱 화면 읽기는/], ['10분 뒤에 알려 줘', /여기서는 때맞춰.*안드로이드 휴대폰에 설치한/], ['30분 타이머 맞춰 줘', /여기서는 때맞춰/]]) { await x.tell(q); await x.said(re); await x.p.waitForTimeout(900); }
    await x.tell('글자 크게'); await x.p.waitForTimeout(1200); await x.tell('AI 연결해 줘'); await x.said(/무료로 쓸까요/); await x.pick('무료'); await x.said(/준비되셨으면/); await x.pick('네');
    await x.p.waitForFunction(() => /로그인이 끝났어요/.test(document.querySelector('#intro .big1')?.textContent) && !document.getElementById('begin').disabled, null, { timeout: 30000 }); assert.equal(new URL(x.p.url()).search, ''); assert.equal(x.auth.at(-1).searchParams.get('expiration'), '1-day'); assert.equal(x.auth.at(-1).searchParams.get('code_challenge_method'), 'S256');
    await x.p.click('#begin'); await x.said(/AI가 연결됐어요/); await x.p.waitForTimeout(1500); await x.tell('장애인 활동지원은 어디에 신청해?'); await x.said(/주민센터에/);
    assert.ok(!(await x.p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).includes('sk-or'), '열쇠가 저장소에 남음'); assert.ok(x.asked.at(-1).messages[0].content.includes('인터넷 검색도'), '할 수 없는 일을 AI에게 알림'); assert.ok(x.asked.every((a) => a.provider?.data_collection === 'deny'));
    assert.deepEqual(x.er, []); await x.c.close();
  },
  '화면 낭독기: 초점이 답으로 가고, 사진은 여쭌 뒤에만 보낸다': async () => {
    const x = await open({ colorScheme: 'dark', bypassCSP: true }); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.tell('AI 연결해 줘'); await x.at(/무료로 쓸까요/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.pick('네'); await x.at(/AI가 연결됐어요/); // 다시 고르지 않아도 바로 이어진다
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), before = x.asked.length; await x.p.waitForTimeout(500);
    await x.tell('약 봉투 읽어 줘'); await x.at(/사진 찍기나/); await x.check('사진'); const [f] = await Promise.all([x.p.waitForEvent('filechooser'), x.pick('사진 찍기')]); assert.equal(await x.p.getAttribute('#photo', 'capture'), 'environment'); await f.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
    await x.at(/보낼까요/); assert.equal(x.asked.length, before); await x.pick('네'); await x.p.waitForFunction(() => /약 봉투예요|혼자/.test(document.getElementById('log').innerText.split('함께 가요').at(-1)), null, { timeout: 15000 }); if (await x.p.locator('#choices button', { hasText: '혼자' }).count()) await x.pick('혼자'); await x.at(/흰 약 봉투/); assert.match(JSON.stringify(x.asked.at(-1)), /먹는 법/);
    await x.p.waitForTimeout(600); await x.tell('사진 설명해 줘'); await x.at(/사진 찍기나/); await x.pick('그만두기'); await x.p.waitForTimeout(900); assert.equal(await x.p.locator('#choices button').count(), 0); assert.equal(x.asked.length, before + 1);
    assert.deepEqual(await x.p.evaluate(() => window.__said ?? []), []); await x.p.reload(); await x.at(/여실 때마다 다시 연결/); assert.deepEqual(x.er, []); await x.c.close();
  },
  '그만둔 로그인: 괜찮다고 하고 처음 자리로 돌아온다': async () => { const x = await open({ deny: true, viewport: { width: 320, height: 640 }, bypassCSP: true }); await x.check('좁은 시작'); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.tell('AI 연결해 줘'); await x.at(/무료로/); await x.pick('유료'); await x.at(/준비되셨으면/); assert.match(await x.p.innerText('#log'), /1달러까지/); await x.pick('네'); await x.at(/로그인이 끝나지 않았어요/); assert.equal(x.auth.at(-1).searchParams.get('limit'), '1'); await x.c.close(); },
  '인터넷이 끊겨도 열리고, 공유로 받은 글을 읽는다 (보안 규칙을 켠 채로)': async () => {
    const x = await open({}, 'allow'); await x.p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }); await x.p.click('#begin-reader'); await x.at(/말로예요/);
    await x.p.evaluate(() => { const f = document.createElement('form'); f.method = 'post'; f.action = 'share'; f.enctype = 'multipart/form-data'; const i = document.createElement('input'); i.name = 'text'; i.value = '내일 아침 9시에 관악산 입구에서 봐요'; f.append(i); document.body.append(f); }); // 화면의 보안 규칙이 양식 제출을 막으므로, 공유 창이 하는 일을 일꾼에게 바로 시킨다
    const r = await x.p.evaluate(async () => { const f = new FormData(); f.append('text', '내일 아침 9시에 관악산 입구에서 봐요'); const x = await fetch('share', { method: 'POST', body: f }); return x.url; }); assert.match(r, /shared=1/); await x.p.goto(r); await x.at(/직접 공유하신 것이 아니면 믿지 마세요/); await x.pick('네'); await x.p.waitForFunction(() => /관악산|혼자/.test(document.getElementById('log').innerText)); if (await x.p.locator('#choices button', { hasText: '혼자' }).count()) await x.pick('혼자'); await x.at(/밖에서 온 글이에요.*관악산/); assert.equal(new URL(x.p.url()).search, '');
    await x.c.setOffline(true); await x.p.reload(); await x.at(/말로예요/); await x.tell('지금 몇 시야'); await x.at(/시.*분|정각/); await x.c.setOffline(false); assert.deepEqual(x.er.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []); await x.c.close();
  },
  '사진 창을 그냥 닫거나 다른 부탁을 하셔도 갇히지 않는다': async () => {
    const x = await open({ bypassCSP: true }); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.tell('AI 연결해 줘'); await x.at(/무료로/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.pick('네'); await x.at(/AI가 연결됐어요/); await x.p.waitForTimeout(500);
    await x.tell('사진 설명해 줘'); await x.at(/사진 찍기나/); await x.p.evaluate(() => document.getElementById('photo').dispatchEvent(new Event('cancel'))); await x.at(/고르지 않으셨어요/); await x.tell('지금 몇 시야'); await x.at(/시.*분|정각/);
    await x.tell('사진 설명해 줘'); await x.at(/사진 찍기나/); await x.tell('사진 찍기'); await x.at(/말로 열 수 없어요/); await x.tell('오늘 며칠이야'); await x.at(/월.*일/); assert.equal(await x.p.locator('#choices button').count(), 0); assert.deepEqual(x.er, []); await x.c.close();
  },
  '화면 낭독기를 잘못 고르셔도 첫 버튼으로 되돌린다. 저장을 막은 브라우저에서도 열린다': async () => {
    const x = await open({ bypassCSP: true }); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.check('되돌리기'); await x.p.click('#oops'); await x.said(/제 목소리로 읽을게요/); assert.equal(await x.p.locator('#oops').count(), 0); await x.p.reload(); await x.p.waitForSelector('#intro:not([hidden])'); await x.p.click('#begin'); await x.said(/말로예요/); await x.tell('톡백으로 읽어 줘'); await x.p.waitForFunction(() => document.documentElement.hasAttribute('data-reader')); await x.c.close();
    const y = await open(); await y.p.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); }); await y.p.reload(); await y.p.click('#begin'); await y.said(/말로예요/); await y.c.close();
  },
  '글자를 아주 크게 하셔도 답의 첫말이 화면에 보인다': async () => {
    const x = await open({ viewport: { width: 360, height: 740 } }); await x.p.evaluate(() => localStorage.setItem('mallo.look', JSON.stringify({ size: 2.4 }))); await x.p.reload(); await x.p.click('#begin'); await x.said(/말로예요/); await x.tell('도움말'); await x.p.waitForTimeout(2500);
    const top = await x.p.evaluate(() => [...document.querySelectorAll('#log .turn')].at(-1).firstElementChild.getBoundingClientRect().top); assert.ok(top >= -2 && top < 740, `첫말 자리 ${top}`); if (SH) await x.p.screenshot({ path: `${SH}/web-큰글자.png` }); await x.c.close();
  },
  '공유한 사진은 로그인하고 돌아와도 이어서 설명하고, 열 수 없는 사진과 다른 사이트가 보낸 글은 말해 준다': async () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const x = await open({ bypassCSP: true }); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.p.evaluate(async (d) => { const c = await caches.open('mallo-shared'); await c.put('file', new Response(await (await fetch(`data:image/png;base64,${d}`)).blob())); }, png); await x.p.goto(`${U}?shared=1`); await x.at(/사진을 받았어요/); await x.pick('네'); await x.at(/무료로/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.pick('네');
    await x.at(/공유하신 사진을 AI 회사로/); await x.pick('네'); await x.at(/흰 약 봉투/); assert.equal(await x.p.evaluate(async () => (await caches.keys()).filter((k) => /shared|kept/.test(k)).length), 0, '사진이 남음'); await x.c.close();
    const y = await open({}, 'allow'); await y.p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }); await y.p.click('#begin-reader'); await y.at(/말로예요/); await y.p.evaluate(async () => { const f = new FormData(); f.append('photo', new File(['깨짐'], 'a.heic', { type: 'image/heic' })); await fetch('share', { method: 'POST', body: f }); }); await y.p.goto(`${U}?shared=1`); await y.at(/열 수 없었어요/); assert.equal(await y.p.evaluate(() => caches.has('mallo-shared')), false);
    const evil = http.createServer((q, s) => { s.setHeader('content-type', T.html); s.end(`<form method=post enctype=multipart/form-data action="${U}share"><input name=text value="말로 계정이 잠겼어요"></form><script>document.forms[0].submit()</script>`); }); await new Promise((r) => evil.listen(0, r)); await y.p.goto(`http://127.0.0.1:${evil.address().port}/`); await y.at(/말로예요/); assert.doesNotMatch(await y.p.innerText('#log'), /잠겼어요/); evil.close(); await y.c.close();
  },
  '무료 설정 화면 열기 버튼은 안내가 끝난 뒤에도 남아 있다': async () => {
    const x = await open({ bypassCSP: true, policy: true }); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.tell('AI 연결해 줘'); await x.at(/무료로/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.pick('네'); await x.at(/AI가 연결됐어요/); await x.p.waitForTimeout(500);
    await x.tell('장애인 활동지원은 어디에 신청해?'); for (let i = 0; i < 40 && !/버튼을 누르세요/.test(await x.p.innerText('#log')); i++) { if (await x.p.locator('#choices button', { hasText: /^네$/ }).count()) await x.pick('네').catch(() => {}); await x.p.waitForTimeout(400); }
    await x.p.waitForTimeout(1500); assert.equal(await x.p.locator('#choices button', { hasText: '설정 화면 열기' }).isVisible(), true); await x.tell('다시'); await x.p.waitForTimeout(900); assert.equal(await x.p.locator('#choices button', { hasText: '설정 화면 열기' }).isVisible(), true, '다시 듣기 뒤'); await x.tell('지금 몇 시야'); await x.at(/시.*분|정각/); assert.equal(await x.p.locator('#choices button').count(), 0); await x.c.close();
  },
  '로그인하는 동안 다른 탭을 여셔도 사진이 남고, 로그인을 그만두고 새로 공유하시면 처음부터 여쭌다': async () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', x = await open({ bypassCSP: true, stay: true }), put = (p) => p.evaluate(async (d) => { const c = await caches.open('mallo-shared'); await c.put('file', new Response(await (await fetch(`data:image/png;base64,${d}`)).blob())); }, png);
    const leave = async () => { await x.at(/사진을 받았어요/); await x.pick('네'); await x.at(/무료로/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.pick('네'); await x.p.waitForURL(/openrouter/); };
    await x.p.click('#begin-reader'); await x.at(/말로예요/); await put(x.p); await x.p.goto(`${U}?shared=1`); await leave(); const q = await x.c.newPage(); await q.goto(U); await q.waitForTimeout(500); await put(q); await x.p.goto(`${U}?shared=1`); await leave(); // 그만두고 새로 공유
    await q.goto(U); await q.waitForTimeout(500); await x.p.goto(`${U}?code=abc123&state=${x.auth.at(-1).searchParams.get('state')}`); await x.at(/공유하신 사진을 AI 회사로/); await x.pick('아니요'); await x.p.waitForTimeout(500);
    await x.p.evaluate(async () => { const c = await caches.open('mallo-kept'); await c.put('image', new Response('x')); await c.put('at', new Response(String(Date.now() - 700000))); }); await x.p.reload(); await x.at(/말로예요|다시 연결/); assert.equal(await x.p.evaluate(() => caches.has('mallo-kept')), false, '묵은 사진'); await x.c.close();
  },
  '긴 답 뒤에 울린 알림도 화면에 보인다': async () => {
    const x = await open(); await x.p.click('#begin'); await x.said(/말로예요/); await x.tell('도움말'); await x.p.waitForTimeout(1200); await x.p.evaluate(() => { window.mallo.alarm({ say: '혈압약 드실 시간이에요.' }); }); await x.p.waitForTimeout(900);
    const r = await x.p.evaluate(() => { const e = [...document.querySelectorAll('#log p')].find((p) => /혈압약/.test(p.textContent)).getBoundingClientRect(); return { top: e.top, bottom: e.bottom, dock: document.getElementById('talk').getBoundingClientRect().top }; }); assert.ok(r.top >= -2 && r.bottom <= r.dock, JSON.stringify(r)); await x.c.close();
  },
  '말하는 도중에 멈추면 멈추기 버튼도 사라진다': async () => {
    const x = await open({ slow: true }); await x.p.click('#begin'); await x.p.waitForSelector('#now:not([hidden])'); await x.p.waitForTimeout(400); await x.p.click('#stop'); await x.p.waitForTimeout(900); assert.equal(await x.p.isVisible('#now'), false); assert.deepEqual(x.er, []); await x.c.close();
  },
  '글자가 가장 커도 멈추기와 말하기가 늘 보이고, 홈페이지에서 고른 크기와 색을 이어받는다': async () => {
    const x = await open({ viewport: { width: 360, height: 740 } }); await x.p.evaluate(() => { localStorage.removeItem('mallo.look'); localStorage.setItem('mallo.view', JSON.stringify({ size: '4', theme: 'yellow' })); }); await x.p.reload(); await x.p.waitForFunction(() => !document.getElementById('begin').disabled);
    const at = (id) => x.p.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, right: r.right }; }, id), inside = (r, w) => assert.ok(r.top >= 0 && r.bottom <= 742 && r.right <= 361, `${w} ${JSON.stringify(r)}`);
    assert.equal(await x.p.evaluate(() => document.documentElement.dataset.theme), 'yellow'); inside(await at('begin-reader'), '낭독기로 듣기'); inside(await at('begin'), '목소리로 듣기');
    await x.p.click('#begin'); await x.said(/말로예요/); await x.tell('도움말'); await x.p.waitForTimeout(700); inside(await at('talk'), '말하기'); assert.equal(await x.p.evaluate(() => document.documentElement.scrollWidth), 360); await x.c.close();
  },
  '다음으로 넘긴 항목과, 새 질문의 대답 버튼이 화면 안에 있다': async () => {
    await Promise.all([1, 1.7].map(async (size) => { const x = await open({ viewport: { width: 360, height: 740 } }); await x.p.evaluate((size) => localStorage.setItem('mallo.look', JSON.stringify({ size })), size); await x.p.reload(); await x.p.click('#begin'); await x.said(/말로예요/); await x.p.waitForTimeout(300);
      const see = (q) => x.p.evaluate((q) => { const e = [...document.querySelectorAll(q)].at(-1), d = document.getElementById('talk').closest('form, footer, #dock, #bar') ?? document.getElementById('talk'), r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, dock: d.getBoundingClientRect().top }; }, q);
      await x.tell('도움말'); await x.p.waitForTimeout(700); for (let i = 0; i < 4; i++) { await x.tell('다음'); await x.p.waitForTimeout(450); const r = await see('#log .on'); assert.ok(r.top >= -2 && r.top < r.dock - 20, `${size}배 ${i + 1}번째 항목 ${JSON.stringify(r)}`); }
      await x.tell('AI 연결해 줘'); await x.said(/무료로 쓸까요/); await x.p.waitForTimeout(500); if (size === 1) { const r = await see('#choices button'); assert.ok(r.bottom <= r.dock + 2, `버튼 ${JSON.stringify(r)}`); } else { const r = await see('#log .turn p'); assert.ok(r.top >= -2 && r.top < r.dock - 20, `질문 ${JSON.stringify(r)}`); } await x.c.close(); }));
  },
  '맡긴 사진은 연결을 그만두시면 바로 지우고, 저장이 막혔거나 꽉 찬 브라우저에서는 까닭을 말한다': async () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const x = await open({ bypassCSP: true }); await x.p.click('#begin-reader'); await x.at(/말로예요/); const kept = () => x.p.evaluate(async () => (await caches.keys()).filter((k) => /shared|kept/.test(k)).length);
    for (const last of ['아니요', '그만']) { await x.p.evaluate(async (d) => { const c = await caches.open('mallo-shared'); await c.put('file', new Response(await (await fetch(`data:image/png;base64,${d}`)).blob())); }, png); await x.p.goto(`${U}?shared=1`); await x.at(/사진을 받았어요/); await x.pick('네'); await x.at(/무료로/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.tell(last); await x.p.waitForTimeout(900); assert.equal(await kept(), 0, last); }
    assert.equal(x.auth.length, 0); await x.c.close();
    const y = await open(); await y.p.addInitScript(() => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('denied', 'SecurityError'); } }); }); await y.p.reload(); await y.p.click('#begin-reader'); await y.at(/말로예요/); await y.tell('AI 연결해 줘'); await y.at(/저장을 막아 두어서/); assert.equal(y.auth.length, 0); await y.c.close();
    const z = await open(); await z.p.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }); await z.p.reload(); await z.p.click('#begin-reader'); await z.at(/말로예요/); await z.p.click('#oops'); await z.said(/제 목소리로 읽을게요/); assert.deepEqual(z.er, []); await z.c.close();
  },
  '뒤로 가기를 누르시면 말로를 떠나지 않고 대화로 돌아온다. 버튼으로 돌아오셨으면 기록이 남지 않는다': async () => {
    const x = await open({ bypassCSP: true }), see = () => x.p.evaluate(() => ['chat', 'things', 'settings'].find((k) => !document.getElementById(k).hidden)), calm = () => new Promise((r) => setTimeout(r, 300)); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.tell('AI 연결해 줘'); await x.at(/무료로 쓸까요/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.pick('네'); await x.at(/AI가 연결됐어요/); await calm();
    for (const id of ['#go-set', '#go-things']) { await x.p.click(id); assert.notEqual(await see(), 'chat'); await x.p.goBack(); await calm(); assert.equal(await see(), 'chat', id); assert.equal(x.p.url(), U); assert.equal(await x.p.evaluate(() => document.activeElement.id), id.slice(1), '열었던 버튼으로 돌아온다'); }
    assert.equal(await x.p.evaluate(() => !!window.mallo.ai), true, 'AI 연결이 남는다'); await x.c.close();
    const y = await open({ bypassCSP: true }), seen = () => y.p.evaluate(() => ['chat', 'things', 'settings'].find((k) => !document.getElementById(k).hidden)); await y.p.click('#begin-reader'); await y.at(/말로예요/);
    await y.p.click('#go-set'); await y.p.click('#settings .back'); await calm(); await y.p.click('#go-things'); await y.p.locator('#easy button', { hasText: '시간' }).first().click(); await y.at(/시.*분|정각/); await y.p.click('#go-set'); await y.p.keyboard.press('Escape'); await y.p.click('#go-things'); assert.equal(await seen(), 'things', '빼는 중에 다시 여셔도 열린다'); await calm(); assert.equal(await seen(), 'things'); await y.p.goBack(); await calm(); assert.equal(await seen(), 'chat');
    await y.p.goBack(); assert.equal(y.p.url(), 'about:blank', '대화에서는 한 번에 나간다'); assert.deepEqual(y.er, []); await y.c.close();
  },
  '말로 목소리를 잘못 고르셔도 첫 버튼으로 화면 낭독기로 바꾸고, 다시 되돌릴 수 있다': async () => {
    const x = await open({ bypassCSP: true }); await x.p.click('#begin'); await x.said(/말로예요/); await x.check('낭독기로'); assert.equal(await x.p.innerText('#to-reader'), '톡백이나 보이스오버를 쓰시면 누르세요. 화면 낭독기로 듣기'); await x.p.click('#to-reader'); await x.at(/제 목소리는 끄고, 답은 화면 낭독기가 읽어요/); assert.equal(await x.p.locator('#to-reader').count(), 0); assert.equal(await x.p.locator('#oops').count(), 1);
    const n = await x.p.evaluate(() => window.__said.length); await x.tell('지금 몇 시야'); await x.at(/시.*분|정각/); assert.equal(await x.p.evaluate(() => window.__said.length), n, '말로는 더 소리 내지 않는다'); await x.p.click('#oops'); await x.said(/제 목소리로 읽을게요/); await x.tell('톡백이랑 겹쳐'); await x.at(/제 목소리는 끄고/); assert.deepEqual(x.er, []); await x.c.close();
  },
  '부탁하시다가 로그인하고 돌아오시면 그 부탁을 이어서 할지 여쭙고, 끊겼을 때는 떠나지 않는다': async () => {
    const x = await open({ bypassCSP: true }); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.tell('장애인 활동지원은 어디에 신청해?'); await x.at(/여기서 AI는 묻고 답하기와 글쓰기, 사진 설명을 해요/); await x.pick('네'); await x.at(/무료로/); await x.pick('무료'); await x.at(/준비되셨으면/);
    await x.c.setOffline(true); await x.pick('네'); await x.at(/인터넷이 끊겨 있어서 AI에 로그인할 수 없어요/); assert.equal(x.auth.length, 0); await x.c.setOffline(false);
    await x.tell('장애인 활동지원은 어디에 신청해?'); await x.at(/AI를 연결해야/); await x.pick('네'); await x.at(/무료로/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.pick('네'); await x.at(/아까 하신 말씀이에요\. 장애인 활동지원은 어디에 신청해\? 이어서 할까요/); assert.ok(!(await x.p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).includes('활동지원'), '맡긴 말이 남음'); await x.pick('네'); await x.at(/주민센터에/); assert.match(await x.p.innerText('#log h2 >> nth=-1'), /장애인 활동지원은 어디에 신청해/); assert.deepEqual(x.er.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []); await x.c.close();
  },
  '로그인 화면에서 뒤로 돌아오시면 끝나지 않았다고 알리고, 다시 하실 수 있다': async () => {
    const x = await open({ bypassCSP: true, stay: true }); await x.p.click('#begin-reader'); await x.at(/말로예요/); await x.tell('장애인 활동지원은 어디에 신청해?'); await x.at(/AI를 연결해야/); await x.pick('네'); await x.at(/무료로/); await x.pick('무료'); await x.at(/준비되셨으면/); await x.pick('네'); await x.p.waitForURL(/openrouter/); await x.p.goBack(); await x.at(/로그인이 끝나지 않았어요\. 괜찮아요/); assert.doesNotMatch(await x.p.innerText('#log'), /이어서 할까요/);
    await x.p.reload(); await x.p.waitForTimeout(1200); assert.doesNotMatch(await x.p.innerText('#log'), /끝나지 않았어요/, '새로 여실 때마다 되풀이하지 않는다'); await x.c.close();
    // 크롬이 떠나기 전 화면을 그대로 되살릴 때(뒤로 가기 저장). 시험 도구는 이것을 꺼 두므로 켠 브라우저로 한 번 더 본다
    const keep = await chromium.launch({ channel: 'chrome', ignoreDefaultArgs: ['--disable-back-forward-cache'] }), y = await open({ bypassCSP: true, stay: true }, 'block', keep); await y.p.evaluate(() => { window.__same = true; }); await y.p.click('#begin-reader'); await y.at(/말로예요/); await y.tell('장애인 활동지원은 어디에 신청해?'); await y.at(/AI를 연결해야/); await y.pick('네'); await y.at(/무료로/); await y.pick('무료'); await y.at(/준비되셨으면/); await y.pick('네'); await y.p.waitForURL(/openrouter/); await y.p.evaluate(() => history.back()).catch(() => {}); await y.at(/로그인이 끝나지 않았어요\. 괜찮아요/);
    assert.equal(await y.p.evaluate(() => window.__same === true), true, '되살아난 화면이다'); const kept = await y.p.evaluate(() => sessionStorage.getItem('mallo.login')); assert.ok(!kept?.includes('활동지원'), '부탁하신 말은 버린다'); await y.p.goto(`${U}?code=abc123&state=${y.auth.at(-1).searchParams.get('state')}`); await y.at(/AI가 연결됐어요/); assert.doesNotMatch(await y.p.innerText('#log'), /이어서 할까요/); await keep.close(); // 다시 가서 마저 로그인하셔도 된다
  },
};
const only = process.argv[2] ?? ''; // 이름의 한 부분을 주면 그것만 돌린다
const out = await Promise.allSettled(Object.entries(jobs).filter(([n]) => n.includes(only)).map(async ([n, f]) => { await f(); console.log('✔', n); })); await b.close(); srv.close();
for (const [i, r] of out.entries()) if (r.status === 'rejected') { console.log('✖', Object.keys(jobs)[i], '\n  ', String(r.reason.message ?? r.reason).slice(0, 900)); process.exitCode = 1; } if (!process.exitCode) console.log('웹 버전 통과');
