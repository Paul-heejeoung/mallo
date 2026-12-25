// 맥의 손을 진짜 창에서 써 본다. 화면이 풀려 있고 손쉬운 사용이 허락된 맥에서만 된다(깃허브의 맥 컴퓨터).
import { spawn, execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import readline from 'node:readline'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import http from 'node:http';
const [hands, win] = [process.argv[2] ?? 'build/hands/mallo-hands', process.argv[3] ?? 'build/hands-window'], wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 시험 맥에서는 프로그램을 처음 여는 데 몇 분이 걸리기도 한다. 어디서 멈췄는지 알 수 있게 무엇이든 시간을 정해 두고 한다
const sh = (c, a, o = {}) => { const t = Date.now(); try { return execFileSync(c, a, { timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'], ...o }); } finally { if (Date.now() - t > 3000) console.log(`   (${path.basename(c)} ${a.join(' ').slice(0, 60)} ${Date.now() - t}ms)`); } };
const kids = []; const lines = (p, f) => readline.createInterface({ input: p.stdout }).on('line', f);
function start(...args) {
  const p = spawn(hands, args, { stdio: ['pipe', 'pipe', 'inherit'] }), q = new Map(); let n = 0; kids.push(p); lines(p, (l) => { const o = JSON.parse(l); q.get(o.id)?.(o); });
  const raw = (o) => new Promise((r, no) => { const id = ++n, t = setTimeout(() => no(new Error(`20초 동안 답이 없음: ${JSON.stringify(o)}`)), 20000); q.set(id, (x) => { clearTimeout(t); r(x); }); p.stdin.write(`${JSON.stringify({ id, ...o })}\n`); });
  return { p, raw, ask: async (o) => { const t = Date.now(), r = await raw(o); if (process.env.SHOW) console.log(`   ${JSON.stringify(o)} ${Date.now() - t}ms ${r.ok ? '' : r.why}`); if (!r.ok) throw new Error(r.why); return r.v; } };
}
async function open(...args) { const p = spawn(win, args), log = []; kids.push(p); lines(p, (l) => log.push(l)); for (let i = 0; i < 50 && !log.length; i++) await wait(100); await wait(500); return { p, log, said: async (re) => { for (let i = 0; i < 40; i++) { const l = log.find((x) => re.test(x)); if (l) return l; await wait(100); } throw new Error(`기록에 없음 ${re}\n${log.join('\n')}`); } }; }
const print = (v) => { console.log(`${v.title} | ${v.app} | ${v.window} | ${v.items?.length}개 more=${v.more} seen=${!!v.seen}`); for (const { id, role, label, ...o } of v.items ?? []) console.log(`  [${id}] ${role} "${label}" ${Object.keys(o).length ? JSON.stringify(o) : ''}`); };
const find = (v, role, label) => v.items.find((x) => x.role === role && (label instanceof RegExp ? label.test(x.label) : x.label === label)) ?? assert.fail(`없음: ${role} ${label}\n${v.items.map((x) => `${x.role} ${x.label}`).join('\n')}`);
/** 손이 못 읽을 때 무엇이 어떻게 생겼는지 남긴다 */
const dump = (name) => { if (!process.env.SHOTS || !fs.existsSync('build/hands-dump')) return; try { const pid = String(sh('pgrep', ['-x', name])).split('\n')[0]; fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.writeFileSync(`${process.env.SHOTS}/${name}.txt`, sh('build/hands-dump', [pid, '16'], { maxBuffer: 5e7, timeout: 20000 })); } catch (e) { console.log('구조를 못 찍음', String(e).slice(0, 200)); } };
let bad = 0; const only = process.env.ONLY && new RegExp(process.env.ONLY);
const step = async (n, f) => { if (only && !only.test(n)) return; const t = Date.now(); console.log(`… ${n}`); try { await f(); console.log(`✔ ${n} (${Date.now() - t}ms)`); } catch (e) { bad++; console.log(`✖ ${n}\n${String(e.stack).split('\n').slice(0, 30).join('\n')}`); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); try { sh('/usr/sbin/screencapture', ['-x', `${process.env.SHOTS}/${bad}.png`]); } catch { /* 그림은 없어도 된다 */ } } } };

const h = start(), w = !only || only.test('시험 창 읽기') ? await open() : { p: { kill() {} } }; let v;
try {
  await step('허락 상태', async () => { const r = await h.ask({ do: 'ready' }); console.log(JSON.stringify(r)); assert.ok(r.on); });
  await step('시험 창 읽기', async () => {
    v = await h.ask({ do: 'look' }); print(v); assert.equal(v.window, '시험 창');
    find(v, '버튼', '저장'); find(v, '글', '안녕하세요. 시험 창입니다.'); assert.equal(find(v, '체크', '알림 받기').checked, false); assert.equal(find(v, '스위치', '어두운 화면').checked, false); assert.equal(find(v, '라디오', '왕복').checked, true); assert.equal(find(v, '선택 상자', '떠나는 곳').value, '서울');
    assert.equal(find(v, '입력칸', '이름').value, '홍길동'); assert.ok(find(v, '입력칸', '비밀번호').password); assert.ok(!JSON.stringify(v).includes('topsecret')); assert.ok(find(v, '버튼', '보내기').disabled); find(v, '글', '첫 줄입니다.'); find(v, '글', '둘째 줄입니다.');
    assert.equal(find(v, '버튼', '').hint, 'btn_send'); find(v, '항목', /편지 1, 12월 1일/); assert.ok(v.more); find(v, '탭', '소리'); assert.ok(find(v, '메뉴', '파일').bar);
  });
  const id = (role, label) => find(v, role, label).id; const tap = async (role, label) => (v = await h.ask({ do: 'tap', item: id(role, label) }));
  await step('버튼, 체크, 스위치, 라디오, 탭', async () => {
    await tap('버튼', '저장'); await w.said(/누름 저장/); find(v, '글', '누름 저장'); await tap('체크', '알림 받기'); assert.ok(find(v, '체크', '알림 받기').checked); await tap('스위치', '어두운 화면'); await w.said(/스위치 true/); await tap('라디오', '편도'); await w.said(/고름 편도/); await tap('탭', '소리'); find(v, '글', '소리 설정입니다');
    await assert.rejects(tap('버튼', '보내기'), /지금은 누를 수 없는/); v = await h.ask({ do: 'look' });
  });
  await step('대 놓기: 누르지 않고 키보드의 자리만 옮긴다', async () => {
    v = await h.ask({ do: 'look' }); const hits = () => w.log.filter((l) => /누름 저장/.test(l)).length, had = hits(), r = await h.raw({ do: 'aim', item: id('버튼', '저장') }); console.log('저장 버튼', JSON.stringify(r)); await wait(300); assert.equal(hits(), had, '누르지 않았다');
    if (r.ok) { assert.equal(r.v.key, 'space'); await h.ask({ do: 'key', keys: 'space' }); await wait(300); assert.equal(hits(), had + 1, '스페이스로 눌린다'); } else assert.match(r.why, /그 자리로 옮기지 못했습니다/); // 맥은 '키보드 탐색'이 꺼져 있으면 버튼에 키보드가 가지 않는다
    v = await h.ask({ do: 'look' }); const t = await h.ask({ do: 'aim', item: id('입력칸', '이름') }); assert.equal(t.key, null); await assert.rejects(h.ask({ do: 'aim', item: id('버튼', '보내기') }), /옮기지 못했습니다/);
  });
  await step('쓰기: 한 줄, 여러 줄, 비밀번호 칸, 엔터', async () => {
    v = await h.ask({ do: 'type', item: id('입력칸', '이름'), text: '박하늘 mallo 123', enter: true }); await w.said(/엔터 박하늘 mallo 123/); assert.equal(find(v, '입력칸', '이름').value, '박하늘 mallo 123');
    v = await h.ask({ do: 'type', item: id('입력칸', '메모'), text: '새로 넣은 글' }); print(v); const t = v.items.map((x) => x.label).join(' '); assert.ok(t.includes('첫 줄입니다.') && t.includes('새로 넣은 글'));
    await assert.rejects(h.ask({ do: 'type', item: id('입력칸', '비밀번호'), text: 'x' }), /비밀번호 칸에는/);
    v = await h.ask({ do: 'type', item: id('입력칸', '소리 크기'), text: '70' }); assert.equal(find(v, '입력칸', '소리 크기').value, '70');
  });
  await step('쓰기: 대화 칸에서 줄을 바꿔도 보내지지 않는다', async () => {
    v = await h.ask({ do: 'look' }); v = await h.ask({ do: 'type', item: id('입력칸', '대화'), text: '첫 말\n둘째\t말' }); print(v); await wait(300); assert.ok(!w.log.some((x) => /^보냄/.test(x)), w.log.join('\n')); const t = v.items.map((x) => `${x.label} ${x.value ?? ''}`).join(' '); assert.ok(t.includes('첫 말') && t.includes('둘째 말'), t);
    v = await h.ask({ do: 'key', keys: 'enter' }); await w.said(/^보냄 첫 말\/둘째 말$/);
  });
  await step('고르는 상자: 이름으로 고르기와 열어서 누르기', async () => {
    v = await h.ask({ do: 'type', item: id('선택 상자', '떠나는 곳'), text: '부산' }); await w.said(/누름 부산/); assert.equal(find(v, '선택 상자', '떠나는 곳').value, '부산'); await assert.rejects(h.ask({ do: 'type', item: id('선택 상자', '떠나는 곳'), text: '평양' }), /고를 수 있는 것: .*제주/);
    v = await h.ask({ do: 'look' }); await tap('선택 상자', '떠나는 곳'); print(v); await tap('선택지', '제주'); await w.said(/누름 제주/); assert.equal(find(v, '선택 상자', '떠나는 곳').value, '제주');
  });
  await step('메뉴: 열지 않고 읽고 누르기', async () => { await tap('메뉴', '파일'); print(v); assert.ok(find(v, '선택지', '인쇄').disabled); await tap('선택지', '새로 만들기'); await w.said(/메뉴 새로 만들기/); });
  await step('목록: 고르기, 두 번째에 열기, 넘기기', async () => {
    await tap('항목', /편지 3,/); await w.said(/줄 3/); assert.ok(find(v, '항목', /편지 3,/).checked); await tap('항목', /편지 3,/); await w.said(/열기 2/);
    const area = v.items.filter((x) => x.role === '목록'); console.log('목록', JSON.stringify(area)); const at = v.items.findIndex((x) => /편지 1,/.test(x.label)); const on = v.items.slice(0, at).filter((x) => x.role === '목록').at(-1).id;
    v = await h.ask({ do: 'scroll', dir: 'down', on }); assert.ok(!v.items.some((x) => /편지 1,/.test(x.label)), '넘어감'); console.log('넘긴 뒤', v.items.find((x) => x.role === '항목' && /편지/.test(x.label))?.label);
  });
  await step('돌아오지 않는 대화 상자', async () => { v = await h.ask({ do: 'look' }); const t = Date.now(); await tap('버튼', '지우기'); console.log(`${Date.now() - t}ms`); print(v); find(v, '글', '정말 지울까요?'); await tap('버튼', '그만두기'); await w.said(/안 지움/); assert.equal(v.window, '시험 창'); });
  await step('창에 붙은 종이', async () => { await tap('버튼', '종이 붙이기'); print(v); find(v, '글', '종이 위의 물음'); assert.ok(!v.items.some((x) => x.label === '저장' && !x.bar)); await tap('버튼', '취소'); await w.said(/종이 취소/); });
  await step('글쇠', async () => { v = await h.ask({ do: 'key', keys: 'cmd+s' }); await w.said(/메뉴 저장/); });
  await step('비밀번호 칸이 있는 창은 그림을 주지 않는다', async () => { for (const d of ['picture', 'photo']) { const r = await h.ask({ do: d }); assert.ok(r.password); assert.ok(!r.image && !r.lines); } });
  await step('대답하지 않는 프로그램', async () => { v = await h.ask({ do: 'look' }); await tap('버튼', '멈추기'); console.log('누른 뒤', JSON.stringify(v)); assert.ok(v.busy, '누르기는 했다고 알린다'); const t = Date.now(); const r = await h.raw({ do: 'look' }); console.log(`${Date.now() - t}ms ${r.why ?? '읽음'}`); assert.ok(Date.now() - t < 6000); assert.match(r.why ?? '', /대답하지/); assert.ok((await h.ask({ do: 'ready' })).on); for (let i = 0; i < 6; i++) if (await w.said(/풀림/).catch(() => null)) break; await wait(500); v = await h.ask({ do: 'look' }); find(v, '버튼', '저장'); });
  w.p.kill(); await wait(500);

  const n = !only || only.test('그림뿐인 칸') ? await open('--nopw') : { p: { kill() {}, stdin: null } };
  await step('그림뿐인 칸: 찍어서 읽고 누른다', async () => {
    v = await h.ask({ do: 'see' }); print(v); const x = v.items.find((i) => i.role === '이미지 글자' && /꺼짐/.test(i.label)); assert.ok(x, '그림 속 글자'); v = await h.ask({ do: 'tap', item: x.id }); await n.said(/그림 켜짐/); assert.ok(v.items.some((i) => i.role === '이미지 글자' && /24도/.test(i.label)));
    const p = await h.ask({ do: 'picture' }); assert.ok(p.image.length > 5000); assert.ok(p.lines.some((l) => /에어컨/.test(l.t))); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.writeFileSync(`${process.env.SHOTS}/picture.jpg`, Buffer.from(p.image, 'base64')); }
    const l = p.lines.find((k) => /켜짐/.test(k.t)); v = await h.ask({ do: 'point', x: (l.x + l.w / 2) * 100, y: (l.y + l.h / 2) * 100 }); await n.said(/그림 꺼짐/);
  });
  await step('말로가 앞에 있으면 그 전에 쓰시던 창을 읽고, 말로를 다시 앞으로 부른다', async () => {
    const me = await open('--nopw'); const g = start('--skip', String(me.p.pid)); await wait(300); n.p.stdin; const f = await g.ask({ do: 'front' }); console.log(JSON.stringify(f));
    const l = await g.ask({ do: 'windows' }); console.log(JSON.stringify(l)); assert.ok(l.length); const mine = l.find((x) => x.window === '시험 창'); assert.ok(mine); assert.ok(await g.ask({ do: 'go', wid: mine.wid, quiet: true })); assert.equal((await g.ask({ do: 'front' })).wid, mine.wid);
    assert.ok(await g.ask({ do: 'raise', pid: me.p.pid })); assert.equal((await g.ask({ do: 'front' })).wid, mine.wid); g.p.stdin.end(); me.p.kill();
  });
  n.p.kill(); await wait(500);

  await step('텍스트 편집기', async () => {
    fs.writeFileSync('/tmp/mallo-hands.txt', '첫 문단입니다.\n둘째 문단입니다.\n'); sh('open', ['-a', 'TextEdit', '/tmp/mallo-hands.txt']); await wait(4000); v = await h.ask({ do: 'look' }); print(v); find(v, '글', '첫 문단입니다.');
    const box = v.items.find((x) => x.role === '입력칸' && !x.bar); v = await h.ask({ do: 'type', item: box.id, text: '말로가 쓴 줄\n그다음 줄' }); assert.ok(v.items.some((x) => /말로가 쓴 줄/.test(x.label))); v = await h.ask({ do: 'key', keys: 'cmd+z' });
  });
  await step('파인더: 폴더에 들어가기', async () => {
    fs.mkdirSync('/tmp/말로시험/안쪽 폴더', { recursive: true }); fs.writeFileSync('/tmp/말로시험/편지.txt', '안녕'); fs.writeFileSync('/tmp/말로시험/안쪽 폴더/속.txt', '속'); sh('open', ['/tmp/말로시험']); await wait(3000); dump('Finder'); v = await h.ask({ do: 'look' }); print(v);
    const f = v.items.find((x) => /안쪽 폴더/.test(x.label) && x.tap); assert.ok(f, '폴더 찾기'); v = await h.ask({ do: 'tap', item: f.id }); print(v); assert.ok(v.items.some((x) => /속(\.txt)?/.test(x.label)));
  });
  const page = `<!doctype html><html lang=ko><title>기차 예매</title><h1>기차 시간표</h1><p>서울에서 <b>부산</b>까지 가는 <a href="#a">빠른 기차</a>는 하루 스무 번 있습니다.</p><form onsubmit="document.title='찾음 '+q.value;r.textContent=q.value+' 찾는 중';return false"><label for=q>가는 곳</label> <input id=q><label>비밀번호 <input type=password value=topsecret77></label> <label>좌석 <select id=s><option>일반<option>특실</select></label> <label><input type=checkbox> 왕복</label> <button>조회</button></form><p id=r role=status>아직 찾지 않음</p><textarea aria-label="남길 말">처음 글</textarea><div role=button tabindex=0 onclick="r.textContent='상자 눌림'">상자 버튼</div><div onclick="r.textContent='그냥 상자 눌림'">이름표 없는 상자</div><table><tr><th>편<th>시각<tr><td>케이티엑스 101<td>7시 10분</table>${Array.from({ length: 300 }, (_, i) => `<h2>소식 ${i}</h2><p>길게 이어지는 본문 ${i}번째 문단입니다. <a href="#${i}">자세히 ${i}</a></p>`).join('')}</html>`;
  const srv = http.createServer((_, s) => { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(page); }); await new Promise((r) => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  /** 화면이 다 뜰 때까지 본다. 처음 여는 데 오래 걸린다 */
  const opened = async (re, ms) => { const t = Date.now(); let n = 0, why = ''; for (;;) { try { v = await h.ask({ do: 'look' }); n++; if (v.items.some((x) => !x.bar && re.test(x.label))) { console.log(`열림 ${Date.now() - t}ms, ${n}번 봄`); return; } why = `${v.title} | ${v.window} | ${v.items.length}개`; } catch (e) { why = e.message; } if (Date.now() - t > ms) throw new Error(`화면이 안 나옴: ${why}`); await wait(2000); } };
  for (const [name, bin] of [['Safari', 'Safari'], ['Google Chrome', 'Google Chrome'], ['Microsoft Edge', 'Microsoft Edge'], ['Firefox', 'firefox']]) {
    if (only && !only.test(`인터넷 화면: ${name}`)) continue; if (!fs.existsSync(`/Applications/${name}.app`)) { console.log(`${name} 없음`); continue; }
    let run = null;
    await step(`인터넷 화면: ${name}`, async () => {
      const own = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
      if (name === 'Firefox') fs.writeFileSync(path.join(own, 'user.js'), ['browser.aboutwelcome.enabled', 'browser.preonboarding.enabled', 'browser.translations.automaticallyPopup', 'browser.shell.checkDefaultBrowser'].map((k) => `user_pref("${k}", false);\n`).join('') + 'user_pref("termsofuse.bypassNotification", true);\nuser_pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);\nuser_pref("trailhead.firstrun.didSeeAboutWelcome", true);\n'); // 처음 켤 때 앞을 가리는 환영 창을 끈다
      if (name === 'Safari') sh('open', ['-a', name, url]);
      else { run = spawn(`/Applications/${name}.app/Contents/MacOS/${bin}`, name === 'Firefox' ? ['-no-remote', '-profile', own, url] : [`--user-data-dir=${own}`, '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen', '--use-mock-keychain', url], { stdio: 'ignore' }); kids.push(run); await wait(5000); console.log('앞으로', await h.ask({ do: 'raise', pid: run.pid }).catch((e) => e.message)); }
      try { await opened(/기차 시간표/, 120000); } catch (e) { dump(name === 'Safari' ? 'Safari' : bin); throw e; }
      const t = Date.now(); v = await h.ask({ do: 'look' }); console.log(`읽기 ${Date.now() - t}ms`); print({ ...v, items: v.items.slice(0, 60) });
      const S = (l) => l.replace(/\s/g, ''); assert.ok(v.items.some((x) => S(x.label).includes('서울에서부산까지가는')), '문단 잇기'); find(v, '제목', '기차 시간표'); find(v, '링크', '빠른 기차'); assert.ok(!JSON.stringify(v).includes('topsecret')); assert.ok(v.items.some((x) => x.password)); assert.ok(v.more);
      v = await h.ask({ do: 'type', item: v.items.find((x) => x.role === '입력칸' && /가는 곳/.test(x.label)).id, text: '부산 해운대', enter: true }); assert.ok(v.items.some((x) => /부산 해운대 찾는 중/.test(x.label)), '쓰고 엔터');
      v = await h.ask({ do: 'type', item: find(v, '입력칸', '남길 말').id, text: ' 덧붙임' }); assert.ok(v.items.some((x) => /덧붙임/.test(`${x.label}${x.value ?? ''}`)), '여러 줄 칸');
      v = await h.ask({ do: 'tap', item: find(v, '버튼', '상자 버튼').id }); assert.ok(v.items.some((x) => x.label === '상자 눌림'));
      v = await h.ask({ do: 'scroll', dir: 'down' }); const top = () => v.items.filter((x) => !x.bar).slice(0, 4).map((x) => x.label); console.log('넘긴 뒤', top()); const news = v.items.map((x) => x.label.match(/^소식 (\d+)$/)?.[1]).filter(Boolean).map(Number); if (v.items.some((x) => x.label === '기차 시간표')) { await wait(3000); v = await h.ask({ do: 'look' }); console.log('3초 뒤', top()); assert.fail('넘어감'); } assert.ok(news[0] <= 9, `건너뛴 글이 있음: 소식 ${news[0]}부터`);
      // 이어서 넘겨도 앞 화면의 마지막 글이 다음 화면에 남아 있고, 도로 올리면 처음으로 돌아온다
      const nums = () => v.items.map((x) => x.label.match(/^소식 (\d+)$/)?.[1]).filter(Boolean).map(Number);
      for (let i = 0; i < 3; i++) { const a = nums(), t = Date.now(); v = await h.ask({ do: 'scroll', dir: 'down' }); const b = nums(); console.log(`이어 넘기기 ${a[0]}~${a.at(-1)} → ${b[0]}~${b.at(-1)} ${Date.now() - t}ms`); assert.ok(b.at(-1) > a.at(-1), '아래로 넘어감'); assert.ok(b[0] <= a.at(-1) + 1, `건너뛴 글이 있음: ${a.at(-1)} 다음이 ${b[0]}`); }
      let ups = 0; while (!v.items.some((x) => x.label === '기차 시간표') && ups < 12) { const a = nums(); v = await h.ask({ do: 'scroll', dir: 'up' }); ups++; const b = nums(); if (b.length) assert.ok(b.at(-1) >= a[0] - 1, `올릴 때 건너뛴 글: ${b.at(-1)} 다음이 ${a[0]}`); } console.log(`${ups}번 올려 처음으로`); find(v, '제목', '기차 시간표');
      // 대 놓기: 누르지 않고 옮기고, 알려 준 키로 눌린다
      const k = await h.ask({ do: 'aim', item: find(v, '링크', '빠른 기차').id }); assert.equal(k.key, 'enter'); const s = await h.ask({ do: 'aim', item: find(v, '버튼', '조회').id }); assert.equal(s.key, 'space'); v = await h.ask({ do: 'look' }); assert.ok(v.items.some((x) => x.label === '상자 눌림'), '누르지 않았다');
      v = await h.ask({ do: 'key', keys: 'space' }); assert.ok(v.items.some((x) => /찾는 중/.test(x.label)), '스페이스로 눌린다');
    });
    if (run) run.kill(); else try { sh('pkill', ['-x', bin]); } catch { /* 벌써 꺼졌다 */ } await wait(1500);
  }
  srv.close();
  await step('시스템 설정', async () => { sh('open', ['x-apple.systempreferences:com.apple.Sound-Settings.extension']); await wait(6000); v = await h.ask({ do: 'look' }); print(v); assert.ok(v.items.length > 10); });
  await step('끝내면 남는 것이 없다', async () => { h.p.stdin.end(); await wait(700); assert.notEqual(h.p.exitCode, null); });
} finally { for (const k of kids) k.kill(); }
console.log(bad ? `실패 ${bad}` : '전부 통과'); process.exit(bad ? 1 : 0);
