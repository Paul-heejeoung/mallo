// 진짜 AI로 일을 시켜 보는 손 시험. 예: node tests/real-agent.mjs "내일 부산 가는 기차 찾아 줘"
// 진짜 홈페이지를 누르므로, 답을 정해 주지 않은 네/아니요 물음에는 아니요라고 한다. 네가 필요하면 차례대로 적는다: node tests/real-agent.mjs "..." "네"
import { _electron } from 'playwright'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [q, ...answers] = process.argv.slice(2); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-real-'));
fs.writeFileSync(path.join(dir, 'mallo.json'), JSON.stringify({ plain: { welcomed: true, devClaude: true, ai: { provider: 'local', tier: process.env.TIER ?? 'normal' }, about: process.env.ABOUT ?? '' }, secret: {} }));
const app = await _electron.launch({ args: ['.'], env: { ...process.env, MALLO_TEST: '1', MALLO_DATA: dir } }); const page = await app.firstWindow(); const t0 = Date.now(); const el = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5);
await page.waitForFunction(() => window.mallo?.ai);
await page.exposeFunction('note', (s) => console.log(el(), s));
await page.evaluate(() => { mallo.on((e) => { if (['say', 'result', 'user'].includes(e.type)) note(`${e.type === 'user' ? '사용자' : '말로'}: ${e.text}`); if (e.type === 'state' && e.state === 'working') note(`  … ${e.label}`); }); const P = window.mallo.platform; const c = P.localClaude.chat; P.localClaude.chat = async (o) => { const r = await c(o); note(`    [도구] ${r.tool_calls ? `${r.tool_calls[0].function.name} ${r.tool_calls[0].function.arguments.slice(0, 260)}` : r.content?.slice(0, 200)}`); return r; }; });
page.evaluate((q) => mallo.hear(q), q).catch(() => {}); let i = 0;
const end = Date.now() + (+process.env.MAX || 100) * 1000;
while (Date.now() < end) { await new Promise((r) => setTimeout(r, 400)); const s = await page.evaluate(() => ({ p: mallo.pending?.question, h: mallo.pending?.hint, b: !!mallo.busy })); if (s.p && i > 12) break; if (s.p) { await new Promise((r) => setTimeout(r, 300)); const a = answers[i++] ?? (s.h === '네, 아니요' ? '아니요' : '알아서 해 줘'); await page.evaluate((a) => { mallo.hear(a); }, a); } else if (!s.b) break; }
for (let k = 0; k < 6 && await page.evaluate(() => mallo.speaker.deck && mallo.speaker.deck.at < mallo.speaker.deck.items.length - 1); k++) await page.evaluate(() => mallo.hear('다음'));
await app.close();
