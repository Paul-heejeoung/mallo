import { Mallo } from '../core/app.js';
import { desktop } from './platform-desktop.js';
import { android } from './platform-android.js';
import { web } from './platform-web.js';
import { spoken } from '../core/desk.js';
import { isOn } from '../core/peek.js';
import { around, boxes, BLANK } from '../core/board.js';

const $ = (id) => document.getElementById(id);
const platform = window.MalloAndroid ? android() : window.malloNative ? desktop() : web(); // 껍데기가 없으면 홈페이지의 체험판이다
const app = new Mallo(platform);
window.mallo = app; // 안드로이드 껍데기와 시험이 부른다
const root = document.documentElement, speaker = app.speaker;
const has = (x, l) => (x ? l : []), trial = platform.trial, lite = platform.lite;
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const press = (text, fn) => { const b = el('button', text); b.type = 'button'; b.onclick = fn; return b; };
/** 전화 걸기는 보통 링크로 둔다. 누르시면 휴대폰이 걸지 묻거나 번호를 채운 전화 화면을 연다. 새 창을 열면 빈 화면만 남는다 */
const dial = (text, url) => { const a = el('a', text); a.href = `tel:${url.replace(/[^\d+]/g, '')}`; a.setAttribute('role', 'button'); return a; };

// ── 네 화면: 대화, 할 수 있는 일, 가전 버튼판, 설정
const PAGES = { chat: null, things: 'h-things', pad: 'h-pad', settings: 'h-set' };
let view = 'chat', opener = null;
/** 인터넷 앱: 설정이나 할 수 있는 일에서 뒤로 가시면 말로를 떠나지 않고 대화로 돌아온다. 떠나시면 AI 연결도 사라진다 */
const trail = platform.kind !== 'web' ? null : (() => {
  let deep = false, leaving = false; history.scrollRestoration = 'manual';
  const put = () => { deep = true; history.pushState('mallo', ''); };
  addEventListener('popstate', () => { if (leaving) { leaving = false; if (view !== 'chat') put(); return; } deep = false; if (view !== 'chat') go('chat'); });
  return (to) => { if (leaving) return; if (to !== 'chat') { if (!deep) put(); } else if (deep) { deep = false; leaving = true; history.back(); } }; // 버튼으로 돌아오시면 넣어 둔 기록을 뺀다. 남겨 두면 뒤로 가기를 한 번 더 누르셔야 한다
})();
function go(to, focus = true) {
  if (view === to) return; const from = view; view = to; trail?.(to);
  for (const k in PAGES) $(k).hidden = k !== to;
  if (to === 'settings') { status(); tones(); }
  if (to === 'chat') { bottom(); if (focus) (opener ?? $('talk')).focus({ preventScroll: true }); opener = null; } else { opener = from === 'chat' ? document.activeElement?.closest?.('#chat button') : opener; scrollTo(0, 0); if (focus) $(PAGES[to]).focus(); }
}
$('go-things').onclick = () => go('things'); $('go-set').onclick = () => go('settings');
for (const b of document.querySelectorAll('.back')) b.onclick = () => go('chat');
window.__malloBack = () => (view === 'chat' ? false : (go('chat'), true));
window.__malloWrite = () => { go('chat', false); setTimeout(() => $('text').focus(), 500); };

const THINGS = [
  ['메시지', [...has(platform.messages, [['카카오톡 읽어 줘', '카카오톡 읽기'], ['답장해 줘', '답장하기']]), ...has(platform.send || platform.full === false && platform.share, [['카톡 보내 줘', '카카오톡으로 보낼 글 담기']]), ...has(!platform.messages && !platform.pc && !trial && !lite, [['카카오 연결해 줘', '카카오 연결']])]],
  ['다른 프로그램 대신 쓰기', has(platform.pc, [['지금 창 읽어 줘', '지금 창 읽기'], ['버튼 찾는 법 알려 줘', '버튼 찾아 누르는 법'], ['버튼 이름 알려 줘', '버튼 이름 듣기'], ['화면 찍어서 읽어 줘', '그림 속 글자 읽기'], ['사진 설명해 줘', '화면의 사진 설명'], ['열려 있는 창 알려 줘', '열린 창 듣기']])],
  ['다른 앱 대신 쓰기', has(platform.phone && !platform.pc, [['화면 읽어 줘', '지금 화면 읽기'], ['버튼 찾는 법 알려 줘', '버튼 찾아 누르는 법'], ['씽큐에서 에어컨이 켜져 있는지 봐 줘', '에어컨 켜져 있는지 보기'], ['스마트싱스에서 집에 켜져 있는 것을 알려 줘', '집에 켜져 있는 것 보기'], ['패스 앱 인증하는 것 도와줘', '패스 인증 도움받기']])],
  ['휴대폰 다루기', has(platform.direct, [['손전등 켜 줘', '손전등 켜기'], ['노래 꺼 줘', '나오는 소리 멈추기'], ['벨소리 키워 줘', '벨소리 키우기'], ['와이파이 켜 줘', '와이파이 켜기'], ['무슨 앱 있어', '설치된 앱 듣기']])],
  ['어디서든 부르기', has(platform.peek, [['말로 빨리 부르는 법', '부르는 법 듣기'], ['어디서든 부르기 켜 줘', '어디서든 부르기 켜기']])],
  ['눈 대신 보기', has(platform.eyes, [['카메라로 읽어 줘', '종이 읽기'], ['소비기한 찾아 줘', '소비기한 찾기'], ['세탁기 버튼 읽어 줘', '세탁기 버튼 익히기'], ['앞에 뭐가 있어', '앞에 있는 것 보기'], ...has(platform.phone, [['사진 설명해 줘', '화면의 사진 설명']])])],
  ['눈 대신 보기', has(platform.camera, [['약 봉투 읽어 줘', '종이 찍어서 읽기'], ['사진 설명해 줘', '사진 설명 듣기']])],
  ['생활', [['오늘 날씨', '날씨'], ['지금 몇 시야', '시간'], ...has(!trial && !lite, [['뉴스 읽어 줘', '뉴스']]), ...has(platform.calendar, [['오늘 일정 알려 줘', '오늘 일정']])]],
  ['말로', [...has(!trial, [['옆에 사람 있어', '개인정보 가리기']]), ['기억한 것 알려 줘', '기억한 것 듣기'], ['목소리 바꿔 줘', '목소리 바꾸기'], ['말 빠르기 바꿔 줘', '말 빠르기 바꾸기'], ['도와줘', '도움말'], ['연습하기', '쓰는 법 연습'], ...has(!trial, [['AI 연결해 줘', 'AI 연결'], ...has(!lite, [['업데이트해 줘', '새 버전 확인']])]), platform.kind === 'android' ? ['진동 배우기', '진동 배우기'] : ['소리 배우기', '소리 배우기']]],
];
for (const [name, list] of THINGS) if (list.length) { const d = el('div'); d.append(...list.map(([say, t]) => press(t, () => { go('chat', false); app.hear(say); }))); $('easy').append(el('h2', name), d); }
for (const t of [...has(platform.messages, ['카카오톡 읽어 줘']), ...has(platform.pc, ['지금 창 읽어 줘']), '오늘 날씨 알려 줘', ...has(platform.eyes, ['카메라로 읽어 줘']), ...has(platform.camera, ['사진 설명해 줘'])]) $('hints').append(press(t, () => app.hear(t)));
{ const b = press('목소리 바꿔 줘', () => app.hear('목소리 바꿔 줘')); b.className = 'own'; $('hints').append(b); }

// ── 가전 버튼판: 기계의 버튼과 같은 자리에 이름을 놓는다. 화면을 짚으면 화면 낭독기가 그 이름을 읽는다
async function pad(b, at) {
  $('h-pad').textContent = `${b.name} 버튼판`; $('pad-note').textContent = '손가락으로 짚어 보세요. 여기서는 눌러도 기계가 돌아가지 않아요.'; const all = $('pad-rows'); all.style.setProperty('--n', b.rows.length);
  all.replaceChildren(...boxes(b.rows).map((l, i) => {
    const d = el('div', null, 'keys'); d.append(...l.map(({ i: j, w }) => { // 칸과 칸 사이에 틈이 없어야 짚으실 때 소리가 끊기지 않는다
      if (j == null) { const x = el('i'); x.style.flexGrow = w; return x; }
      const c = b.rows[i][j], k = press('', () => speaker.say([c.t ?? BLANK, ...around(b, i, j)].join('. ').replace(/\.\. /g, '. '), { show: false, remember: false })), cap = el('span', (c.t ?? '').replace(/\//g, '/\u200b')); k.id = `key-${i}-${j}`; k.style.flexGrow = w;
      if (!c.t) { k.className = 'blank'; k.setAttribute('aria-label', BLANK); } if (c.note) cap.append(el('small', c.note)); if (c.t && c.t === b.mark) { k.classList.add('mark'); cap.append(el('small', '스티커')); } k.append(cap); return k;
    })); return d;
  }));
  go('pad', false); const to = at ? $(`key-${at[0]}-${at[1]}`) : $('h-pad'); for (const x of all.querySelectorAll('.here')) x.classList.remove('here'); if (at) to?.classList.add('here');
  trim(); if (innerWidth < 600 && [...all.querySelectorAll('button')].some((x) => x.getBoundingClientRect().width < 44)) $('pad-note').textContent += ' 휴대폰을 옆으로 눕히시면 칸이 넓어져요.';
  to?.focus({ preventScroll: true }); $('pad').scrollIntoView(); if (at) to?.scrollIntoView({ block: 'nearest' }); await platform.reader?.land?.(to?.id); // 화면 한 장이 버튼판이 되게
}
/** 좁은 칸에서는 글자를 줄여, 낱말이 한 글자씩 끊어지지 않게 한다 */
function trim() { for (const s of $('pad-rows').querySelectorAll('span')) { s.style.fontSize = ''; const n = Math.max(1, ...s.firstChild?.textContent.split(/[\s\u200b]+/).map((w) => w.length) ?? []), most = (s.clientWidth - 6) / n; if (parseFloat(getComputedStyle(s).fontSize) > most) s.style.fontSize = `${Math.max(11, most)}px`; } }
addEventListener('resize', () => { if (view === 'pad') trim(); });
$('pad-ask').onclick = () => app.press();

// ── 대화. 말로의 답은 한 덩어리(turn)에 모으고, 화면 낭독기를 쓰시면 새 답의 첫 글로 초점을 옮긴다
let turn = null, lead = null, fresh = null, items = [], secret = [], trouble = false, lastAsk = '', waiting = false;
const QUIET = /^(다음|이전|다시|처음부터|그만|천천히|빨리|가린 것 읽어 줘)$/;
let answered = false; // 답 끝에 붙는 "자세한 내용이 더 있어요"가 답의 첫말을 밀어내지 않게
let anchor = null, linked = false; // 방금 나온 글. 이 글부터 끝까지가 한 화면에 들어가면 다 보이고, 아니면 이 글이 맨 위에 온다
const bottom = () => {
  if (view !== 'chat') return; const end = document.documentElement.scrollHeight - innerHeight, at = anchor?.isConnected ? anchor : null;
  scrollTo(0, at ? Math.min(end, Math.max(0, at.getBoundingClientRect().top + scrollY - 12)) : end);
};
function line(text, cls) { const p = el('p', text, cls); p.tabIndex = -1; turn ??= (() => { const d = el('div', null, 'turn'); $('log').append(d); return d; })(); turn.append(p); lead ??= p; return p; }
/** 누르신 버튼이 사라지면 화면 낭독기는 길을 잃고 대화를 처음부터 모두 읽는다. 방금 하신 말로 초점을 옮겨 둔다. 답이 오면 초점이 그리로 간다 */
const lost = () => { const a = document.activeElement; return !a || a === document.body || !a.isConnected || !!a.closest('[hidden]'); };
function park() {
  if (!speaker.reader || platform.kind === 'android') return; const to = turn ? null : [...$('log').querySelectorAll('h2')].at(-1); if (!to) return;
  const go = () => { if (turn) return; to.tabIndex = -1; to.focus({ preventScroll: true }); };
  if (lost()) go(); else if (document.activeElement === $('text')) setTimeout(() => { if (document.activeElement === $('text') && !$('text').value) go(); }, 400); // 입력란에 머물면 멈추려고 누르신 ESC를 화면 낭독기가 가져간다
}
function mine(text) { const h = el('h2'); h.append(el('span', '나: ', 'sr'), text); $('log').append(h); turn = fresh = anchor = null; items = []; while ($('log').children.length > 80) $('log').firstChild.remove(); bottom(); }
/** 가릴 수 있는 글 */
const put = (p, text, full) => { p.firstChild ? (p.firstChild.nodeValue = full ?? text) : (p.textContent = full ?? text); secret = secret.filter((x) => x.p !== p); if (full && full !== text) secret.push({ p, text }); };
const remask = () => { for (const x of secret.splice(0)) x.p.firstChild.nodeValue = x.text; };
setInterval(() => { const t = app.gate.trust; if (secret.length && (!t || Date.now() > t.until || t.how === 'company')) remask(); }, 5000);

/** 새 답으로 초점 옮기기. 같은 글에 다시 갈 때는 새로 만들어야 화면 낭독기가 다시 읽는다 */
async function focusOn(p, again, { call = false, away = false } = {}) {
  if (!p) return; if (view !== 'chat') go('chat', false);
  const hear = platform.reader, pc = platform.kind === 'desktop', mac = pc && platform.os === 'darwin', n = ++moves; if (!count && speaker.reader && mac) { await ripe(); if (n !== moves) return; }
  waiting = false; if (!pc && hear?.hold && !(await hear.hold(app.pending ? 'ask' : 'done'))) { waiting = 'missed'; return; } // 다른 앱이 앞에 있다. 돌아오시면 읽는다
  if (again || document.activeElement === p) { const q = p.cloneNode(true); p.replaceWith(q); for (const x of secret) if (x.p === p) x.p = q; items = items.map((x) => (x === p ? q : x)); if (last === p) last = q; if (anchor === p) anchor = q; if (fresh === p) fresh = q; p = q; await new Promise((r) => setTimeout(r, 60)); }
  const up = async () => { const all = after(p), short = !app.pending && items.length < 2 && all.length <= 160, ok = await hear.hold(away ? 'away' : call ? 'call' : app.pending ? 'ask' : 'done', away || short ? all : '', all); if (!ok) waiting = away ? 'away' : 'missed'; return ok; };
  // 맥: 뒤에 있는 창에서 먼저 옮겨 둔 초점은 보이스오버가 읽지 않는다(창 이름만 말한다). 창이 앞에 온 조금 뒤에 초점을 옮겨야 답을 읽는다
  const late = mac && hear?.hold && !document.hasFocus(); if (late) { document.activeElement?.blur(); if (await up()) await new Promise((r) => setTimeout(r, 400)); if (n !== moves) return; }
  p.id = `a${++count}`; p.focus({ preventScroll: true }); p.scrollIntoView({ block: 'nearest' });
  if (hear?.land) await hear.land(p.id);
  // 컴퓨터: 초점을 먼저 옮겨 두고 창을 앞으로 가져와야 답을 한 번만 읽는다. 짧은 답은 쓰시던 창에 그대로 계시게 하고, 화면 낭독기에게 바로 말하게 한다
  if (pc && hear?.hold && !late) await up();
}
/** 이 글부터 이번 답의 끝까지 */
const after = (p) => { const l = []; for (let x = p; x; x = x.nextElementSibling) l.push(x.textContent.trim()); return l.join('\n'); };
/** 맥: 막 켜서 화면이 다 뜨기 전에 옮긴 초점은 보이스오버가 놓칠 때가 있다("말로 웹 콘텐츠"까지만 말한다). 첫 글은 창이 앞에 온 조금 뒤에 옮긴다 */
const ripe = async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.hasFocus(); i++) await w(100); await w(1500); };
let count = 0, moves = 0;
let last = null; // 마지막 답의 첫 글
let kept = 0; // 119처럼 전화 화면이 덮어 버린 안내. 통화를 하고 한참 뒤에 돌아오신 분께는 되풀이하지 않는다
window.__malloFront = () => { platform.back?.(); if (platform.kind === 'desktop' && platform.os !== 'darwin') { waiting = false; return; } if (kept && Date.now() - kept > 60000) waiting = false; kept = 0; if (waiting && speaker.reader) setTimeout(() => { if (waiting) focusOn(last, true); }, 700); }; // 컴퓨터에서는 초점이 벌써 그 답에 있어, 창이 앞으로 오면 화면 낭독기가 스스로 읽는다
/** 컴퓨터의 단축키. 다른 일을 하시느라 못 들으신 답이 있으면 그것부터 읽어 드린다 */
window.__malloCall = () => { if (waiting === 'missed' && speaker.reader && last) focusOn(last, true, { call: true }); else app.press(); };

const STATE = { listening: '듣고 있어요', waiting: '대답을 기다려요', working: '일하고 있어요' };
let sounding = false, quiet = 0, onNow = false; // 말로 목소리가 나는 동안에는 언제나 멈추기 버튼이 있다
function showNow() {
  const on = onNow || sounding; if (!on && $('now').contains(document.activeElement)) $('talk').focus({ preventScroll: true });
  if (!onNow && sounding) $('state').textContent = '말하고 있어요'; const was = $('now').hidden; $('now').hidden = !on; if (on && was) bottom();
}
const announce = (t) => { const a = $('announce'); a.textContent = ''; setTimeout(() => { a.textContent = t; setTimeout(() => { if (a.textContent === t) a.textContent = ''; }, 4000); }, 60); };
app.on((e) => {
  if (e.type === 'user' && !(QUIET.test(e.text.trim()))) { mine(e.text); $('more').hidden = true; /* 읽던 목록은 그대로 있어, "다음"이라고 하시면 이어진다 */ $('hints').hidden = true; $('acts').hidden = true; park(); $('hints').replaceChildren(); if (!app.pending) { trouble = false; lastAsk = e.text; } }
  if (e.type === 'user') { lead = null; answered = false; $('retry').hidden = true; if (linked && (!QUIET.test(e.text.trim()) || e.text.trim() === '그만')) choose([]); }
  if (e.type === 'state') {
    root.dataset.state = e.state; $('state').textContent = e.label ?? STATE[e.state] ?? ''; onNow = e.state === 'listening' || e.state === 'working' || e.state === 'waiting' && !!app.pending;
    showNow();
    if (e.state === 'idle' && !app.pending) { if (!app.busy) answered = false; /* 앞의 일이 늦게 끝나며 보낸 쉼이면 지금 답은 아직 읽는 중이다 */ if (!linked) choose([]); status(); }
  }
  if (e.type === 'trouble') trouble = true;
  if (e.type === 'voice') { clearTimeout(quiet); if (e.on) { sounding = true; showNow(); } else quiet = setTimeout(() => { sounding = false; showNow(); }, 500); }
  if (e.type === 'say') {
    // 잇달아 나온 글은 화면 낭독기가 한 번에 읽도록 한 문단으로 잇는다
    if (speaker.reader && fresh?.isConnected) fresh.append(`\n${e.text}`); else { fresh = line(e.text, turn ? '' : 'lead'); if (app.pending) fresh.className = 'lead ask'; if (!answered || app.pending) anchor = fresh; }
    if (trouble) turn.classList.add('trouble');
  }
  if (e.type === 'answer') {
    fresh = null; items = e.items.map((x, i) => { const p = line(null, i ? 'item' : 'lead'); put(p, x.text, x.full); return p; }); anchor = items[0] ?? null; answered = true;
    if (speaker.reader && items.length > 1) items[0].append(el('span', ` 자세한 내용이 ${items.length - 1}개 이어져요.`, 'rest'));
  }
  if (e.type === 'result') { const p = items[e.at] ?? line(null, 'lead'); put(p, e.text.replace(/^\S+ 번째\. /, ''), e.full?.replace(/^\S+ 번째\. /, '')); for (const x of items) x.classList.toggle('on', x === p && items.length > 1); anchor = p; }
  if (['say', 'answer', 'result'].includes(e.type)) { const a = $('acts'); a.hidden = !!app.pending; $('retry').hidden = !(trouble && lastAsk); $('unmask').hidden = !speaker.held.length; if (!speaker.reader || e.type !== 'result') bottom(); }
  if (e.type === 'more') { $('more').hidden = !e.rest; $('more').textContent = e.rest ? `다음 내용, ${e.rest}개 남음` : '다음 내용'; }
  if (e.type === 'focus') { if (e.at != null) focusOn(items[e.at], true); else if (e.again) focusOn(last, true); else if (lead) { last = lead; lead = fresh = null; focusOn(last, false, { away: !!e.away }).then(() => { if (e.away) return; kept = e.keep ? Date.now() : 0; if (e.keep) waiting ||= 'away'; }); } }
  if (e.type === 'remask') remask();
  if (e.type === 'announce') Promise.resolve(platform.reader?.tell?.(e.text)).catch(() => false).then((said) => said || announce(e.text)); // 다른 프로그램이 앞에 있으면 화면 낭독기에게 바로 말하게 한다
  if (e.type === 'ask') choose(e.choices);
  if (e.type === 'camera') { choose([]); if (e.on) { const c = $('choices'); c.hidden = false; c.replaceChildren(press('사진 찍기', () => platform.camera.open(true)), press('저장된 사진 고르기', () => platform.camera.open(false)), press('그만두기', () => app.stop())); $('acts').hidden = true; bottom(); } }
  if (e.type === 'link') { linked = true; const c = $('choices'); c.hidden = false; c.replaceChildren(/^tel:/.test(e.url) ? dial(e.label, e.url) : press(e.label, () => window.open(e.url, '_blank', 'noopener'))); $('acts').hidden = true; bottom(); }
  if (e.type === 'share') { // 말로가 말을 마치기를 기다리면 보내기 창이 열리지 않는다. 누르신 그 순간에 바로 부른다
    linked = true; const c = $('choices'), tell = (t) => speaker.say(t, { remember: false, show: false }); c.hidden = false; $('acts').hidden = true;
    c.replaceChildren(...has(platform.send, [press('보내기 창 열기', () => { speaker.stop(); platform.send(e.text).then((r) => (r === 'closed' ? tell('아직 보내지 않았어요. 보내시려면 보내기 창 열기 버튼을 다시 누르세요.') : r === 'no' ? tell('보내기 창을 열지 못했어요. 글 복사하기 버튼을 누르고, 카카오톡에 붙여 넣으세요.') : null)); })]),
      ...has(platform.copy, [press('글 복사하기', () => { speaker.stop(); platform.copy(e.text).then((ok) => tell(ok ? '복사했어요. 보내실 곳에 붙여 넣으세요.' : '복사하지 못했어요. 다시 누르셔도 안 되면, 크롬이나 사파리에서 말로를 열어 주세요.')); })])); bottom();
  }
  if (e.type === 'pad') pad(e.board, e.at);
  if (e.type === 'ready') status();
  if (e.type === 'settings') fill();
  if (e.type === 'open-settings') { for (const d of document.querySelectorAll('details.group')) d.open = true; go('settings'); if (e.at) $(e.at === 'theme' ? 's-theme' : 's-size').focus(); }
  board(e);
});
function choose(list) {
  linked = false;
  const c = $('choices'), held = c.contains(document.activeElement); c.hidden = !list.length; c.replaceChildren(...list.map((t) => press(t, () => app.hear(t)))); if (list.length) { $('acts').hidden = true; bottom(); }
  if (held && speaker.reader) { const h = [...$('log').querySelectorAll('h2')].at(-1); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } // 답이 오면 초점이 그리로 간다
  if (held && !speaker.reader) $('talk').focus({ preventScroll: true }); // 누른 버튼이 사라져도 초점이 문서 처음으로 튀지 않게
}

// ── 다른 앱이 앞에 있을 때 위쪽에 뜨는 판
const say = { text: '', state: 'idle', choices: [], old: false }; let soon = null;
function board(e) {
  if (!platform.panel) return; let focus = false;
  if (e.type === 'user') { say.text = ''; say.choices = []; }
  if (e.type === 'state') { say.state = e.state; if (e.state === 'working') { say.text = e.label ?? STATE.working; say.old = true; } if (e.state === 'listening') { say.text = STATE.listening; say.old = true; } if (e.state === 'idle') say.choices = []; }
  if (e.type === 'say' || e.type === 'answer') { const t = e.text ?? e.items.map((x) => x.full ?? x.text).filter((x, i, l) => x !== l[i - 1]).join('\n'); say.text = say.old || !say.text ? t : `${say.text}\n${t}`; say.old = false; }
  if (e.type === 'ask') say.choices = e.choices;
  if (e.type === 'focus') { focus = true; say.old = true; }
  if (e.type === 'remask') say.text = '';
  if (e.type === 'aimed') { clearTimeout(soon); if (e.stay) platform.panel({ text: say.text, state: say.state, choices: say.choices, focus: false }); else say.text = ''; say.focus = false; } // 톡백이 버튼에 가 있다. 판이 다시 떠서 초점을 빼앗지 않게. 다 하실 때까지 기다릴 때는 "다 했어요" 버튼이 있는 판을 남긴다
  if (!say.text || !['state', 'say', 'answer', 'ask', 'focus'].includes(e.type)) return;
  say.focus = say.focus || focus; clearTimeout(soon); soon = setTimeout(() => { platform.panel({ text: say.text, state: say.state, choices: say.choices, focus: !!say.focus }); say.focus = false; }, 50);
}

// ── 지금 켜진 것: 도와주는 가족이 무엇이 빠졌는지 한눈에 본다
const ON = [
  ...has(platform.mic, [['마이크', () => platform.mic(), () => app.listen()]]),
  ...has(platform.messages, [['카카오톡과 문자', () => platform.messages.ready(), () => app.setup('letters')]]),
  ...has(platform.phone, [[platform.pc ? '다른 프로그램 대신 쓰기' : '다른 앱 대신 쓰기', () => platform.phone.ready(), () => app.setup('phone')]]),
  ...has(platform.peek, [['어디서든 부르기', async () => isOn(await platform.peek.ready()), () => app.hear('어디서든 부르기 켜 줘')]]),
  ['AI 연결', async () => !!app.ai, () => app.hear('AI 연결해 줘')],
];
for (const [name, , turn] of ON) {
  const li = document.createElement('li'), t = document.createElement('span'), v = document.createElement('b'), b = document.createElement('button');
  t.textContent = name; v.textContent = name === 'AI 연결' ? '연결됨' : '켜짐'; v.hidden = true; b.type = 'button'; b.textContent = `${name === 'AI 연결' ? 'AI 연결하기' : `${name} 켜기`}`; b.onclick = () => { go('chat', false); if (name !== 'AI 연결' && platform.kind !== 'android') $('talk').focus({ preventScroll: true }); turn(); }; li.append(t, v, b); $('on-list').append(li);
}
$('on').hidden = !!trial;
async function status() { [...$('on-list').children].forEach(async (li, i) => { const ok = await Promise.resolve(ON[i][1]()).catch(() => false); li.children[1].hidden = !ok; li.children[2].hidden = !!ok; }); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) status(); });
if (platform.kind === 'desktop') $('s-voice').options[0].text = '알아서: 화면 낭독기가 켜져 있으면 화면 낭독기';
/** 컴퓨터: 부르는 단축키와 켤 때 함께 켜기 */
async function keys() {
  if (!platform.callKey) return; const k = await platform.callKey(), s = $('s-key'), now = k.key ? spoken(k.key) : '';
  $('keys').hidden = false; $('keys').textContent = `${now ? `다른 프로그램을 쓰시다가 ${now} 키를 함께 누르면 말로가 들어요.${k.extra ? ` ${spoken(k.extra)}도 돼요.` : ''} ` : '말로를 부르는 단축키를 다른 프로그램이 쓰고 있어요. 다른 단축키를 골라 보세요. '}멈출 때는 ESC 키를 누르세요. 답을 들으신 뒤에 ESC 키를 누르면 쓰시던 창으로 돌아가요.`;
  s.replaceChildren(...k.all.map((x) => { const o = el('option', spoken(x)); o.value = x; return o; })); s.value = k.key ?? k.want; $('s-start').value = (await platform.startup()) ? 'on' : 'off'; $('pc').hidden = false;
}
if (platform.callKey) {
  $('s-key').onchange = async (e) => { const to = e.target.value, k = await platform.callKey(to); await keys(); if (k.key !== to) app.speaker.say(`${spoken(to)}는 다른 프로그램이 쓰고 있어서 바꾸지 못했어요.`, { show: !speaker.reader }); };
  $('s-start').onchange = (e) => platform.startup(e.target.value === 'on');
}
if (matchMedia('(min-width:60em)').matches) for (const d of document.querySelectorAll('details.group')) d.open = true;
$('retry').onclick = () => { if (lastAsk) app.hear(lastAsk); };

$('talk').onclick = () => app.press();
$('stop').onclick = () => app.stop();
$('write').onsubmit = (e) => { e.preventDefault(); const t = $('text').value; $('text').value = ''; if (t.trim()) app.hear(t); };
const SAY = { repeat: '다시', next: '다음', unmask: '가린 것 읽어 줘' };
for (const b of document.querySelectorAll('[data-say]')) b.onclick = () => app.hear(SAY[b.dataset.say], b.dataset.say);
// 하는 일이 있으면 멈추고, 한가할 때는 쓰시던 창으로 돌아간다
addEventListener('keydown', async (e) => { if (e.key !== 'Escape') return; if (view !== 'chat') go('chat'); else if (onNow || sounding || !(await platform.home?.())) app.stop(); });

const store = platform.store;
let seen = '';
async function look() {
  const v = (await store.get('look')) ?? {};
  v.size ??= [1, 1.3, 1.7, 2.4].reduce((a, x) => (Math.abs(x - (platform.fontScale ?? 1)) < Math.abs(a - (platform.fontScale ?? 1)) ? x : a)); // 고르신 적이 없으면 휴대폰의 글자 크기를 따른다
  const now = `${v.size} ${v.width} ${v.theme}`, moved = seen && seen !== now; seen = now;
  root.style.setProperty('--size', v.size); root.toggleAttribute('data-big', v.size >= 1.7); root.dataset.width = v.width ?? 'full'; root.dataset.theme = v.theme ?? 'auto';
  if (moved) requestAnimationFrame(() => requestAnimationFrame(bottom)); // 글자가 커지면 방금 나온 답이 화면 밖으로 밀린다
  for (const s of document.querySelectorAll('[data-look]')) s.value = [...s.options].reduce((a, o) => (s.dataset.look === 'size' ? Math.abs(o.value - v.size) < Math.abs(a - v.size) : o.value === v.theme) ? o.value : a, s.options[0].value);
  return v;
}
async function fill() {
  const v = await look();
  const near = (el, x) => { el.value = [...el.options].reduce((a, o) => (Math.abs(o.value - x) < Math.abs(a - x) ? o.value : a), el.options[0].value); };
  near($('s-rate'), app.speaker.rate); if (made) $('s-tone').value = made.some((v) => v.id === speaker.tone) ? speaker.tone : ''; near($('s-size'), v.size ?? 1);
  $('s-voice').value = app.voice; root.toggleAttribute('data-reader', speaker.reader); $('s-follow').value = app.follow ? 'on' : 'off'; $('s-length').value = app.speaker.length; $('s-listen').value = app.autoListen ? 'on' : 'off';
  $('s-hours').value = app.gate.hours; $('s-habit').value = app.gate.useHabits ? 'on' : 'off';
  $('s-width').value = v.width ?? 'full'; $('s-theme').value = v.theme ?? 'auto'; $('s-about').value = app.about ?? ''; keys();
}
$('s-rate').onchange = async (e) => { await app.setRate(+e.target.value); app.sample(); };
$('s-tone').onchange = async (e) => { await app.setTone(e.target.value); app.sample(); };
$('hear').onclick = () => app.sample();
let made = null; // 이 기기의 한국말 목소리. 설정을 처음 열 때 한 번 모은다
async function tones() {
  if (made || speaker.reader) return; const list = (await platform.tts.voices?.().catch(() => null)) ?? []; if (list.length) made = list;
  $('s-tone').replaceChildren(...[{ id: '', name: '기본 목소리' }, ...(list.length > 1 ? list : [])].map((v) => { const o = el('option', v.name); o.value = v.id; return o; }));
  const n = $('tone-note'); n.hidden = list.length > 1; n.textContent = n.hidden ? '' : `이 기기에는 한국말 목소리가 ${list.length ? '하나예요' : '없어요'}.${platform.kind === 'android' ? ' 휴대폰 설정에서 “글자 읽어주기”를 찾으면 더 받을 수 있어요.' : ''}`;
  fill();
}
$('s-length').onchange = (e) => app.setLength(e.target.value, false);
$('s-voice').onchange = (e) => app.setVoice(e.target.value);
$('s-follow').onchange = async (e) => { app.follow = e.target.value === 'on'; await store.set('follow', app.follow); };
$('s-listen').onchange = async (e) => { app.autoListen = e.target.value === 'on'; await store.set('autoListen', app.autoListen); };
$('s-hours').onchange = (e) => app.gate.setHours(+e.target.value);
$('s-habit').onchange = (e) => app.gate.setUseHabits(e.target.value === 'on');
for (const k of ['size', 'width', 'theme']) $(`s-${k}`).onchange = async (e) => { await store.set('look', { ...((await store.get('look')) ?? {}), [k]: k === 'size' ? +e.target.value : e.target.value }); look(); };
for (const s of document.querySelectorAll('[data-look]')) s.onchange = () => { const x = $(`s-${s.dataset.look}`); x.value = s.value; x.dispatchEvent(new Event('change')); }; // 시작하기 화면의 보기 설정
$('s-about').onchange = (e) => app.setAbout(e.target.value);

await look();
const called = !!platform.peek?.up(); // 다른 앱 위에서 부르셔서 지금 켜졌다. 인사하지 않고 바로 듣는다. 처음 쓰시는 분은 말로 화면으로 모신다
if (called && !(await store.get('welcomed'))) await platform.peek.front();
const ring = platform.ready?.(); await platform.gate?.();
/** 화면 낭독기로 듣기를 잘못 누르시면 아무 소리도 나지 않고, 말로 목소리를 잘못 누르시면 톡백과 겹쳐 들린다. 되돌리는 버튼을 맨 앞에 둔다 */
function oops() {
  const back = speaker.reader; // 지금 화면 낭독기로 읽는 중이면 말로 목소리로, 아니면 화면 낭독기로 되돌린다
  const b = press(back ? '소리가 안 나면 누르세요. 말로 목소리로 듣기' : '톡백이나 보이스오버를 쓰시면 누르세요. 화면 낭독기로 듣기', async () => { $('talk').focus({ preventScroll: true }); speaker.stop(); await app.setVoice(back ? 'mallo' : 'reader'); speaker.say(back ? '네, 이제 제 목소리로 읽을게요. 말하기 버튼을 누르고 말씀하세요.' : '네, 이제 제 목소리는 끄고, 답은 화면 낭독기가 읽어요.'); });
  b.id = back ? 'oops' : 'to-reader'; $('log').before(b); const off = app.on((e) => { if (e.type === 'settings' && speaker.reader !== back) { b.remove(); off(); oops(); } });
}
addEventListener('mallo-mute', () => { const p = el('p', '이 인터넷 앱에서는 말로 목소리가 나오지 않아요. 크롬이나 사파리에서 열거나, 설정에서 “화면 낭독기로 읽기”를 고르세요.', 'mute'); p.setAttribute('role', 'alert'); $('log').before(p); });
if (platform.kind === 'web') queueMicrotask(() => { const off = app.on((e) => { if (e.type === 'ready') { off(); oops(); } }); });
await Promise.race([app.start({ quiet: called || !!((platform.lite || platform.kind === 'android') && await ring.then((a) => a?.back || a?.shared)) }).then(async () => { const a = await ring; if (a) await (platform.lite || a.shared ? app.arrive(a) : app.alarm(a)); }), new Promise((r) => { const off = app.on((e) => { if (e.type === 'ready') { off(); r(); } }); })]);
await fill();
if (lite) addEventListener('pageshow', (e) => { if (e.persisted && platform.left) platform.again().then((a) => app.arrive(a)); });
