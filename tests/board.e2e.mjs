// 톡백을 켠 (가상) 휴대폰에서 가전 버튼판: 그림 속 세탁기를 진짜 글자 읽기로 읽고, 화면을 손가락으로 짚어 버튼을 찾는다.
//   ANDROID_SERIAL=emulator-5580 node tests/board.e2e.mjs [이름]     (톡백이 있는 가상 폰. tests/panel.png는 지어낸 세탁기 그림)
import { execFileSync } from 'node:child_process'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const SERIAL = process.env.ANDROID_SERIAL ?? 'emulator-5580', PORT = 9500 + (+SERIAL.replace(/\D/g, '') % 400), only = process.argv[2] && new RegExp(process.argv[2]);
const A = `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`, adb = (...a) => execFileSync(A, ['-s', SERIAL, ...a], { encoding: 'utf8', maxBuffer: 1e8 }), sh = (c) => adb('shell', c).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
adb('install', '-r', new URL('../android/app/build/outputs/apk/full/debug/app-full-debug.apk', import.meta.url).pathname);
const focus = () => adb('logcat', '-d', '-v', 'raw', '-s', 'mallo:D').split('\n').filter((l) => l.startsWith('focus '));
const until = async (f, m, ms = 40000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`안 됨: ${m}\n${focus().slice(-8).map((x) => x.slice(0, 220)).join('\n')}`); await wait(200); } };
let from = 0; const on = (re) => until(() => focus().slice(from).find((l) => re.test(l)), `톡백 초점: ${re}`);
const talkback = (y) => { sh(`settings put secure enabled_accessibility_services ${y ? 'com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService:' : ''}app.mallo/app.mallo.Hands`); sh('settings put secure accessibility_enabled 1'); };
const mouse = (x, y, b) => adb('emu', 'event', 'mouse', `${Math.round(x)}`, `${Math.round(y)}`, '0', `${b}`);
const shot = (n) => { if (!process.env.SHOTS) return; fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.writeFileSync(`${process.env.SHOTS}/${n}.png`, execFileSync(A, ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { maxBuffer: 1e8 })); };
let bad = 0, ev, ws; const step = async (n, f) => { if (only && !only.test(n)) return; from = focus().length; const t = Date.now(); try { await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); } catch (e) { bad++; console.log(`✖ ${n}\n${e.message}`); shot(`실패-${bad}`); } };
try {
  sh('settings delete secure enabled_accessibility_services'); await wait(1500); // 붙어 있는 채로 앱을 지우면 고장 난 서비스로 남아 다시 붙지 않는다
  sh('pm clear app.mallo'); for (const p of ['RECORD_AUDIO', 'POST_NOTIFICATIONS', 'CAMERA']) sh(`pm grant app.mallo android.permission.${p}`);
  await wait(500); talkback(true); await wait(2500); adb('logcat', '-c'); sh('am start -W -n app.mallo/.MainActivity');
  const sock = await until(() => { const p = sh('pidof app.mallo || true').trim(); return p && sh('cat /proc/net/unix').match(new RegExp(`webview_devtools_remote_${p}\\b`))?.[0]; }, '통로'); adb('forward', `tcp:${PORT}`, `localabstract:${sock}`);
  const t = await until(async () => (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((x) => x.url.includes('/app/index.html')), '앱 화면');
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0; const w = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d); };
  ev = async (e) => { const r = (await new Promise((r) => { const id = ++n; w.set(id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })); })).result; if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result?.value; };
  const hear = (t) => ev(`mallo.hear(${JSON.stringify(t)}), 1`); await until(() => ev('!!window.mallo'), '두뇌'); await ev('mallo.autoListen=false,1'); await wait(1500);
  adb('push', new URL('./panel.png', import.meta.url).pathname, '/data/local/tmp/panel.png'); sh('run-as app.mallo cp /data/local/tmp/panel.png cache/panel.png'); await ev("mallo.platform.eyes.test('/data/user/0/app.mallo/cache/panel.png')");
  /** 화면의 그 버튼이 있는 자리(휴대폰 화면의 픽셀) */
  const spot = async (name) => { const r = await ev(`(()=>{const k=[...document.querySelectorAll('.keys button')].find((x)=>x.textContent===${JSON.stringify(name)});if(!k)return null;const q=k.getBoundingClientRect();return [q.left+q.width/2,q.top+q.height/2,devicePixelRatio,screen.height,innerHeight]})()`); if (!r) throw new Error(`${name} 칸이 없음`); const top = +sh('dumpsys window displays').match(/statusBars.*?frame=\[\d+,\d+\]\[\d+,(\d+)\]/)?.[1] || 0; return [r[0] * r[2], r[1] * r[2] + top]; };
  const touch = async (name) => { const [x, y] = await spot(name); mouse(x, y, 1); await wait(300); for (let i = 1; i < 7; i++) { mouse(x + i, y, 1); await wait(60); } mouse(x + 6, y, 0); await wait(300); }; // 진짜 손가락은 조금씩 움직인다. 한 점에 못 박힌 손은 톡백이 짚기로 보지 않는다
  await step('버튼을 읽어 저장하고, 다 들으신 뒤에 화면을 버튼판으로 바꾼다', async () => { await hear('세탁기 버튼 읽어 줘'); await on(/세탁기에서 버튼 이름 1\d개를 읽고 저장했어요/); await on(/focus app\.mallo (?!.*바뀌어요).*세탁기 버튼판/); await wait(600); shot('b1-pad'); assert.equal(await ev("document.getElementById('pad').hidden"), false); });
  await step('손가락으로 짚으면 톡백이 그 자리의 버튼 이름을 읽는다', async () => { for (const t of ['전원', '탈수', '통세척', '예약']) { from = focus().length; await touch(t); await on(new RegExp(`focus app\\.mallo \\| android\\.widget\\.Button ${t}$`)); }
    from = focus().length; const [x, y] = await spot('물온도'), [x2] = await spot('예약'); mouse(x, y, 1); await wait(300); for (let i = 0; i <= 24; i++) { mouse(x + ((x2 - x) * i) / 24, y, 1); await wait(70); } mouse(x2, y, 0); await on(/Button 예약$/); assert.deepEqual(focus().slice(from).map((l) => l.split('Button ')[1]).filter((t, i, l) => t !== l[i - 1]), ['물온도', '헹굼', '탈수', '예약'], '쓸고 지나가면 차례대로 읽는다'); });
  await step('두 번 탭하면 이웃을 말한다. 아무것도 켜지지 않는다', async () => { await touch('탈수'); const [x, y] = await spot('탈수'); for (let i = 0; i < 2; i++) { mouse(x, y, 1); mouse(x, y, 0); await wait(40); } await until(() => ev("document.getElementById('announce').textContent.includes('헹굼과 예약 사이')"), '이웃 말하기', 6000); });
  await step('어디냐고 물으시면 이웃으로 답하고, 톡백을 그 칸에 대 놓는다', async () => { await hear('급속 어디 있어'); await on(/급속은 .*이불|급속은 .*울\/섬세가 있어요/); await on(/focus app\.mallo \| android\.widget\.Button 급속$/); await wait(500); shot('b2-where'); assert.equal(await ev("document.querySelector('.keys .here')?.textContent"), '급속'); });
  await step('뒤로 가면 대화로 돌아간다', async () => { sh('input keyevent BACK'); await until(() => ev("!document.getElementById('chat').hidden"), '대화 화면', 6000); });
  await step('껐다 켜도 저장한 버튼판이 남아 있다', async () => { await hear('저장한 버튼판 뭐 있어'); await on(/저장한 버튼판이 1개 있어요\. 세탁기예요/); });
} catch (e) { bad++; console.error('✖', e.message); } finally { ws?.close(); talkback(false); adb('forward', '--remove', `tcp:${PORT}`); }
console.log(bad ? `실패 ${bad}` : '전부 통과'); process.exitCode = bad ? 1 : 0;
