// 컴퓨터에서 다른 프로그램을 쓰시다가 말로를 부르실 때: 답을 어떻게 들려드리고 어디로 돌아가시는지. 진짜 앱에 가짜 손을 끼워서 본다.
import { _electron } from 'playwright'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-hear-'));
fs.writeFileSync(path.join(dir, "mallo.json"), JSON.stringify({ plain: { welcomed: true, city: { name: "수원", lat: 37.26, lon: 127.03 } }, secret: {} })); // 처음 인사는 다른 시험에서 본다
const app = await _electron.launch({ args: ['.'], env: { ...process.env, MALLO_TEST: '1', MALLO_DATA: dir, MALLO_HANDS: 'fake' } });
const errors = []; const page = await app.firstWindow(); page.on('pageerror', (e) => errors.push(String(e)));
const trace = (k) => app.evaluate((_, k) => global.trace.filter((t) => t[0] === k).map((t) => t[1]), k), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, m, ms = 15000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}`); await sleep(100); } };
const step = async (n, f) => { const t = Date.now(); await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); };
const focused = () => page.evaluate(() => document.activeElement?.textContent.trim() ?? '');
/** reader: 켜진 화면 낭독기, tells: 대신 말해 주는지 */
const set = (o) => app.evaluate((_, o) => Object.assign(global, o), o);
const call = async (say) => { await set({ testSay: say }); await app.evaluate(() => { global.trace.length = 0; global.said = []; global.called(); }); };
try {
  await until(() => page.evaluate(() => !!window.mallo?.speaker), '켜짐');
  await app.evaluate(() => { // 앞에 있는 메모장 창 하나와, 말하는 화면 낭독기를 흉내 낸다
    global.said = []; global.fakeWin = 7; global.testUp = false; global.testIdle = 99; global.testReader = 'narrator';
    const NOTE = () => ({ title: '메모장', app: 'notepad.exe', window: '장보기 - 메모장', wid: global.fakeWin, items: [{ id: 1, role: '입력칸', label: '텍스트 편집기', value: '두부 한 모', tap: true, x: 50, y: 50 }, { id: 2, role: '버튼', label: '저장', tap: true, x: 90, y: 5 }, { id: 3, role: '버튼', label: '닫기', tap: true, x: 95, y: 5 }, { id: 4, role: '버튼', label: '보내기', tap: true, x: 95, y: 95 }, ...(global.testBig ? Array.from({ length: 24 }, (_, i) => ({ id: 10 + i, role: '글', label: `${i + 1}번째 줄이에요. 장 볼 것과 들를 곳을 적어 둔 글이고, 한 줄이 꽤 길어요.`, x: 50, y: 10 + i * 3 })) : [])] });
    global.testHands = async (what, o) => {
      if (what === 'front') return global.testUp ? { wid: global.fakeWin, title: '메모장' } : { wid: global.fakeWin, title: '메모장', app: 'notepad.exe', window: '장보기 - 메모장' };
      if (what === 'ready') return { on: true, see: true, ocr: true }; if (what === 'windows') return [{ wid: 7, title: '메모장', app: 'notepad.exe', window: '장보기 - 메모장', front: true }];
      if (what === 'say') { if (!global.testTells) return { by: null }; global.said.push(o.text); return { by: 'nvda' }; }
      if (what === 'quiet') return { by: null }; if (what === 'go') { global.wentTo = o.wid; return NOTE(); } return NOTE();
    };
    global.mainWin.webContents.send('reader', true);
  });
  await page.evaluate(() => { mallo.earMs = 0; mallo.quietMs = 1e9; mallo.platform.stt.listen = async () => { const t = window.__say; window.__say = null; return t ? { text: t } : { error: 'cancelled' }; }; });
  await until(() => page.evaluate(() => mallo.speaker.reader), '화면 낭독기 알아채기'); await sleep(500);
  const ask = async (text) => { await page.evaluate((t) => { window.__say = t; }, text); await call(text); };

  await step('대신 말해 주지 못하는 낭독기: 답이 나오면 말로가 앞으로 나오고 초점이 답에 있다. ESC로 돌아간다', async () => {
    await ask('지금 몇 시야'); assert.deepEqual(await trace('up'), []); await until(async () => (await trace('up')).length, '앞으로'); assert.match(await focused(), /^지금은 오/); assert.deepEqual(await trace('up'), [7]);
    await page.keyboard.press('Escape'); await until(async () => (await trace('back')).length, '돌아가기'); assert.deepEqual(await trace('back'), [7]);
  });
  await step('엔브이디에이: 짧은 답은 창을 옮기지 않고 그 자리에서 듣는다', async () => {
    await set({ testReader: 'nvda', testTells: true }); await page.evaluate(() => mallo.platform.reader.on()); await ask('지금 몇 시야');
    const said = await until(() => app.evaluate(() => global.said.find((t) => /^지금은 오/.test(t))), '그 자리에서 말하기'); assert.ok(said); await sleep(200); assert.deepEqual(await trace('up'), []); assert.match(await focused(), /^지금은 오/);
  });
  await step('자세한 내용이 이어지는 답은 말로 창에서 읽으시게 한다', async () => { await set({ testBig: true }); await ask('지금 창 읽어 줘'); await until(async () => (await trace('up')).length, '앞으로'); assert.match(await focused(), /메모장/); await page.keyboard.press('Escape'); await until(async () => (await trace('back')).length, '돌아가기'); await set({ testBig: false }); });
  await step('그사이 다른 창으로 가셨으면 끼어들지 않고, 다음에 부르실 때 그 답부터 들려드린다', async () => {
    await page.evaluate(() => { mallo.platform.stt.listen = async () => { await new Promise((r) => setTimeout(r, 300)); const t = window.__say; window.__say = null; return t ? { text: t } : { error: 'cancelled' }; }; });
    await ask('지금 몇 시야'); await sleep(100); await set({ fakeWin: 9 }); await until(() => app.evaluate(() => global.said.some((t) => /시키신 일이 끝났어요/.test(t))), '끝났다고 알리기'); assert.deepEqual(await trace('up'), []); assert.ok(!(await app.evaluate(() => global.said.some((t) => /^지금은 오/.test(t)))));
    await call(null); await until(() => app.evaluate(() => global.said.some((t) => /^지금은 오/.test(t))), '못 들은 답부터'); assert.deepEqual(await trace('signal'), []); // 듣기를 켜지 않고 답부터
    // 대신 말해 주지 못하는 낭독기라면 말로 창에서
    await set({ testTells: false, fakeWin: 7 }); await ask('지금 몇 시야'); await sleep(100); await set({ fakeWin: 9 }); await until(async () => (await trace('notice')).length, '알림'); assert.deepEqual(await trace('up'), []);
    await call(null); await until(async () => (await trace('up')).length, '못 들은 답부터'); assert.match(await focused(), /^지금은 오/); await page.keyboard.press('Escape'); await until(async () => (await trace('back')).length, '돌아가기'); assert.deepEqual(await trace('back'), [9]);
  });
  await step('글을 쓰고 계시면 앞으로 나오지 않는다', async () => { await set({ testIdle: 0, testTells: false }); await page.evaluate(() => { mallo.platform.stt.listen = async () => { await new Promise((r) => setTimeout(r, 4300)); const t = window.__say; window.__say = null; return t ? { text: t } : { error: 'cancelled' }; }; }); await ask('지금 몇 시야'); await until(async () => (await trace('notice')).length, '알림'); assert.deepEqual(await trace('up'), []); await set({ testIdle: 99 }); await call(null); await until(async () => (await trace('up')).length, '못 들은 답'); await page.keyboard.press('Escape'); await until(async () => (await trace('back')).length, '돌아가기'); });
  await step('여쭙는 말은 짧아도 말로 창에서: 대답할 버튼이 거기 있다', async () => {
    await page.evaluate(() => { mallo.platform.stt.listen = async () => { const t = window.__say; window.__say = null; return t ? { text: t } : { error: 'cancelled' }; }; }); await set({ testTells: true });
    await ask('보내기 버튼 눌러 줘'); await until(async () => (await trace('up')).length, '앞으로'); assert.match(await focused(), /\?/); await page.evaluate(() => mallo.stop()); await sleep(200); await page.keyboard.press('Escape');
  });
  await step('누르신 버튼이 사라져도 초점이 문서 처음으로 튀지 않는다', async () => {
    await set({ testUp: true }); await page.evaluate(() => mallo.stop()); await sleep(300); const inn = page.locator('#easy').getByRole('button', { name: '날씨', exact: true });
    await page.getByRole('button', { name: '할 수 있는 일' }).click(); await page.evaluate(() => { window.__lost = 0; document.addEventListener('focusin', (e) => { window.__last = e.target.textContent; }); }); await inn.click();
    await sleep(60); assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY'); await page.evaluate(() => mallo.stop());
    await page.fill('#text', '뉴스 읽어 줘'); await page.locator('#text').press('Enter'); await until(() => page.evaluate(() => document.activeElement.id !== 'text'), '입력란 밖으로');
  });
  assert.deepEqual(errors, []); console.log('전부 통과');
} catch (e) { console.error('✖', e.message, errors, JSON.stringify(await app.evaluate(() => ({ trace: global.trace.slice(-12), said: global.said })).catch(() => null))); process.exitCode = 1; } finally { await app.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
