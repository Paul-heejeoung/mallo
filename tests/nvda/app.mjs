// 말로 컴퓨터판을 진짜 NVDA로, 키보드만으로 써 보고 들리는 말을 그대로 적는다. 윈도우에서만 돈다.
// 사용: node tests/nvda/app.mjs --nvda <NVDA 폴더> (--installer <설치 파일> | --source) [--out 폴더] [--only first,ask,...]
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { Hands, Book, startNvda, inside, run, wait } from './win.mjs';
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]?.startsWith('--') ? true : process.argv[i + 1] ?? true; };
const out = path.resolve(arg('out') ?? 'nvda-out'); fs.mkdirSync(out, { recursive: true }); const only = arg('only')?.split(','); const want = (k) => !only || only.includes(k);
const ps = (c) => execFileSync('pwsh', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).trim();
const hands = new Hands(); await hands.ready;
const env = await hands.do('env'); await hands.do('lock', { ms: 200000 }); // 보통 윈도우의 값. 다른 창이 앞으로 끼어들지 못하게 막는 시간
const ear = await startNvda(path.resolve(arg('nvda')), out), book = new Book(out, ear, hands), { step } = { step: book.step.bind(book) };
const PORT = 9333; let app;
try {
  book.say(`# NVDA로 말로 써 보기 (${new Date().toISOString()})\n${JSON.stringify(env)}\n앞 창 막는 시간: ${(await hands.do('env')).lockMs}`);
  await step('NVDA를 켰을 때', null, { least: 4000 });
  await step('메모장 열기', () => run(hands, 'notepad'), { least: 4000 });
  await step('메모장에 쓰기', () => hands.text('abc'));
  if (arg('installer')) {
    book.head('설치하고 처음 켜기');
    await step('설치 파일 실행', async () => { await run(hands, path.resolve(arg('installer'))); for (let i = 0; i < 180; i++) { if (ear.since(0).some((e) => e.k === '초점' && /mallo|말로/i.test(e.app))) break; await wait(500); } }, { least: 20000, quiet: 6000, most: 180000 });
    await book.shot('first');
    book.say(JSON.stringify(await hands.do('windows')));
  }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; await book.shot('error'); } finally { ear.quit(); hands.close(); }
