// 접근성 권한이 없는 기본판에서: 측면 버튼(디지털 어시스턴트)으로 불러, 쓰시던 앱의 화면을 읽고 누를 곳을 알려 드린다.
//   ANDROID_SERIAL=emulator-5580 node tests/assist.e2e.mjs        톡백까지 보려면 TALKBACK=1, 한 단계만 보려면 ONLY=이름, 그림을 남기려면 SHOTS=폴더
// 안드로이드 12 이상의 가상 폰과 시험용 앱(:app:assembleBasicDebug, :app:assembleFullDebug, :fakechat:assembleDebug)이 있어야 한다. 끝나면 어시스턴트와 톡백을 원래대로 돌려놓는다.
// 가상 폰의 톡백은 이름표 없는 그림을 스스로 알아보려다 멈추는 일이 있다(말로와 상관없다). 톡백 단계 전에 톡백 설정의 자동 설명에서 이미지에 포함된 텍스트 설명을 꺼 둔다.
import { execFileSync } from 'node:child_process'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const ADB = path.join(process.env.ANDROID_HOME ?? path.join(os.homedir(), 'Library/Android/sdk'), 'platform-tools/adb'), S = process.env.ANDROID_SERIAL ?? 'emulator-5580';
const adb = (...a) => execFileSync(ADB, ['-s', S, ...a], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] }), sh = (c) => adb('shell', c).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const file = (p) => new URL(`../android/${p}`, import.meta.url).pathname, ROLE = 'android.app.role.ASSISTANT', TB = 'com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService';
const shots = process.env.SHOTS, shot = (n) => { if (shots) fs.writeFileSync(`${shots}/${n}.png`, execFileSync(ADB, ['-s', S, 'exec-out', 'screencap', '-p'], { maxBuffer: 1e8 })); };
let page, ws; const errors = [];
const until = async (f, m, ms = 15000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}\n${(await spoken().catch(() => [])).slice(-6).join('\n')}`); await wait(120); } };
/** 두뇌에 붙는다. 소리와 마이크는 시험 것으로 바꿔 끼운다: 말한 글은 said 에 적고, 듣기는 heard() 로 답한다 */
async function attach() {
  ws?.close(); const sock = await until(() => { const p = sh('pidof app.mallo || true'); return p && sh('cat /proc/net/unix').match(new RegExp(`webview_devtools_remote_${p}\\b`))?.[0]; }, '시험용 통로'); adb('forward', 'tcp:9345', `localabstract:${sock}`);
  const t = await until(async () => (await (await fetch('http://localhost:9345/json')).json()).find((x) => x.url.includes('/app/index.html')), '앱 화면'); ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let n = 0; const w = new Map(), send = (method, params = {}) => new Promise((r) => { const id = ++n; w.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { w.get(d.id)?.(d); w.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); }; await send('Runtime.enable');
  page = async (f, ...a) => { const r = (await send('Runtime.evaluate', { expression: typeof f === 'string' ? f : `(${f})(${a.map((x) => JSON.stringify(x)).join(',')})`, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  await until(() => page('!!window.mallo'), '두뇌');
  await page(() => { if (window.said) return; window.said = []; window.shown = []; const p = window.mallo.platform; p.tts.speak = async (x) => { window.said.push(x); }; let r = null; window.ears = 0; p.stt.listen = () => new Promise((f) => { window.ears++; r?.({ error: 'cancelled' }); r = f; }); p.stt.stop = async () => { r?.({ error: 'cancelled' }); r = null; }; window.heard = (text) => { const f = r; r = null; f?.({ text }); return !!f; }; window.mallo.follow = false;
    window.mallo.on((e) => { if (e.type === 'answer') window.shown.push(...e.items.map((x) => x.full ?? x.text)); if (e.type === 'say') window.shown.push(e.text); }); });
}
const spoken = async () => page('[...(window.shown ?? []), ...(window.said ?? [])]'), mark = () => page('window.shown.length=0,window.said.length=0,1');
const said = (re, ms) => until(async () => (await spoken()).join('\n').match(re)?.[0], re, ms), up = () => page('window.mallo.platform.peek.up()');
const idle = () => until(() => page('!window.mallo.busy&&!window.mallo.agent&&!window.mallo.pending'), '일이 끝남');
/** 부탁 하나를 하고 답을 다 받는다. on 이면 하던 일이 이어지고 있다 */
const ask = async (t, re, on) => { await mark(); await page((t) => { window.mallo.speaker.length = 'long'; /* 자세한 것까지 이어서 읽게 한다 */ window.mallo.hear(t); }, t); const m = await said(re); if (!on && !(await page('!!window.mallo.pending'))) await idle(); return m; };
const front = () => sh('dumpsys activity activities').match(/topResumedActivity=.*? ([\w.]+)\//)?.[1], tasks = () => (sh('dumpsys activity activities').match(/\* Hist +#\d+: ActivityRecord\{[^}]*app\.mallo\/\.MainActivity/g) ?? []).length;
const fake = async (k, extra = '') => { sh(`am start -W -n com.kakao.talk/app.mallo.fakechat.Main --es show ${k} ${extra} -f 0x10008000`); await wait(extra ? 2600 : k === 'web' ? 1800 : 1000); }; // extra: 연습 앱이 톡백 초점을 버튼에 옮길 때까지
/** 디지털 어시스턴트를 부른다. 측면 버튼 길게 누르기와 같은 길이다 */
const call = async () => { sh('input keyevent 219'); if (!page) await attach(); await until(up, '말로가 뜬다'); await until(() => page('window.mallo.hearing'), '듣기 시작'); await wait(300); };
const close = async () => { await page('window.mallo.stop().then(()=>window.mallo.platform.peek.hide()).then(()=>1)'); await until(async () => !(await up()), '닫힘'); await wait(400); };
const over = async (k, extra) => { if (page && await up()) await close(); await fake(k, extra); await call(); }, log = () => adb('logcat', '-d', '-v', 'raw', '-s', 'mallo:D', 'fakechat:I').split('\n');
const only = process.env.ONLY && new RegExp(process.env.ONLY); let done = 0;
const step = async (n, f) => { if (only && !only.test(n)) return; if (only && !page) { sh('am start -W -n app.mallo/.MainActivity'); await attach(); await close().catch(() => {}); } const t = Date.now(); await f(); done++; console.log(`✔ ${n} (${Date.now() - t}ms)`); };
const lock = async () => { sh('input keyevent 26'); await wait(1200); sh('input keyevent 224'); await wait(1000); }, unlock = async () => { sh('wm dismiss-keyguard'); await wait(900); sh('input text 1234; input keyevent 66'); }; // 시험용 숫자 잠금. 가상 폰에서만 건다
const talkback = (y) => sh(`settings put secure enabled_accessibility_services "${y ? TB : ''}"; settings put secure accessibility_enabled ${y ? 1 : 0}; settings put secure touch_exploration_enabled ${y ? 1 : 0}`);
const was = { role: sh(`cmd role get-role-holders ${ROLE}`), ears: sh('settings get secure voice_recognition_service'), turn: sh('settings get system accelerometer_rotation') };

try {
  await step('깔아도 고르기 전에는 아무것도 바뀌지 않고, 막히는 권한이 없다', async () => {
    adb('install', '-r', file('app/build/outputs/apk/basic/debug/app-basic-debug.apk')); adb('install', '-r', file('fakechat/build/outputs/apk/debug/fakechat-debug.apk')); talkback(false); if (was.role === 'app.mallo') sh(`cmd role remove-role-holder --user 0 ${ROLE} app.mallo`);
    sh('pm clear app.mallo'); for (const p of ['RECORD_AUDIO', 'POST_NOTIFICATIONS']) sh(`pm grant app.mallo android.permission.${p}`);
    assert.doesNotMatch(sh('dumpsys package app.mallo'), /BIND_ACCESSIBILITY|BIND_NOTIFICATION_LISTENER|(READ|SEND|RECEIVE)_SMS|SYSTEM_ALERT_WINDOW|PACKAGE_USAGE_STATS/, '기본판에 있으면 안 되는 권한');
    sh('am start -W -n app.mallo/.MainActivity'); await attach(); await page("window.mallo.platform.store.set('welcomed',true).then(()=>1)"); await page('window.mallo.stop().then(()=>1)'); await idle();
    assert.deepEqual(await page('window.mallo.platform.peek.ready().then(({can,on,role})=>({can,on,role}))'), { can: true, on: false, role: false }); assert.equal(await page('!!window.mallo.platform.phone||!!window.mallo.platform.messages'), false);
  });
  await step('켜 달라고 하시면 구글이 안 될 수 있다고 먼저 말하고, 고르는 화면을 연다', async () => {
    await ask('확인 버튼 어디 있어', /말로를 디지털 어시스턴트로 골라야 해요/); await ask('아니요', /그대로 둘게요/); assert.equal(front(), 'app.mallo');
    await ask('어디서든 부르기 켜 줘', /헤이 구글과 제미나이가 안 될 수 있어요\. 되돌리시려면 같은 화면에서 구글을/); await ask('네', /목록에서 말로를 고르세요/, true); await until(() => front() !== 'app.mallo', '설정 화면'); await wait(900); shot('a1-pick');
    sh(`cmd role add-role-holder --user 0 ${ROLE} app.mallo`); await said(/잘 켜졌어요\. 이제 다른 앱을 쓰시다가 .*제가 들어요/, 20000); await until(() => front() === 'app.mallo', '다 고르면 말로로 돌아온다'); await idle();
    assert.equal(sh('settings get secure voice_interaction_service'), 'app.mallo/.Asst'); assert.equal(sh('settings get secure voice_recognition_service'), was.ears, '휴대폰의 받아쓰기가 바뀌었다');
    await ask('지금 켜진 것 알려 줘', /켜진 것은 .*어디서든 부르기/);
  });
  await step('말로 화면에서 부르면 판을 띄우지 않고 그 자리에서 듣는다', async () => { const n = await page('window.ears'); sh('input keyevent 219'); await until(() => page((n) => window.ears > n, n), '듣기'); await wait(1200); assert.equal(await up(), false); await page('window.mallo.stop().then(()=>1)'); });
  await step('다른 앱 위에서 부르면 그 앱 위에 뜨고, 말로 화면은 나오지 않는다', async () => {
    await over('mart'); assert.equal(front(), 'com.kakao.talk'); shot('b1-listen'); await mark(); assert.equal(await page("window.heard('장바구니 버튼 어디 있어')"), true); await said(/이름표가 없는 버튼인데, 아마 장바구니예요\. 화면 맨 위 왼쪽에 있어요/); await idle(); shot('b2-find'); assert.equal(front(), 'com.kakao.talk');
  });
  await step('버튼이 어디 있는지: 그림에 적힌 글, 같은 이름, 금액, 없는 버튼', async () => {
    await ask('쿠폰 받기 버튼 어디 있어', /이름표가 없는 버튼인데, 그림에 쿠폰 받기라고 적혀 있어요\. 화면 맨 위/); await ask('담기 버튼 어디 있어', /담기 버튼이 2개예요/); await ask('결제 버튼 어디 있어', /화면 가운데에 있어요\. 총 결제 금액 13,900원이라고 적혀 있어요/); await ask('환불 버튼 어디 있어', /환불 버튼을 찾지 못했어요/);
    await ask('이름 없는 버튼 뭐 있어', /이름표 없는 버튼이 2개 있어요.*아마 장바구니.*쿠폰 받기/);
  });
  await step('화면의 한쪽만 읽고, 이름표도 단서도 없는 구석의 닫기는 자리로 짐작했다고 말한다', async () => {
    const alone = async (t, re) => { await ask(t, /개인적인|화면 .*에/); if (await page('!!window.mallo.pending')) await ask('혼자 있어', re); }; await alone('화면 가운데 읽어 줘', /화면 가운데에 있는 글이에요/); await ask('화면 가운데 읽어 줘', /화면 가운데에 있는 글이에요\.[\s\S]*결제하기 버튼/); assert.doesNotMatch((await spoken()).join('\n'), /두부 한 모/);
    await over('ad'); await ask('광고 닫는 버튼 어디 있어', /이름표가 없는 작은 버튼이 화면 .*왼쪽에 있어요\. 자리로 보아 닫기일 수 있어요/); await ask('맨 아래 버튼 눌러 줘', /대신 누르지는 못해요\. 지금 화면 맨 아래에는 자세히 보기 버튼이 있어요/);
  });
  await step('홈으로 가시면 말로도 함께 닫힌다', async () => { await over('mart'); await ask('홈으로 가 줘', /홈으로 가시면 말로도 함께 닫혀요/); sh('input keyevent KEYCODE_HOME'); await until(async () => !(await up()), '홈으로 가면 닫힘', 5000); await over('mart'); });
  await step('눌러 달라고 하시면 누르지 않고 자리를 알려 드린다', async () => { adb('logcat', '-c'); await ask('결제하기 눌러 줘', /대신 누르지는 못해요\. 결제하기 버튼은 화면 가운데에 있어요/); await ask('담기 눌러 줘', /대신 누르지는 못해요\. 담기 버튼이 2개예요/); await wait(500); assert.ok(!log().some((l) => /^(PAY|PUT)/.test(l)), '누르면 안 된다'); });
  await step('판 밖은 아래 앱을 그대로 만질 수 있다', async () => {
    adb('logcat', '-c'); const b = sh('uiautomator dump /sdcard/m.xml >/dev/null; cat /sdcard/m.xml; rm -f /sdcard/m.xml').match(/text="닫기"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/), h = +sh('wm size').match(/x(\d+)/)[1]; assert.ok(+b[4] < h * 0.4, '판은 위쪽에만'); sh(`input tap ${sh('wm size').match(/(\d+)x/)[1] / 2} ${Math.round(h * 0.398)}`);
    await until(() => log().includes('PAY'), '아래 앱이 눌린다', 4000); assert.equal(await up(), true); sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); await until(async () => !(await up()), '닫기 버튼으로 닫힌다', 5000);
  });
  await step('떠 있을 때 또 부르시면 다시 듣고, 화면은 새로 받는다', async () => {
    await over('mart'); await ask('화면 읽어 줘', /개인적인|두부 한 모/); if (await page('!!window.mallo.pending')) await ask('혼자 있어', /두부 한 모/); await fake('ask'); const n = await page('window.ears'); sh('input keyevent 219'); await until(() => page((n) => window.ears > n, n), '다시 듣기'); await wait(900);
    await ask('화면 읽어 줘', /사진 권한/); const t = (await spoken()).join('\n'); assert.match(t, /허용 버튼/); assert.doesNotMatch(t, /뒤에 있는|두부|말하기|글로 입력/, '뒤의 글이나 말로의 판을 읽었다');
  });
  await step('웹: 종류로 버튼을 알고, 숨은 글과 비밀번호는 읽지 않는다', async () => {
    await over('web'); await ask('화면 읽어 줘', /오늘만 두부 한 모가 천이백 원이에요/); const t = (await spoken()).join('\n'); assert.match(t, /장바구니 링크/); assert.match(t, /바로 구매 버튼/); assert.match(t, /이름.*입력칸/); assert.doesNotMatch(t, /숨은 글|화면 밖 글|secret12|아주 아래/); shot('c1-web');
    await ask('쿠폰 받기 버튼 어디 있어', /쿠폰 받기 버튼은 화면 .*에 있어요/); await ask('바로 구매 버튼 어디 있어', /바로 구매 버튼은 화면 맨 아래/); await ask('품절 버튼 어디 있어', /지금은 누를 수 없게 되어 있어요/); await ask('누를 수 있는 것 알려 줘', /누를 수 있는 것은 \d+개예요/);
  });
  await step('이름표가 전혀 없는 앱은 그림에서 글자를 읽는다', async () => { await over('home'); await ask('화면 읽어 줘', /거실 에어컨/); assert.match((await spoken()).join('\n'), /휴대폰 안에서 화면을 찍어 글자를 읽었어요/); shot('c2-drawn'); });
  await step('막아 둔 화면은 막았다고 말한다', async () => { await over('safe'); await ask('화면 읽어 줘', /화면 읽기를 막아 두었어요/); await ask('확인 버튼 어디 있어', /화면 읽기를 막아 두었어요/); });
  await step('비밀번호가 있는 화면의 사진은 넘기지 않는다', async () => { await over('secret'); assert.equal(await page('window.mallo.platform.peek.picture().then((x)=>!!x.password&&!x.image)'), true); assert.equal(await page('window.mallo.platform.peek.photo(false).then((x)=>!!x.password&&!x.image)'), true); });
  await step('진짜 앱: 휴대폰 설정', async () => {
    await close(); sh('am start -W -a android.settings.SETTINGS -f 0x10008000'); await wait(1500); await call(); await ask('화면 읽어 줘', /설정이에요/); const l = await page('window.mallo.platform.peek.look().then((s)=>s.items.filter((e)=>e.tap&&e.label).length)'); assert.ok(l > 4, `누를 수 있는 것 ${l}개`); shot('c3-settings'); await ask('배터리 어디 있어', /배터리.* 화면 .*에 있어요/);
  });
  await step('이 문자 사기야: 보고 계신 글에서 의심되는 점만 말하고, 내용은 소리 내지 않는다', async () => {
    const at = (t) => over('talk', `--es android.intent.extra.TEXT '${t}'`); await at('고객님 택배 주소 불일치로 배송이 멈췄습니다. 확인 http://han.jin-kr.xyz/a'); await ask('이 문자 사기야?', /카카오톡 화면의 글을 봤어요\. 의심되는 점이 있어요\. 택배나 벌금, 부고 같은 일로 인터넷 주소를 누르라고 해요/); assert.doesNotMatch((await spoken()).join('\n'), /불일치|han\.jin/);
    await at('저녁 먹고 오니'); await ask('이거 사기야?', /의심되는 점은 찾지 못했어요\. 그래도 안전하다는 뜻은 아니에요/); await over('safe'); await ask('이 문자 사기야?', /화면 읽기를 막아 두었어요[\s\S]*1 3 9 4번/);
  });
  await step('홈 화면은 홈 화면이라고 하고, 손전등은 알림창에 있다고 하고, 말로 꺼 달라고 하시면 닫힌다', async () => {
    await close(); sh('input keyevent KEYCODE_HOME'); await wait(1500); await call(); await ask('지금 무슨 앱이야', /홈 화면이에요/); await ask('이 문자 사기야?', /지금은 홈 화면이에요\. 그 문자를 여신 뒤/); await ask('손전등 켜 줘', /알림창을 여시면 맨 위쪽 버튼 가운데 손전등이 있어요/);
    await page('window.mallo.hear("말로 꺼 줘"),1'); await until(async () => !(await up()), '닫힘'); await call(); await page('window.mallo.hear("이제 됐어"),1'); await until(async () => !(await up()), '닫힘');
    sh('cmd statusbar expand-notifications'); await wait(1500); const x = sh('uiautomator dump /sdcard/m.xml >/dev/null; cat /sdcard/m.xml; rm -f /sdcard/m.xml; cmd statusbar collapse'); assert.match(x, /(?:text|content-desc)="손전등/, '알림창에 정말 손전등이 있다'); await wait(800);
  });
  await step('화면을 돌려도 판이 화면 안에 있다', async () => {
    await over('mart'); await ask('담기 버튼 어디 있어', /담기 버튼이 2개예요/); sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1'); await wait(2200); shot('d1-land');
    const x = sh('uiautomator dump /sdcard/m.xml >/dev/null; cat /sdcard/m.xml; rm -f /sdcard/m.xml'), b = x.match(/text="닫기"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); assert.ok(b && +b[4] <= 1080 && +b[3] <= 2400, `돌린 뒤 닫기 버튼: ${b?.[0].slice(-40)}`); assert.match(x, /담기 버튼이 2개예요/); await ask('결제 버튼 어디 있어', /화면 .*에 있어요/); sh('settings put system user_rotation 0'); await wait(1800); assert.equal(await up(), true); await close();
  });
  await step('글로 입력을 누르시면 말로 화면이 하나만 열린다', async () => { await over('mart'); const b = sh('uiautomator dump /sdcard/m.xml >/dev/null; cat /sdcard/m.xml; rm -f /sdcard/m.xml').match(/text="글로 입력"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); await until(() => front() === 'app.mallo', '말로 화면'); await until(async () => !(await up()), '판은 닫힌다'); assert.equal(tasks(), 1); assert.equal(sh('pidof app.mallo').split(' ').length, 1); });
  await step('가전 버튼판과 전화 화면: 다른 앱 위에서 부탁하셔도 그 화면이 앞에 나온다', async () => { // 말로가 뒤에 있는 채로 버튼판을 짚으라고 하면, 쓰시던 앱의 버튼을 누르시게 된다
    await page("window.mallo.platform.store.set('boards',[{name:'세탁기',at:1,rows:[[{t:'표준',x:.2},{t:'탈수',x:.8}],[{t:'전원',x:.2},{t:'동작',x:.8}]]}]).then(()=>1)"); await over('mart'); await ask('세탁기 버튼판 열어 줘', /세탁기 버튼판을 열게요/, true); await until(() => page("!document.getElementById('pad').hidden"), '버튼판'); assert.equal(front(), 'app.mallo'); await until(async () => !(await up()), '판은 닫힌다', 4000); await wait(500); shot('d3-pad');
    await over('mart'); await ask('탈수 버튼 어디 있어', /탈수는 표준 바로 오른쪽/, true); await until(() => front() === 'app.mallo', '말로 화면'); await over('mart'); await ask('010-0000-0000에 전화해 줘', /전화 화면을 열게요/); await until(() => /dialer|contacts|phone/.test(front()), '전화 화면'); await until(async () => !(await up()), '판은 닫힌다'); await page("window.mallo.platform.store.set('boards',null).then(()=>{window.mallo.pad=null;return 1})");
  });
  await step('최근 앱에서 지우셔도 부르면 뜬다', async () => {
    const id = sh('dumpsys activity activities').match(/Task\{[0-9a-f]+ #(\d+) [^}]*app\.mallo/)?.[1]; assert.ok(id, '말로의 자리'); sh('input keyevent KEYCODE_HOME'); await wait(600); sh(`am stack remove ${id}`); await wait(1500); page = null; await fake('mart'); await call(); await ask('담기 버튼 어디 있어', /담기 버튼이 2개예요/); assert.equal(front(), 'com.kakao.talk'); await close();
  });
  await step('강제로 멈춘 뒤에도 부르면 뜬다', async () => { sh('am force-stop app.mallo'); await wait(1500); page = null; assert.equal(sh('settings get secure voice_recognition_service'), was.ears); await fake('mart'); await call(); await ask('담기 버튼 어디 있어', /담기 버튼이 2개예요/); assert.equal(front(), 'com.kakao.talk'); shot('d2-forced'); await close(); });
  await step('다른 앱으로 바꾸셨으면, 말로를 열 때 꺼졌다고 알려 드린다', async () => {
    sh('am start -W -n app.mallo/.MainActivity'); await wait(1500); sh(`cmd role remove-role-holder --user 0 ${ROLE} app.mallo`); await wait(500); sh('am force-stop app.mallo'); await wait(800); page = null; sh('am start -W -n app.mallo/.MainActivity'); await attach();
    await until(() => page("/켜 두셨던 어디서든 부르기 권한이 꺼져 있어요/.test(document.body.innerText)"), '꺼졌다고 알림', 12000); await ask('화면 읽어 줘', /말로를 디지털 어시스턴트로 골라야 해요/); await ask('아니요', /그대로 둘게요/);
  });
  await step('휴대폰이 정해 둔 받아쓰기가 말로 것으로 바뀌어 있어도, 다른 앱의 받아쓰기는 진짜 받아쓰기로 이어진다', async () => { // 가상 폰에는 마이크가 없어 듣기가 시작되는 것까지만 본다
    if (page && await up()) await close(); sh('am force-stop com.kakao.talk; pm grant com.kakao.talk android.permission.RECORD_AUDIO; settings put secure voice_recognition_service app.mallo/app.mallo.Relay'); adb('logcat', '-c'); await fake('dictate'); await until(() => log().includes('HEAR READY'), '받아쓰기 시작', 12000);
    assert.match(sh('dumpsys activity services app.mallo'), /app\.mallo\/\.Relay/); assert.ok(!log().some((l) => l.startsWith('HEAR ERROR 5')), '받아쓰기가 되돌아왔다'); sh(`am force-stop com.kakao.talk; settings put secure voice_recognition_service ${was.ears}`);
  });
  if (S.startsWith('emulator-')) await step('비밀번호로 잠긴 휴대폰에서는 듣지도 읽지도 않고, 잠금을 푸시면 이어서 듣는다', async () => { // 시험용 숫자 잠금을 잠깐 건다
    if (!page) await attach(); if (await up()) await close(); sh(`cmd role add-role-holder --user 0 ${ROLE} app.mallo`); sh('locksettings set-pin 1234');
    try {
      await fake('mart'); await mark(); const n = await page('window.ears'); await lock(); sh('input keyevent 219'); await until(up, '말로가 뜬다'); await said(/휴대폰이 잠겨 있어요\. 잠금을 푸시면 바로 들을게요/); await wait(700); shot('g1-locked');
      assert.equal(await page('window.ears'), n, '잠긴 채로 들었다'); assert.equal(await page("window.mallo.platform.peek.look().then(()=>'읽음',(e)=>e.message)"), '휴대폰이 잠겨 있습니다.'); const x = sh('uiautomator dump --windows /sdcard/m.xml >/dev/null; cat /sdcard/m.xml; rm -f /sdcard/m.xml'); assert.match(x, /text="닫기"/); assert.doesNotMatch(x, /text="(말하기|화면 읽기|글로 입력)"/);
      await unlock(); await until(() => page((n) => window.ears > n, n), '풀면 이어서 듣는다'); assert.equal(await up(), true); await wait(600); await ask('담기 버튼 어디 있어', /담기 버튼이 2개예요/); await close();
    } finally { sh('locksettings clear --old 1234; input keyevent 224; wm dismiss-keyguard'); }
  });
  if (S.startsWith('emulator-')) await step('쓸어서 푸는 잠금 화면은 뒤에 있던 앱이라고 하지 않고, 그 위에 뜬 앱은 그 앱으로 읽는다', async () => { sh('locksettings set-disabled false'); await fake('mart'); await lock(); await call(); await ask('화면 읽어 줘', /개인적인|잠금 화면이에요/); if (await page('!!window.mallo.pending')) await ask('혼자 있어', /잠금 화면이에요/); /* 잠금을 푼 뒤 휴대폰이 띄우는 알림에 비밀번호라는 말이 있으면 먼저 여쭌다 */ assert.doesNotMatch((await spoken()).join('\n'), /카카오톡|담기|결제/); await close();
    await fake('ask', '--ez over true'); await call(); await ask('화면 읽어 줘', /개인적인|카카오톡이에요/); if (await page('!!window.mallo.pending')) await ask('혼자 있어', /카카오톡이에요/); assert.match((await spoken()).join('\n'), /허용 버튼/); await close(); sh('wm dismiss-keyguard'); await wait(500); }); // 걸려 온 전화나 알람처럼 잠금 화면 위에 뜬 앱은 그 앱으로 읽는다
  if (process.env.TALKBACK) await step('톡백: 답이 오면 그 글로 초점이 가고, 톡백이 있던 버튼이 무엇인지 안다', async () => {
    sh(`cmd role add-role-holder --user 0 ${ROLE} app.mallo`); talkback(true); await wait(2500); sh('am start -W -n app.mallo/.MainActivity'); await until(() => page('window.mallo.speaker.reader'), '톡백을 알아본다'); await page('window.mallo.stop().then(()=>1)');
    const land = async (re) => until(() => log().some((l) => /^focus peek \| /.test(l) && re.test(l)), `톡백 초점 ${re}`, 8000);
    for (const [at, re] of [[1, /그림에 쿠폰 받기라고 적혀 있어요/], [0, /아마 장바구니예요/], [2, /담기 버튼이에요/]]) { await over('mart', `--ei at ${at}`); adb('logcat', '-c'); await ask('이 버튼 뭐야', re); await land(re); }
    await mark(); await ask('결제 버튼 어디 있어', /닫기를 누르신 뒤 그 자리를 손가락으로 짚으면 톡백이 읽고, 두 번 탭하면 눌러져요/); await land(/화면 가운데에 있어요/); shot('e1-talkback'); assert.deepEqual(await page('window.said'), [], '톡백이 켜져 있는데 말로가 소리를 냈다'); await close();
    if (!S.startsWith('emulator-')) return; sh('locksettings set-pin 1234'); try { await lock(); adb('logcat', '-c'); await mark(); const n = await page('window.ears'); sh('input keyevent 219'); await land(/휴대폰이 잠겨 있어요/); assert.deepEqual(await page('window.said'), []); await unlock(); await until(() => page((n) => window.ears > n, n), '풀면 이어서 듣는다'); await close(); } finally { sh('locksettings clear --old 1234; input keyevent 224; wm dismiss-keyguard'); }
  });
  await step('전체판: 접근성이 꺼져 있으면 같은 창이 뜨고, 켜져 있으면 접근성 판으로 듣고 답한다', async () => {
    if (page && await up()) await close(); talkback(false); adb('install', '-r', file('app/build/outputs/apk/full/debug/app-full-debug.apk')); sh(`cmd role add-role-holder --user 0 ${ROLE} app.mallo`); page = null; await fake('mart'); await call(); assert.equal(await page('window.mallo.platform.full'), true); await ask('담기 버튼 어디 있어', /담기 버튼이 2개예요/); await close();
    sh('settings put secure enabled_accessibility_services app.mallo/app.mallo.Hands; settings put secure accessibility_enabled 1'); await until(() => page('window.mallo.platform.phone.ready()'), '접근성이 켜짐'); await fake('mart'); const n = await page('window.ears'); sh('input keyevent 219'); await until(() => page((n) => window.ears > n, n), '듣기'); await wait(900); assert.equal(await up(), false, '창이 둘 뜨면 안 된다'); assert.equal(front(), 'com.kakao.talk');
    await mark(); assert.equal(await page("window.heard('결제 버튼 어디 있어')"), true); await said(/결제하기 버튼을 찾았어요\. 총 결제 금액 13,900원이라고 적혀 있어요/); await idle(); shot('f1-full'); assert.equal(front(), 'com.kakao.talk'); assert.equal(sh('settings get secure voice_recognition_service'), was.ears);
  });
  assert.deepEqual(errors, []); console.log(`전부 통과: ${done}단계`);
} catch (e) { console.error('✖', e.message); shot('z-fail'); process.exitCode = 1; } finally {
  ws?.close(); sh(`settings put system user_rotation 0; settings put system accelerometer_rotation ${was.turn}`); if (process.env.TALKBACK) talkback(false); if (sh('settings get secure voice_recognition_service') !== was.ears) sh(`settings put secure voice_recognition_service ${was.ears}`);
  if (!only && was.role && was.role !== 'app.mallo') { sh(`cmd role add-role-holder --user 0 ${ROLE} ${was.role}`); assert.equal(sh('settings get secure voice_recognition_service'), was.ears); }
}
