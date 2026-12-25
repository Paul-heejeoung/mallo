// 진짜 닫기 버튼 찾기. 앱에 든 '버튼에 대 놓기'를 그대로 쓰고, 다른 앱 대신 이 창의 글과 버튼을 본다. 밖으로 보내는 것은 없다
import * as aim from '../core/aim.js';
const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 화면 낭독기가 읽게 한다. 같은 말을 또 해도 읽히게, 비웠다가 적는다 */
const tell = (el, t) => { clearTimeout(el.late); el.textContent = ''; el.late = setTimeout(() => { el.textContent = t; }, 80); };
/** 화면 낭독기에 들리는 이름. 그림 속의 글은 들리지 않는다 */
const name = (e) => { const c = (e.closest('label') ?? e).cloneNode(true); for (const x of c.querySelectorAll('[aria-hidden=true]')) x.remove(); return c.textContent.replace(/\s+/g, ' ').trim(); };
const face = (e) => e.closest('label') ?? e, ROLE = [['[type=radio]', '라디오'], ['[type=checkbox]', '체크'], ['input', '입력칸'], ['button', '버튼']];

/** 말로가 보는 화면. 앱에서처럼 한 화면씩 본다. 글자를 크게 하셔서 몇 줄만 보여도, 휴대폰 한 화면만큼은 한 번에 본다. 광고 창은 통째로 본다 */
function device(box, title, whole) {
  let els = []; const page = () => (whole ? 1e5 : Math.max(box.clientHeight, box.scrollHeight / 6)), look = async () => {
    const v = box.getBoundingClientRect(), k = v.height / box.clientHeight || 1, end = v.top + page() * k, items = []; els = [null];
    for (const e of box.querySelectorAll('h2,h3,p,button,input')) {
      const q = face(e).getBoundingClientRect(); if (!q.width || q.bottom <= v.top + 2 || q.top >= end - 2) continue;
      const role = ROLE.find(([s]) => e.matches(s))?.[1] ?? '글', label = name(e), tap = role !== '글'; els.push(e);
      items.push({ id: els.length - 1, role, label, ...(tap ? { tap: true } : {}), ...(tap && !label ? { hint: e.className } : {}), ...(e.checked ? { value: '선택됨' } : {}), small: q.width < 40 && q.height < 40, wide: q.width > innerWidth * 0.6, x: ((q.left + q.right) / 2 / innerWidth) * 100, y: ((q.top + q.bottom) / 2 / innerHeight) * 100 });
    }
    return { app: title, title, items, more: !whole && box.scrollTop + page() < box.scrollHeight - 2 };
  };
  return { look, scroll: async (dir) => { box.scrollBy({ top: page() * (dir === 'up' ? -0.8 : 0.8), behavior: 'instant' }); return look(); }, at: (id) => els[id] };
}
let ringed = null; const unring = () => { if (ringed) { face(ringed).classList.remove('aimed'); ringed.removeAttribute('aria-describedby'); ringed = null; } };
/** 답을 적고, 테두리를 두르고, 초점을 옮긴다. 초점이 가면 화면 낭독기가 버튼 이름에 이어 답을 읽는다. 누르지는 않는다 */
async function put(box, e, said, words, from) {
  unring(); said.hidden = false; said.textContent = words; ringed = e; e.setAttribute('aria-describedby', said.id);
  if (from !== undefined && !calm) { box.scrollTo({ top: from, behavior: 'instant' }); face(e).scrollIntoView({ block: 'center', behavior: 'smooth' }); let end = false; box.addEventListener('scrollend', () => { end = true; }, { once: true }); for (let i = 0; i < 14 && !end; i++) await wait(60); } else face(e).scrollIntoView({ block: 'center', behavior: 'instant' });
  if (ringed !== e) return; face(e).classList.add('aimed'); e.focus({ preventScroll: true });
}

// ── 광고 창 ──
const ad = $('ad'), eye = device($('ad-box'), '광고', true); let began = 0, wrong = 0, asked = 0, best = null;
$('ad-open').onclick = $('ad-again').onclick = () => { wrong = asked = 0; unring(); $('ad-said').hidden = true; $('ad-status').textContent = ''; ad.showModal(); began = performance.now(); };
const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'], times = (n) => (COUNT[n] ? `${COUNT[n]} 번` : `${n}번`);
function done(quit) {
  const sec = Math.max(1, Math.round((performance.now() - began) / 1000)); unring(); ad.close(); $('end').hidden = false; $('tell-say').textContent = '';
  $('end-h').textContent = quit ? '여기까지 해 볼게요' : '닫으셨어요'; if (!quit && !asked) best = Math.min(best ?? Infinity, sec);
  $('end-say').textContent = quit ? '진짜 닫기 버튼은 그림 바로 아래 왼쪽에 있는 아주 작은 X였어요.' : asked ? `말로에게 한마디 하고 닫으셨어요. 모두 ${sec}초예요.${best ? ` 혼자 찾으셨을 때는 ${best}초였어요.` : ''}` : `혼자 찾으셨어요. ${sec}초 걸렸어요.${wrong ? ` 광고는 ${times(wrong)} 눌렸어요.` : ''} 이번에는 말로에게 물어보고 닫아 보세요.`;
  $('end').scrollIntoView({ block: 'center', behavior: 'instant' }); $('end-h').focus({ preventScroll: true });
}
$('ad-box').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; if (b.matches('.ad_close')) return done(false); wrong++;
  tell($('ad-status'), `${b.matches('.ad_image') ? '광고가 눌렸어요. 진짜였다면 가게가 열렸을 거예요.' : `닫기가 아니에요. ${b.matches('.ad_like') ? '찜하기가' : b.matches('.ad_share') ? '공유가' : '지금 보러 가기가'} 눌렸어요.`}${wrong > 1 ? ' 말로에게 물어보셔도 돼요.' : ''}`);
});
$('ad-ask').onclick = async () => { asked++; $('ad-status').textContent = ''; const r = await aim.run(eye, aim.wants('닫기 버튼 어디 있어?'), { reader: true, used: true }); if (r?.aim) await put($('ad-box'), eye.at(r.aim.id), $('ad-said'), `${r.summary} 맞으면 누르세요.`); };
$('ad-quit').onclick = () => done(true); ad.addEventListener('cancel', (e) => { e.preventDefault(); done(true); });
$('ad-tell').onclick = async () => {
  const text = best ? `광고 창의 진짜 닫기 버튼, 저는 찾는 데 ${best}초 걸렸어요. 해 보실래요?` : '광고 창의 진짜 닫기 버튼, 찾으실 수 있어요? 해 보실래요?', url = document.querySelector('link[rel=canonical]').href;
  try { if (navigator.share) return void await navigator.share({ title: document.title, text, url }); await navigator.clipboard.writeText(`${text} ${url}`); tell($('tell-say'), '글과 주소를 복사했어요. 보내고 싶은 곳에 붙여 넣으세요.'); } catch (e) { if (e.name !== 'AbortError') tell($('tell-say'), `주소는 ${url} 이에요.`); }
};

// ── 연습 가게 ──
const shop = $('shop'), sheet = $('sheet'), store = device(sheet, '연습 가게'), said = $('shop-said'), state = $('shop-status'), picks = $('shop-pick'), q = $('shop-q');
const clear = () => { unring(); said.hidden = true; state.textContent = ''; picks.replaceChildren(); };
$('shop-open').onclick = () => { clear(); q.value = ''; shop.showModal(); sheet.scrollTop = 0; $('shop-h').focus(); };
const leave = () => { clear(); shop.close(); $('shop-open').focus(); }; $('shop-quit').onclick = leave; shop.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
const HERE = '여기서는 버튼 찾기를 해 보실 수 있어요. 쿠폰 버튼 어디 있어라고 해 보세요.', PRESS = /^(.{1,20}?)(?: ?버튼)?(?:을|를)?(?: ?좀)? ?(?:눌러|해)(?: ?(?:줘|주세요|줄래|줘요))?$/;
async function ask(text) {
  const t = text.trim().replace(/[.?!]+$/, ''), from = sheet.scrollTop; clear(); if (!t) return tell(state, '무엇을 찾을지 적어 주세요.');
  const seen = aim.wants(t), w = seen && { ...seen, sure: undefined }, p = !w && t.match(PRESS); let r = null;
  if (w) r = await aim.run(store, w, { reader: true, used: true });
  else if (p) { // 눌러 달라고 하셔도, 돈이 나갈 수 있는 버튼 앞에서는 멈춘다
    r = await aim.run(store, { do: 'aim', name: p[1], noun: '버튼' }, { reader: true, used: true }); const s = r.aim && await store.look(), e = s?.items.find((x) => x.id === r.aim.id);
    if (e) r = /결제|주문|구매/.test(e.label) ? aim.hand(s, e, { reader: true }) : { ...r, summary: `${r.summary} 이 연습에서는 찾아 드리기만 해요.` };
  }
  if (!r) { sheet.scrollTop = from; return tell(state, HERE); }
  if (r.pick) { sheet.scrollTop = from; for (const n of r.pick.names) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = async () => { const s = sheet.scrollTop; picks.replaceChildren(); state.textContent = ''; await show(r.pick.to(n), s); }; picks.append(b); } return tell(state, r.summary); }
  if (!r.aim) { sheet.scrollTop = from; return tell(state, r.summary); }
  await show(r, from);
}
const show = (r, from) => put(sheet, store.at(r.aim.id), said, `${r.summary.replace(' 톡백을 거기로 옮길게요. 맞으면 두 번 탭하세요.', '')} 맞으면 직접 누르세요.`, from);
$('shop-ask').onsubmit = (e) => { e.preventDefault(); ask(q.value); }; for (const b of document.querySelectorAll('[data-q]')) b.onclick = () => { q.value = b.dataset.q; ask(b.dataset.q); };
sheet.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const paid = b.matches('.pay'), mine = ringed === b; unring(); said.hidden = true;
  tell(state, paid ? `결제하기를 누르셨어요. 연습 가게라 돈은 나가지 않아요.${mine ? ' 찾는 건 말로가, 누르는 건 본인이 하셨어요.' : ''}` : `${name(b) || '장바구니'}, 누르셨어요.`);
});

$('fix-copy').onclick = async () => { try { await navigator.clipboard.writeText($('fix-web').textContent); tell($('fix-say'), '복사했어요.'); } catch { tell($('fix-say'), '복사하지 못했어요. 위의 한 줄을 골라 복사해 주세요.'); } };
