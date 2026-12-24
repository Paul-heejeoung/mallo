import { Mallo } from '../core/app.js';
import { desktop } from './platform-desktop.js';
import { android } from './platform-android.js';

const $ = (id) => document.getElementById(id);
const platform = window.MalloAndroid ? android() : desktop();
const app = new Mallo(platform);
window.mallo = app; // 안드로이드 껍데기와 시험이 부른다
const root = document.documentElement;

const EASY = [['지금 몇 시야', '시간'], ['오늘 날씨', '날씨'], ['뉴스 읽어 줘', '새 소식'], ...(platform.messages ? [['카카오톡 읽어 줘', '카카오톡 읽기'], ['답장해 줘', '답장하기']] : []), ...(platform.calendar ? [['오늘 일정 알려 줘', '오늘 일정']] : []), ...(platform.eyes ? [['카메라로 읽어 줘', '카메라로 종이 읽기'], ['소비기한 찾아 줘', '소비기한 찾기']] : []), ...(platform.phone ? [['화면 읽어 줘', '화면 읽기']] : []), ...(platform.eyes?.snap ? [['앞에 뭐가 있어', '앞에 있는 것 보기']] : []), ['인공지능 이어 줘', '인공지능 잇기'], ...(platform.messages ? [] : [['카카오 연결해 줘', '카카오 잇기']]), ['진동 배우기', platform.kind === 'android' ? '진동 배우기' : '소리 배우기'], ['연습하기', '쓰는 법 연습'], ['업데이트해 줘', '새 판 확인'], ['도와줘', '도움말']];
for (const [say, name] of EASY) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => app.hear(say); $('easy').append(b); }

const rows = [];
function add(kind, who, text, full) {
  const li = document.createElement('li'); li.className = kind;
  const b = document.createElement('b'); b.textContent = who; const s = document.createElement('span'); s.textContent = full ?? text;
  li.append(b, s); $('log').prepend(li); rows.push({ li, s, masked: text, full });
  while (rows.length > 30) rows.shift().li.remove();
}
// 확인한 시간이 지나거나 이어폰이 빠지면 화면의 글도 다시 가린다
let now = null, answered = false;
function show(text, full) { now = { masked: text, full }; $('now').hidden = false; $('now-text').textContent = full ?? text; $('unmask').hidden = !app.speaker.held.length; }
const remask = () => { if (now?.full) { $('now-text').textContent = now.masked; now.full = null; } for (const r of rows) if (r.full) { r.s.textContent = r.masked; r.full = null; } };
setInterval(() => { const t = app.gate.trust; if (!t || Date.now() > t.until || t.how === 'company') remask(); }, 5000);

const STATE = { idle: '말하기 단추를 누르고 말씀하세요', listening: '듣고 있어요', waiting: '대답을 기다려요', working: '일하고 있어요' };
app.on((e) => {
  if (e.type === 'state') { root.dataset.state = e.state; $('state').textContent = e.label ?? STATE[e.state] ?? ''; }
  if (e.type === 'user') add('me', '나', e.text);
  // 답이 나온 뒤의 안내말은 답을 밀어내지 않는다
  if (e.type === 'say') { add('say', '말로', e.text); if (!answered || app.pending) { show(e.text); if (!answered) $('more').hidden = true; } }
  if (e.type === 'result') { add('result', '결과', e.text, e.full); answered = true; show(e.text, e.full); }
  if (e.type === 'more') { $('more').hidden = !e.rest; $('more').textContent = e.rest ? `다음 내용, ${e.rest}개 남음` : '다음 내용'; }
  if (e.type === 'user' && !/^(다음|다시|그만|가린)/.test(e.text)) answered = false;
  if (e.type === 'state') $('unmask').hidden = !app.speaker.held.length;
  if (e.type === 'remask') remask();
  if (e.type === 'announce') { const a = $('announce'); a.textContent = ''; setTimeout(() => { a.textContent = e.text; setTimeout(() => { if (a.textContent === e.text) a.textContent = ''; }, 15000); }, 60); }
  if (e.type === 'ask') {
    const c = $('choices'); c.replaceChildren(); c.hidden = !e.choices.length;
    for (const t of e.choices) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => app.hear(t); c.append(b); }
  }
  if (e.type === 'state' && e.state === 'idle') $('choices').hidden = true;
  if (e.type === 'settings') fill();
  if (e.type === 'open-settings') { $('h-set').scrollIntoView(); $('h-set').focus(); }
});

$('talk').onclick = () => app.listen();
$('stop').onclick = () => app.stop();
$('write').onsubmit = (e) => { e.preventDefault(); const t = $('text').value; $('text').value = ''; app.hear(t); };
const SAY = { repeat: '다시', next: '다음', unmask: '가린 것 읽어 줘' };
for (const b of document.querySelectorAll('[data-say]')) b.onclick = () => app.hear(SAY[b.dataset.say], b.dataset.say);
addEventListener('keydown', (e) => { if (e.key === 'Escape') app.stop(); });

const store = platform.store;
async function look() {
  const v = (await store.get('look')) ?? {};
  root.style.setProperty('--size', v.size ?? 1); root.dataset.width = v.width ?? 'full'; root.dataset.theme = v.theme ?? 'auto';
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
platform.ready?.();
await Promise.race([app.start(), new Promise((r) => { const off = app.on((e) => { if (e.type === 'ready') { off(); r(); } }); })]);
await fill();
