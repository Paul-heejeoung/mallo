// 진짜 스크린 리더(NVDA)로 홈페이지를 처음부터 읽어, 들리는 말을 그대로 적는다. 윈도우에서만 돈다.
import { nvda } from '@guidepup/guidepup'; import { chromium } from 'playwright'; import fs from 'node:fs';
const U = process.env.SITE, out = []; const b = await chromium.launch({ channel: 'chrome', headless: false }); const p = await (await b.newContext({ locale: 'ko-KR', viewport: null })).newPage();
await nvda.start();
async function read(path, steps) {
  await p.goto(U + path); await p.bringToFront(); await p.waitForTimeout(3500); await p.mouse.click(5, 300); await nvda.clearSpokenPhraseLog(); await nvda.press('Control+Home');
  let same = 0, prev = ''; for (let i = 0; i < steps && same < 3; i++) { await nvda.next(); const t = await nvda.lastSpokenPhrase(); same = t === prev ? same + 1 : 0; prev = t; }
  out.push(`\n===== ${path || 'index'} 처음부터 =====`, ...(await nvda.spokenPhraseLog()));
}
async function keys(path, name, key, n) {
  await p.goto(U + path); await p.bringToFront(); await p.waitForTimeout(3000); await p.mouse.click(5, 300); await nvda.clearSpokenPhraseLog(); await nvda.press('Control+Home');
  for (let i = 0; i < n; i++) await nvda.press(key); out.push(`\n===== ${path || 'index'} ${name} =====`, ...(await nvda.spokenPhraseLog()));
}
try { await keys('', '제목만 건너뛰기(H)', 'h', 12); await keys('', '탭으로 이동', 'Tab', 14); await read('', 110); await read('install.html', 90); }
catch (e) { out.push(`오류: ${e.stack}`); process.exitCode = 1; }
finally { fs.writeFileSync('nvda.txt', out.join('\n')); console.log(out.join('\n')); await nvda.stop().catch(() => {}); await b.close().catch(() => {}); }
