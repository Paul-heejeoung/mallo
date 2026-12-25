// 메모장이 앞에 있을 때 답을 들려주는 방법을 하나씩 해 보고, 무엇이 앞에 오고 무엇이 들리는지 견준다. 윈도우에서만 돈다.
// 사용: node tests/nvda/compare/compare.mjs --nvda <NVDA 폴더> --electron <electron.exe> [--out 폴더]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Hands, Book, startNvda, notepad as openNotepad, wait } from '../win.mjs';
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; };
const out = path.resolve(arg('out') ?? 'nvda-compare'); fs.mkdirSync(out, { recursive: true });
const hands = new Hands(); await hands.ready; const env = await hands.do('env'); await hands.do('lock', { ms: 200000 });
const ear = await startNvda(path.resolve(arg('nvda')), out), book = new Book(out, ear, hands), rows = [];
const app = spawn(path.resolve(arg('electron')), [path.join(path.dirname(fileURLToPath(import.meta.url)), 'main.cjs')], { stdio: 'inherit' }); app.on('error', (e) => console.log('시험용 앱이 켜지지 않음', e));
const tell = async (o) => (await fetch('http://127.0.0.1:9444', { method: 'POST', body: JSON.stringify(o) })).json();
const notepad = async () => { for (let i = 0; i < 5; i++) { await hands.do('raise', { app: 'notepad' }); await wait(700); if (/notepad/i.test((await hands.front()).app)) return; } throw new Error('메모장을 앞으로 가져오지 못함'); };
const calm = () => ear.settle(Date.now(), { least: 300, quiet: 1200 });
const ASK = '지금은 오후 세 시 이십 분이에요.';
/** 답이 들린 때, 그 앞뒤의 군말, 앞에 온 창 */
function row(name, r, st, more = {}) {
  const i = r.heard.findIndex((h) => h.text.includes('세 시 이십')), h = r.heard[i];
  rows.push({ 방법: name, '앞 창': /notepad/i.test(r.front.app) ? '메모장 그대로' : `${r.front.title} [${r.front.app}]`, '답이 들림': !h ? '안 들림' : h.cut != null ? `끊김: ${h.cut}` : '끝까지', '몇 초 뒤': h ? (h.at / 1000).toFixed(1) : '', '앞에 붙은 말': (i < 0 ? r.heard : r.heard.slice(0, i)).map((x) => x.text).join(' / '), '뒤에 붙은 말': i < 0 ? '' : r.heard.slice(i + 1).map((x) => x.text).join(' / '), ...more }); void st;
}
try {
  book.say(`# 다른 프로그램이 앞에 있을 때 답을 들려주는 방법 견주기 (${new Date().toISOString()})\n${JSON.stringify(env)}\n앞 창 막는 시간: ${(await hands.do('env')).lockMs}`);
  for (let i = 0; i < 60; i++) { try { await tell({}); break; } catch { await wait(500); } }
  await openNotepad(hands); await calm();
  const names = { now: '지금 말로: 뒤에 있는 창에서 초점만 옮김', show: '(가) show()+focus()', focus: '(가) focus()만', steal: '(가) app.focus({steal:true})', top: '(가) 항상 위로 켰다가 끄고 focus()', topTop: '(가) 항상 위 + moveTop + focus()', restore: '(가) 최소화했다가 되돌리고 focus()', small: '(나) 작은 새 창에 답', smallDialog: '(나) 작은 새 창, 대화상자로', live: '(다) 라이브 영역(polite), 뒤 창', alert: '(다) role=alert, 뒤 창', ariaNotify: '(다) ariaNotify, 뒤 창', topLive: '(다) 항상 위 창의 라이브 영역', topAlert: '(다) 항상 위 창의 role=alert', topNotify: '(다) 항상 위 창의 ariaNotify', corner: '(다) 초점을 받지 않는 작은 판(항상 위)의 라이브 영역', toast: '(다) 윈도우 알림에 답을 실음' };
  book.head('1. 메모장에 글을 쓰다가 3초 뒤에 답이 도착할 때');
  for (const [way, name] of Object.entries(names)) {
    await tell({ reset: true }); await notepad(); await hands.key('end'); await hands.text('a'); await wait(3000); await calm(); let st;
    const r = await book.step(name, async () => { st = await tell({ way, text: ASK }); }, { least: 3000, soft: true }); book.say(`    앱이 본 것: ${JSON.stringify(st)}`); await book.shot(`1-${way}`);
    let gone = ''; if (!/notepad/i.test(r.front.app)) { const e = await book.step('  Esc로 돌아가기', () => hands.key('esc'), { least: 2000, soft: true }); gone = `${/notepad/i.test(e.front.app) ? '메모장으로' : e.front.title}: ${e.heard.map((x) => x.text).join(' / ')}`; }
    row(name, r, st, { 'Esc 뒤': gone });
  }
  book.head('2. 단축키를 누른 때와 답이 온 때');
  for (const [key, way, type, name] of [['none', 'show', false, '단축키만 누르고 3초 뒤에 show()+focus()'], ['none', 'show', true, '단축키를 누르고 메모장에 계속 쓰다가 3초 뒤에 show()+focus()'], ['none', 'small', false, '단축키만 누르고 3초 뒤에 작은 새 창'], ['none', 'small', true, '단축키를 누르고 메모장에 계속 쓰다가 3초 뒤에 작은 새 창'], ['show', 'now', false, '단축키를 누른 바로 그때 말로 창을 앞으로, 답은 3초 뒤'], ['small', null, false, '단축키를 누른 바로 그때 작은 창을 앞으로, 답은 3초 뒤 그 창에'], ['smallQuiet', null, false, '위와 같은데 작은 창에 글 없이']]) {
    await tell({ reset: true }); await tell({ key }); await notepad(); await hands.text('b'); await wait(1500); await calm();
    const k = await book.step(`${name}: 단축키`, () => hands.key('ctrl+shift+space'), { least: 2500, soft: true }); if (type) { await hands.text('cd'); await wait(500); } let st;
    const r = await book.step(`${name}: 답 도착`, async () => { st = way ? await tell({ way, text: ASK }) : await tell({ small: ASK }); }, { least: 3000, soft: true }); book.say(`    앱이 본 것: ${JSON.stringify(st)}`); await book.shot(`2-${key}-${way}-${type}`);
    let gone = ''; if (!/notepad/i.test(r.front.app)) { const e = await book.step('  Esc로 돌아가기', () => hands.key('esc'), { least: 2000, soft: true }); gone = `${/notepad/i.test(e.front.app) ? '메모장으로' : e.front.title}: ${e.heard.map((x) => x.text).join(' / ')}`; }
    row(name, r, st, { '단축키 때 들린 말': k.heard.map((x) => x.text).join(' / '), 'Esc 뒤': gone });
  }
  book.head('3. 말로 창에서 메모장으로 돌아가는 방법');
  for (const leave of ['blur', 'minimize', 'hide']) {
    await tell({ reset: true }); await tell({ key: 'show', leave }); await notepad(); await hands.key('home'); await wait(1200); await calm(); await hands.key('ctrl+shift+space'); await wait(1500); await tell({ way: 'now', text: ASK }); await wait(500); await calm();
    await book.step(`Esc를 ${leave}로`, () => hands.key('esc'), { least: 2000, soft: true }); await book.step('  메모장에 이어서 쓰기', () => hands.text('z'), { soft: true });
  }
  book.head('한눈에'); for (const r of rows) book.say(`- ${Object.entries(r).filter(([, v]) => v !== '').map(([k, v]) => `${k}: ${v}`).join(' | ')}`); fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; await book.shot('error'); } finally { ear.quit(); app.kill(); hands.close(); }
