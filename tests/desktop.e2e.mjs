// 실제 앱을 켜서 확인한다. 소리는 내지 않고 무엇을 말했는지 적는다.
import { _electron } from 'playwright'; import AxeBuilder from '@axe-core/playwright'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import http from 'node:http';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-'));
const app = await _electron.launch({ args: ['.'], env: { ...process.env, MALLO_TEST: '1', MALLO_DATA: dir } });
const errors = []; const page = await app.firstWindow(); page.on('pageerror', (e) => errors.push(String(e)));
const spoken = () => app.evaluate(() => global.trace.filter((t) => t[0] === 'speak').map((t) => t[1]));
const until = async (f, m, ms = 30000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}\n${(await spoken()).slice(-5).join('\n')}`); await new Promise((r) => setTimeout(r, 150)); } };
const said = (re, ms) => until(async () => (await spoken()).find((s) => re.test(s)), re, ms);
const step = async (n, f) => { const t = Date.now(); await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); };
const shots = process.env.SHOTS; const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
try {
  await step('처음 인사와 빠르기 묻기', async () => { await said(/저는 말로예요/); await page.getByRole('button', { name: '괜찮아요', exact: true }).click(); await said(/오늘 날씨 알려 줘.*해 보세요/); await shot('first'); });
  const thing = async (t) => { await page.getByRole('button', { name: '할 수 있는 일' }).click(); await page.locator('#easy').getByRole('button', { name: t, exact: true }).click(); };
  await step('날씨: 도시를 묻고 진짜 날씨를 말한다', async () => { await thing('날씨'); await said(/어느 도시/); await page.getByLabel('메시지 입력').fill('수원이요'); await page.keyboard.press('Enter'); await said(/지금 수원 기온은 .*도/); });
  await step('뉴스', async () => { await thing('뉴스'); await said(/뉴스 \d+가지/); });
  await step('개인정보: 확인 전 화면에도 없다가, 확인 뒤 읽고, 이어폰이 빠지면 다시 가린다', async () => {
    await app.evaluate(() => { global.testRoute = { headphones: true, name: '버즈' }; });
    page.evaluate(() => { window.mallo.speaker.present({ summary: '연금 53만 원이 입금됐어요.' }); }); await said(/귀에 끼고 계신가요/);
    assert.ok(!(await page.content()).includes('53만')); await page.getByRole('button', { name: '이어폰', exact: true }).click(); await said(/53만 원/); assert.ok((await page.locator('#log').innerText()).includes('53만')); await shot('private');
    await app.evaluate(() => { global.testRoute = { headphones: false, name: '' }; global.mainWin.webContents.send('testRoute', global.testRoute); }); await until(async () => !(await page.content()).includes('53만'), '다시 가리기');
  });
  await step('로그인으로 연결: 이 컴퓨터의 임시 문으로 돌아온다', async () => {
    await thing('AI 연결'); await page.getByRole('button', { name: '처음이에요' }).click(); await page.getByRole('button', { name: '유료' }).click(); await page.getByRole('button', { name: '네', exact: true }).click();
    const url = new URL(await until(() => app.evaluate(() => global.trace.find((t) => t[0] === 'open')?.[1]), '주소 열기')); assert.equal(url.searchParams.get('limit'), '5');
    const cb = new URL(url.searchParams.get('callback_url')); cb.searchParams.set('code', 'fake'); cb.searchParams.set('state', url.searchParams.get('state')); assert.match(await (await fetch(cb)).text(), /로그인이 끝났어요/); await said(/연결하지 못했어요/);
  });
  await step('바깥 주소는 정해 둔 곳만 연다: AI가 없어도 네이버에서 찾은 화면을 연다', async () => {
    const opened = () => app.evaluate(() => global.trace.filter((t) => t[0] === 'open').map((t) => t[1])), had = (await opened()).length; page.evaluate(() => { window.mallo.hear('코스트코 내일 열어?'); }); await said(/네이버에서 .*찾은 화면을 열어 드릴 수 있어요/); await page.getByRole('button', { name: '네', exact: true }).click(); const u = await until(async () => (await opened())[had], '네이버 열기'); assert.match(decodeURIComponent(u), /^https:\/\/search\.naver\.com\/search\.naver\?query=코스트코/);
    const no = await page.evaluate(async (l) => { const o = []; for (const u of l) o.push(await window.mallo.platform.openUrl(u).then(() => u, () => null)); return o.filter(Boolean); }, ['https://search.naver.com.evil.test/search.naver?query=a', 'https://search.naver.com/search.naver?query=a&url=https://evil.test', 'https://naver.com/', 'http://search.naver.com/search.naver?query=a', 'file:///etc/hosts', 'javascript:alert(1)', 'https://openrouter.ai/settings/keys', `https://search.naver.com/search.naver?query=${'a'.repeat(1000)}`, 'https://www.youtube.com/watch?v=abc', 'https://www.youtube.com/results?search_query=a&x=1', 'https://www.youtube.com.evil.test/results?search_query=a']); assert.deepEqual(no, []); assert.equal((await opened()).length, had + 1);
  });
  await step('바로 하는 일: 유튜브에서 찾은 화면과, 꼭 맞는 설정 화면을 연다', async () => {
    const opened = () => app.evaluate(() => global.trace.filter((t) => t[0] === 'open').map((t) => t[1])), ask = async (t) => { const had = (await opened()).length; await page.evaluate((t) => window.mallo.hear(t), t); return decodeURIComponent(await until(async () => (await opened())[had], t)); };
    assert.equal(await ask('임영웅 노래 틀어 줘'), 'https://www.youtube.com/results?search_query=임영웅 노래'); await said(/유튜브에서 임영웅 노래를 찾은 화면/);
    const mac = process.platform === 'darwin'; assert.equal(await ask('와이파이 켜 줘'), mac ? 'x-apple.systempreferences:com.apple.wifi-settings-extension' : 'ms-settings:network-wifi'); await said(/와이파이 설정 화면을 열었어요/);
    assert.deepEqual(await page.evaluate(() => Promise.all(['constructor', '__proto__', '../x', 'wifi?x', ''].map((p) => window.mallo.platform.setting(p)))), [false, false, false, false, false], '정해 둔 화면만 연다');
  });
  await step('웹 읽기: 누르기, 쓰기, 비밀번호 칸은 값이 안 보인다', async () => {
    const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(q.url.startsWith('/r') ? `<title>결과</title><h1>찾은 것: ${decodeURIComponent(q.url.split('q=')[1] ?? '')}</h1><p>하나</p><p>둘</p>` : '<title>시험</title><h1>기차</h1><form action="/r"><label for=q>검색어</label><input id=q name=q><input type=password aria-label="비밀번호" value="topsecret"><select aria-label="역"><option>서울<option>부산</select><button>조회</button></form><p>안내 글</p><div hidden>숨김글</div><a href="/r?q=1" target=_blank><img alt="전체 보기" width=40 height=40 src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="float:left"></a>'); });
    await new Promise((r) => srv.listen(0, r)); const u = `http://localhost:${srv.address().port}/`;
    const r = await page.evaluate(async (u) => { const w = window.mallo.platform.web; const a = await w.open(u); const id = (l) => a.items.find((x) => x.label.startsWith(l)).id; const sel = await w.type(id('역'), '부산'); const pw = await w.type(id('비밀번호'), 'x').catch((e) => e.message); const b = await w.type(sel.items.find((x) => x.label === '검색어').id, '부산 KTX', true); const c = await w.back(); const all = c.items.find((x) => x.label === '전체 보기'); if (!all) throw new Error(JSON.stringify([b, c])); const d = await w.tap(all.id); return { a, sel, pw, b, d }; }, u); srv.close();
    assert.ok(!JSON.stringify(r).includes('topsecret')); assert.ok(!JSON.stringify(r).includes('숨김글')); assert.match(r.pw, /쓰지 못/); assert.equal(r.sel.items.find((x) => x.role === '선택 상자').value, '부산'); assert.match(r.b.items[0].label, /부산(\+| )KTX/); assert.equal(r.d.title, '결과');
  });
  await step('화면 낭독기가 켜지면 소리를 내지 않고, 답으로 초점이 간다', async () => {
    await page.evaluate(() => mallo.stop()); await app.evaluate(() => { global.testReader = true; global.mainWin.webContents.send('reader', true); }); await until(() => page.evaluate(() => mallo.speaker.reader), '화면 낭독기 알아채기');
    const n = (await spoken()).length; await page.fill('#text', '지금 몇 시야'); await page.keyboard.press('Enter'); await until(() => page.evaluate(() => /지금은 오/.test(document.activeElement.textContent)), '답으로 초점'); assert.equal((await spoken()).length, n);
    await page.keyboard.press('Tab'); assert.match(await page.evaluate(() => document.activeElement.textContent), /말하기/); // 답 다음은 바로 말하기
    await app.evaluate(() => { global.testReader = false; global.mainWin.webContents.send('reader', false); }); await until(() => page.evaluate(() => !mallo.speaker.reader), '다시 말로 목소리');
  });
  await step('화면 접근성 자동 점검 (여섯 가지 모양)', async () => {
    await page.evaluate(() => mallo.stop()); await page.getByRole('button', { name: '설정', exact: true }).click(); await page.evaluate(() => { for (const d of document.querySelectorAll('details.group')) d.open = true; });
    for (const [w, t, s] of [['full', 'light', '1'], ['full', 'dark', '2.4'], ['full', 'yellow', '1.3'], ['mid', 'soft', '1.3'], ['slim', 'dark', '1.7'], ['mid', 'light', '1']]) {
      await page.selectOption('#s-width', w); await page.selectOption('#s-theme', t); await page.selectOption('#s-size', s); await page.waitForTimeout(150); await page.evaluate(() => scrollTo(0, 0)); await shot(`ui-${w}-${t}`);
      const v = (await page.evaluate(async (src) => { if (!window.axe) (0, eval)(src); return (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`); }, fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8'))); assert.deepEqual(v, [], `${w} ${t}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `옆으로 넘침 ${w} ${s}`);
    }
  });
  void AxeBuilder; assert.deepEqual(errors, []); console.log('전부 통과');
} catch (e) { console.error('✖', e.message, errors); process.exitCode = 1; } finally { await app.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
