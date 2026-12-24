import { Mallo } from '../core/app.js';
import { desktop } from './platform-desktop.js';
import { android } from './platform-android.js';
import { web } from './platform-web.js';

const $ = (id) => document.getElementById(id);
const platform = window.MalloAndroid ? android() : window.malloNative ? desktop() : web(); // 껍데기가 없으면 홈페이지의 체험판이다
const app = new Mallo(platform);
window.mallo = app; let lead = false; // 안드로이드 껍데기와 시험이 부른다
const root = document.documentElement;

const has = (x, l) => (x ? l : []), trial = platform.trial;
const EASY = [
  ...has(platform.messages, [['카카오톡 읽어 줘', '카카오톡 읽기'], ['답장해 줘', '답장하기']]),
  ...has(platform.eyes, [['카메라로 읽어 줘', '카메라로 종이 읽기'], ['소비기한 찾아 줘', '소비기한 찾기'], ['앞에 뭐가 있어', '앞에 있는 것 보기']]),
  ['오늘 날씨', '날씨'], ['지금 몇 시야', '시간'], ...has(!trial, [['뉴스 읽어 줘', '새 소식']]),
  ...has(platform.calendar, [['오늘 일정 알려 줘', '오늘 일정']]), ...has(platform.phone, [['화면 읽어 줘', '화면 읽기']]),
  ['도와줘', '도움말'], ['연습하기', '쓰는 법 연습'], ...has(!trial, [['인공지능 이어 줘', '인공지능 잇기']]), ...has(!platform.messages, [['카카오 연결해 줘', '카카오 도구 잇기']]),
  ['진동 배우기', platform.kind === 'android' ? '진동 배우기' : '소리 배우기'], ...has(!trial, [['업데이트해 줘', '새 판 확인']]),
];
for (const [say, name] of EASY) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => { lead = true; app.hear(say); }; $('easy').append(b); }

const rows = [];
function add(kind, who, text, full) {
  const li = document.createElement('li'); li.className = kind;
  const b = document.createElement('b'); b.textContent = who; const s = document.createElement('span'); s.textContent = full ?? text;
  li.append(b, s); $('log').prepend(li); rows.push({ li, s, masked: text, full });
  while (rows.length > 30) rows.shift().li.remove();
  $('older').hidden = rows.length <= 5;
}
// 확인한 시간이 지나거나 이어폰이 빠지면 화면의 글도 다시 가린다
let now = null, answered = false, trouble = false, lastAsk = '';
function show(text, full) { now = { masked: text, full }; $('h-now').textContent = trouble ? '안 됐어요' : '방금 한 말'; $('now').classList.toggle('trouble', trouble); $('retry').hidden = !(trouble && lastAsk); $('now').hidden = false; $('now-text').textContent = full ?? text; $('unmask').hidden = !app.speaker.held.length; }
const remask = () => { if (now?.full) { $('now-text').textContent = now.masked; now.full = null; } for (const r of rows) if (r.full) { r.s.textContent = r.masked; r.full = null; } };
setInterval(() => { const t = app.gate.trust; if (!t || Date.now() > t.until || t.how === 'company') remask(); }, 5000);

// 아래쪽 단추를 눌렀으면 답이 있는 곳이 보이게 올린다. 화면만 움직이고 초점은 두어 화면 낭독기를 방해하지 않는다
function bring() { if (!lead) return; const top = $('state').getBoundingClientRect(); if (top.bottom < 0 || $('ask').getBoundingClientRect().top < 0) $('state').scrollIntoView({ block: 'start' }); }
// 글자를 크게 쓰면 대답 단추가 화면 아래로 밀린다. 단추까지 보이게 올린다
function fit() { if (root.hasAttribute('data-big') && !$('ask').hidden && $('ask').getBoundingClientRect().bottom > innerHeight - 8) $('ask').scrollIntoView({ block: 'end' }); }
const STATE = { idle: '말하기 단추를 누르고 말씀하세요', listening: '듣고 있어요', waiting: '대답을 기다려요', working: '일하고 있어요' };
app.on((e) => {
  if (e.type === 'state') { root.dataset.state = e.state; $('state').textContent = e.label ?? STATE[e.state] ?? ''; if (app.pending) fit(); }
  if (e.type === 'user') { add('me', '나', e.text); if (!app.pending && !/^(다음|다시|그만|가린)/.test(e.text)) { trouble = false; lastAsk = e.text; } }
  if (e.type === 'trouble') trouble = true;
  if (e.type === 'state' && e.state === 'working' && now) $('h-now').textContent = '아까 한 말';
  // 답이 나온 뒤의 안내말은 답을 밀어내지 않는다
  if (e.type === 'say') { add('say', '말로', e.text); if (app.pending) { $('question').textContent = e.text; $('ask').hidden = false; fit(); } else if (!answered) { show(e.text); $('more').hidden = true; } bring(); }
  if (e.type === 'result') { add('result', '결과', e.text, e.full); answered = true; show(e.text, e.full); bring(); }
  if (e.type === 'more') { $('more').hidden = !e.rest; $('more').textContent = e.rest ? `다음 내용, ${e.rest}개 남음` : '다음 내용'; }
  if (e.type === 'user' && !/^(다음|다시|그만|가린)/.test(e.text)) answered = false;
  if (e.type === 'state') $('unmask').hidden = !app.speaker.held.length;
  if (e.type === 'remask') remask();
  if (e.type === 'announce') { const a = $('announce'); a.textContent = ''; setTimeout(() => { a.textContent = e.text; setTimeout(() => { if (a.textContent === e.text) a.textContent = ''; }, 15000); }, 60); }
  if (e.type === 'ask') {
    const c = $('choices'), held = c.contains(document.activeElement); c.replaceChildren(); c.hidden = !e.choices.length; $('question').textContent = ''; $('ask').hidden = !e.choices.length; root.toggleAttribute('data-ask', !!e.choices.length);
    for (const t of e.choices) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => app.hear(t); c.append(b); }
    // 누른 단추가 사라지면 초점이 문서 처음으로 튄다. 컴퓨터에서는 말하기로 옮긴다
    if (held && platform.kind === 'desktop') $('talk').focus({ preventScroll: true });
  }
  if (e.type === 'state' && e.state === 'idle' && !app.pending) { if ($('ask').contains(document.activeElement) && platform.kind === 'desktop') $('talk').focus({ preventScroll: true }); $('ask').hidden = true; root.removeAttribute('data-ask'); lead = false; status(); } // 엉뚱한 소리를 들었을 때 대답 단추가 사라지지 않게
  if (e.type === 'ready') status();
  if (e.type === 'settings') fill();
  if (e.type === 'open-settings') { for (const d of document.querySelectorAll('details.group')) d.open = true; $('h-set').scrollIntoView(); $('h-set').focus(); }
});

// ── 지금 켜진 것: 도와주는 가족이 무엇이 빠졌는지 한눈에 본다
const ON = [
  ...has(platform.mic, [['마이크', () => platform.mic(), () => app.listen()]]),
  ...has(platform.messages, [['카카오톡과 문자', () => platform.messages.ready(), () => app.setup('letters')]]),
  ...has(platform.phone, [['다른 앱 대신 쓰기', () => platform.phone.ready(), () => app.setup('phone')]]),
  ['큰 인공지능', async () => !!app.ai, () => app.hear('인공지능 이어 줘')],
];
for (const [name, , turn] of ON) {
  const li = document.createElement('li'), t = document.createElement('span'), v = document.createElement('b'), b = document.createElement('button');
  t.textContent = name; v.textContent = '켜져 있어요'; v.hidden = true; b.type = 'button'; b.textContent = `${name} 켜기`; b.onclick = () => { lead = true; turn(); }; li.append(t, v, b); $('on-list').append(li);
}
$('on').hidden = !!trial;
async function status() { [...$('on-list').children].forEach(async (li, i) => { const ok = await Promise.resolve(ON[i][1]()).catch(() => false); li.children[1].hidden = !ok; li.children[2].hidden = !!ok; }); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) status(); });
$('keys').hidden = platform.kind !== 'desktop';
if (matchMedia('(min-width:60em)').matches) for (const d of document.querySelectorAll('details.group')) d.open = true;
$('older').onclick = (e) => { const all = $('log').classList.toggle('all'); e.target.textContent = all ? '지난 이야기 접기' : '지난 이야기 더 보기'; e.target.setAttribute('aria-expanded', all); };
$('retry').onclick = () => { if (lastAsk) app.hear(lastAsk); };

$('talk').onclick = () => app.listen();
$('stop').onclick = () => app.stop();
$('write').onsubmit = (e) => { e.preventDefault(); const t = $('text').value; $('text').value = ''; lead = true; app.hear(t); };
const SAY = { repeat: '다시', next: '다음', unmask: '가린 것 읽어 줘' };
for (const b of document.querySelectorAll('[data-say]')) b.onclick = () => app.hear(SAY[b.dataset.say], b.dataset.say);
addEventListener('keydown', (e) => { if (e.key === 'Escape') app.stop(); });

const store = platform.store;
async function look() {
  const v = (await store.get('look')) ?? {};
  v.size ??= [1, 1.3, 1.7, 2.4].reduce((a, x) => (Math.abs(x - (platform.fontScale ?? 1)) < Math.abs(a - (platform.fontScale ?? 1)) ? x : a)); // 고르신 적이 없으면 휴대폰의 글자 크기를 따른다
  root.style.setProperty('--size', v.size); root.toggleAttribute('data-big', v.size >= 1.7); root.dataset.width = v.width ?? 'full'; root.dataset.theme = v.theme ?? 'auto';
  return v;
}
async function fill() {
  const v = await look();
  const near = (el, x) => { el.value = [...el.options].reduce((a, o) => (Math.abs(o.value - x) < Math.abs(a - x) ? o.value : a), el.options[0].value); };
  near($('s-rate'), app.speaker.rate); near($('s-size'), v.size ?? 1);
  $('s-voice').value = app.speaker.reader ? 'reader' : 'mallo'; $('s-length').value = app.speaker.length; $('s-listen').value = app.autoListen ? 'on' : 'off';
  $('s-hours').value = app.gate.hours; $('s-habit').value = app.gate.useHabits ? 'on' : 'off';
  $('s-width').value = v.width ?? 'full'; $('s-theme').value = v.theme ?? 'auto'; $('s-about').value = app.about ?? '';
}
$('s-rate').onchange = async (e) => { app.speaker.rate = +e.target.value; await store.set('rate', app.speaker.rate); app.speaker.say('이 빠르기로 말할게요.', { remember: false }); };
$('s-length').onchange = (e) => app.setLength(e.target.value, false);
$('s-voice').onchange = async (e) => { app.speaker.reader = e.target.value === 'reader'; await store.set('reader', app.speaker.reader); };
$('s-listen').onchange = async (e) => { app.autoListen = e.target.value === 'on'; await store.set('autoListen', app.autoListen); };
$('s-hours').onchange = (e) => app.gate.setHours(+e.target.value);
$('s-habit').onchange = (e) => app.gate.setUseHabits(e.target.value === 'on');
for (const k of ['size', 'width', 'theme']) $(`s-${k}`).onchange = async (e) => { await store.set('look', { ...((await store.get('look')) ?? {}), [k]: k === 'size' ? +e.target.value : e.target.value }); look(); };
$('s-about').onchange = async (e) => { app.about = e.target.value; await store.set('about', app.about); if (app.worker) app.worker.about = app.about; };

await look();
platform.ready?.(); await platform.gate?.();
await Promise.race([app.start(), new Promise((r) => { const off = app.on((e) => { if (e.type === 'ready') { off(); r(); } }); })]);
await fill();
