// 실제 앱의 인터넷 창으로 확인한다: 사이트의 알림창과 확인창, 새 창으로 여는 신청서, 저절로 뜨는 창. 창은 띄우지 않는다.
// npm run bundle 뒤 node tests/web.desktop.e2e.mjs
import { _electron } from 'playwright'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import { serve } from './pages/lib.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-')); fs.writeFileSync(path.join(dir, 'mallo.json'), JSON.stringify({ plain: { welcomed: true }, secret: {} }));
const srv = await serve(), app = await _electron.launch({ args: ['.'], env: { ...process.env, MALLO_TEST: '1', MALLO_DATA: dir } }); let bad = 0;
const step = async (n, f) => { const t = Date.now(); try { await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); } catch (e) { bad++; console.log(`✖ ${n}\n  ${String(e.message ?? e).split('\n').slice(0, 14).join('\n  ')}`); } };
try {
  const page = await app.firstWindow(); await page.waitForFunction(() => window.mallo?.platform?.web);
  /** 앱 안의 인터넷 창을 부른다. 답은 화면 글 한 줄씩과 사이트가 띄운 창 */
  const web = (name, ...a) => page.evaluate(async ([name, a]) => { const s = await window.mallo.platform.web[name](...a).catch((e) => ({ err: e.message, items: [] })); return { err: s.err, title: s.title, url: s.url, said: s.said, same: s.same, kid: s.kid, items: s.items.map((e) => ({ id: e.id, role: e.role, label: e.label })), text: s.items.map((e) => `${e.role} ${e.label}${e.value ? `=${e.value}` : ''}`).join('\n') }; }, [name, a]);
  const tap = async (s, l) => { const e = s.items.find((x) => x.label === l); assert.ok(e, `${l} 없음\n${s.text}`); return web('tap', e.id); }, went = () => srv.hits.filter((h) => h.url.startsWith('/book')).length;
  await step('확인창은 먼저 취소로 답하고, 네라고 하신 그 글에만 한 번 확인으로 답한다', async () => {
    let s = await web('open', srv.url('alert.html')); s = await tap(s, '예약하기'); assert.deepEqual(s.said, [{ type: 'confirm', text: '12월 26일 오전 10시로 예약하시겠습니까?', ok: false, now: true }]); assert.match(s.text, /^확인창 12월 26일 오전 10시로 예약하시겠습니까\?/); assert.equal(went(), 0);
    let r = await web('again', ['다른 글']); assert.equal(r.said[0].ok, false); assert.equal(went(), 0); r = await web('again', ['12월 26일 오전 10시로 예약하시겠습니까?']); assert.equal(r.said[0].ok, true); assert.match(r.text, /예약번호 A1024/); assert.equal(went(), 1);
    s = await tap(r, '예약하기'); assert.equal(s.said[0].ok, false); assert.equal(went(), 1); s = await tap(s, '오전 11시 선택'); assert.match(s.text, /^알림창 선택하신 시간은 방금 마감되었습니다/);
    s = await web('open', srv.url('confirm.html?hi')); assert.match(s.text, /^알림창 밤 11시부터/); s = await tap(s, '배송 메모'); assert.match(s.text, /^입력창 배송 메모를 적어 주세요/); assert.match(s.text, /글 메모 없음/);
  });
  await step('새 창에서 고른 주소와 인증 결과가 보던 쪽으로 돌아온다. 적던 것도 그대로다', async () => {
    const count = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), back = (s) => { assert.equal(s.title, '배송지 적기', s.text); assert.equal(s.kid, undefined); assert.match(s.text, /입력칸 받는 분=김보람/); };
    let s = await web('open', srv.url('popback.html')); s = await web('type', s.items.find((x) => x.label === '받는 분').id, '김보람'); s = await tap(s, '우편번호 찾기'); assert.equal(s.title, '주소 고르기'); assert.equal(s.kid, true); assert.equal(s.said, undefined); // 막혔다는 알림창이 없다
    s = await tap(s, '서울 중구 세종대로 110'); back(s); assert.equal(s.same, undefined); assert.match(s.text, /우편번호=04524[\s\S]*주소=서울 중구 세종대로 110/);
    s = await tap(s, '우편번호 찾기'); s = await tap(s, '서울 중구 태평로1가 31'); assert.equal(s.kid, true); assert.equal(s.said[0].text, '지번 주소로 넣을까요?'); assert.equal(s.said[0].ok, false); s = await web('again', ['지번 주소로 넣을까요?']); back(s); assert.match(s.text, /우편번호=04519/); // 새 창이 되물어도 똑같이 여쭙는다
    s = await tap(s, '본인 인증 창 열기'); if (!/다 했습니다/.test(s.text)) s = await web('look'); s = await tap(s, '다 했습니다'); back(s); if (!/마쳤습니다/.test(s.text)) s = await web('look'); assert.match(s.text, /본인 인증을 마쳤습니다/); // 빈 창을 먼저 열고 나중에 주소를 넣는 다른 회사의 창
    s = await tap(s, '배송 안내'); assert.match(s.text, /notice=1/); assert.equal(await count(), 3); s = await web('back'); back(s); assert.equal(await count(), 2); s = await tap(s, '배송 안내'); s = await web('open', srv.url('ok.html')); assert.equal(await count(), 2); assert.equal(s.kid, undefined);
    s = await web('open', srv.url('nest.html?n=0')); for (let i = 1; i <= 7; i++) { s = await tap(s, '다음 안내'); assert.match(s.text, new RegExp(`안내 ${i}쪽`)); } assert.equal(await count(), 7); // 새 창이 새 창을 여는 쪽: 다섯 겹이 되면 보던 창에서 이어 연다
    s = await web('back'); assert.match(s.text, /안내 6쪽/); s = await web('back'); assert.match(s.text, /안내 5쪽/); s = await web('back'); assert.match(s.text, /안내 4쪽/); assert.equal(await count(), 6); await web('open', srv.url('ok.html')); assert.equal(await count(), 2);
  });
  await step('새 창으로 여는 안내와 신청서가 이어서 열리고, 보낸 내용도 그대로다', async () => {
    for (const [l, re] of [['발급 안내', /방식 GET[\s\S]*a=1/], ['민원 안내 열기', /방식 GET[\s\S]*b=1/], ['발급 신청서 열기', /방식 POST[\s\S]*kind=등본/], ['본인 인증 창 열기', /방식 POST[\s\S]*enc=TOKEN123/], ['신청 창 열기', /방식 GET[\s\S]*c=1/]]) { let s = await web('open', srv.url('newwin.html')); s = await tap(s, l); assert.match(s.text, re, l); }
  });
  await step('열리자마자 저절로 뜨는 창은 보던 쪽을 덮지 않고, 눌러서 늦게 뜨는 창은 열린다. 떠나지 말라는 쪽에서도 다음 쪽으로 간다', async () => {
    let s = await web('open', srv.url('onload.html')); assert.match(s.text, /예방 접종은 평일 오전 9시부터/); s = await tap(s, '접종 신청서 보기'); if (!/late=1/.test(s.text)) { await new Promise((r) => setTimeout(r, 1500)); s = await web('look'); } assert.match(s.text, /late=1/);
    s = await web('open', srv.url('onload.html')); s = await tap(s, '의견 적기'); assert.match(s.text, /적는 중/); s = await tap(s, '다음 쪽'); assert.match(s.text, /next=1/); s = await web('open', srv.url('onload.html')); s = await tap(s, '의견 적기'); s = await web('open', srv.url('ok.html')); assert.match(s.text, /누르기/);
  });
  await step('직접 하시라고 넘긴 창을 닫으시거나, 주소를 고르셔서 창이 스스로 닫히면, 다 하신 것으로 알고 이어서 한다', async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), got = () => page.evaluate(() => window.got), done = async (want) => { for (let i = 0; i < 20 && (await got()) !== want; i++) await wait(100); assert.equal(await got(), want); };
    const turn = (hint = '다 했어요') => page.evaluate(async (hint) => { window.got = null; await window.mallo.platform.web.show(); window.mallo.ask('', { mute: true, hint }).then((a) => { window.got = a; }, () => {}); }, hint), at = (re, js) => app.evaluate(({ BrowserWindow }, [re, js]) => { const w = BrowserWindow.getAllWindows().find((w) => new RegExp(re).test(w.webContents.getURL())); if (js) w.webContents.executeJavaScript(js, true).catch(() => {}); else w.close(); }, [re, js]);
    let s = await web('open', srv.url('popback.html')); s = await tap(s, '우편번호 찾기'); await turn(); await wait(300); assert.equal(await got(), null); await at('post\\.html', 'document.querySelector("button").click()'); await done('다 했어요'); s = await web('look'); assert.match(s.text, /우편번호=04524/);
    await turn(); await at('popback\\.html'); await done('다 했어요'); s = await web('look'); assert.match(s.text, /우편번호=04524/); // 닫으셔도 보던 쪽은 그대로다
    await turn('네, 아니요'); await at('popback\\.html'); await wait(500); assert.equal(await got(), null); await page.evaluate(() => window.mallo.stop()); // 다른 것을 여쭙는 중이면 대답으로 듣지 않는다
    await page.evaluate(async () => { window.got = null; await window.mallo.platform.web.hide(); window.mallo.ask('', { mute: true, hint: '다 했어요' }).then((a) => { window.got = a; }, () => {}); }); await at('popback\\.html'); await wait(500); assert.equal(await got(), null); await page.evaluate(() => window.mallo.stop()); // 넘기지 않은 창이 닫힌 것은 아무 뜻이 없다
  });
  await step('직접 하시는 중에는 진짜 창으로 여쭙고, 고르신 답이 그대로 전해진다. 저절로 뜨는 창은 그때도 막는다', async () => {
    let s = await web('open', srv.url('alert.html')); const n = went(), main = (f, a) => app.evaluate(f, a), press = (i) => main(({ BrowserWindow }, i) => BrowserWindow.getAllWindows().find((w) => /localhost/.test(w.webContents.getURL())).webContents.executeJavaScript(`document.querySelectorAll('button')[${i}].click()`, true), i);
    await main(({ BrowserWindow, dialog }) => { global.boxes = []; global.pick = 1; dialog.showMessageBox = async (_, o) => { global.boxes.push([o.message, ...o.buttons]); return { response: global.pick }; }; BrowserWindow.getAllWindows().find((w) => /localhost/.test(w.webContents.getURL())).isVisible = () => true; });
    await press(0); assert.equal(went(), n); await main(() => { global.pick = 0; }); await press(0); s = await web('look'); assert.equal(went(), n + 1); assert.match(s.text, /예약번호 A1024/); await press(1);
    assert.deepEqual(await main(() => global.boxes), [['12월 26일 오전 10시로 예약하시겠습니까?', '확인', '취소'], ['12월 26일 오전 10시로 예약하시겠습니까?', '확인', '취소'], ['선택하신 시간은 방금 마감되었습니다. 다른 시간을 골라 주세요.', '확인']]);
    // 우편번호처럼 새 창에서 직접 고르시면, 그 창이 닫히고 보던 창이 다시 앞에 온다
    s = await web('open', srv.url('popback.html')); await new Promise((r) => setTimeout(r, 2600)); await press(0); await new Promise((r) => setTimeout(r, 900)); await main(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /post\.html/.test(w.webContents.getURL())).webContents.executeJavaScript('document.querySelector("button").click()', true)); await new Promise((r) => setTimeout(r, 900));
    assert.deepEqual((await main(() => global.trace.filter((t) => t[0] === 'web').map((t) => t[1]))).map((u) => u.replace(/^.*\//, '')).slice(-2), ['', 'popback.html']); s = await web('look'); assert.match(s.text, /우편번호=04524/);
    s = await web('open', srv.url('onload.html')); assert.match(s.text, /예방 접종은 평일 오전 9시부터/); await new Promise((r) => setTimeout(r, 2600)); await press(0); await new Promise((r) => setTimeout(r, 1800)); s = await web('look'); assert.match(s.text, /late=1/);
  });
} catch (e) { bad++; console.error('✖', e.message); } finally { await app.close().catch(() => {}); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
console.log(bad ? `${bad}개 실패` : '전부 통과'); process.exitCode = bad ? 1 : 0;
