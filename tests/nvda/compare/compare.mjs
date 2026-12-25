// 메모장이 앞에 있을 때 답을 들려주는 방법을 하나씩 해 보고, 무엇이 앞에 오고 무엇이 들리는지 견준다. 윈도우에서만 돈다.
// 사용: node tests/nvda/compare/compare.mjs --nvda <NVDA 폴더> --electron <electron.exe> [--dll <nvdaControllerClient.dll>] [--out 폴더]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Hands, Book, startNvda, notepad as openNotepad, wait } from '../win.mjs';
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; };
const out = path.resolve(arg('out') ?? 'nvda-compare'); fs.mkdirSync(out, { recursive: true });
const hands = new Hands(); await hands.ready; const env = await hands.do('env'); await hands.do('lock', { ms: 200000 }); // 보통 윈도우의 값
const ear = await startNvda(path.resolve(arg('nvda')), out), book = new Book(out, ear, hands), rows = [];
const app = spawn(path.resolve(arg('electron')), [path.join(path.dirname(fileURLToPath(import.meta.url)), 'main.cjs')], { stdio: 'inherit' }); app.on('error', (e) => console.log('시험용 앱이 켜지지 않음', e));
const tell = async (o) => (await fetch('http://127.0.0.1:9444', { method: 'POST', body: JSON.stringify(o) })).json();
const inNotepad = (f) => /notepad/i.test(f.app), calm = () => ear.settle(Date.now(), { least: 300, quiet: 1200 });
const notepad = async () => { for (let i = 0; i < 5; i++) { await hands.do('raise', { app: 'notepad' }); await wait(700); if (inNotepad(await hands.front())) return; } throw new Error('메모장을 앞으로 가져오지 못함'); };
const written = () => hands.do('written', { app: 'notepad' }).then((t) => t.replace(/\s+$/, '')).catch((e) => `(못 읽음: ${e.message})`);
/** 사람이 치는 것처럼 진짜 글자 키를 누른다. NVDA가 웹 글을 읽는 중이라고 여기면 이 키를 가로챈다 */
const type = async (s) => { const from = Date.now(); for (const c of s) { await hands.key(c); await wait(60); } hands.typed.push([from, Date.now() + 150]); };
const ASK = '지금은 오후 세 시 이십 분이에요.', says = (r) => r.heard.map((x) => x.text).join(' / ');
/** 답이 도착한 뒤를 적는다: 들렸는지, 그 앞뒤의 말, 그대로 이어서 쓰면 글자가 어디로 가는지, Esc로 돌아가는지 */
async function after(name, r, st, more = {}) {
  book.say(`    앱이 본 것: ${JSON.stringify(st)}`);
  const i = r.heard.findIndex((h) => h.text.includes('세 시 이십')), h = r.heard[i], real = inNotepad(r.front) ? '메모장 그대로' : `${r.front.title} [${r.front.app}]`, nvda = r.focus?.app === 'electron' ? '말로' : '메모장'; let trap = '', gone = '';
  if (inNotepad(r.front) && nvda === '말로') { // 윈도우의 앞 창은 메모장인데 NVDA는 말로를 읽고 있다
    const a = await written(), t = await book.step('  그대로 메모장에 hello 치기', () => type('hello'), { least: 1500, soft: true }), b = await written(), e = await book.step('  Esc', () => hands.key('esc'), { least: 1500, soft: true }), s = await tell({});
    trap = `메모장의 글 "${a}" -> "${b}", 들린 말: ${says(t) || '없음'}, Esc 뒤 NVDA 초점: ${e.focus?.app}`; book.say(`    ${trap}\n    앱이 받은 키: ${JSON.stringify(s.events)}`);
  }
  if (!inNotepad(r.front)) {
    const e = await book.step('  Esc로 돌아가기', () => hands.key('esc'), { least: 2000, soft: true }), s = await tell({}), a = await written(); await type('k'); await wait(400); const b = await written();
    gone = `${inNotepad(e.front) ? '메모장으로' : `못 돌아감(${e.front.title} [${e.front.app}])`}, 들린 말: ${says(e) || '없음'}, 이어서 k를 치면 "${a}" -> "${b}"`; book.say(`    ${gone}\n    앱이 받은 키: ${JSON.stringify(s.events)}`);
  }
  rows.push({ 방법: name, '진짜 앞 창': real, 'NVDA가 여기는 초점': nvda, '답이 들림': !h ? '안 들림' : h.cut != null ? `끊김: ${h.cut}` : '끝까지', '몇 초 뒤': h ? (h.at / 1000).toFixed(1) : '', '앞에 붙은 말': (i < 0 ? r.heard : r.heard.slice(0, i)).map((x) => x.text).join(' / '), '뒤에 붙은 말': i < 0 ? '' : r.heard.slice(i + 1).map((x) => x.text).join(' / '), '그대로 이어서 치면': trap, 'Esc 뒤': gone, ...more });
}
/** 한 가지를 해 본다. before: 답이 오기 전에 메모장에서 한 일, way: 답이 도착해서 앱이 하는 일 */
async function go(name, way, before) {
  await tell({ reset: true }); await notepad(); const more = await before(); let st;
  const r = await book.step(name, async () => { st = await way(); }, { least: 3000, soft: true }); await book.shot(`${rows.length + 1}`); await after(name, r, st, more);
}
/** 답이 오기 전: 메모장에 글을 쓰고 3초 쉰다 */
const typing = async () => { await hands.key('end'); await type('a'); await wait(3000); await calm(); return {}; };
/** 답이 오기 전: 단축키를 누른다. key: 그 순간 앱이 할 일, min: 앱을 최소화해 둔 채, more: 이어서 메모장에 치는 글 */
const hotkey = ({ key = 'none', min = false, more = '' } = {}) => async () => {
  if (min) { await tell({ min }); await notepad(); } await tell({ key }); await wait(800); await calm();
  const k = await book.step(`단축키 누르기 (앱은 그 순간: ${key})`, () => hands.key('ctrl+shift+space'), { least: 2500, soft: true }); if (more) { await type(more); await wait(500); } return k.heard.length ? { '단축키 때 들린 말': says(k) } : {};
};
const arrive = (way) => () => tell({ way, text: ASK });
try {
  book.say(`# 다른 프로그램이 앞에 있을 때 답을 들려주는 방법 견주기 (${new Date().toISOString()})\n${JSON.stringify(env)}\n앞 창 막는 시간: ${(await hands.do('env')).lockMs}`);
  for (let i = 0; i < 60; i++) { try { await tell({}); break; } catch { await wait(500); } }
  await book.step('시험용 앱을 한 번 읽게 두기', () => hands.do('raise', { app: 'electron' }), { least: 5000, soft: true }); await openNotepad(hands); await calm();

  book.head('1. 단축키 없이, 메모장에 글을 쓰고 3초 뒤에 답이 도착할 때');
  for (const [w, name] of Object.entries({ now: '지금 말로: 뒤에 있는 창에서 초점만 옮김', show: '(가) show()+focus()', steal: '(가) app.focus({steal:true})', top: '(가) 항상 위로 켰다가 끄고 focus()', topTop: '(가) 항상 위 + moveTop + focus()', restore: '(가) 최소화했다가 되돌리고 focus()', small: '(나) 작은 새 창(항상 위)', smallPlain: '(나) 작은 새 창(항상 위 아님)', smallDialog: '(나) 작은 새 창, 대화상자로', live: '(다) 라이브 영역(polite), 뒤 창', alert: '(다) role=alert, 뒤 창', ariaNotify: '(다) ariaNotify, 뒤 창', topLive: '(다) 항상 위 창의 라이브 영역', topAlert: '(다) 항상 위 창의 role=alert', topNotify: '(다) 항상 위 창의 ariaNotify', corner: '(다) 초점을 받지 않는 작은 판(항상 위)의 라이브 영역' })) await go(name, arrive(w), typing);

  book.head('2. 단축키를 누르고 3초 뒤에 답이 도착할 때');
  for (const [w, name] of Object.entries({ show: '(가) 답이 올 때 창을 앞으로, 바로 답', showThenWait: '(가) 답이 올 때 창을 앞으로, 1.5초 뒤 답', answerThenShow: '(가) 답을 올린 뒤 창을 앞으로', answerThenRestore: '(가) 답을 올린 뒤 최소화했다가 되돌리기', small: '(나) 작은 새 창(항상 위)', smallPlain: '(나) 작은 새 창(항상 위 아님)', smallReady: '(나) 답을 담아 연 작은 새 창(항상 위 아님)' })) await go(`단축키만 누름, ${name}`, arrive(w), hotkey());
  for (const [w, name] of Object.entries({ show: '(가) show()+focus()', restore: '(가) 최소화했다가 되돌리고 focus()', smallPlain: '(나) 작은 새 창(항상 위 아님)' })) await go(`단축키를 누르고 메모장에 계속 씀, ${name}`, arrive(w), hotkey({ more: 'cd' }));
  await go('단축키를 누른 그때 말로 창을 앞으로(초점은 앞의 답), 답은 3초 뒤', arrive('now'), hotkey({ key: 'show' }));
  await go('단축키를 누른 그때 말로 창을 앞으로(초점은 짧은 단추), 답은 3초 뒤', arrive('now'), hotkey({ key: 'showShort' }));
  await go('위와 같은데 말로를 최소화해 둔 채', arrive('now'), hotkey({ key: 'showShort', min: true }));
  await go('단축키를 누른 그때 작은 창을 앞으로(글 "듣고 있어요."), 답은 3초 뒤 그 창에', () => tell({ small: ASK }), hotkey({ key: 'small' }));

  if (arg('dll')) {
    book.head('3. NVDA가 공식으로 내주는 통로로 대신 말해 달라고 하기 (NVDA에서만 된다)');
    await go('메모장이 앞일 때 NVDA에게 답을 읽어 달라고 함', async () => ({ 돌려받은값: await hands.do('nvda', { dll: path.resolve(arg('dll')), text: ASK }) }), typing);
    const a = await written(); await book.step('  이어서 메모장에 hello 치기', () => type('hello'), { least: 1500, soft: true }); book.say(`    메모장의 글 "${a}" -> "${await written()}"`);
  }

  book.head('4. 말로 창에서 메모장으로 돌아가는 방법');
  for (const leave of ['blur', 'minimize', 'hide']) {
    await tell({ reset: true }); await tell({ key: 'show', leave }); await notepad(); await hands.key('end'); await wait(1200); await calm(); await hands.key('ctrl+shift+space'); await wait(1500); await tell({ way: 'now', text: ASK }); await wait(500); await calm();
    await book.step(`Esc를 ${leave}로`, () => hands.key('esc'), { least: 2000, soft: true }); const a = await written(); await type('z'); await wait(400); book.say(`    메모장에 이어서 z: "${a}" -> "${await written()}"`);
    await book.step(`  다시 단축키로 부르기(${leave} 뒤)`, () => hands.key('ctrl+shift+space'), { least: 2500, soft: true });
  }
} catch (e) { book.say(`✖ ${e.stack}`); process.exitCode = 1; await book.shot('error'); } finally {
  book.head('한눈에'); for (const r of rows) book.say(`- ${Object.entries(r).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}: ${v}`).join(' | ')}`); fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
  ear.quit(); app.kill(); hands.close();
}
