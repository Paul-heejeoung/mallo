// 설치된 앱을 새 사용자 상태로 켜서, 이 컴퓨터의 클로드로 잇고 진짜 일을 시킨다. 소리는 내지 않는다.
// 사용: node tests/installed.e2e.mjs [앱 실행 파일] ["부탁"]
import { _electron } from 'playwright'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const exe = process.argv[2] ?? '/Applications/Mallo.app/Contents/MacOS/Mallo'; const want = process.argv[3] ?? '내일 아침 서울에서 부산 가는 KTX 시간 알려 줘';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-i-')); fs.writeFileSync(path.join(dir, 'mallo.json'), JSON.stringify({ plain: { devClaude: true }, secret: {} }));
const app = await _electron.launch({ executablePath: exe, args: [`--user-data-dir=${dir}`] }); const page = await app.firstWindow(); const t0 = Date.now();
await page.evaluate(() => { window.__said = []; speechSynthesis.cancel(); speechSynthesis.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend?.(), 20); }; });
let n = 0; const flush = async () => { const a = await page.evaluate(() => window.__said); for (; n < a.length; n++) console.log(`${((Date.now() - t0) / 1000).toFixed(1)}초  말로: ${a[n]}`); return a; };
const said = async (re, ms = 20000) => { const t = Date.now(); for (;;) { const a = await flush(); if (a.some((s) => re.test(s))) return; if (Date.now() - t > ms) throw new Error(`못 들음: ${re}`); await new Promise((r) => setTimeout(r, 200)); } };
const press = async (name) => { console.log(`       나: ${name}`); await page.getByRole('button', { name, exact: true }).click({ timeout: 15000 }); };
try {
  await press('괜찮아요'); await said(/해 보세요/); await page.getByLabel('메시지 입력').fill('AI 연결해 줘'); await page.keyboard.press('Enter'); await said(/클로드가 설치되어/); await press('네'); await said(/연결됐어요|연결했어요|^됐어요/, 60000);
  await new Promise((r) => setTimeout(r, 1500)); console.log(`       나: ${want}`); const before = (await flush()).length; await page.getByLabel('메시지 입력').fill(want); await page.keyboard.press('Enter');
  const t = Date.now(); let last = 0, count = before; while (Date.now() - t < 100000) { const a = await flush(); if (a.length !== count) { count = a.length; last = Date.now(); } const st = await page.evaluate(() => document.documentElement.dataset.state); if (last && Date.now() - last > 4000 && !/work|busy|think/.test(st ?? '')) break; await new Promise((r) => setTimeout(r, 300)); }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/installed.png` });
} catch (e) { console.log('✖', e.message); process.exitCode = 1; } finally { await app.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
