// 인공지능을 잇지 않은 새 사용자가 무료 기능만 쓰는 경우. 진짜 날씨와 새 소식을 받는다. 소리는 내지 않는다.
// 사용: node tests/free.e2e.mjs [앱 실행 파일]
import { _electron } from 'playwright'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const exe = process.argv[2] ?? '/Applications/Mallo.app/Contents/MacOS/Mallo', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-f-'));
const app = await _electron.launch({ executablePath: exe, args: [`--user-data-dir=${dir}`] }), page = await app.firstWindow(); let bad = 0;
await page.evaluate(() => { window.__said = []; speechSynthesis.cancel(); speechSynthesis.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend?.(), 10); }; });
const said = () => page.evaluate(() => window.__said);
const wait = async (re, from, ms = 15000) => { const t = Date.now(); for (;;) { const a = (await said()).slice(from); if (a.some((s) => re.test(s))) return a; if (Date.now() - t > ms) return Object.assign(a, { miss: true }); await new Promise((r) => setTimeout(r, 150)); } };
const ask = async (text, re) => { const from = (await said()).length, t = Date.now(); await page.getByLabel('글자로 시키기').fill(text); await page.keyboard.press('Enter'); const a = await wait(re, from); if (a.miss) bad++; console.log(`${a.miss ? '✖' : '✔'} ${text} (${((Date.now() - t) / 1000).toFixed(1)}초) → ${a.join(' / ').slice(0, 170)}`); };
try {
  await wait(/빠르기가 괜찮/, 0); await page.getByRole('button', { name: '괜찮아요', exact: true }).click(); await wait(/연습해 볼까요/, 0); await page.getByRole('button', { name: '아니요', exact: true }).click(); await wait(/이어 볼까요/, 0); await page.getByRole('button', { name: '아니요', exact: true }).click(); await new Promise((r) => setTimeout(r, 1200));
  await ask('지금 몇 시야', /시 \d+분|시예요|시이에요/); await ask('서울 날씨 알려 줘', /도/); await ask('뉴스 읽어 줘', /새 소식 \d+가지/); await ask('짧게 말해 줘', /짧게/); await ask('계산기 열어 줘', /계산기를 열었어요/); await ask('기차표 찾아 줘', /큰 인공지능/);
} finally { await app.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
if (bad) process.exit(1);
