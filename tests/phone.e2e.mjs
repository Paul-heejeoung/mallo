// 진짜(가상) 휴대폰에서 확인한다: 전화, 문자, 시계 알람, 공유받기가 휴대폰의 화면까지 정말 이어지는지. 구글 앱이 든 가상 휴대폰과 시험용 앱(assembleDebug)이 있어야 한다.
//   ANDROID_SERIAL=emulator-5582 node tests/phone.e2e.mjs          기본판
//   ANDROID_SERIAL=emulator-5582 EDITION=full node tests/phone.e2e.mjs
// 연락처, 문자 화면, 시계 앱을 만지므로 가상 휴대폰에서만 돈다. 시험이 넣은 것은 끝나면 지운다. ONLY=문자 처럼 한 단계만 볼 수도 있다(앱이 깔려 있을 때).
import { execFileSync } from 'node:child_process'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const S = process.env.ANDROID_SERIAL ?? '', ED = process.env.EDITION ?? 'basic', PORT = +(process.env.PORT ?? 9382); if (!/^emulator-\d+$/.test(S)) throw new Error('ANDROID_SERIAL에 가상 휴대폰 이름을 넣어 주세요. 예: emulator-5582');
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
const rows = (uri, where) => { const r = sh(`content query --uri ${uri} --projection _id --where "${where}"`); return [...r.matchAll(/_id=(\d+)/g)].map((m) => m[1]); };

sh('cmd statusbar collapse'); const AX = 'enabled_accessibility_services', had = sh(`settings get secure ${AX}`), bare = () => { sh(`settings delete secure ${AX}`); sh('settings put secure accessibility_enabled 0'); }, hands = () => { if (ED === 'full') { sh(`settings put secure ${AX} app.mallo/app.mallo.Hands`); sh('settings put secure accessibility_enabled 1'); } }; // 전체판은 접근성을 켠 채로 쓴다
const bound = async () => { if (ED !== 'full') return; for (let i = 0; i < 2; i++) { try { return await until(() => ev('mallo.platform.phone.ready()'), '접근성 켜짐', 8000); } catch (e) { if (i) throw e; bare(); await wait(1500); hands(); } } }; // 접근성이 붙은 뒤에 시작한다
sh('cmd notification set_dnd off'); // 앞 시험이 켜 둔 채 끝났을 수 있다
if (!only) { bare(); await wait(1500); adb('install', '-r', '-d', APK); // 붙어 있는 채로 앱을 바꾸면 고장 난 서비스로 남아 다시 붙지 않는다
  sh('pm clear app.mallo'); for (const p of ['RECORD_AUDIO', 'POST_NOTIFICATIONS', 'CAMERA']) sh(`pm grant app.mallo android.permission.${p}`); hands(); sh('am start -W -n app.mallo/.MainActivity'); await attach(); await until(() => ev('!!mallo.pending'), '처음 인사'); await hear('괜찮아요'); await idle(); await bound(); }

const clean = { 소리() { sh('cmd audio set-ringer-mode NORMAL'); }, 연락처() { for (const id of rows('content://com.android.contacts/raw_contacts', "sync1='mallo-test'")) sh(`content delete --uri content://com.android.contacts/raw_contacts/${id}?caller_is_syncadapter=true`); }, 사진() { sh('rm -f /sdcard/Pictures/mallo-*.jpg'); sh('content call --uri content://media/ --method scan_volume --arg external_primary'); } };
try {
  await step('깔린 앱이 달라고 하는 권한: 전화 걸기, 연락처, 문자는 없다', async () => { const x = sh('dumpsys package app.mallo').match(/requested permissions:([\s\S]*?)install permissions:/)[1]; assert.match(x, /INTERNET/); assert.doesNotMatch(x, /CALL_PHONE|_CONTACTS|_SMS|CALL_LOG/); });
  await step('번호로 전화: 번호가 채워진 전화 화면이 열리고, 걸리지는 않는다', async () => {
    await hear('1600-4477로 전화해 줘'); await heard(/^1 6 0 0, 4 4 7 7번으로 전화 화면을 열게요\. 통화 버튼을 누르시면 걸려요\.$/); await dialed('16004477'); assert.doesNotMatch(sh('dumpsys telecom'), /Call TC@\d+.*(DIALING|ACTIVE|CONNECTING)/, '걸리면 안 된다');
  });
  await step('119: 여쭙지 않고 바로 번호를 눌러 둔다', async () => { const t = Date.now(); await hear('119 불러 줘'); await until(() => front() === role('DIALER'), '전화 화면'); const ms = Date.now() - t; await dialed('119'); console.log(`  화면이 바뀐 것을 알기까지 ${ms}ms`); assert.ok(ms < 5000, `${ms}ms`); assert.ok((await said()).includes('1 1 9를 눌러 두었으니, 통화 버튼만 누르세요.')); assert.doesNotMatch(sh('dumpsys telecom'), /Call TC@\d+.*(DIALING|ACTIVE|CONNECTING)/); });
  await step('이름으로 전화: 연락처에서 직접 고르시면 그분 번호로 연다', async () => {
    clean.연락처(); sh("content insert --uri content://com.android.contacts/raw_contacts --bind sync1:s:mallo-test"); const [id] = rows('content://com.android.contacts/raw_contacts', "sync1='mallo-test'"), data = (...b) => sh(`content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:${id} ${b.map((x) => `--bind ${x}`).join(' ')}`);
    data('mimetype:s:vnd.android.cursor.item/name', 'data1:s:말로시험'); data('mimetype:s:vnd.android.cursor.item/phone_v2', 'data1:s:010-1234-5678', 'data2:i:2');
    await hear('말로시험한테 전화해 줘'); await heard(/연락처가 열리면 말로시험을 찾아 고르세요/); await until(() => /contacts/.test(front() ?? ''), '연락처 화면'); await until(() => tap(tree(), /^말로시험$/), '목록에서 고르기'); await heard(/^말로시험을 고르셨어요\. 전화 화면을 열게요\. 통화 버튼을 누르시면 걸려요\.$/); await dialed('01012345678');
  });
  await step('연락처에서 고르지 않고 돌아오시면 전화 화면을 열지 않는다', async () => { await hear('말로시험한테 전화해 줘'); await until(() => /contacts/.test(front() ?? ''), '연락처 화면'); await wait(800); sh('input keyevent KEYCODE_BACK'); await heard(/고르지 않으/); assert.equal(front(), 'app.mallo'); });
  await step('문자: 쓴 글이 들어간 문자 화면이 열리고, 보내지지는 않는다', async () => {
    // 가상 휴대폰의 구글 메시지(2024년 5월 판)는 접근성이 켜져 있으면 글 칸을 화면 목록에 싣지 않는다. 화면에는 글이 보이고, 말로를 거치지 않고 열어도 같다. 그래서 이 단계만 접근성을 끄고 본다
    if (ED === 'full') bare(); try {
    const n = rows('content://sms/sent', '1=1').length; await hear('010-1234-5678로 지금 간다고 문자 보내 줘'); await heard(/지금 간다, 이렇게 써서 말씀하신 번호로 문자 화면을 열게요\. 보내기 버튼을 누르셔야 보내져요\./); await until(() => front() === role('SMS'), '문자 화면'); await until(() => / text="지금 간다"/.test(tree()), '문자 화면의 글'); await wait(500); assert.equal(rows('content://sms/sent', '1=1').length, n, '보내지면 안 된다');
    } finally { hands(); }
  });
  await step('깨워 줘: 휴대폰 시계 앱에 알람이 생기고, 휴대폰에게 다시 물어 확인한 뒤에 맞췄다고 한다', async () => {
    const next = () => sh('dumpsys alarm').match(/Next alarm clock information:([\s\S]*?)\n\s*\n/)?.[1] ?? '', at = await ev(`(async () => new Date(await mallo.platform.outside.nextAlarm() ?? 0).toTimeString().slice(0, 5))()`); assert.notEqual(at, '04:37', '지난 시험의 알람이 남아 있다');
    await hear('내일 새벽 4시 37분에 깨워 줘'); await asked(/휴대폰 시계 앱에 .*4시 37분 알람을 맞출까요\?/); await hear('네'); await heard(/^맞췄어요\. .*4시 37분에 휴대폰 시계 앱 알람이 울려요/); assert.equal(await ev(`(async () => new Date(await mallo.platform.outside.nextAlarm()).toTimeString().slice(0, 5))()`), '04:37'); console.log('  휴대폰이 아는 다음 알람:', next().replace(/\s+/g, ' ').trim().slice(0, 120));
  });
  await step('무음이면 말로 알림이 소리 나지 않는다고 알린다. 지우면 없어진다', async () => {
    sh('cmd audio set-ringer-mode SILENT'); await hear('두 시간 뒤에 빨래 널라고 알려 줘'); await until(async () => (await ev('mallo.pending?.question ?? ""')) || (await said()).some((s) => /무음/.test(s)), '맞추기'); if (await ev('!!mallo.pending')) await hear('네'); await heard(/그런데 지금 휴대폰이 무음이에요\. 그때도 무음이면 소리도 진동도 없으니, 소리를 켜 두세요\./); await idle(); clean.소리();
    await hear('빨래 알림 지워 줘'); await until(async () => (await ev('mallo.pending?.question ?? ""')) || (await said()).some((s) => /지웠어요/.test(s)), '지우기'); if (await ev('!!mallo.pending')) await hear('네'); await heard(/지웠어요/);
  });
  await step('길동무: 위치가 나간다고 여쭌 뒤에 인터넷 앱으로 연다', async () => {
    await hear('근처 버스 알려 줘'); await asked(/계신 곳의 위치와 찾으시는 곳 이름이 그 홈페이지로 가요\. 열어 드릴까요\?/); assert.equal(front(), 'app.mallo'); await hear('네'); await heard(/^길동무를 열게요\./); await until(() => front() === role('BROWSER'), '인터넷 앱'); assert.match(sh('dumpsys activity activities'), /dat=https:\/\/gildongmu\.dodoplanet\.space\//);
  });
  await step('불 켜져 있어: 조도 센서로 답한다', async () => { try { for (const [lux, re] of [[300, /^지금 계신 곳은 밝아요\./], [0, /^지금 계신 곳은 어두워요\./]]) { adb('emu', 'sensor', 'set', 'light', String(lux)); await ev('said.length = 0, 1'); await hear('불 켜져 있어?'); await heard(re); await idle(); } } finally { adb('emu', 'sensor', 'set', 'light', '0'); } });
  await step('AI가 찾은 번호(AI는 흉내): 누구의 몇 번인지 여쭌 뒤에 전화 화면을 연다', async () => {
    await ev(`(() => { let n = 0; const call = (name, a) => ({ id: 'c' + n, type: 'function', function: { name, arguments: JSON.stringify(a) } }); mallo.ai = { provider: 'gemini', p: { name: '구글' }, chat: async () => { if (n) await new Promise((r) => setTimeout(r, 1500)); return { content: null, tool_calls: [++n === 1 ? call('open_outside', { what: 'call', to: '031-228-2114', who: '수원시청' }) : call('finish', { summary: '수원시청 전화 화면을 열었어요.', private: false })] }; } }; return 1; })()`);
    try { await hear('수원시청에서 여권 만드는 법 찾아 보고 전화도 하게 해 줘'); await asked(/수원시청, 0 3 1, 2 2 8, 2 1 1 4번으로 전화 화면을 열까요\?/); assert.equal(front(), 'app.mallo'); await hear('네'); await dialed('0312282114'); await idle(); await wait(2000); assert.equal(front(), role('DIALER'), 'AI의 일이 끝난 뒤에도 전화 화면이 앞에 남아야 한다'); } finally { await ev('mallo.ai = null, 1'); }
  });
  const T = ['행복아파트 안내', '내일 오전 10시부터', '물이 나오지 않습니다'];
  /** 글을 적은 사진을 그려 갤러리에 넣는다. turn: 글을 돌려 그린다, exif: 사진에 적는 방향 */
  const photo = async (name, { w = 1200, h = 1600, lines = [], turn = 0, exif = 0, size = 64 } = {}) => {
    const b = await ev(`(() => { const c = document.createElement('canvas'), w = c.width = ${w}, h = c.height = ${h}, g = c.getContext('2d'); g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); if (!${lines.length}) { g.fillStyle = '#2060c0'; g.fillRect(0, h / 2, w, h / 2); g.fillStyle = '#ffcc00'; g.beginPath(); g.arc(w / 2, h / 3, w / 6, 0, 7); g.fill(); } g.translate(w / 2, h / 2); g.rotate(${turn} * Math.PI / 180); g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold ${size}px sans-serif'; ${JSON.stringify(lines)}.forEach((t, i) => g.fillText(t, 0, (i - 1) * ${size} * 2)); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; })()`);
    let j = Buffer.from(b, 'base64'); if (exif) j = Buffer.concat([j.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, exif, 0, 0, 0, 0, 0, 0]), j.subarray(2)]); // 옆으로 들고 찍은 사진에는 어느 쪽이 위인지 따로 적혀 있다
    const f = path.join(os.tmpdir(), name); fs.writeFileSync(f, j); adb('push', f, `/sdcard/Pictures/${name}`); fs.rmSync(f); sh('content call --uri content://media/ --method scan_volume --arg external_primary'); return `content://media/external/images/media/${(await until(() => rows('content://media/external/images/media', `_display_name='${name}'`), '갤러리에 들어감'))[0]}`;
  };
  // 셸은 앱처럼 사진의 읽기 허락을 저절로 붙여 주지 않아서, 허락이 따라가는 -d에도 같은 주소를 적는다
  const give = (uri, d = uri) => sh(`am start -W -a android.intent.action.SEND ${d ? `-d '${d}'` : ''} -t image/jpeg --eu android.intent.extra.STREAM '${uri}' --grant-read-uri-permission -n app.mallo/.MainActivity`), ASK = /^공유하신 사진을 받았어요\. 적힌 글자를 읽어 드릴까요, 어떤 사진인지 설명해 드릴까요\?/;
  await step('공유한 사진: 바로 선 것, 크고 옆으로 찍힌 것, 종이를 눕혀 찍은 것의 글자를 휴대폰 안에서 읽는다', async () => {
    for (const [n, o] of [['mallo-1.jpg', {}], ['mallo-2.jpg', { w: 5300, h: 4000, turn: -90, exif: 6, size: 220 }], ['mallo-3.jpg', { w: 1600, h: 1200, turn: 90 }]]) {
      give(await photo(n, { lines: T, ...o })); await heard(ASK); await hear('글자 읽어 줘'); await until(async () => (await ev('mallo.pending?.question ?? ""')).includes('혼자') || (await said()).some((s) => /행복아파트/.test(s)), '읽기'); if (await ev('!!mallo.pending')) await hear('혼자 있어'); const t = await heard(/^공유하신 사진에 적힌 글이에요\./); for (const w of ['행복아파트 안내', '내일 오전 10시', '나오지 않습니다']) assert.ok(t.includes(w), `${n}: ${t}`); await idle(); await home();
    }
  });
  await step('공유한 사진에 글자가 없으면 없다고 하고, AI로 보내기 전에 여쭌다', async () => { give(await photo('mallo-4.jpg')); await asked(/공유하신 사진을 받았어요\. 적힌 글자는 찾지 못했어요\. 어떤 사진인지 설명해 드리려면 AI를 연결해야 해요/); await hear('아니요'); await heard(/^네, 사진은 지웠어요\.$/); });
  await step('꺼져 있던 말로도 공유로 켜지고, 인사보다 공유하신 것이 먼저다', async () => { const u = rows('content://media/external/images/media', "_display_name='mallo-1.jpg'")[0]; assert.ok(u, '앞 단계의 사진'); sh('am force-stop app.mallo'); await wait(400); give(`content://media/external/images/media/${u}`); await attach(); await until(async () => /공유하신 사진을 받았어요/.test(await log()), '공유 물음'); assert.doesNotMatch(await log(), /말로예요/); });
  await step('다른 앱이 내준 사진이 아니면 열지 않는다', async () => { for (const u of ['file:///sdcard/Pictures/mallo-1.jpg', 'content://app.mallo.files/shared_prefs/secret.xml', 'content://settings/system']) { give(u, null); await heard(/^공유하신 사진을 열 수 없었어요/); await home(); } });
  await step('공유한 글: 밖에서 온 글이라고 밝히고 여쭌 뒤에 읽는다', async () => {
    sh(`am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '오늘 저녁 6시에 수원역에서 만나요 https://a.example.com/b' -n app.mallo/.MainActivity`); await asked(/밖에서 온 글이 있어요\. 직접 공유하신 것이 아니면 믿지 마세요\. 읽어 드릴까요\?/); await hear('네'); await until(async () => (await ev('mallo.pending?.question ?? ""')).includes('혼자') || (await said()).some((s) => /수원역/.test(s)), '읽기'); if (await ev('!!mallo.pending')) await hear('혼자 있어');
    assert.equal(await heard(/^밖에서 온 글이에요\./), '밖에서 온 글이에요. 오늘 저녁 6시에 수원역에서 만나요 인터넷 주소. 인터넷 주소가 들어 있어요. 저는 열지 않았어요. 아는 곳이 아니면 누르지 마세요.');
  });
} finally {
  for (const f of Object.values(clean)) try { f(); } catch { /* 넣지 않은 것 */ }
  if (ED === 'full') sh(had === 'null' ? `settings delete secure ${AX}` : `settings put secure ${AX} '${had}'`);
  try { sh('pm clear com.google.android.deskclock'); sh('input keyevent KEYCODE_HOME'); } catch { /* 다른 시계 앱 */ } ws?.close();
}
if (bad) { console.log(`안 된 것 ${bad}가지`); process.exit(1); } console.log('모두 됨');
