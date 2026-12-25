// 톡백을 켠 (가상) 휴대폰에서 "버튼에 대 놓기": 다른 앱의 버튼으로 톡백이 가서 머물고, 두 번 탭은 사람이 한다. 말로는 누르지 않는다.
//   ANDROID_SERIAL=emulator-5580 node tests/aim.e2e.mjs [이름]     (톡백이 있는 가상 폰. 시험용 앱 둘은 여기서 깐다)
import { execFileSync } from 'node:child_process'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const SERIAL = process.env.ANDROID_SERIAL ?? 'emulator-5580', PORT = 9000 + (+SERIAL.replace(/\D/g, '') % 1000), only = process.argv[2] && new RegExp(process.argv[2]);
const A = `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`, adb = (...a) => execFileSync(A, ['-s', SERIAL, ...a], { encoding: 'utf8', maxBuffer: 1e8 }), sh = (c) => adb('shell', c).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const x of ['app/build/outputs/apk/full/debug/app-full-debug.apk', 'fakechat/build/outputs/apk/debug/fakechat-debug.apk']) adb('install', '-r', new URL('../android/' + x, import.meta.url).pathname);
const log = (tag) => adb('logcat', '-d', '-v', 'raw', '-s', tag).split('\n'), focus = () => log('mallo:D').filter((l) => /^focus |^aim |^leave |^mark|^reader |^quiet |^land /.test(l)), pressed = () => log('fakechat:I').filter((l) => l.startsWith('PRESS '));
const until = async (f, m, ms = 30000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}\n${focus().slice(-10).map((x) => x.slice(0, 220)).join('\n')}`); await wait(200); } };
let from = 0; const on = (re) => until(() => focus().slice(from).find((l) => re.test(l)), `톡백 초점: ${re}`), last = () => focus().filter((l) => l.startsWith('focus ')).at(-1);
const talkback = (y) => { sh(`settings put secure enabled_accessibility_services ${y ? 'com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService:' : ''}app.mallo/app.mallo.Hands`); sh('settings put secure accessibility_enabled 1'); };
const show = async (k) => { sh(`am start -W -n com.kakao.talk/app.mallo.fakechat.Main --es show ${k} -f 0x10008000`); await wait(1200); };
const tap2 = async (x = 540, y = 1300) => { for (let i = 0; i < 2; i++) { for (const b of [1, 0]) adb('emu', 'event', 'mouse', `${x}`, `${y}`, '0', `${b}`); await wait(30); } }; // 진짜 손가락처럼 톡백을 거쳐 간다
const shot = (n) => { if (!process.env.SHOTS) return; fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.writeFileSync(`${process.env.SHOTS}/${n}.png`, execFileSync(A, ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { maxBuffer: 1e8 })); };
let bad = 0, ev, ws; const step = async (n, f) => { if (only && !only.test(n)) return; if (ev) { await ev('mallo.stop(),1'); await wait(400); } from = focus().length; const t = Date.now(); try { await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); } catch (e) { bad++; console.log(`✖ ${n}\n${e.message}`); } };
try {
  sh('settings delete secure enabled_accessibility_services'); await wait(1500); // 붙어 있는 채로 앱을 지우면 고장 난 서비스로 남아 다시 붙지 않는다
  sh('pm clear app.mallo'); for (const p of ['RECORD_AUDIO', 'POST_NOTIFICATIONS', 'CAMERA']) sh(`pm grant app.mallo android.permission.${p}`);
  await wait(500); talkback(true); await wait(2500); adb('logcat', '-c'); sh('am start -W -n app.mallo/.MainActivity');
  const sock = await until(() => { const p = sh('pidof app.mallo || true').trim(); return p && sh('cat /proc/net/unix').match(new RegExp(`webview_devtools_remote_${p}\\b`))?.[0]; }, '통로'); adb('forward', `tcp:${PORT}`, `localabstract:${sock}`);
  const t = await until(async () => (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((x) => x.url.includes('/app/index.html')), '앱 화면');
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0; const w = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d); };
  ev = async (e) => { const r = (await new Promise((r) => { const id = ++n; w.set(id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })); })).result; if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result?.value; };
  const hear = (t) => ev(`mallo.hear(${JSON.stringify(t)}), 1`); await until(() => ev('!!window.mallo'), '두뇌'); await ev('mallo.autoListen=false,1'); await ev('mallo.gate.confirm("alone",{headphones:false,name:""}),1'); await wait(1500);
  const stays = async (re) => { await wait(2500); assert.match(last(), re, `머물지 않음:\n${focus().slice(-8).map((x) => x.slice(0, 220)).join('\n')}`); };
  await step('안 보이는 결제 버튼을 내려서 찾아, 톡백이 가서 머문다', async () => { await show('shop'); from = focus().length; await hear('결제 버튼 어디 있어'); await on(/아래에서 결제하기 버튼을 찾았어요\. 총 결제 금액 102,000원이라고 적혀 있어요/); await on(/focus com\.kakao\.talk .*결제하기/); await stays(/결제하기/); assert.deepEqual(pressed(), []); shot('1-pay'); });
  await step('두 번 탭하면 그 버튼이 눌린다', async () => { await tap2(); await until(() => pressed().includes('PRESS PAY'), '눌림', 6000); });
  await step('말로를 열고 물으셔도 쓰시던 앱으로 돌아가서 찾는다', async () => { await show('shop'); sh('am start -W -n app.mallo/.MainActivity'); await wait(1500); from = focus().length; await hear('쿠폰 적용 버튼 어디 있어'); await on(/쿠폰 적용 버튼을 찾았어요/); await on(/focus com\.kakao\.talk .*쿠폰 적용/); await stays(/쿠폰 적용/); });
  await step('그림뿐인 앱: 읽히는 버튼을 얹어 거기로 옮기고, 두 번 탭하면 그 자리가 눌린다', async () => { await show('home'); from = focus().length; await hear('거실 에어컨 버튼 어디 있어'); await on(/거실 에어컨/); await on(/focus app\.mallo .*Button 거실 에어컨/); await wait(1500); assert.match(last(), /Button 거실 에어컨/); shot('3-stand'); await tap2(); await until(() => log('fakechat:I').some((l) => /^TOUCH \d+,(2[2-9]|3[0-8])$/.test(l.trim())), '그 자리가 눌림', 6000); });
  await step('없는 버튼이면 없다고 하고 비슷한 것을 권한다', async () => { await show('shop'); from = focus().length; await hear('배송지 삭제 버튼 어디 있어'); await on(/찾지 못했어요/); });
  await step('이름표 없는 버튼: 짐작이라고 말하고 옮긴다', async () => { await show('shop'); from = focus().length; await hear('장바구니 버튼 찾아 줘'); await on(/이름표가 없는 버튼인데, 아마 장바구니예요/); await on(/focus com\.kakao\.talk .*ImageButton/); await stays(/ImageButton/); shot('2-cart'); });
  await step('이 버튼 뭐야: 톡백이 머문 자리를 답하고 거기로 돌려놓는다', async () => { await hear('이 버튼 뭐야'); await on(/이름표가 없는 버튼이에요\. 아마 장바구니예요/); await on(/focus com\.kakao\.talk .*ImageButton/); await tap2(); await until(() => pressed().at(-1) === 'PRESS CART', '눌림', 6000); });
  await step('이름표도 단서도 없는 광고 닫기: 자리로 짐작했다고 말하고 옮긴다', async () => { await show('ad'); from = focus().length; await hear('광고 닫는 버튼 어디 있어'); await on(/이름표가 없는 작은 버튼이 .*왼쪽에 있어요\. 자리로 보아 닫기일 수 있어요/); await on(/focus com\.kakao\.talk .*ImageView/); await tap2(); await until(() => pressed().at(-1) === 'PRESS CLOSE', '눌림', 6000); });
  await step('결제하기 눌러 줘: 누르지 않고 대 놓는다', async () => { await show('shop'); from = focus().length; const n = pressed().length; await hear('결제하기 눌러 줘'); await on(/돈이 나갈 수 있어서 제가 누르지 않아요/); await on(/focus com\.kakao\.talk .*결제하기/); await stays(/결제하기/); assert.equal(pressed().length, n); });
  await step('톡백 없이 보시는 분께는 테두리를 두른다', async () => { talkback(false); await wait(1800); await show('shop'); await hear('쿠폰 적용 버튼 어디 있어'); await until(() => /말로 표시/.test(sh('dumpsys window windows')), '테두리'); await wait(300); shot('4-frame'); assert.ok(!pressed().slice(-1).includes('PRESS COUPON')); });
  await step('버튼을 누르시거나 버튼이 사라지면 테두리도 함께 사라진다', async () => {
    const ring = () => /말로 표시/.test(sh('dumpsys window windows')), page = async (box) => { sh(`am start -S -W -n com.kakao.talk/app.mallo.fakechat.Main --es show page --es html ${Buffer.from(`<body style="margin:0;font-size:24px"><div id="b"><p style="margin-top:300px">오늘의 이벤트</p><button style="font-size:24px;padding:20px" ${box}>이벤트 닫기</button></div><p>아래 글</p>`).toString('base64')}`); await wait(1500); await hear('이벤트 닫기 버튼 어디 있어'); await until(ring, '테두리'); }; talkback(false); await wait(1200);
    // 투명하게만 숨기는 광고: 화면 목록에는 그대로 남아 있다
    await page('onclick="this.parentNode.style.opacity=0"'); await wait(2500); assert.ok(ring(), '가만히 두면 테두리는 그대로 있다');
    const b = sh('uiautomator dump /sdcard/m.xml >/dev/null; cat /sdcard/m.xml; rm -f /sdcard/m.xml').match(/text="이벤트 닫기"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); await until(() => !ring(), '누르셨으니 테두리도 사라진다', 4000);
    // 버튼이 아닌 곳을 만지셨을 때: 빗맞으셨을 수 있어 조금 두었다가 치운다
    await page('data-x="1"'); await until(() => ev('!mallo.busy'), '말을 마침', 20000); await wait(500); sh('input tap 540 2150'); await wait(2000); assert.ok(ring(), '빗맞으셨을 때 바로 치우지 않는다'); await until(() => !ring(), '만지신 뒤에는 오래 남지 않는다', 5000);
    // 저절로 사라지는 창
    await page('><script>setTimeout(()=>document.getElementById("b").style.display="none",9000)</script><i hidden'); await until(() => !ring(), '버튼이 사라졌으니 테두리도 사라진다', 14000);
  });
} catch (e) { bad++; console.error('✖', e.message); } finally { ws?.close(); talkback(false); adb('forward', '--remove', `tcp:${PORT}`); }
console.log(bad ? `실패 ${bad}` : '전부 통과'); process.exitCode = bad ? 1 : 0;
