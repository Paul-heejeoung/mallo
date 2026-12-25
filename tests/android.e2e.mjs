// 진짜(가상) 휴대폰에서 확인한다. 켜진 휴대폰 하나와 시험용 앱(assembleDebug)이 있어야 한다.
//   ANDROID_SERIAL=emulator-5580 node tests/android.e2e.mjs
// 소리는 듣지 못하므로, 두뇌가 말하기에 넘긴 문장을 적어 확인한다.
import { execFileSync } from 'node:child_process'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const ADB = path.join(process.env.ANDROID_HOME ?? path.join(os.homedir(), 'Library/Android/sdk'), 'platform-tools/adb');
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] });
const sh = (c) => adb('shell', c).trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const APK = new URL('../android/app/build/outputs/apk/full/debug/app-full-debug.apk', import.meta.url).pathname;
const FAKE = new URL('../android/fakechat/build/outputs/apk/debug/fakechat-debug.apk', import.meta.url).pathname; const LETTERS = 'app.mallo/app.mallo.Letters';
const SERVICE = 'app.mallo/app.mallo.Hands';
const errors = []; let page, browser;
const shots = process.env.SHOTS; const shot = (n) => { if (shots) fs.writeFileSync(`${shots}/${n}.png`, execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 })); };
const until = async (f, m, ms = 20000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}\n${(await spoken().catch(() => [])).slice(-6).join('\n')}`); await wait(200); } };
async function attach() {
  await browser?.close().catch(() => {});
  const sock = await until(() => { const p = sh('pidof app.mallo || true').trim(); return p && sh('cat /proc/net/unix').match(new RegExp(`webview_devtools_remote_${p}\\b`))?.[0]; }, '시험용 통로');
  adb('forward', 'tcp:9333', `localabstract:${sock}`);
  // 휴대폰 웹뷰는 Playwright 의 브라우저 연결을 다 받아 주지 않아 통로를 직접 쓴다
  const t = await until(async () => (await (await fetch('http://localhost:9333/json')).json()).find((x) => x.url.includes('/app/index.html')), '앱 화면');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let n = 0; const w = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { w.get(d.id)?.(d); w.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; w.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable');
  page = { ev: async (f, ...a) => { const r = (await send('Runtime.evaluate', { expression: typeof f === 'string' ? f : `(${f})(${a.map((x) => JSON.stringify(x)).join(',')})`, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; } };
  browser = { close: async () => ws.close() };
  await until(() => page.ev('!!window.mallo'), '두뇌');
  await page.ev(() => { if (window.said) return; window.said = []; const t = window.mallo.platform.tts, s = t.speak; t.speak = (x, o) => { window.said.push(x); return s(x, { ...o, rate: 3.5 }); }; window.mallo.autoListen = false; });
}
const spoken = () => page.ev('window.said ?? []');
const mark = () => page.ev(() => { window.said.length = 0; });
const said = (re, ms) => until(async () => (await spoken()).find((s) => re.test(s)), re, ms);
const hear = (t) => page.ev((t) => { window.mallo.hear(t); }, t);
const idle = () => until(() => page.ev('!window.mallo.busy && !window.mallo.agent && !window.mallo.pending'), '일이 끝남');
const tree = () => { for (let i = 0; ; i++) try { sh('uiautomator dump /sdcard/mallo.xml'); return sh('cat /sdcard/mallo.xml'); } catch (e) { if (i > 4) throw e; } }; // 화면이 움직이는 동안에는 가끔 읽지 못한다
// 웹뷰는 누가 읽기 시작해야 화면 정보를 만들어서, 첫 번째는 비어 있을 수 있다
const fullTree = () => until(() => { const t = tree(); return /말하기/.test(t) ? t : ''; }, '화면 정보');
const front = () => sh('dumpsys activity activities').match(/topResumedActivity=.*? ([\w.]+)\//)?.[1];
const only = process.env.ONLY && new RegExp(process.env.ONLY); // 앱이 이미 깔려 있을 때 한 단계만 다시 본다
const step = async (n, f) => { if (only && !only.test(n)) return; if (only && !page) { await attach(); await page.ev(() => window.mallo.stop()); await wait(600); } const t = Date.now(); await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); };

sh('cmd statusbar collapse');
try {
  await step('깔고 켜면 말로가 먼저 인사한다', async () => {
    adb('install', '-r', APK); sh('pm clear app.mallo'); sh('settings delete secure enabled_accessibility_services'); sh('pm grant app.mallo android.permission.RECORD_AUDIO'); sh('pm grant app.mallo android.permission.POST_NOTIFICATIONS'); sh('pm grant app.mallo android.permission.READ_CALENDAR'); sh('pm grant app.mallo android.permission.WRITE_CALENDAR');
    sh('am start -W -n app.mallo/.MainActivity'); await attach();
    await until(() => page.ev("[...document.querySelectorAll('#choices button')].some((b)=>b.textContent==='괜찮아요')"), '빠르기 묻기'); shot('1-welcome');
    await hear('괜찮아요'); await said(/오늘 날씨 알려 줘.*해 보세요/); await idle();
  });
  await step('시간, 배터리, 날씨', async () => {
    await mark(); await hear('지금 몇 시야'); await said(/시 .*분|시예요|정각/); await idle();
    await hear('배터리 얼마나 남았어'); await said(/배터리는 \d+퍼센트/); await idle();
    await hear('수원 날씨'); await said(/지금 수원 기온은 .*도/); await idle();
  });
  await step('듣기 멈추기: 열려 있던 듣기는 바로 끝나고, 안 듣고 있을 때는 조용하다', async () => {
    const r = await page.ev(async () => { const t = window.mallo.platform.stt; const a = await t.stop(); const l = t.listen(); await new Promise((r) => setTimeout(r, 700)); const t0 = Date.now(); await t.stop(); const got = await l; return { a, got, ms: Date.now() - t0, b: await t.stop() }; });
    assert.deepEqual(r.got, { error: 'cancelled' }); assert.ok(r.ms < 1000, `${r.ms}ms`); assert.equal(r.a, null); assert.equal(r.b, null);
  });
  await step('보관함: 저장한 열쇠는 잠긴 채로만 남는다', async () => {
    assert.equal(await page.ev(async () => { await window.mallo.platform.secret.set('t', 'open-sesame'); return window.mallo.platform.secret.get('t'); }), 'open-sesame');
    await wait(500); const f = sh('run-as app.mallo cat shared_prefs/secret.xml'); assert.ok(f.includes('name="t"') && !f.includes('open-sesame'));
    assert.equal(await page.ev(async () => { await window.mallo.platform.secret.set('t', null); return window.mallo.platform.secret.get('t'); }), null);
  });
  await step('인터넷: 안전하지 않은 주소는 거절한다', async () => {
    assert.match(await page.ev(() => window.mallo.platform.http({ url: 'http://example.com/' }).catch((e) => e.message)), /안전하지 않은/);
    assert.match(await page.ev(() => window.mallo.platform.http({ url: 'file:///etc/hosts' }).catch((e) => e.message)), /안전하지 않은|ClassCast|주소/);
  });
  await step('달력에 넣고 읽기', async () => {
    const own = 'caller_is_syncadapter=true\\&account_name=mallo-test\\&account_type=LOCAL';
    if (!sh('content query --uri content://com.android.calendar/calendars --projection name').includes('mallo-test')) sh(`content insert --uri content://com.android.calendar/calendars?${own} --bind account_name:s:mallo-test --bind account_type:s:LOCAL --bind name:s:mallo-test --bind calendar_displayName:s:test --bind calendar_access_level:i:700 --bind ownerAccount:s:mallo-test --bind visible:i:1 --bind sync_events:i:1`);
    const r = await page.ev(async () => { const p = window.mallo.platform.calendar; const d = new Date().toLocaleDateString('sv'); const a = await p.add({ title: '시험 약속', start: `${d}T23:10`, end: `${d}T23:40` }).then(() => 'ok', (e) => e.message); return [a, await p.list(d, d)]; });
    if (r[0] === 'ok') assert.ok(r[1].some((e) => e.title === '시험 약속' && e.start.endsWith('T23:10'))); else { assert.match(r[0], /넣을 달력이/); console.log('  (이 휴대폰에는 달력 계정이 없어 넣기는 건너뜀)'); }
  });
  await step('개인정보: 확인 전 화면 읽기 트리에 원문이 없고, 확인 뒤 나온다', async () => {
    await mark(); await page.ev(() => { window.mallo.speaker.present({ summary: '연금 53만 원이 입금됐어요.' }); }); await said(/혼자, 아니면 다른 분/); await wait(600);
    const a = await fullTree(); assert.match(a, /혼자/); assert.ok(!a.includes('53만')); assert.ok(!sh('logcat -d -s mallo').includes('53만')); shot('2-private');
    await hear('혼자예요'); await said(/53만 원/); await wait(600); assert.ok(tree().includes('53만')); await idle();
  });
  await step('화면 요소 이름이 한국어로 나온다', async () => {
    const x = await fullTree(); const names = [...x.matchAll(/<node [^>]*clickable="true"[^>]*>/g)].map((m) => (m[0].match(/ text="([^"]*)"/)?.[1] || m[0].match(/content-desc="([^"]*)"/)?.[1]) ?? '');
    assert.ok(names.filter(Boolean).length >= 5, names.join('|')); assert.ok(names.filter(Boolean).every((n) => /[가-힣]/.test(n)), names.join('|'));
  });
  sh('am force-stop com.android.settings'); // 지난 시험이 내려 둔 자리에서 시작하지 않게
  await step('접근성을 켜면 설정 앱을 열고, 읽고, 눌러 준다', async () => {
    assert.equal(await page.ev('window.mallo.platform.phone.ready()'), false);
    sh('settings delete secure enabled_accessibility_services'); await wait(500); sh(`settings put secure enabled_accessibility_services ${SERVICE}`); sh('settings put secure accessibility_enabled 1');
    await until(() => page.ev('window.mallo.platform.phone.ready()'), '접근성 켜짐');
    await mark(); await hear('휴대폰 설정 열어 줘'); await said(/열었어요/); await until(() => front() === 'com.android.settings', '설정이 앞에'); await idle(); await wait(1500);
    await mark(); await hear('화면 읽어 줘'); const s = await said(/설정|Settings/); console.log('  ', s.slice(0, 120)); shot('3-settings'); await idle();
    const l = await page.ev('window.mallo.platform.phone.look()'); assert.equal(l.self, false); assert.equal(l.title, sh('getprop persist.sys.locale') === 'ko-KR' ? '설정' : l.title);
    const t = l.items.find((e) => e.tap && /^(연결된 기기|알림|Connected devices|Notifications)/.test(e.label)); assert.ok(t, JSON.stringify(l.items.slice(0, 20)));
    await mark(); await hear(`${t.label.split(/[,.]/)[0]} 눌러 줘`); await until(async () => (await spoken()).length, '누른 뒤 말'); await wait(1500); console.log('  ', (await spoken()).join(' / ').slice(0, 160));
    if (await page.ev('!!window.mallo.pending')) await hear('네'); await idle();
    const l2 = await page.ev('window.mallo.platform.phone.look()'); assert.notDeepEqual(l2.items.map((e) => e.label).slice(0, 6), l.items.map((e) => e.label).slice(0, 6)); shot('4-tapped');
    const b = await page.ev('window.mallo.platform.phone.back()'); assert.ok(b.items.length > 3);
    const d = await page.ev("window.mallo.platform.phone.scroll('down', null)"); assert.notDeepEqual(d.items.map((e) => e.label), b.items.map((e) => e.label));
  });
  await step('카메라로 종이 읽기: 약 봉투를 읽고, 거꾸로 놓여도 읽는다', async () => {
    sh('pm grant app.mallo android.permission.CAMERA');
    adb('push', new URL('./paper.png', import.meta.url).pathname, '/data/local/tmp/paper.png'); sh('run-as app.mallo cp /data/local/tmp/paper.png cache/paper.png');
    await page.ev(() => window.mallo.platform.eyes.test('/data/user/0/app.mallo/cache/paper.png')); await page.ev(() => window.mallo.gate.confirm('alone', { headphones: false }));
    await mark(); await hear('약 봉투 읽어 줘'); await said(/식후 30분/, 40000); await said(/약국에 한 번 더/); console.log('  ', (await spoken()).join(' / ')); await idle();
    await mark(); await hear('맞는지 다시 봐 줘'); await said(/모두 같아요|다르게 읽혔어요/, 40000); console.log('  ', (await spoken()).at(-1)); await idle();
    const up = await page.ev(async () => (await window.mallo.platform.eyes.frame(180)).lines.map((l) => Math.round(l.a))); console.log('   거꾸로 볼 때 기울기', JSON.stringify(up));
    await page.ev(() => window.mallo.platform.eyes.test(null));
  });
  await step('카메라: 진짜로 켜고 한 장을 보고 끈다', async () => {
    sh('pm grant app.mallo android.permission.CAMERA'); const r = await page.ev(async () => { const e = window.mallo.platform.eyes; const o = await e.open(); const a = await e.frame(0); const b = await e.frame(90); await e.close(); return { o, light: a.light, n: b.lines.length }; }); console.log('  ', JSON.stringify(r)); assert.ok(r.light >= 0);
  });
  // 진짜 카카오톡은 가상 휴대폰에 깔 수 없어, 같은 알림과 비슷한 화면을 내는 흉내 앱으로 확인한다
  const post = (o) => sh(`am broadcast -n com.kakao.talk/app.mallo.fakechat.Post -a fake.POST ${Object.entries(o).map(([k, v]) => (v === true ? `--ez ${k} true` : `--es ${k} '${v}'`)).join(' ')}`);
  const chat = () => sh('logcat -d -s fakechat:I');
  await step('카카오톡 읽기: 허락을 켜고, 주변을 묻고, 읽는다', async () => {
    adb('install', '-r', FAKE); sh('pm grant com.kakao.talk android.permission.POST_NOTIFICATIONS'); sh('logcat -c'); sh(`cmd notification disallow_listener ${LETTERS}`);
    post({ who: '엄마', text: '저녁 먹었니?' }); await wait(500);
    await page.ev(() => { window.mallo.gate.forgetNow(); }); await mark(); await hear('카톡 읽어 줘'); await said(/알림을 볼 수 있게/); await hear('네'); await said(/알림 접근 화면이 열려요/); await until(() => /알림/.test(tree()) && tree().includes('말로'), '알림 권한 화면에 말로가 있음', 25000); await wait(4500); shot('8-allow');
    sh(`cmd notification allow_listener ${LETTERS}`); await said(/잘 켜졌어요/, 15000); sh('input keyevent KEYCODE_BACK');
    await said(/새 카카오톡이 1개/); await said(/혼자, 아니면 다른 분/); assert.ok(!(await spoken()).some((x) => x.includes('저녁'))); await hear('혼자예요'); await said(/엄마, .*저녁 먹었니/); await idle();
  });
  await step('카카오톡 답장: 확인한 뒤에만 나간다', async () => {
    await mark(); await hear('답장해 줘'); await said(/엄마에게 뭐라고 보낼까요/); await hear('네 먹었어요'); await said(/네 먹었어요, 이렇게 보낼까요/); await wait(500); assert.ok(!chat().includes('REPLY')); await hear('네'); await said(/엄마에게 보냈어요/); await until(() => chat().includes('REPLY 엄마 = 네 먹었어요'), '답장이 도착'); await idle();
  });
  await step('카카오톡 단체방: 방 이름과 보낸 사람을 함께 읽는다 (새 방식, 예전 방식)', async () => {
    post({ who: '형', room: '가족', text: '몇 시에 와' }); await wait(700); await mark(); await hear('새 카톡 왔어?'); await said(/가족 방, 방금\. 형이, 몇 시에 와/); await idle();
    post({ who: '이모', room: '친척', text: '설에 보자', old: true }); await wait(700); await mark(); await hear('새 카톡 왔어?'); await said(/친척 방, 방금\. 이모가, 설에 보자/); await idle();
  });
  await step('휴대폰이 가려서 넘겨준 문자: 없다고 하지 않고, 물어본 뒤 그 대화를 연다 (안드로이드 15부터)', async () => {
    const SMS = +sh('getprop ro.build.version.sdk') < 35 ? '' : sh('cmd role get-role-holders android.app.role.SMS').trim(); if (!/messag/.test(SMS)) return console.log('  (이 휴대폰에서는 볼 수 없어 건너뜀)');
    const send = (n, t) => adb('emu', 'sms', 'send', n, t); sh(`cmd notification allow_listener ${LETTERS}`); sh(`pm grant ${SMS} android.permission.POST_NOTIFICATIONS || true`);
    send('01099990000', '인증번호 482913 입니다'); await until(() => /mSensitiveContent=true/.test(sh(`dumpsys notification --noredact | grep -A90 'pkg=${SMS}' | grep mSensitiveContent || true`)), '휴대폰이 가림', 15000); await wait(800);
    await page.ev(async () => { const m = window.mallo; m.seen ??= new Map(); for (const t of await m.platform.messages.list()) m.seen.set(t.id, t.items.at(-1).time); }); // 전에 와 있던 다른 문자는 들으신 것으로 친다
    await mark(); await hear('방금 온 문자 읽어 줘'); await said(/방금 온 문자( \d+개)?는 휴대폰이 중요한 내용일 수 있다고 보고 가려 두어서, 저는 읽지 못해요/); assert.ok(!(await spoken()).some((x) => /새로 온 문자는 없어요|482913/.test(x))); await until(() => page.ev('!!window.mallo.pending'), '여쭘');
    await hear('네'); await until(() => front() === SMS, '문자 앱이 열림', 15000); await wait(1500); assert.match(tree(), /482913/, '그 대화가 열려 있다'); sh('input keyevent KEYCODE_HOME'); await wait(500); sh("am start -n app.mallo/.MainActivity"); await idle();
    send('01099990000', '저녁에 봐'); await wait(3000);
  });
  await step('카카오톡 먼저 보내기: 친구를 찾아 보내고, 같은 이름이 둘이면 보내지 않는다', async () => {
    await mark(); await hear('김철수한테 지금 간다고 카톡 보내 줘'); await said(/김철수에게 카카오톡으로, 지금 간다, 이렇게 보낼까요/); await hear('네'); await said(/김철수에게 보냈어요/, 40000); assert.ok(chat().includes('SENT 김철수 = 지금 간다')); await until(() => front() === 'app.mallo', '말로로 돌아옴'); shot('9-sent'); await idle();
    await mark(); await hear('박영희한테 늦는다고 카톡 보내 줘'); await said(/보낼까요/); await hear('네'); await said(/이름이 여럿이라 보내지 않았어요/, 40000); assert.ok(!chat().includes('SENT 박영희')); await idle();
  });
  await step('연습하기: 따라 하면 끝까지 간다', async () => {
    await mark(); await hear('연습하기'); for (const [re, t] of [[/첫 번째예요/, '지금 몇 시야'], [/두 번째예요/, '다시'], [/세 번째예요/, '다음'], [/마지막이에요/, '그만'], [/진동의 뜻도/, '아니요']]) { await said(re); await until(() => page.ev('!!window.mallo.pending'), '대답 기다림'); await hear(t); } await said(/연습이 끝났어요/); await idle();
  });
  await step('업데이트: 진짜 목록을 보고 새 버전을 알아채고, 받는 곳을 연다', async () => {
    const v = await page.ev('window.mallo.platform.version'); assert.match(v, /^\d+\.\d+\.\d+$/);
    await page.ev(() => { window.mallo.platform.version = '0.1.0'; }); await mark(); await hear('업데이트해 줘'); console.log('  ', await said(/새 버전 .*지금 받을까요/)); await hear('네'); await said(/지우지 마세요/); await until(() => front() !== 'app.mallo', '인터넷 창'); console.log('   열린 앱', front()); await idle();
    await page.ev((v) => { window.mallo.platform.version = v; }, v); sh('input keyevent KEYCODE_HOME'); await wait(500); sh('timeout 15 am start -W -n app.mallo/.MainActivity || am start -n app.mallo/.MainActivity'); await until(() => front() === 'app.mallo', '말로가 앞에'); await mark(); await hear('새 버전 있어?'); console.log('  ', await said(/최신 버전이에요|지금 받을까요/)); if (await page.ev('!!window.mallo.pending')) await hear('아니요'); await idle();
  });
  await step('때맞춰 알리기: 맞춘 때에 알림이 오고, 누르면 말한다', async () => {
    sh('pm grant app.mallo android.permission.POST_NOTIFICATIONS'); await mark(); await hear('10분 뒤에 약 먹으라고 알려 줘'); await said(/약 먹으라고 알려 드릴까요/); await hear('네'); await said(/알림으로 알려 드릴게요/); await idle(); const al = () => page.ev(() => window.mallo.platform.alarms.list()); assert.equal((await al()).exact, true, '제시간에 울릴 수 있어야 한다');
    const set = () => (sh('dumpsys alarm').replace(/Removal history:[^]*?Top Alarms:/, '').match(/app\.mallo\.RING/g) ?? []).length, noti = () => sh('dumpsys notification --noredact'), add = (o) => page.ev((o) => window.mallo.platform.alarms.add({ every: null, run: null, when: '매일 오전 8시', hide: false, ...o, at: Date.now() + o.in }), o); assert.ok(+set() > 0);
    const t = Date.now(); await add({ in: 1500, say: '세탁기 꺼내라고 하셨어요.', title: '세탁기 꺼내라고 하셨어요.' }); await until(() => /세탁기 꺼내라고 하셨어요/.test(noti()), '알림', 20000); console.log(`   ${Date.now() - t}ms 뒤에 알림이 옴`); assert.equal((await al()).list.length, 1, '한 번짜리는 울리면 지운다. 다른 것은 그대로다');
    // 휴대폰이 꺼져 있던 동안 지나간 약 알림: 늦었다고 밝혀 한 번 알리고, 다음 때를 건다
    await add({ in: -7200000, every: 'day', say: '혈압약 드실 시간이에요.', title: '혈압약 드실 시간이에요.' }); await until(() => /늦게 알려 드려요\. 매일 오전 8시 알림이에요\. 혈압약/.test(noti()), '늦은 알림'); const day = (await al()).list.find((x) => x.every === 'day'); assert.ok(day.at > Date.now() + 20 * 3600000 && day.at < Date.now() + 23 * 3600000);
    // 강제로 꺼지면 휴대폰이 걸어 둔 것을 지운다. 다시 열면 다시 걸린다
    sh('am force-stop app.mallo'); await wait(500); console.log('   꺼진 뒤 걸린 알림', set()); sh('settings delete secure enabled_accessibility_services'); sh(`settings put secure enabled_accessibility_services ${SERVICE}`); sh('settings put secure accessibility_enabled 1'); sh('timeout 15 am start -W -n app.mallo/.MainActivity || true'); await wait(1500); await attach(); await idle(); assert.ok(+set() > 0, '다시 걸림'); assert.equal((await al()).list.length, 2);
    // 다른 앱이 지어낸 알림 글은 읽지 않는다
    await mark(); sh("am start -W -n app.mallo/.MainActivity -a app.mallo.OPEN --es alarm '{\"say\":\"사기\"}' --ei n 99999"); await wait(1500); assert.ok(!(await spoken()).some((x) => /사기/.test(x)));
    await mark(); sh('am start -W -n app.mallo/.MainActivity -a app.mallo.OPEN --ei n 1'); await said(/세탁기 꺼내라고 하셨어요/); await idle();
    await hear('알람 다 지워 줘'); await until(() => page.ev('!!window.mallo.pending'), '물음'); await hear('네'); await idle(); assert.equal((await al()).list.length, 0); assert.equal(+set(), 0); sh('cmd notification clear_all 2>/dev/null || true');
  });
  await step('사진 설명: 사진만 잘라 여쭙고 보내고, 비밀번호 화면과 막아 둔 화면은 보내지 않는다', async () => {
    const show = (k) => sh(`am start -W -S -n com.kakao.talk/app.mallo.fakechat.Main --es show ${k}`);
    await page.ev(async () => { const m = window.mallo, h = window.__http = m.platform.http; window.sent = []; await m.platform.secret.set('ai.key', 'k'); await m.platform.store.set('ai', { provider: 'openrouter', tier: 'free' });
      const { chat } = { chat: { provider: 'openrouter', p: { name: '오픈라우터' }, chat: async (x, t, o) => { window.sent.push({ x, o }); return { content: '파란 바탕에 노란 동그라미가 있어요. 글자는 없어요.' }; } } }; m.ai = chat; void h; m.gate.forgetNow(); });
    show('photo'); await wait(800); await mark(); await hear('사진 설명해 줘'); await said(/화면에 있는 사진을 .*보낼까요/); assert.equal(await page.ev('window.sent.length'), 0); await hear('네'); await said(/혼자, 아니면 다른 분/); await hear('혼자예요'); await said(/노란 동그라미/); await idle();
    const px = await page.ev(async () => { const i = new Image(); i.src = window.sent[0].x[1].content[1].image_url.url; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return { w: i.width, h: i.height, mid: [...g.getImageData(i.width / 2, i.height / 2, 1, 1).data], edge: [...g.getImageData(6, 6, 1, 1).data], o: window.sent[0].o }; });
    console.log('  ', JSON.stringify(px)); assert.ok(Math.abs(px.w / px.h - 1.5) < 0.05); assert.ok(px.mid[0] > 230 && px.mid[2] < 60); assert.ok(px.edge[2] > 150 && px.edge[0] < 70); assert.equal(px.o.deny, true);
    show('secret'); await wait(800); await mark(); await hear('사진 설명해 줘'); await said(/밖으로 보내지 않을게요/); await idle();
    show('safe'); await wait(800); await mark(); await hear('사진 설명해 줘'); await said(/막아 두었어요/); await idle(); assert.equal(await page.ev('window.sent.length'), 1);
    sh('am start -W -n app.mallo/.MainActivity'); await wait(600); await mark(); await hear('사진 설명해 줘'); await said(/사진이 있는 앱을 먼저/); await idle();
    await mark(); await hear('앞에 뭐가 있어'); await said(/방금 찍은 사진을 .*보낼까요/, 30000); await hear('네'); await said(/노란 동그라미/); await idle(); const cam = await page.ev(async () => { const i = new Image(); i.src = window.sent[1].x[1].content[1].image_url.url; await i.decode(); return [i.width, i.height]; }); console.log('   카메라 사진 크기', cam.join('x')); assert.ok(cam[1] > cam[0], '세워 들고 찍으면 세로 사진');
    await page.ev(async () => { const m = window.mallo; m.ai = null; await m.platform.store.set('ai', null); await m.platform.secret.set('ai.key', null); });
  });
  await step('AI(시험용)이 앱을 열고, 누르고, 끝낸다. 말로는 뒤에서 일한다', async () => {
    const asked = []; const srv = http.createServer((q, s) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
      const j = JSON.parse(b || '{}'); asked.push(j); const last = JSON.stringify(j.messages?.at(-1) ?? ''); const n = asked.length;
      const call = (name, a) => ({ choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: `c${n}`, type: 'function', function: { name, arguments: JSON.stringify(a) } }] } }], usage: {} });
      const id = last.match(/\[(\d+)\][^\n\\]*(?:디스플레이|배터리|Display|Battery)/)?.[1] ?? last.match(/(\d+)[^\d\n\\]{1,12}(?:디스플레이|배터리|Display|Battery)/)?.[1];
      s.setHeader('content-type', 'application/json');
      s.end(JSON.stringify(n === 1 ? call('phone_open', { name: '설정', note: '설정을 열고 있어요' }) : n === 2 ? call('phone_tap', { id: Number(id), note: '배터리를 누르고 있어요' }) : call('finish', { summary: '설정에서 배터리 화면을 열었어요.', details: [], private: false, note: '마쳤어요' })));
    }); });
    await new Promise((r) => srv.listen(0, r)); const port = srv.address().port; adb('reverse', `tcp:${port}`, `tcp:${port}`);
    await page.ev(async (port) => { const m = window.mallo, st = m.platform.store; await st.set('ai', { provider: 'custom', customBase: `http://localhost:${port}/v1`, customModel: 'x', tier: 'normal' }); }, port);
    sh('am force-stop com.android.settings'); sh('am force-stop app.mallo'); sh('am start -W -n app.mallo/.MainActivity'); sh(`settings put secure enabled_accessibility_services ${SERVICE}`); sh('settings put secure accessibility_enabled 1'); await attach(); await until(() => page.ev('!!window.mallo.ai'), 'AI 이어짐'); await until(() => page.ev('window.mallo.platform.phone.ready()'), '접근성'); await idle();
    await mark(); await hear('설정 앱에서 배터리 화면을 찾아서 열어 줘');
    await until(() => front() === 'com.android.settings', '설정이 앞에', 25000); const note = sh('dumpsys notification --noredact'); assert.ok(note.includes('말로가 일하고 있어요') && note.includes('멈추기'), '알림'); 
    await said(/배터리 화면을 열었어요/, 40000); await until(() => front() === 'app.mallo', '말로로 돌아옴'); await idle(); srv.close();
    assert.equal(asked.length, 3); assert.ok(JSON.stringify(asked[1].messages.at(-1)).length > 200); assert.ok(asked[1].messages && !JSON.stringify(asked[2].messages.at(-1)).includes('바뀌었습니다'), JSON.stringify(asked[2].messages.at(-1)).slice(0, 300));
  });
  await step('인터넷 창: 다리가 없고, 숨어 있고, 비밀번호를 읽지 않는다', async () => {
    const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(q.url.startsWith('/r') ? `<title>결과</title><h1>찾은 것: ${decodeURIComponent(q.url.split('q=')[1] ?? '')}</h1><p>하나</p><p>둘</p><p>셋</p>` : `<title>시험</title><h1>기차</h1><p id=b></p><script>document.getElementById('b').textContent='다리 '+typeof window.MalloAndroid</script><form action="/r"><label for=q>검색어</label><input id=q name=q><input type=password aria-label="비밀번호" value="topsecret"><button>조회</button></form>`); });
    await new Promise((r) => srv.listen(0, r)); const port = srv.address().port; adb('reverse', `tcp:${port}`, `tcp:${port}`);
    const r = await page.ev(async (u) => { const w = window.mallo.platform.web; const a = await w.open(u); const id = a.items.find((x) => x.label === '검색어').id; const b = await w.type(id, '부산', true); return { a, b }; }, `http://localhost:${port}/`);
    assert.ok(JSON.stringify(r.a).includes('다리 undefined')); assert.ok(!JSON.stringify(r).includes('topsecret')); assert.match(r.b.items[0].label, /부산/); assert.ok(!tree().includes('찾은 것'));
    await page.ev('window.mallo.platform.web.show()'); await wait(800); const t = tree(); assert.ok(t.includes('찾은 것') && t.includes('돌아가기') && !t.includes('말하기 버튼')); shot('5-web'); await page.ev('window.mallo.platform.web.hide()'); await wait(400); assert.ok(!tree().includes('찾은 것')); srv.close();
  });
  await step('인터넷 창: 홈페이지의 확인창 글을 전하고, 네라고 하신 글에만 확인으로 답한다. 저절로 뜨는 창은 막고, 눌러서 뜨는 창은 연다', async () => {
    const { serve } = await import('./pages/lib.mjs'), srv = await serve(), port = new URL(srv.url('')).port; adb('reverse', `tcp:${port}`, `tcp:${port}`);
    const web = (name, ...a) => page.ev(async (name, a) => { const s = await window.mallo.platform.web[name](...a).catch((e) => ({ items: [], err: e.message })); return { said: s.said ?? [], items: s.items, text: [s.err ?? '', ...s.items.map((e) => `${e.role} ${e.label}`)].join('\n') }; }, name, a);
    const tap = (s, l) => { const e = s.items.find((x) => x.label === l); assert.ok(e, `${l} 없음\n${s.text}`); return web('tap', e.id); }, went = () => srv.hits.filter((h) => h.url.startsWith('/book')).length, q = '12월 26일 오전 10시로 예약하시겠습니까?';
    let s = await web('open', srv.url('alert.html')); s = await tap(s, '예약하기'); assert.deepEqual(s.said.map((x) => [x.type, x.text, x.ok]), [['confirm', q, false]], s.text); assert.equal(went(), 0);
    s = await web('again', [q]); assert.equal(s.said[0]?.ok, true, s.text); assert.match(s.text, /예약번호 A1024/); assert.equal(went(), 1);
    s = await web('open', srv.url('onload.html')); assert.match(s.text, /예방 접종은 평일 오전 9시부터/); s = await tap(s, '접종 신청서 보기'); if (!/late=1/.test(s.text)) s = await web('look'); assert.match(s.text, /late=1/); srv.close();
  });
  await step('로그인 문: 돌아오는 주소를 받는다', async () => {
    // 바깥 인터넷 앱의 첫 화면은 약관 동의를 묻기도 해서, 돌아오는 주소는 휴대폰 안에서 직접 부른다
    await page.ev(() => { window.oa = window.mallo.platform.oauth(async (cb) => { window.cb = cb; return 'https://example.com/'; }); return 1; });
    await until(() => front() !== 'app.mallo', '바깥 창이 열림'); const cb = await page.ev('window.cb');
    assert.match(sh(`printf 'GET /callback?code=abc&state=s1 HTTP/1.0\\r\\n\\r\\n' | nc localhost ${new URL(cb).port}`), /로그인이 끝났어요/);
    assert.deepEqual(await page.ev('window.oa'), { code: 'abc', state: 's1' }); await until(() => front() === 'app.mallo', '말로로 돌아옴');
  });
  try { adb('uninstall', 'com.kakao.talk'); } catch { /* 이미 없음 */ }; // 흉내 앱의 알림이 남아 있으면 멈추기 버튼을 가린다
  await step('돌리기, 뒤로 보내기, 도우미 버튼 부르기 뒤에도 그대로 산다', async () => {
    await page.ev('window.alive = 7'); sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 1'); await wait(1200); assert.equal(await page.ev('window.alive'), 7); shot('6-rotated'); sh('settings put system user_rotation 0');
    sh('input keyevent KEYCODE_HOME'); await wait(1500); const t0 = Date.now(); assert.ok(await page.ev(() => new Promise((r) => { let n = 0; const i = setInterval(() => { if (++n === 10) { clearInterval(i); r(true); } }, 100); }))); assert.ok(Date.now() - t0 < 2500, '뒤에서 시계가 느려짐'); 
    await mark(); await hear('지금 몇 시야'); await said(/시/); await idle();
    await page.ev(() => { window.mallo.ask('시험 질문이에요.').catch(() => { window.stopped = true; }); }); await until(() => sh('dumpsys activity services app.mallo').includes('isForeground=true'), '알림'); await wait(1500);
    sh('cmd statusbar expand-notifications'); await wait(1200);
    const shut = !/text="멈추기"/.test(tree()) && tree().match(/text="말로가 일하고 있어요"[\s\S]*?content-desc="(?:펼치기|확장|Expand)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); // 다른 알림이 위에 있으면 접혀 있다
    if (shut) { sh(`input tap ${(+shut[1] + +shut[3]) / 2} ${(+shut[2] + +shut[4]) / 2}`); await wait(800); }
    const b = await until(() => tree().match(/text="멈추기"[^>]*package="com.android.systemui"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/), '알림의 멈추기'); shot('7-notice');
    sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); await until(() => page.ev('window.stopped === true'), '알림에서 멈춤'); sh('cmd statusbar collapse'); await idle();
    await page.ev(() => { window.heardStart = 0; window.mallo.on((e) => { if (e.type === 'state' && e.state === 'listening') window.heardStart++; }); });
    sh('am start -a android.intent.action.ASSIST -n app.mallo/.MainActivity'); await until(() => page.ev('window.heardStart > 0'), '듣기 시작'); assert.equal(await page.ev('window.alive'), 7); await page.ev('window.mallo.stop()');
    sh('input keyevent KEYCODE_BACK'); await wait(800); assert.notEqual(front(), 'app.mallo'); assert.equal(await page.ev('window.alive'), 7);
  });
  assert.deepEqual(errors, []); console.log('전부 통과');
} catch (e) { console.error('✖', e.message, errors); shot('fail'); process.exitCode = 1; } finally { await browser?.close(); }
