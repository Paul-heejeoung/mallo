// 진짜(가상) 휴대폰에서 확인한다: 허락을 더 받지 않고도 손전등, 진동과 벨소리, 다른 앱의 소리, 설정 스위치가 정말 바뀌는지. 구글 앱이 든 가상 휴대폰과 시험용 앱(assembleDebug, 가짜 카카오톡 포함)이 있어야 한다.
//   ANDROID_SERIAL=emulator-5582 node tests/direct.e2e.mjs          기본판
//   ANDROID_SERIAL=emulator-5582 EDITION=full node tests/direct.e2e.mjs
// 와이파이와 블루투스를 껐다 켜므로 가상 휴대폰에서만 돈다. 끝나면 되돌린다.
import { execFileSync } from 'node:child_process'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const S = process.env.ANDROID_SERIAL ?? '', ED = process.env.EDITION ?? 'basic', PORT = +(process.env.PORT ?? 9384); if (!/^emulator-\d+$/.test(S)) throw new Error('ANDROID_SERIAL에 가상 휴대폰 이름을 넣어 주세요. 예: emulator-5582');
const ADB = path.join(process.env.ANDROID_HOME ?? path.join(os.homedir(), 'Library/Android/sdk'), 'platform-tools/adb'), APK = new URL(`../android/app/build/outputs/apk/${ED}/debug/app-${ED}-debug.apk`, import.meta.url).pathname;
const adb = (...a) => execFileSync(ADB, ['-s', S, ...a], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] }), sh = (c) => adb('shell', c).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, ev; const said = () => ev('window.said ?? []').catch(() => []);
const until = async (f, m, ms = 20000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}\n${(await said()).slice(-6).join('\n')}`); await wait(150); } };
async function attach() {
  ws?.close(); const pid = await until(() => { try { return sh('pidof app.mallo'); } catch { return ''; } }, '말로 켜짐'), sock = await until(() => sh('cat /proc/net/unix').match(new RegExp(`webview_devtools_remote_${pid}`))?.[0], '시험용 통로'); adb('forward', `tcp:${PORT}`, `localabstract:${sock}`);
  const t = await until(async () => { try { return (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((x) => x.url.includes('/app/index.html')); } catch { return null; } }, '앱 화면'); ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('이어지지 않음')); });
  let n = 0; const w = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d); w.delete(d.id); };
  ev = async (e) => { const r = (await new Promise((r, j) => { const id = ++n, t = setTimeout(() => { w.delete(id); j(new Error(`앱이 답하지 않음(통로 ${ws.readyState}): ${e.slice(0, 60)}`)); }, 15000); w.set(id, (d) => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })); })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  await until(() => ev('!!window.mallo'), '두뇌'); await ev(`(() => { window.said = []; if (window.said0) return; window.said0 = 1; mallo.on((e) => { if (e.type === 'say') said.push(e.text); if (e.type === 'answer') said.push(e.items.map((x) => x.full ?? x.text).join(' / ')); if (e.type === 'result') said.push(e.full ?? e.text); }); const t = mallo.platform.tts, s = t.speak; t.speak = (x, o) => s(x, { ...o, rate: 3.5 }); mallo.autoListen = false; })()`);
}
const hear = (t) => ev(`mallo.hear(${JSON.stringify(t)}), 1`), idle = () => until(() => ev('!mallo.busy && !mallo.pending && !mallo.agent'), '일이 끝남'), log = () => ev(`document.getElementById('log').innerText`);
const heard = (re, ms) => until(async () => (await said()).find((s) => re.test(s)), re, ms), asked = (re) => until(async () => (await ev('mallo.pending?.question ?? ""')).match(re), `여쭘 ${re}`);
const front = () => { try { return sh('dumpsys activity activities').match(/topResumedActivity=.*? ([\w.]+)\/[\w.$]+/)?.[1]; } catch { return null; } };
const tree = () => { for (let i = 0; ; i++) try { sh('uiautomator dump /sdcard/mallo.xml'); return sh('cat /sdcard/mallo.xml'); } catch (e) { if (i > 4) throw e; } };
const tap = (x, re) => { const n = [...x.matchAll(/<node [^>]*>/g)].map((m) => m[0]).find((m) => re.test(m.match(/ text="([^"]*)"/)[1]) || re.test(m.match(/content-desc="([^"]*)"/)[1])); if (!n) return false; const [, a, b, c, d] = n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).map(Number); sh(`input tap ${(a + c) / 2} ${(b + d) / 2}`); return true; };
const role = (r) => sh(`cmd role get-role-holders android.app.role.${r}`).split(/\s+/)[0], home = async () => { sh('am start -W -n app.mallo/.MainActivity'); await until(() => front() === 'app.mallo', '말로로 돌아옴'); await ev('mallo.stop(true), said.length = 0, 1'); await wait(200); };
/** 전화 화면에 적힌 번호 */
const dialed = async (num) => { const D = role('DIALER'); await until(() => front() === D, '전화 화면'); return until(() => [...tree().matchAll(/ text="([^"]*)"/g)].some((m) => m[1].replace(/\D/g, '') === num), `전화 화면의 번호 ${num}`); };
const only = process.env.ONLY && new RegExp(process.env.ONLY); let bad = 0;
const step = async (n, f) => { if (only && !only.test(n)) return; const t = Date.now(); try { if (!ev) { sh('am start -W -n app.mallo/.MainActivity'); await attach(); } await home(); await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); } catch (e) { bad++; console.log(`✘ ${n}\n  ${e.message}`); } };
sh('cmd statusbar collapse'); const AX = 'enabled_accessibility_services', had = sh(`settings get secure ${AX}`), bare = () => { sh(`settings delete secure ${AX}`); sh('settings put secure accessibility_enabled 0'); }, hands = () => { if (ED === 'full') { sh(`settings put secure ${AX} app.mallo/app.mallo.Hands`); sh('settings put secure accessibility_enabled 1'); } }; // 전체판은 접근성을 켠 채로 쓴다
const bound = async () => { if (ED !== 'full') return; for (let i = 0; i < 2; i++) { try { return await until(() => ev('mallo.platform.phone.ready()'), '접근성 켜짐', 8000); } catch (e) { if (i) throw e; bare(); await wait(1500); hands(); } } }; // 접근성이 붙은 뒤에 시작한다. 안 붙은 채로 하면 말로가 설정 화면만 열고 만다
sh('cmd notification set_dnd off'); // 앞 시험이 켜 둔 채 끝났을 수 있다
if (!only) { bare(); await wait(1500); adb('install', '-r', '-d', APK); // 붙어 있는 채로 앱을 바꾸면 고장 난 서비스로 남아 다시 붙지 않는다
  sh('pm clear app.mallo'); for (const p of ['RECORD_AUDIO', 'POST_NOTIFICATIONS', 'CAMERA']) sh(`pm grant app.mallo android.permission.${p}`); hands(); sh('am start -W -n app.mallo/.MainActivity'); await attach(); await until(() => ev('!!mallo.pending'), '처음 인사'); await hear('괜찮아요'); await idle(); await bound(); }
const CHAT = new URL('../android/fakechat/build/outputs/apk/debug/fakechat-debug.apk', import.meta.url).pathname; adb('install', '-r', '-d', CHAT); sh('pm grant com.kakao.talk android.permission.POST_NOTIFICATIONS');
const ringer = () => sh('dumpsys audio').match(/Ringer mode:[\s\S]*?mode \(external\) = (\w+)/)?.[1], vol = () => +sh('cmd media_session volume --stream 2 --get').match(/volume is (\d+)/)[1], song = () => sh('logcat -d -s fakechat:I').split('\n').filter((l) => /SONG/.test(l)).at(-1)?.match(/SONG (.*)/)?.[1];
const playing = () => /package=com\.kakao\.talk[\s\S]*?state=PlaybackState \{state=PLAYING/.test(sh('dumpsys media_session')), sing = async () => { sh('logcat -c'); sh('am start -S -W -n com.kakao.talk/app.mallo.fakechat.Main --es show song'); await until(playing, '노래가 나옴'); await wait(700); await home(); };
const put = (k, want) => until(() => sh(`settings get global ${k}`) === want, `${k}가 ${want}`), SET = 'com.android.settings', answer = async (t) => { await hear(t); await idle(); };
const chatOn = () => !/ POST_NOTIFICATION: ignore/.test(sh('cmd appops get com.kakao.talk POST_NOTIFICATION')) && !/com\.kakao\.talk.*importance=NONE/.test(sh('dumpsys notification'));
try {
  await step('깔린 앱이 달라고 하는 권한: 새로 는 것이 없다', async () => { const x = sh('dumpsys package app.mallo').match(/requested permissions:([\s\S]*?)install permissions/)?.[1] ?? ''; assert.doesNotMatch(x, /WRITE_SETTINGS|ACCESS_NOTIFICATION_POLICY|CHANGE_WIFI_STATE|BLUETOOTH|READ_CALL_LOG|MODIFY_PHONE_STATE|QUERY_ALL_PACKAGES|FLASHLIGHT/); });
  await step('진동과 벨소리: 정말 바뀌고, 이미 그러면 그렇다고 한다', async () => {
    sh('cmd audio set-ringer-mode NORMAL'); await answer('진동으로 해 줘'); assert.equal(ringer(), 'VIBRATE'); await heard(/^진동으로 바꿨어요/); await answer('진동으로 해 줘'); await heard(/이미 진동이에요/);
    await answer('벨소리 켜 줘'); assert.equal(ringer(), 'NORMAL'); await heard(/벨소리가 나게 바꿨어요/);
    sh('cmd media_session volume --stream 2 --set 4'); await answer('벨소리 키워 줘'); assert.ok(vol() > 4, `벨소리 크기 ${vol()}`); await heard(/단계 가운데 \d단계/); const v = vol(); await answer('벨소리 줄여 줘'); assert.ok(vol() < v);
  });
  await step('무음은 권하지 않는다: 진동을 권하고, 벨소리가 안 나는 까닭도 찾아 준다', async () => {
    sh('cmd audio set-ringer-mode NORMAL'); await hear('무음으로 해 줘'); await asked(/진동으로 할까요\?/); await hear('네'); await idle(); assert.equal(ringer(), 'VIBRATE');
    await hear('벨소리가 안 나'); await asked(/진동으로 되어 있어서/); await hear('네'); await idle(); assert.equal(ringer(), 'NORMAL');
  });
  await step('손전등: 불빛이 정말 켜지고 꺼진다. 카메라 권한은 묻지 않는다', async () => {
    sh('pm revoke app.mallo android.permission.CAMERA'); sh('am start -W -n app.mallo/.MainActivity'); await attach(); await home(); sh('logcat -c');
    await answer('손전등 켜 줘'); const s = (await said()).at(-1); assert.match(s, /손전등을 켰어요|쓸 불이 없어요/); console.log(`   (${s})`); if (/켰어요/.test(s)) { const torch = () => sh('dumpsys media.camera').match(/Torch for camera id \S+ turned (on|off)/)?.[1]; await until(() => torch() === 'on', '불빛이 정말 켜짐'); await answer('손전등 꺼 줘'); await heard(/손전등을 껐어요/); await until(() => torch() === 'off', '불빛이 정말 꺼짐'); }
    assert.notEqual(front(), 'com.google.android.permissioncontroller'); sh('pm grant app.mallo android.permission.CAMERA');
  });
  const listen = (on) => sh(`cmd notification ${on ? 'allow' : 'disallow'}_listener app.mallo/app.mallo.Letters`), ways = ED === 'full' ? ['그 앱에 바로 말해서', '이어폰 버튼을 누른 것처럼'] : ['이어폰 버튼을 누른 것처럼'];
  for (const way of ways) await step(`다른 앱의 노래를 ${way} 멈추고, 다시 틀고, 다음으로 넘긴다`, async () => {
    if (ED === 'full') { listen(way === ways[0]); await wait(1500); }
    await attach(); await sing(); await answer('노래 꺼 줘'); assert.match(song(), /^pause 1 paused/); assert.ok(!playing()); await heard(/^소리를 멈췄어요/); const again = ED === 'full' && way === ways[0]; await answer('노래 다시 틀어 줘'); if (again) assert.match(song(), /^play 1 playing/); else { await heard(/다시 틀지는 못했어요/); assert.ok(!playing()); await sing(); } await answer('다음 곡'); assert.match(song(), /^next 2 playing/); await heard(way === ways[1] || ED === 'basic' ? /다음으로 넘겼어요\.$/ : /다음으로 넘겼어요\. 제목은 연습 노래 2예요/);
    await answer('이전 곡'); assert.match(song(), /^prev 1 playing/); await answer('노래 멈춰 줘'); assert.ok(!playing()); await ev('said.length = 0, 1'); await answer('노래 꺼 줘'); await heard(/나오는 소리가 없는 것 같아요/);
  });
  if (ED === 'basic') {
    for (const [t, re] of [['와이파이 켜 줘', /와이파이는 설정 화면에서/], ['블루투스 연결해 줘', /블루투스는 설정 화면에서/], ['비행기 모드 꺼 줘', /비행기 탑승 모드는/], ['화면 밝기 올려 줘', /화면 밝기는/], ['방해 금지 모드 켜 줘', /방해 금지는/], ['데이터 켜 줘', /모바일 데이터는/], ['위치 켜 줘', /위치는/]])
      await step(`설정 화면: ${t}`, async () => { await hear(t); await heard(re); await until(() => front() === SET, '설정 화면'); await wait(500); const x = [...tree().matchAll(/ text="([^"]+)"/g)].map((m) => m[1]).slice(0, 7).join(', '); console.log(`   (${x.slice(0, 110)})`); });
    await step('설정 화면: 카톡 알림 꺼 줘', async () => { await hear('카톡 알림 꺼 줘'); await heard(/카카오톡 알림은 설정 화면에서/); await until(() => front() === SET, '알림 설정'); await until(() => /카카오톡/.test(tree()), '카카오톡의 알림 화면'); });
  } else {
    await step('설정 스위치: 와이파이를 끄고 켠다. 이미 켜져 있으면 누르지 않는다', async () => {
      sh('svc wifi enable'); await put('wifi_on', '1'); await answer('와이파이 꺼 줘'); await heard(/^와이파이를 껐어요/); await put('wifi_on', '0'); assert.equal(front(), 'app.mallo', '하고 나면 말로로 돌아온다'); await answer('와이파이 켜 줘'); await heard(/^와이파이를 켰어요/); await put('wifi_on', '1'); await answer('와이파이 켜 줘'); await heard(/이미 켜져 있어요/); await put('wifi_on', '1');
    });
    await step('설정 스위치: 블루투스는 끄기 전에 여쭌다', async () => { sh('svc bluetooth enable'); await put('bluetooth_on', '1'); await hear('블루투스 꺼 줘'); await asked(/끌까요\?/); assert.equal(sh('settings get global bluetooth_on'), '1'); await hear('네'); await idle(); await heard(/블루투스를 껐어요/); await put('bluetooth_on', '0'); await answer('블루투스 켜 줘'); await heard(/블루투스를 켰어요/); await put('bluetooth_on', '1'); });
    await step('설정 스위치: 비행기 모드는 켜기 전에 여쭌다', async () => { await hear('비행기 모드 켜 줘'); await asked(/켤까요\?/); await hear('네'); await idle(); await heard(/비행기 탑승 모드를 켰어요/); await put('airplane_mode_on', '1'); await answer('비행기 모드 꺼 줘'); await heard(/비행기 탑승 모드를 껐어요/); await put('airplane_mode_on', '0'); });
    await step('앱 알림: 카톡 알림을 끄고 다시 켠다', async () => { await hear('카톡 알림 꺼 줘'); await asked(/끌까요\?/); await hear('네'); await idle(); await heard(/카카오톡 알림을 껐어요/); await until(() => !chatOn(), '알림이 꺼짐'); await answer('카톡 알림 켜 줘'); await heard(/카카오톡 알림을 켰어요/); await until(chatOn, '알림이 켜짐'); });
    for (const t of ['위치 꺼 줘', '위치 켜 줘', '방해 금지 모드 켜 줘', '데이터 꺼 줘']) await step(`설정 스위치 말해 보기: ${t}`, async () => { await answer(t); console.log(`   (${(await said()).at(-1)} | ${front()})`); });
  }
  await step('통화 기록이 열린다', async () => { await hear('부재중 전화 있어?'); await heard(/통화 기록은 전화 앱의 최근 기록에 있어요/); await until(() => front() === role('DIALER'), '전화 앱'); });
  await step('깔린 앱을 알려 준다', async () => { await answer('무슨 앱 있어?'); await heard(/^앱이 \d+개 있어요/); await answer('다음'); console.log(`   (${(await said()).at(-1).slice(0, 90)})`); });
  // 가상 휴대폰의 옛 유튜브는 새 버전을 받으라는 화면에서 닫히므로, 주소를 넘긴 것까지만 본다
  await step('임영웅 노래 틀어 줘: 유튜브에서 찾은 화면의 주소를 넘긴다', async () => { sh('logcat -c'); await hear('임영웅 노래 틀어 줘'); await heard(/유튜브에서 임영웅 노래를 찾은 화면/); await until(() => /START u0 \{act=android\.intent\.action\.VIEW.*youtube\.com/.test(sh('logcat -d -s ActivityTaskManager:I')), '유튜브 주소를 넘김'); });
} finally {
  sh('cmd audio set-ringer-mode NORMAL'); for (const x of ['svc wifi enable', 'svc bluetooth enable', 'cmd connectivity airplane-mode disable', 'cmd notification set_dnd off', 'settings put secure location_mode 3', 'am force-stop com.kakao.talk', 'pm grant app.mallo android.permission.CAMERA', 'input keyevent KEYCODE_HOME']) try { sh(x); } catch { /* 없는 명령 */ }
  if (ED === 'full') sh(had === 'null' ? `settings delete secure ${AX}` : `settings put secure ${AX} '${had}'`); ws?.close();
}
if (bad) { console.log(`안 된 것 ${bad}가지`); process.exit(1); } console.log('모두 됨');
