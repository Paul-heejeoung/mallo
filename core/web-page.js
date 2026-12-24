// 웹 화면을 글로 읽고 누르는 부분. 페이지 안에서 돈다. 두 기기가 같이 쓴다.
const page = function () {
  const M = (window.__mallo ??= { els: [] });
  const ROLE = { a: '링크', button: '버튼', select: '선택 상자', textarea: '입력칸', summary: '버튼' };
  const AR = { button: '버튼', link: '링크', tab: '탭', checkbox: '체크', radio: '라디오', option: '선택지', menuitem: '메뉴', switch: '스위치', combobox: '입력칸', searchbox: '입력칸', textbox: '입력칸' };
  const vis = (e) => { if (e.closest('[aria-hidden="true"]') && !e.closest('dialog')) return false; if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; const big = (x) => { const r = x.getBoundingClientRect(); return r.width > 1 && r.height > 1; }; return big(e) || [...e.children].some(big); };
  const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
  const roleOf = (e) => {
    const t = e.tagName.toLowerCase(), r = e.getAttribute('role');
    if (r && AR[r]) return AR[r];
    if (t === 'input') { const y = e.type; return y === 'hidden' ? null : ['button', 'submit', 'reset', 'image'].includes(y) ? '버튼' : y === 'checkbox' ? '체크' : y === 'radio' ? '라디오' : '입력칸'; }
    if (t === 'a') return e.hasAttribute('href') || e.onclick ? '링크' : null;
    if (ROLE[t]) return ROLE[t];
    if (e.isContentEditable && !e.parentElement?.isContentEditable) return '입력칸';
    if (e.hasAttribute('onclick') || e.getAttribute('tabindex') === '0') return '버튼';
    return null;
  };
  const nameOf = (e) => {
    const by = e.getAttribute('aria-labelledby'); if (by) { const s = clean(by.split(/\s+/).map((i) => document.getElementById(i)?.textContent).join(' ')); if (s) return s; }
    const al = clean(e.getAttribute('aria-label')); if (al) return al;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) { const l = clean([...(e.labels ?? [])].map((x) => x.textContent).join(' ')); if (l) return l.slice(0, 80); if (['button', 'submit', 'reset'].includes(e.type)) return clean(e.value) || (e.type === 'submit' ? '보내기' : ''); return clean(e.placeholder || e.title || e.name); }
    const t = clean(e.innerText || e.textContent); if (t) return t.slice(0, 160);
    return clean(e.title || [...e.querySelectorAll('img[alt],[aria-label],svg title')].map((i) => i.alt || i.getAttribute('aria-label') || i.textContent).join(' ')).slice(0, 120);
  };
  M.look = (from) => {
    const top = from === 'here' ? 0 : -1e9;
    const items = []; M.els = []; let id = 0, chars = 0, more = false, text = null;
    const flush = () => { if (text) { const s = clean(text.s); if (s && items.at(-1)?.label !== s) { items.push({ id: ++id, role: text.h ? '제목' : '글', label: s.slice(0, 500) }); M.els[id] = text.e; chars += s.length; } text = null; } };
    const seen = new Set();
    const walk = (n) => {
      if (more || seen.has(n)) return;
      if (chars > 9000 || items.length > 240) { more = true; M.last = n.nodeType === 1 ? n : n.parentElement; return; }
      if (n.nodeType === 3) { if (clean(n.data)) { const e = n.parentElement, r = document.createRange(); r.selectNodeContents(n); if (r.getBoundingClientRect().bottom > top) { text ??= { s: '', e, h: !!e.closest('h1,h2,h3,h4,[role=heading]') }; text.s += ` ${n.data}`; } } return; }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|svg|HEAD)$/.test(n.tagName)) return;
      if (n.tagName !== 'BODY' && !vis(n)) { if (getComputedStyle(n).display !== 'contents' && !(n.children.length && getComputedStyle(n).display !== 'none' && getComputedStyle(n).visibility !== 'hidden')) return; }
      seen.add(n);
      const role = roleOf(n);
      if (role) {
        const inner = role === '버튼' && !/^(BUTTON|INPUT|SUMMARY)$/.test(n.tagName) && n.querySelector('a[href],button,input,select,textarea');
        if (!inner) {
          if (n.getBoundingClientRect().bottom <= top) return;
          flush();
          const it = { id: ++id, role, label: nameOf(n), tap: true };
          if (/^(INPUT|TEXTAREA)$/.test(n.tagName) && role === '입력칸') { it.password = n.type === 'password'; it.type = n.type; if (!it.password && n.value) it.value = n.value.slice(0, 200); }
          if (n.tagName === 'SELECT') { it.value = clean(n.selectedOptions[0]?.textContent); it.label += ` (고를 것: ${[...n.options].slice(0, 25).map((o) => clean(o.textContent)).join(', ')})`; }
          if (role === '체크' || role === '라디오' || role === '스위치') it.checked = n.checked ?? n.getAttribute('aria-checked') === 'true';
          if (n.getAttribute('aria-selected') === 'true' || n.getAttribute('aria-current')) it.checked = true;
          if (n.disabled || n.getAttribute('aria-disabled') === 'true') it.disabled = true;
          items.push(it); M.els[id] = n; chars += it.label.length + 8; return;
        }
      }
      if (n.tagName === 'IMG') { const a = clean(n.alt); if (a && a.length > 1) { text ??= { s: '', e: n }; text.s += ` ${a}`; } return; }
      const block = !/^(inline|contents)/.test(getComputedStyle(n).display);
      if (block) flush();
      if (n.tagName === 'IFRAME') { try { if (n.contentDocument?.body) walk(n.contentDocument.body); } catch { /* 다른 곳의 화면은 못 읽는다 */ } return; }
      for (const c of (n.shadowRoot ?? n).childNodes) walk(c);
      if (block) flush();
    };
    for (const d of document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')) if (vis(d)) walk(d);
    if (document.body) walk(document.body);
    flush();
    return { title: document.title, url: location.href, items, more };
  };
  M.tap = (i) => { const e = M.els[i]; if (!e?.isConnected) return false; e.scrollIntoView({ block: 'center' }); e.focus?.(); if (e.tagName === 'A') e.removeAttribute('target'); e.click(); return true; };
  M.type = (i, v, submit) => {
    let e = M.els[i]; if (!e?.isConnected) return false;
    // 칸 이름이나 감싼 상자를 골랐어도 진짜 칸을 찾는다
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && !e.isContentEditable) e = e.closest('label')?.control ?? e.querySelector('input:not([type=hidden]),textarea,select');
    if (!e) return false;
    if (e.type === 'password') return false;
    e.scrollIntoView({ block: 'center' }); e.focus();
    if (e.tagName === 'SELECT') { const o = [...e.options].find((x) => clean(x.textContent) === clean(v)) ?? [...e.options].find((x) => clean(x.textContent).includes(clean(v))); if (!o) return false; e.value = o.value; }
    else if (e.isContentEditable) { e.textContent = v; }
    else { const P = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(e, v); }
    e.dispatchEvent(new InputEvent('input', { bubbles: true, data: v })); e.dispatchEvent(new Event('change', { bubbles: true }));
    if (submit) { const k = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }; const go = e.dispatchEvent(new KeyboardEvent('keydown', k)); e.dispatchEvent(new KeyboardEvent('keyup', k)); if (go && e.form) e.form.requestSubmit(); }
    return true;
  };
  M.scroll = (d) => { if (d === 'up') { scrollBy(0, -innerHeight * 1.5); } else if (M.last?.isConnected) M.last.scrollIntoView({ block: 'start' }); else scrollBy(0, innerHeight * 0.9); return true; };
};
const SETUP = `(${page})()`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** native: {load(url), run(js), loading(), back(), show(), hide()} */
export function makeWeb(native) {
  const run = async (expr) => { const r = await native.run(`(()=>{try{${SETUP};return JSON.stringify({v:${expr}})}catch(e){return JSON.stringify({e:String(e&&e.stack||e)})}})()`); if (r == null) return null; const j = JSON.parse(r); if (j.e) throw new Error(`페이지 안 오류 ${j.e.slice(0, 300)}`); return j.v; };
  const settle = async () => { await wait(350); for (let i = 0; i < 40 && (await native.loading()); i++) await wait(250); await wait(450); };
  let from = 'top';
  const look = async () => {
    let s = null; const t0 = Date.now();
    for (let i = 0; i < 4 && Date.now() - t0 < 12000; i++) { s = await run(`__mallo.look(${JSON.stringify(from)})`).catch(() => null); if (s?.items.length > 2) break; await wait(900); }
    if (!s) throw new Error('페이지를 열지 못했습니다.');
    return s;
  };
  return {
    look,
    async open(url) { from = 'top'; await native.load(url); await settle(); return look(); },
    async tap(id) { from = 'top'; if (!(await run(`__mallo.tap(${id})`))) throw new Error('누르지 못했습니다. 화면이 바뀌었을 수 있으니 다시 읽으세요.'); await settle(); return look(); },
    async type(id, text, submit) { from = 'top'; if (!(await run(`__mallo.type(${id},${JSON.stringify(text)},${!!submit})`))) throw new Error('쓰지 못했습니다.'); await settle(); return look(); },
    async scroll(d) { await run(`__mallo.scroll(${JSON.stringify(d)})`); from = 'here'; await wait(700); return look(); },
    async back() { from = 'top'; await native.back(); await settle(); return look(); },
    show: () => native.show(), hide: () => native.hide(),
  };
}
