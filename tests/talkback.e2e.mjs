// 톡백을 켠 (가상) 휴대폰에서: 말로는 소리를 내지 않고, 톡백 초점이 답으로 가고, 이름표 없는 앱도 읽고 누른다.
//   node tests/talkback.e2e.mjs   (emulator-5580, 시험용 앱 둘이 깔려 있고 톡백이 있어야 한다)
import { execFileSync } from 'node:child_process'; import assert from 'node:assert/strict';
const A = `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`, adb = (...a) => execFileSync(A, ['-s', process.env.ANDROID_SERIAL ?? 'emulator-5580', ...a], { encoding: 'utf8', maxBuffer: 1e8 });
const sh = (c) => adb('shell', c).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, m, ms = 15000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}\n${focus().slice(-6).join('\n')}`); await wait(200); } };
for (const x of ['app/build/outputs/apk/full/debug/app-full-debug.apk', 'fakechat/build/outputs/apk/debug/fakechat-debug.apk']) adb('install', '-r', new URL('../android/' + x, import.meta.url).pathname); // 늘 방금 만든 것으로 시험한다
const log = (tag) => adb('logcat', '-d', '-v', 'raw', '-s', tag).split('\n');
const focus = () => log('mallo:D').filter((l) => l.startsWith('focus ')), on = (re) => until(() => focus().slice(from).some((l) => re.test(l)), `톡백 초점: ${re}`);
let from = 0; const mark = () => { from = focus().length; };
const talkback = (y) => { sh(`settings put secure enabled_accessibility_services ${y ? 'com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService:' : ''}app.mallo/app.mallo.Hands`); sh('settings put secure accessibility_enabled 1'); sh(`settings put secure touch_exploration_enabled ${y ? 1 : 0}`); };
const step = async (n, f) => { mark(); const t = Date.now(); await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); };
const fake = async (k) => { sh(`am start -W -n com.kakao.talk/app.mallo.fakechat.Main --es show ${k} -f 0x10008000`); await wait(900); };
let ev, ws;
try {
  sh('pm clear app.mallo'); for (const p of ['RECORD_AUDIO', 'POST_NOTIFICATIONS', 'CAMERA']) sh(`pm grant app.mallo android.permission.${p}`);
  talkback(false); await wait(700); talkback(true); await wait(2000); adb('logcat', '-c'); sh('am start -W -n app.mallo/.MainActivity');
  const sock = await until(() => { const p = sh('pidof app.mallo || true').trim(); return p && sh('cat /proc/net/unix').match(new RegExp(`webview_devtools_remote_${p}\\b`))?.[0]; }, '통로'); adb('forward', 'tcp:9334', `localabstract:${sock}`);
  const t = await until(async () => (await (await fetch('http://localhost:9334/json')).json()).find((x) => x.url.includes('/app/index.html')), '앱 화면');
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0; const w = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d); };
  ev = async (e) => { const r = (await new Promise((r) => { const id = ++n; w.set(id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })); })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const hear = (t) => ev(`mallo.hear(${JSON.stringify(t)}), 1`);
  await until(() => ev('!!window.mallo'), '두뇌'); await ev('window.said=[];{const t=mallo.platform.tts,s=t.speak;t.speak=(x,o)=>{said.push(x);return s(x,o)}};mallo.autoListen=false,1');
  await step('첫 인사로 톡백이 온다', () => on(/저는 말로예요/));
  await step('답이 오면 톡백이 그 답으로 간다', async () => { await hear('지금 몇 시야'); await on(/지금은 오/); });
  await step('같은 부탁을 또 해도 새 답으로 간다', async () => { await hear('지금 몇 시야'); await on(/지금은 오/); });
  await step('여러 개인 답은 결론부터, 다음이라고 하면 다음 것으로', async () => { await ev('mallo.speaker.present({summary:"기차가 두 편 있어요.",details:["첫 차는 5시예요.","다음은 6시예요."]}),1'); await on(/기차가 두 편.*2개 이어져요/); await wait(500); await hear('다음'); await on(/첫 차는 5시/); });
  await step('톡백이 다 읽을 때까지 기다린다', async () => { const ms = await ev('(async()=>{await mallo.speaker.say("하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열. 여기까지 읽으면 끝이에요.");const t=Date.now();return [await mallo.platform.reader.quiet(9000),Date.now()-t]})()'); assert.equal(ms[0], true); assert.ok(ms[1] > 1000, String(ms[1])); });
  await step('이름표 없는 앱: 글자 없는 전원 버튼을 자리로 눌러 켠다', async () => { await ev('mallo.gate.confirm("alone",{headphones:false,name:""}),1'); await fake('home'); assert.match(await ev('mallo.platform.phone.point(84,30).then(s=>s.items.map(x=>x.label).join("/"))'), /켜짐 냉방 26도/); });
  await step('이름표 없는 앱: 이름으로 누르고, 바뀐 상태를 판으로 읽는다', async () => { await hear('거실 에어컨 눌러 줘'); await on(/거실 에어컨을 눌렀어요\. 이제 화면에 꺼짐/); });
  await step('다른 앱 위에서 이어폰 버튼으로 듣기 시작하고 끝낸다', async () => { sh('cmd media_session dispatch play-pause'); await until(() => ev('mallo.hearing===true'), '듣기 시작'); await wait(400); sh('cmd media_session dispatch play-pause'); await until(() => ev('mallo.hearing===false'), '듣기 끝'); });
  await step('본인 인증 화면: 누르기 전에 묻고, 아니라고 하면 누르지 않는다', async () => { await fake('pass'); await hear('인증하기 눌러 줘'); await on(/인증하기.*누를까요/); await hear('아니요'); await on(/누르지 않았어요/); assert.ok(!log('fakechat:I').includes('CERT')); });
  await step('말로로 돌아오면 마지막 답으로 톡백이 온다', async () => { sh('am start -W -n app.mallo/.MainActivity'); await on(/누르지 않았어요/); });
  await step('화면을 끄고 기다리면 결과가 나왔다고 알림이 오고, 열면 톡백이 결과로 간다', async () => {
    const noti = () => sh('dumpsys notification --noredact').split('NotificationRecord(').filter((x) => /pkg=app\.mallo/.test(x)).join('\n'), task = (t, sum) => ev(`mallo.longMs=1e9;mallo.phoneOk=true;mallo.ai={p:{name:'x'},chat:()=>new Promise((r)=>{window.go=()=>r({tool_calls:[{id:'a',function:{name:'finish',arguments:JSON.stringify({summary:${JSON.stringify(sum)},private:false})}}]})})};mallo.hear(${JSON.stringify(t)}),1`);
    // 말로를 보고 계시면 알리지 않는다
    await task('기차표 찾아 줘', '부산 기차는 일곱 시예요.'); await until(() => ev('!!window.go'), '일 시작'); await ev('window.go(),window.go=null,1'); await on(/부산 기차는 일곱 시/); await wait(2500); assert.doesNotMatch(noti(), /결과가 나왔어요/);
    mark(); await task('버스 시간 찾아 줘', '버스는 여덟 시예요.'); await until(() => ev('!!window.go'), '일 시작'); sh('input keyevent KEYCODE_SLEEP'); await wait(1500); await ev('window.go(),window.go=null,1'); await until(() => /맡기신 일의 결과가 나왔어요/.test(noti()), '결과 알림', 8000); assert.doesNotMatch(noti(), /여덟 시/, '알림에 내용을 싣지 않는다');
    sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await wait(1200); sh('am start -W -n app.mallo/.MainActivity'); await on(/버스는 여덟 시/); await until(() => !/맡기신 일의 결과가 나왔어요/.test(noti()), '열면 알림이 사라진다', 6000);
  });
  assert.deepEqual(await ev('said'), [], '톡백이 켜져 있는데 말로가 소리를 냈다'); console.log('전부 통과: 말로 목소리는 한 번도 나오지 않음');
} catch (e) { console.error('✖', e.message); process.exitCode = 1; } finally { ws?.close(); talkback(false); }
