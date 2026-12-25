// 웹 화면을 글로 읽고 누르는 부분. 페이지 안에서 돈다. 두 기기가 같이 쓴다.
import { checkTap } from './guard.js';
const page = function () {
  const M = (window.__mallo ??= (performance.setResourceTimingBufferSize?.(4000), { els: [], items: [], turn: new WeakMap() }));
  const ROLE = { a: '링크', button: '버튼', select: '선택 상자', textarea: '입력칸', summary: '버튼' };
  const AR = { button: '버튼', link: '링크', tab: '탭', checkbox: '체크', radio: '라디오', option: '선택지', menuitem: '메뉴', treeitem: '메뉴', menuitemcheckbox: '체크', menuitemradio: '라디오', switch: '스위치', combobox: '입력칸', searchbox: '입력칸', textbox: '입력칸' };
  const PRESS = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=tab],[role=checkbox],[role=radio],[role=switch],[onclick]', FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=image]),select,textarea';
  const css = (e, p) => getComputedStyle(e, p), box = (e) => e.getBoundingClientRect(), up = (e) => e.parentElement ?? e.getRootNode?.()?.host ?? null, big = (e) => { const r = box(e); return r.width > 1 && r.height > 1; };
  const clean = (s) => (s ?? '').replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '').replace(/[\uE000-\uF8FF\uFFFC]/g, ' ').replace(/\s+/g, ' ').trim().normalize('NFC'); // 그림 글꼴의 글자는 이름이 아니다. 보이지 않는 글자는 자리도 남기지 않는다
  // 내려가야 나타나는 글: 아직 투명하지만 쪽의 흐름 속, 화면 아래에 있다. 떠 있는 메뉴나 겹쳐 둔 창은 아니다
  const soon = (e) => { if (!e.checkVisibility({ checkVisibilityCSS: true })) return false; let x = e; while (x && css(x).opacity !== '0') x = up(x); if (!x || !/static|relative/.test(css(x).position)) return false; const r = box(x); return r.height > 20 && r.top > innerHeight * 0.8; };
  const vis = (e) => { if (e.closest('[aria-hidden="true"]') && !e.closest('dialog')) return false; if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && !soon(e)) return false; return big(e) || [...(e.shadowRoot ?? e).children].some(big); };
  const off = (e) => { const c = e.control ?? e; return c.matches(':disabled') || c.getAttribute('aria-disabled') === 'true' || e.getAttribute('aria-disabled') === 'true'; };

  // ── 손가락 모양 커서: 역할 표시 없이 만든 버튼은 이것으로만 안다. 커서가 시작되는 곳이 누르는 자리다 ──
  const hand = (e) => css(e).cursor === 'pointer', all = !!document.body && hand(document.body);
  const ON = /(^|[\s_-])(on|active|selected|checked|current)(?=$|[\s_-])/i, cls = (e) => e?.getAttribute?.('class') ?? '';
  const flat = (e) => { const k = [...e.children].filter((c) => clean(c.textContent)), d = k.map((c) => css(c).display); if (d.some((x) => !/^(inline|contents|none)/.test(x))) return k.length === 1 && flat(k[0]); const b = k.filter((c, i) => /^inline-/.test(d[i])).map((c) => c.tagName + cls(c)); return new Set(b).size === b.length; }; // 글이 한 덩어리인가. 같은 모양의 칸이 나란하면 하나하나가 버튼이다
  const kin = (e) => [e.previousElementSibling, e.nextElementSibling].some((x) => x?.tagName === e.tagName && hand(x)); // 같은 모양이 나란한 카드인가
  const plain = (e) => { if (all || e.shadowRoot || /^(LABEL|BODY|HTML|TR|OPTION)$/.test(e.tagName) || !hand(e) || (up(e) && hand(up(e))) || e.closest('label')) return false; const n = (clean(e.innerText) || clean(e.getAttribute('aria-label') || e.alt || e.title || [...e.querySelectorAll('img[alt],svg title')].map((i) => i.alt ?? i.textContent).join(' '))).length; return n > 0 && n <= 160 && (flat(e) || n <= 80 && kin(e)); };
  // 고른 칸은 이름표가 아니라 모양 이름(class)에만 적힌 때가 많다. 형제 가운데 그것만 그럴 때와, 누른 뒤 달라졌을 때만 믿는다
  const lit = (e) => [e, e.parentElement, ...e.querySelectorAll('*')].slice(0, 12).filter((x) => x && ON.test(cls(x))).length;
  const picked = (e) => [e, e.parentElement].some((x) => { if (!x || !ON.test(cls(x))) return false; const l = [...(x.parentElement?.children ?? [])].filter((y) => y.tagName === x.tagName); return l.length > (x.tagName === 'LI' ? 1 : 2) && l.some((y) => !ON.test(cls(y))); });

  const roleOf = (e) => {
    const t = e.tagName.toLowerCase(), r = e.getAttribute('role');
    if (r === 'combobox' && !/^(input|textarea)$/.test(t) && !e.isContentEditable && !e.querySelector(FIELD)) return '버튼'; // 눌러야 목록이 열리는 상자
    if (r && AR[r]) return AR[r];
    if (t === 'input') { const y = e.type; return y === 'hidden' ? null : ['button', 'submit', 'reset', 'image'].includes(y) ? '버튼' : y === 'checkbox' ? '체크' : y === 'radio' ? '라디오' : '입력칸'; }
    if (t === 'a' && (e.hasAttribute('href') || e.onclick)) return '링크';
    if (t !== 'a' && ROLE[t]) return ROLE[t];
    if (e.isContentEditable && !e.parentElement?.isContentEditable) return '입력칸';
    if (e.hasAttribute('onclick') || e.getAttribute('tabindex') === '0' || r === 'gridcell' && e.hasAttribute('aria-selected')) return '버튼';
    const c = t === 'label' ? e.control : null; if (c && /^(checkbox|radio)$/.test(c.type) && !vis(c)) return c.type === 'radio' ? '라디오' : '체크'; // 진짜 칸을 숨기고 이름표를 꾸며 놓은 것
    return plain(e) ? '버튼' : null;
  };
  const sender = (e) => (e.form ?? e.closest('form'))?.querySelector('button:not([type]),[type=submit],[type=image]') ?? null; // 사람이 엔터를 치면 그 양식의 첫 보내기 버튼이 눌린다
  /** 양식 없이 만든 칸(리액트로 만든 검색칸)의 엔터는 바로 옆 버튼과 같은 일을 할 때가 많다. 칸이 든 가장 가까운 상자에서, 칸 뒤에 오는 첫 버튼 */
  const mate = (e) => { for (let p = e.parentElement, i = 0; p && p !== document.body && i < 4; p = p.parentElement, i++) { const l = [...p.querySelectorAll('*')].slice(0, 60).filter((x) => !x.contains(e) && !x.matches(FIELD) && /^(버튼|링크)$/.test(roleOf(x)) && vis(x) && !/^$|지우기|삭제|초기화|닫기|음성|보기/.test(nameOf(x))); if (l.length) return l.find((x) => e.compareDocumentPosition(x) & 4) ?? l[0]; } return null; };
  /** 이름표가 없는 칸은 표의 머리글이나 바로 옆의 글이 이름이다 */
  const beside = (e) => {
    const d = e.closest('td,th'), tr = d?.parentElement;
    if (/^(checkbox|radio)$/.test(e.type)) return (tr ? [...tr.cells].filter((x) => x !== d).map((x) => clean(x.innerText)).filter(Boolean).join(', ') : '') || clean(e.nextSibling?.textContent) || clean(e.parentElement?.innerText).slice(0, 60);
    const h = tr && [...tr.cells].find((x) => x.tagName === 'TH'), l = h ? [...d.querySelectorAll(FIELD)] : []; return h ? `${clean(h.innerText)}${l.length > 1 ? ` ${l.indexOf(e) + 1}번째 칸` : ''}`.trim() : '';
  };
  const nameOf = (e) => {
    const by = e.getAttribute('aria-labelledby'); if (by) { const s = clean(by.split(/\s+/).map((i) => e.getRootNode().getElementById?.(i)?.textContent).join(' ')); if (s) return s; }
    const al = clean(e.getAttribute('aria-label')); if (al) return al;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) {
      const l = clean([...(e.labels ?? [])].map((x) => x.textContent).join(' ')); if (l) return l.slice(0, 80);
      if (/^(button|submit|reset|image)$/.test(e.type)) return clean(e.type === 'image' ? e.alt || e.title : e.value) || (e.type === 'submit' ? '보내기' : ''); // 그림 버튼의 name은 이름이 아니라 부호다
      return clean(e.placeholder || e.title) || beside(e) || (/^(checkbox|radio)$/.test(e.type) ? '' : clean(e.name));
    }
    if (e.isContentEditable) return clean(e.getAttribute('data-placeholder') || e.title);
    const t = clean(e.innerText) || (e.querySelector('style,script') ? '' : clean(e.textContent)) || clean([...e.querySelectorAll('slot')].flatMap((s) => s.assignedNodes({ flatten: true })).map((n) => n.textContent).join(' ')); if (t) return t.length > 300 ? `${t.slice(0, 300)}…` : t;
    return clean(e.alt || e.title || [...e.querySelectorAll('img[alt],[aria-label],svg title')].map((i) => i.alt || i.getAttribute('aria-label') || i.textContent).join(' ')).slice(0, 120);
  };
  /** 이름표와 다르게 눈에 보이는 글, 그림 이름, 풍선 도움말. 이름표는 '다음'인데 글은 '결제하기'인 버튼이 있다. 그림 글꼴의 낱말(delete)은 뺀다 */
  const others = (e, l) => { const eq = (t) => t.replace(/\s/g, ''), t = clean(e.innerText), pic = /^[a-z_]+$/.test(t) && l && e.querySelector('[class*=icon i],[class*=material i],[class*=symbol i]'); return [...new Set([pic ? '' : t, e.tagName === 'INPUT' && /^(button|submit|reset)$/.test(e.type) ? clean(e.value) : '', clean(e.alt), clean(e.title), clean(e.getAttribute('aria-label')), ...[...e.querySelectorAll('img[alt]')].map((i) => clean(i.alt))])].filter((x) => x && x.length <= 80 && !eq(l).includes(eq(x))); };
  const bare = (t) => t.replace(/[\d\s,.:]/g, ''); // 남은 시간이나 개수는 바뀌어도 같은 버튼이다
  /** '확인'이나 '네'가 든 가장 가까운 상자의 글. 창 하나를 돌려 쓰는 쪽에서는 버튼은 그대로인데 묻는 말만 바뀐다 */
  const ring = (e) => { if (!/^(확인|네|넵|예|응|맞|다음|계속|완료|진행|시작|취소|ok|yes|next|continue|confirm)/i.test(nameOf(e))) return null; for (let p = up(e), i = 0; p && p !== document.body && i < 6; p = up(p), i++) { const t = bare(clean(p.innerText)); if (t.length > bare(nameOf(e)).length + 6) return t.slice(0, 300); } return null; };
  const dial = (a) => decodeURIComponent(a.href.replace(/^\w+:(\/\/)?/, '')).replace(/[^\d*#]/g, '').replace(/^82/, '0').replace(/^(02|0\d\d|050\d)(\d{3,4})(\d{4})$|^(1\d{3})(\d{4})$/, (x, a, b, c, d, f) => (a ? `${a}-${b}-${c}` : `${d}-${f}`));

  // ── 표: 한 줄이 한 항목. 합친 칸은 값을 되풀이하고 빈칸도 적어야 어느 요일, 어느 좌석의 값인지 어긋나지 않는다 ──
  const cell = (d) => {
    const t = clean(d.innerText); if (t) return t; const i = [...d.querySelectorAll('img,svg,[aria-label]')], a = clean(i.map((x) => x.alt || x.getAttribute('aria-label') || x.querySelector('title')?.textContent || '').join(' ')); if (a) return a;
    if (i.length || [d, ...d.querySelectorAll('*')].some((x) => css(x).backgroundImage !== 'none' || !/^(none|normal|"\s*")$/.test(css(x, '::before').content))) return '그림'; // 뜻이 있는 표시인데 읽을 수 없다. 빈칸이라고 하면 틀린 말이 된다
    const p = d.querySelector(PRESS); return p ? nameOf(p) || (roleOf(p) ?? '') : '빈칸';
  };
  const TABLE = 'table,[role=table],[role=grid],[role=treegrid]', ROW = 'tr,[role=row]', CELL = '[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]';
  /** 표 태그 없이 역할만 적은 표(검색 맨 위의 AI 답, 달력) */
  const loose = (t) => {
    const rows = new Map(), head = []; let body = false, wide = 0;
    for (const r of t.querySelectorAll('[role=row]')) {
      if (r.tagName === 'TR' || r.closest(TABLE) !== t) continue; const l = [...r.querySelectorAll(CELL)].filter((d) => d.closest(ROW) === r && css(d).display !== 'none').map((d, at) => ({ d, at }));
      if (!body && l.length && l.every((x) => x.d.getAttribute('role') === 'columnheader')) l.forEach((x, i) => { const s = clean(x.d.innerText); if (s) (head[i] ??= []).push(s); }); else body = true; rows.set(r, l); wide = Math.max(wide, l.length);
    }
    return wide > 1 && rows.size > 1 ? { rows, col: (i) => (head[i] ?? []).join(' ') } : null;
  };
  const grid = (t) => {
    if (t.tagName !== 'TABLE') return loose(t); if (/^(none|presentation)$/.test(t.getAttribute('role') ?? '') || t.rows.length < 2 || t.querySelector('table')) return null;
    const th = !!t.querySelector('th'), rows = new Map(), hold = [], head = []; let body = false, wide = 0;
    for (const r of t.rows) {
      const l = [], own = [...r.cells].filter((d) => css(d).display !== 'none'); let c = 0; const fill = () => { for (; hold[c]?.n > 0; c++) { hold[c].n--; l[c] = hold[c].x; } };
      for (const d of own) { fill(); const x = { d, at: c }; for (let k = 0; k < Math.min(d.colSpan || 1, 40); k++, c++) { hold[c] = { n: (d.rowSpan || 1) - 1, x }; l[c] = x; } } fill();
      if (th && !body && own.length && (r.parentElement.tagName === 'THEAD' || own.every((d) => d.tagName === 'TH'))) l.forEach((x, i) => { const s = clean(x.d.innerText); if (s && !(head[i] ??= []).includes(s)) head[i].push(s); }); else body = true;
      rows.set(r, l); wide = Math.max(wide, l.length); if (!th && (l.length !== wide || t.querySelector(PRESS) || own.some((d) => clean(d.textContent).length > 60))) return null; // 자리를 잡으려고 쓴 표
    }
    return wide > 1 ? { rows, col: (i) => (head[i] ?? []).join(' ') } : null;
  };

  M.look = (from) => {
    const top = from === 'here' ? 0 : -1e9, items = [], tables = new Map(), seen = new Set(), empty = new Set(); M.els = []; M.names = []; M.near = []; M.last = null; let id = 0, chars = 0, more = false, text = null, mute = 0, glue = 0, col = '';
    const push = (it, e) => { items.push({ id: ++id, ...it, ...(col ? { col } : {}) }); M.els[id] = e; chars += it.label.length + 8 + (col ? col.length + 6 : 0); };
    // 체크박스 옆의 이름표처럼 방금 낸 칸의 이름과 같은 글만 버린다. 표나 목록의 같은 값은 버리면 자리가 밀린다
    const flush = () => { if (!text) return; const s = clean(text.s), was = items.at(-1); if (s && !(was?.tap && was.label === s && /체크|라디오|스위치|입력칸|선택 상자/.test(was.role))) for (let r = s; r;) { const k = r.length > 500 ? r.lastIndexOf(' ', 500) : -1, m = k > 300 ? k : 500; push({ role: text.h ? '제목' : '글', label: r.slice(0, m) }, text.e); r = r.slice(m).trim(); } text = null; }; // 긴 문단은 끊어 버리지 않고 나눠 낸다
    const add = (s, e) => { if (mute) return; text ??= { s: '', e, h: !!e.closest('h1,h2,h3,h4,[role=heading]') }; text.s += ` ${s}`; };
    const row = (n) => {
      const g = tables.get(n.closest(TABLE)), l = g?.rows.get(n); if (!l || n.querySelector(FIELD)) return false;
      const line = l.map((x) => (x.t ??= cell(x.d))).join(' | '); if (line.length > 400) { for (const x of l) { names.set(x.d, g.col(x.at)); if (x.t === '빈칸' && g.col(x.at)) empty.add(x.d); } return false; } // 글이 긴 칸은 따로따로 읽는다
      if (box(n).bottom <= top) return true; flush();
      const own = [...new Set(l)].filter((x) => x.d.closest(ROW) === n), hit = own.filter((x) => x.d.querySelector(PRESS) || roleOf(x.d)), me = n.hasAttribute('onclick') || n.getAttribute('role') === 'button' || n.getAttribute('tabindex') === '0' || !all && hand(n) && !hand(n.parentElement);
      if (me || !hit.length || own.some((x) => !hit.includes(x) && x.t !== '빈칸')) push(me ? { role: '버튼', label: line, tap: true } : { role: '글', label: line }, n); // 날마다 누르는 달력처럼 모두 누르는 칸이면 줄 글은 겹친다
      mute++; for (const x of hit) { col = g.col(x.at); walk(x.d); } mute--; col = ''; return true;
    };
    // 표 태그 없이 나란히 세운 칸(요일별 편성표, 진료 시간표): 칸 위에 적힌 머리글을 붙여 읽는다. 그냥 이어 읽으면 어제 것을 오늘 것이라고 하게 된다
    const names = new Map(), lanes = new Map(), DAY = /(^|\()[월화수목금토일](요일)?(\)|$)|\d{1,2}\s?[./월]\s?\d{1,2}/, SIDE = /^(시간|시각|구분|교시|요일|날짜|과목|진료\S{0,3})$/;
    const link = (e) => !!e.closest(PRESS) || !all && hand(e) || !!e.querySelector(PRESS) && clean(e.querySelector(PRESS).innerText) === clean(e.innerText);
    const heads = (n, r) => {
      let top = box(n).top; for (let a = up(n); a; a = up(a)) if (/auto|scroll|hidden/.test(css(a).overflowY)) top = Math.max(top, box(a).top); // 안쪽에서 넘기는 상자면 머리글은 그 상자 위에 있다
      for (let a = n.parentElement, i = 0; a && a !== document.documentElement && i < 7; a = a.parentElement, i++) {
        const l = [...a.querySelectorAll('a,button,li,dt,div,span,strong,em,b,p,th,td')].filter((e) => { if (e.textContent.length > 60 || !(n.compareDocumentPosition(e) & 2) || e.contains(n)) return false; const b = box(e); return b.width > 1 && b.bottom <= top + 8 && b.bottom > top - 160; }).map((e) => ({ e, b: box(e), t: clean(e.innerText) })).filter((x) => x.t && x.t.length <= 20);
        const hit = r.map((c) => l.filter((x) => Math.abs(x.b.left + x.b.right - c.left - c.right) < c.width * 0.4 && x.b.width <= c.width + 8).sort((x, y) => y.b.bottom - x.b.bottom || y.b.width - x.b.width)[0]), h = hit.slice(hit[0] ? 0 : 1), y = h.map((x) => x?.b.top);
        if (h.length < 2 || !h.every(Boolean) || Math.max(...y) - Math.min(...y) > 8 || new Set(h.map((x) => x.t)).size < h.length) continue;
        if (!h.some((x) => DAY.test(x.t)) && [...n.children].filter(big).every(link) && h.every((x) => link(x.e))) continue; // 탭 줄 위에 메뉴가 나란한 것이다. 요일은 눌러도 머리글이다
        if (!hit[0] ? clean(n.children[0].innerText).length <= 12 : SIDE.test(hit[0].t) || h.filter((x) => DAY.test(x.t)).length >= h.length / 2) return r.map((c, j) => ({ l: c.left, r: c.right, t: j || SIDE.test(hit[0]?.t) || DAY.test(hit[0]?.t) ? hit[j]?.t ?? '' : '' })); // 맨 앞의 시각 칸 위에 우연히 놓인 버튼은 머리글이 아니다
      }
      return null;
    };
    const lane = (n) => {
      const p = n.parentElement, m = n.children.length; if (!p || p.children.length < 3 || m < 3 || m > 40 || (lanes.get(p) ?? 0) === 2) return;
      const k = [...n.children].filter(big), r = k.map(box); if (k.length < 3 || k.length > 12 || r.some((x, i) => i && (x.left < r[i - 1].right - 4 || Math.abs(x.top - r[0].top) > 6))) return;
      let h = lanes.get(p); if (!h?.length) { h = heads(n, r); lanes.set(p, h ?? (lanes.get(p) ?? 0) + 1); } if (h) k.forEach((x, i) => { const c = (r[i].left + r[i].right) / 2; names.set(x, h.find((y) => c > y.l && c < y.r)?.t ?? ''); }); // 첫 줄이 머리글일 때도 있어 두 줄까지 찾아본다
    };
    // 옆에 숨겨 둔 전체 메뉴, 접어 둔 메뉴는 펼치기 전에는 읽지 않는다. 읽으면 본문이 밀려난다. 옆으로 넘기는 칸(저녁 편성표)은 링크만 있는 것이 아니라서 읽는다
    // 검색 결과마다 붙은 그림 링크는 이름이 '새 창 열림'뿐이고, 같은 곳으로 가는 이름 있는 링크가 옆에 있다. 자리만 차지하니 하나만 읽는다
    const NEW = /\s*[([]?\s*새\s?(창|탭)(에서|으로)?\s?(열림|열기|열립니다)?\s*[)\]]?$/, named = () => (M.named ??= new Set([...document.querySelectorAll('a[href]')].filter((a) => (clean(a.textContent) || clean(a.getAttribute('aria-label'))).replace(NEW, '') && vis(a)).map((a) => a.href))); M.named = null;
    const menu = (n, fix) => { const l = [...n.querySelectorAll('a[href],button')]; return l.length > (fix ? 2 : 8) && (fix || l.reduce((k, x) => k + clean(x.textContent).length, 0) > clean(n.textContent).length * 0.8); };
    const walk = (n) => {
      if (more || seen.has(n)) return;
      if (chars > 9000 || items.length > 300) { more = true; M.last = n.nodeType === 1 ? n : n.parentElement; return; }
      if (n.nodeType === 3) { if (mute || !clean(n.data)) return; const e = n.parentElement ?? n.parentNode.host, r = document.createRange(); r.selectNodeContents(n); if (r.getBoundingClientRect().bottom > top) add(n.data, e); return; }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|svg|HEAD)$/.test(n.tagName)) return;
      const c = css(n);
      if (n.tagName !== 'BODY') {
        if (!vis(n)) {
          if (c.display === 'none' || c.visibility !== 'visible' || n.getAttribute('aria-hidden') === 'true' && !n.closest('dialog')) return;
          const r = box(n), lone = c.opacity === '0' && n.matches('input[type=checkbox],input[type=radio]') && !n.labels?.length && r.width > 7; // 꾸민 그림 위에 투명하게 얹은 진짜 칸
          if (c.opacity === '0' && !lone) return;
          if (!lone && c.position === 'absolute' && r.width <= 1 && !n.matches(PRESS) && !n.querySelector(PRESS) && clean(n.innerText)) { const t = clean(n.innerText); if (box(n.parentElement ?? n).bottom > top && !(text && clean(text.s).endsWith(t))) add(t, n); return; } // 화면 낭독기에게만 들려주는 글(현재 온도, 하락)
          if (!lone && c.display !== 'contents' && !(n.shadowRoot ?? n).children.length) return;
        }
        const r = box(n), fix = c.position === 'fixed', far = (fix || c.position === 'absolute') && r.width > 1 && (r.right <= 0 || r.left >= innerWidth || fix && (r.bottom <= 0 || r.top >= innerHeight)), shut = (r.height < 2 || r.width < 2) && /hidden|clip/.test(c.overflow);
        if ((far || shut) && menu(n, fix)) return;
      }
      if (names.has(n)) { flush(); const was = col; col = names.get(n); names.delete(n); walk(n); flush(); col = was; return; }
      seen.add(n); if (empty.has(n)) { flush(); push({ role: '글', label: '빈칸' }, n); return; }
      if (n.matches(TABLE)) tables.set(n, grid(n)); else if (n.matches(ROW) && row(n)) return;
      const role = roleOf(n);
      if (role && !(role === '버튼' && !/^(BUTTON|INPUT|SUMMARY)$/.test(n.tagName) && (n.querySelector(PRESS) || clean(n.innerText).length > 160))) { // 버튼처럼 만든 큰 상자는 안의 것을 하나씩 읽는다
        if (box(n).bottom <= top) return;
        const raw = nameOf(n), it = { role, label: raw, tap: true }, ctl = n.control ?? n, field = /^(입력칸|선택 상자)$/.test(role);
        if (field && text && clean(text.s) === it.label) text = null; flush(); // 이름표를 칸 앞에서 또 읽지 않는다
        if (/^(INPUT|TEXTAREA)$/.test(n.tagName) && role === '입력칸') { it.password = n.type === 'password'; it.type = n.type; if (!it.password && n.value) it.value = n.value.slice(0, 200); if (n.readOnly) it.ro = true; } else if (n.isContentEditable && field) it.value = clean(n.innerText).slice(0, 200);
        if (n.tagName === 'SELECT') { const o = [...n.options], left = o.length - 25; it.value = clean(n.selectedOptions[0]?.textContent); it.label += ` (고를 것: ${o.slice(0, 25).map((x) => clean(x.textContent) + (x.disabled || x.parentElement.disabled ? ' 못 고름' : '')).join(', ')}${left > 0 ? `, 그 밖에 ${left}개, 끝은 ${clean(o.at(-1).textContent)}` : ''})`; }
        const pressed = n.getAttribute('aria-pressed'), turn = M.turn.get(n);
        if (/^(체크|라디오|스위치)$/.test(role)) it.checked = ctl.checked ?? n.getAttribute('aria-checked') === 'true'; else if (pressed) it.checked = pressed === 'true';
        else if (n.getAttribute('aria-selected') === 'true' || /^(true|page|step|location|date|time)$/.test(n.getAttribute('aria-current') ?? '')) it.checked = true; else if (turn != null) it.checked = lit(n) >= turn; else if (!field && picked(n)) it.checked = true;
        const ex = n.getAttribute('aria-expanded'); if (ex) it.open = ex === 'true'; else if (n.tagName === 'SUMMARY') it.open = !!n.parentElement?.open;
        if (off(n)) it.disabled = true;
        if (field) { const b = sender(n), m = b || n.tagName === 'SELECT' ? null : mate(n); if (b) it.enter = nameOf(b); else if (m) it.by = nameOf(m); } else { const o = others(n, it.label); if (o.length) it.also = o; }
        if (n.tagName === 'A') { if (/^tel:/i.test(n.protocol)) { const no = dial(n); if (no && !it.label.replace(/\D/g, '').includes(no.replace(/\D/g, ''))) it.label = `${it.label} ${no}`.trim(); } else if (/^https?:$/.test(n.protocol) && !n.hasAttribute('onclick') && n.href.split('#')[0] !== location.href.split('#')[0]) it.go = true; }
        const t = role === '링크' ? it.label.replace(NEW, '') : it.label; if (t) it.label = t; if (t || !it.go || !named().has(n.href)) { push(it, n); if (!field) { M.names[id] = bare(raw); M.near[id] = ring(n); } }
        if (/^(링크|체크|라디오)$/.test(role) && !/^INPUT$/.test(n.tagName)) { mute++; for (const x of n.querySelectorAll('a[href],button,input[type=button],input[type=submit],[role=button]')) if (x !== ctl) walk(x); mute--; } // 카드 링크 안의 담기 버튼, 동의 이름표 안의 전문 보기
        return;
      }
      if (c.contentVisibility === 'hidden') return; // 접힌 절. 안의 글은 링크만 빠진 채 반쪽으로 읽힌다. 펼친 뒤에 읽는다
      if (n.tagName === 'IMG') { const a = clean(n.alt); if (a.length > 1) add(a, n); return; }
      const block = !/^(inline|contents)$/.test(c.display) && !(/^inline-/.test(c.display) && (all || c.cursor !== 'pointer')); // 나란한 시간 칸은 나누고, 숫자와 원을 따로 꾸민 값은 붙여 둔다
      // 목록 한 줄과 이름·값 짝은 한 항목으로 모은다. "12시 맑음 3도"가 넷으로 갈리면 자리만 차지하고 짝도 흐려진다
      const one = !glue && n.tagName === 'LI' && !n.querySelector('li') && clean(n.innerText).length <= 120, pair = n.tagName === 'DT' && n.nextElementSibling?.tagName === 'DD' && clean(`${n.innerText} ${n.nextElementSibling.innerText}`).length <= 120, cut = block && (!glue || /^H\d$/.test(n.tagName));
      if (cut && !(n.tagName === 'DD' && text?.dt)) flush(); if (one) glue++;
      if (n.tagName === 'IFRAME') {
        let d = null; try { d = n.contentDocument; } catch { /* 다른 회사의 화면 */ }
        const r = box(n), t = clean(n.title || n.getAttribute('aria-label')); let host = ''; flush(); try { host = new URL(n.src).hostname; } catch { /* 빈 창 */ }
        if (d?.body) { walk(d.body); flush(); } else if (r.width > 120 && r.height > 60 && r.bottom > top && !/doubleclick|syndication|adservice|adnxs|criteo|taboola|dable|mobon|^ads?\d*\./i.test(host) && !/^(광고|advertisement)/i.test(t)) push({ role: '못 읽는 창', label: t || (/postcode/.test(n.src) ? '우편번호 찾기' : /captcha|turnstile|challenges/i.test(n.src) ? '사람인지 확인하는 창' : /youtube/.test(host) ? '유튜브 영상' : '다른 회사의 화면') }, n);
        return;
      }
      lane(n); const put = n.tagName === 'SLOT' ? n.assignedNodes({ flatten: true }) : []; for (const x of put.length ? put : (n.shadowRoot ?? n).childNodes) walk(x);
      if (one) glue--; if (pair && text) text.dt = true; else if (cut) flush();
    };
    // 위에 뜬 창부터 읽는다. 역할 표시가 없으면 화면 가운데에 떠 있는 고정 상자나, 어두운 막 위의 상자를 찾는다
    const at = (y) => { for (let e = document.elementFromPoint(innerWidth / 2, innerHeight * y); e && e !== document.body && e !== document.documentElement; e = up(e)) { const c = css(e); if (c.position === 'fixed' || c.position === 'absolute' && +c.zIndex > 99) return e; } return null; };
    const over = () => { const e = at(0.5), some = (x) => x && clean(x.innerText) && clean(x.innerText).length < clean(document.body.innerText).length * 0.8; return !e ? null : clean(e.innerText) ? (some(e) ? e : null) : [0.35, 0.65, 0.2, 0.8, 0.1, 0.9].map(at).find(some) ?? null; };
    const soft = new Set(), tops = [...document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')].filter(vis), o = document.body && over(); for (const x of [o, ...(M.was?.url === location.href ? layers().filter((e) => !M.was.up.has(e) && !M.was.up.has(bare(clean(e.innerText)))) : [])]) if (x && !tops.some((d) => d.contains(x) || x.contains(d))) { if (x !== o) soft.add(x); tops.push(x); } // 누른 뒤에 새로 뜬 상자(담았습니다, 완료되었습니다)도 먼저. 다시 그린 것뿐인 아래쪽 메뉴는 새것이 아니다
    for (const d of tops) { if (seen.has(d)) continue; const n = nameOf(d), l = items.length; push({ role: '창', label: `위에 뜬 창${clean(d.getAttribute('aria-label')) || d.hasAttribute('aria-labelledby') ? `: ${n.slice(0, 60)}` : ''}`, ...(soft.has(d) ? { soft: true } : {}) }, d); walk(d); flush(); if (items.length === l + 1) { items.pop(); id--; } }
    if (items.length) push({ role: '창', label: '여기까지 위에 뜬 창, 다음부터 뒤에 있는 화면' }, document.body);
    if (document.body) walk(document.body);
    flush(); M.items = items; if (items.at(-1)?.role === '창') items.pop();
    // 더 있음: 글이 잘렸거나, 안쪽 상자가 더 내려가거나, 넘기는 동안 목록이 늘었을 때만. 다 읽은 쪽에 붙이면 헛걸음을 시킨다
    const doc = document.scrollingElement, room = (x) => x.scrollHeight - x.scrollTop - x.clientHeight > 80;
    if (!more) more = [...document.querySelectorAll('*')].some((x) => x !== doc && x.clientHeight > innerHeight * 0.4 && room(x) && /auto|scroll/.test(css(x).overflowY) && x.tagName !== 'TEXTAREA' && vis(x)) || from === 'here' && !!M.by?.e.isConnected && M.by.e.scrollHeight > M.by.h + 40;
    const floats = (e) => { for (let x = e; x; x = up(x)) if (/fixed|sticky/.test(css(x).position)) return true; return false; };
    M.end = M.last ? null : M.els.slice(1).reverse().slice(0, 40).find((e) => e?.isConnected && e !== document.body && !floats(e)) ?? null;
    return { title: document.title, url: location.href, items, more };
  };

  /** 같은 이름의 버튼이 여럿일 때, 그 버튼이 든 줄의 글. 표면 몇째 칸인지도 */
  M.row = (i) => {
    const e = M.els[i], me = M.items.find((x) => x.id === i); if (!e?.isConnected || !me) return ''; const twins = M.items.filter((x) => x !== me && x.tap && x.label === me.label && x.role === me.role).map((x) => M.els[x.id]).filter(Boolean); if (!twins.length) return '';
    const bare = (t) => clean(t.replace(/\s+/g, ' ').replace(me.label, '')), cut = (l) => { let s = ''; for (const x of l) { if (s && s.length + x.length > 110) break; s += `${s ? ', ' : ''}${x}`; } return s.slice(0, 110); };
    const d = e.closest(`td,th,${CELL}`), tr = d?.closest(ROW), g = tr && grid(tr.closest(TABLE) ?? tr), l = g?.rows.get(tr);
    if (l) { const c = l.find((x) => x.d === d), own = bare(d.innerText); const one = (x) => { const t = clean(x.innerText); return !!t && t !== me.label && M.items.filter((y) => y.tap && y.label === t).length === 1; }; // 강좌 이름이 링크인 표: 화면에 하나뿐인 이름이면 어느 줄인지 알려 준다
      return cut([...[...new Set(l)].filter((x) => x.d !== d && (!x.d.querySelector(PRESS) && !roleOf(x.d) || one(x.d))).map((x) => cell(x.d)).filter((s) => !/^(빈칸|그림)$/.test(s)), ...(c && g.col(c.at) ? [`${g.col(c.at)} 칸`] : []), ...(own ? [own] : [])]); }
    const say = (p) => p.innerText.split('\n').map(clean).filter((x) => x && x !== me.label).map((x) => (x.endsWith(me.label) ? clean(x.slice(0, -me.label.length)) : x)); let p = e; while (p.parentElement && p !== document.body && !twins.some((t) => p.parentElement.contains(t))) p = p.parentElement;
    if (p !== e && say(p).length) return cut([...(me.col ? [`${me.col} 칸`] : []), ...say(p)]); // 이 버튼만 든 상자의 글
    while (p.parentElement && p !== document.body && !say(p).length) p = p.parentElement; const near = [e, ...twins].filter((t) => p.contains(t)).sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1)); return p === document.body ? '' : cut([...say(p).slice(0, 3), `${near.indexOf(e) + 1}번째`]);
  };

  /** 떠 있는 상자들. 누르기 전과 견주어 새로 뜬 것을 안다 */
  const layers = () => [...document.querySelectorAll('body *')].filter((e) => { const c = css(e); return (c.position === 'fixed' || c.position === 'absolute' && +c.zIndex > 99) && vis(e) && !!clean(e.innerText); });

  // ── 기다리기: 누르기 전에는 없던 '조회 중', 도는 그림이 없어질 때까지 ──
  const WAIT = /^.{0,24}((조회|검색|로딩|로드|불러오는|계산)(하는)?\s?중|불러오고\s?있|잠시만\s?기다|loading).{0,30}$/gim, WORK = /^.{0,24}(처리|확인|요청|저장|신청|예약|전송)(하는)?\s?중.{0,8}$/gm, body = () => document.body?.innerText ?? '';
  const busyMarks = (t) => (t.match(WAIT) ?? []).length + (t.match(WORK) ?? []).length + [...document.querySelectorAll('[aria-busy=true],[role=progressbar],[class*=loading i],[class*=spinner i],[class*=loader i],img[src*=loading i]')].filter(vis).length;
  M.busy = () => (M.was ? busyMarks(body()) > M.was.n : WAIT.test(body()) || !!document.querySelector('[aria-busy=true]'));
  const state = () => `${body()}\n${[...document.querySelectorAll('input,select,textarea')].map((x) => (x.type === 'password' ? x.value.length : x.checked ? 1 : x.value)).join('|')}`, shape = (e) => (e?.parentElement ?? e)?.outerHTML.slice(0, 4000) ?? '';
  const sent = () => performance.getEntriesByType('resource').filter((x) => /^(xmlhttprequest|fetch|beacon)$/.test(x.initiatorType) && !/analytics|tagmanager|doubleclick|facebook|clarity|hotjar|amplitude|mixpanel|beusable|wcs\.|\/(log|collect|track)/i.test(x.name)).length; // 방문 기록을 보내는 것은 빼고
  const mark = (e) => { M.hit = e; M.name = bare(nameOf(e)); M.bad = []; M.was = { net: sent(), n: busyMarks(body()), s: state(), c: shape(e), lit: lit(e), up: new Set(layers().flatMap((x) => [x, bare(clean(x.innerText))])), url: location.href }; };
  /** 누른 뒤: 달라진 것이 있는지, 채우지 않아 막힌 칸이 있는지, 무언가 보냈는지. 새 쪽이 떴으면 null */
  M.after = () => { const w = M.was; if (!w) return null; const same = w.s === state() && w.c === shape(M.hit); if (M.hit.isConnected && w.s === state()) { const n = lit(M.hit); if (n !== w.lit) M.turn.set(M.hit, Math.max(n, w.lit)); } return { same, bad: same ? M.bad.slice(0, 4) : [], sent: sent() > w.net }; };

  // ── 누르기: 손가락이 내는 신호를 차례대로 다 보낸다. 닿는 순간 열리는 목록 상자도 알아듣는다 ──
  const watch = (f) => { const bad = (v) => M.bad.push([nameOf(v.target).slice(0, 40), v.target.validationMessage]); document.addEventListener('invalid', bad, true); try { f(); } finally { document.removeEventListener('invalid', bad, true); } return true; };
  const press = (e) => watch(() => {
    mark(e); e.scrollIntoView({ block: 'center', behavior: 'instant' }); e.closest('a')?.removeAttribute('target');
    const r = box(e), x = r.x + r.width / 2, y = r.y + r.height / 2; let t = e;
    if (!e.matches(PRESS)) { const h = e.getRootNode().elementFromPoint?.(x, y), c = h?.closest(PRESS); if (h && e.contains(h) && !(c && c !== e && e.contains(c))) t = h; } // 진짜 손가락처럼 그 자리의 가장 안쪽을 누른다
    const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, detail: 1 }, P = (k, b = 0) => t.dispatchEvent(new PointerEvent(k, { ...o, detail: 0, buttons: b, pointerId: 1, pointerType: 'mouse', isPrimary: true })), S = (k, b = 0) => t.dispatchEvent(new MouseEvent(k, { ...o, buttons: b }));
    P('pointerover'); S('mouseover'); P('pointermove'); S('mousemove'); P('pointerdown', 1); if (S('mousedown', 1) && t.isConnected) (t.closest('a[href],button,input,select,textarea,[tabindex],[contenteditable]') ?? e).focus?.({ preventScroll: true });
    P('pointerup'); S('mouseup'); if (t.isConnected) { if (t.click) t.click(); else S('click'); }
  });
  M.tap = (i) => {
    const e = M.els[i], a = e?.closest?.('a[href]'); if (!e?.isConnected) return 'gone'; if (off(e)) return 'off'; if (e.type === 'file') return 'up';
    if (M.names[i] != null && bare(nameOf(e)) !== M.names[i]) return `new:${nameOf(e).slice(0, 60)}`; if (M.near[i] && ring(e) !== M.near[i]) return 'near'; // 읽은 뒤에 같은 자리의 이름이나 묻는 말이 바뀌었다("다음"에서 "결제하기"로)
    if (a && /^(tel|sms):$/i.test(a.protocol)) return `tel:${dial(a)}`; if (a && (a.hasAttribute('download') || /\.(pdf|hwpx?|docx?|xlsx?|pptx?|zip|apk|exe|dmg)($|\?)/i.test(a.pathname))) return 'file'; if (a && !/^(https?|javascript|about|blob):$/i.test(a.protocol)) return 'app';
    M.redo = () => press(e); return press(e);
  };
  M.kept = () => !!M.hit?.isConnected && bare(nameOf(M.hit)) === M.name;
  const enter = (e) => {
    const k = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, charCode: 13, bubbles: true, cancelable: true }, f = e.form ?? e.closest('form'), b = sender(e); if (b && off(b)) return 'off';
    return watch(() => { mark(e); if (e.dispatchEvent(new KeyboardEvent('keydown', k)) && e.dispatchEvent(new KeyboardEvent('keypress', k)) && f?.isConnected) { if (b) b.click(); else f.requestSubmit(); } e.dispatchEvent(new KeyboardEvent('keyup', k)); });
  };
  // 날짜와 시각 칸은 정해진 모양으로만 받는다. 말로 쓴 것을 그 모양으로 바꾼다
  const fit = (v, type) => { const p = (x) => String(x).padStart(2, '0'); let m; if (type === 'date' && (m = v.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/) ?? v.match(/^(\d{4})(\d\d)(\d\d)$/))) return `${m[1]}-${p(m[2])}-${p(m[3])}`; if (type === 'time' && (m = v.match(/(오전|오후)?\s*(\d{1,2})\s*(?::|시)\s*(\d{1,2}|반)?/))) return `${p(m[1] === '오후' && +m[2] < 12 ? +m[2] + 12 : m[1] === '오전' && +m[2] === 12 ? 0 : m[2])}:${p(m[3] === '반' ? 30 : m[3] ?? 0)}`; return v; };
  M.type = (i, v, submit) => {
    let e = M.els[i]; if (!e?.isConnected) return 'gone';
    // 칸 이름이나 감싼 상자를 골랐어도 진짜 칸을 찾는다
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && !e.isContentEditable) e = e.closest('label')?.control ?? e.querySelector('input:not([type=hidden]),textarea,select');
    if (!e) return 'list'; if (e.type === 'password') return 'pw'; if (e.type === 'file') return 'up'; if (/^(checkbox|radio|button|submit|image|reset)$/.test(e.type)) return 'press'; if (e.readOnly || off(e)) return 'ro';
    mark(e); e.scrollIntoView({ block: 'center', behavior: 'instant' }); e.focus({ preventScroll: true });
    if (e.tagName === 'SELECT') {
      const w = clean(v), l = [...e.options], bar = (x) => x.disabled || x.parentElement.disabled, hits = [(t) => t === w, (t) => t.startsWith(w), (t) => t.includes(w)].map((f) => l.filter((x) => w && f(clean(x.textContent)))).find((x) => x.length) ?? [], o = hits.find((x) => !bar(x));
      if (!o) return hits.length ? 'full' : `none:${l.filter((x) => !bar(x)).slice(0, 12).map((x) => clean(x.textContent)).join(', ')}`; e.selectedIndex = o.index;
    } else if (e.isContentEditable) e.textContent = v;
    else { v = fit(v, e.type); const P = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(e, v); }
    const key = (t) => e.dispatchEvent(new KeyboardEvent(t, { key: v.slice(-1) || 'Backspace', bubbles: true, cancelable: true }));
    key('keydown'); e.dispatchEvent(new InputEvent('input', { bubbles: true, data: v, inputType: 'insertText' })); key('keyup'); e.dispatchEvent(new Event('change', { bubbles: true }));
    if (v && e.tagName === 'INPUT' && e.value === '') return `blank:${e.type}`;
    if (submit) { M.redo = () => enter(e); return enter(e); } return true;
  };

  /** 아래로는 마지막으로 읽은 것을 맨 위로 올린다. 그래야 겹치지 않고, 이어지는 목록이 다음 것을 불러온다 */
  M.scroll = (d) => {
    const doc = document.scrollingElement, room = (x) => (d === 'up' ? x.scrollTop > 4 : x.scrollHeight - x.scrollTop - x.clientHeight > 4), can = (x) => x !== doc && x.clientHeight > 80 && room(x) && /auto|scroll/.test(css(x).overflowY);
    const inner = () => { for (let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); e; e = up(e)) if (can(e)) return e; return [...document.querySelectorAll('*')].filter(can).sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0]; };
    document.documentElement.style.overflowAnchor = 'none'; const to = d === 'up' ? null : M.last?.isConnected ? M.last : M.end?.isConnected ? M.end : null, b = room(doc) ? doc : inner() ?? doc; M.last = null; M.by = { e: b, h: b.scrollHeight };
    const was = [scrollY, b.scrollTop, to && box(to).top]; if (to) to.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (!to || Math.abs(box(to).top - was[2]) < 4) b.scrollBy({ top: (d === 'up' ? -1.5 : 0.9) * (b === doc ? innerHeight : b.clientHeight), behavior: 'instant' });
    return scrollY !== was[0] || b.scrollTop !== was[1];
  };
  /** 끝에 다다른 것 같을 때: 바닥까지 내렸다가(1) 제자리로(0). 바닥이 보여야 다음 것을 불러오는 목록이 많다 */
  M.deep = (on) => { const b = M.by?.e; if (!b?.isConnected) return false; if (on) { M.by.y = b.scrollTop; b.scrollTo({ top: b.scrollHeight, behavior: 'instant' }); } else b.scrollTo({ top: M.by.y, behavior: 'instant' }); return true; };
};
const SETUP = `(${page})()`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const WHY = {
  gone: '누르지 못했습니다. 화면이 바뀌었을 수 있으니 다시 읽으세요.', near: '누르지 않았습니다. 화면을 읽은 뒤에 이 버튼 앞의 글이 바뀌었습니다. 화면을 다시 읽고 정하세요.', off: '지금은 누를 수 없는 버튼입니다. 먼저 채우거나 골라야 할 것이 있는지 화면에서 보세요.',
  file: '파일을 받는 링크입니다. 이 창에서는 파일을 열지 못합니다. 같은 내용이 글로 적힌 쪽을 찾고, 없으면 파일이라 못 읽는다고 말하세요.', app: '다른 앱을 여는 링크입니다. 이 창에서는 열리지 않습니다.', up: '파일을 올리는 칸은 사용자가 직접 하셔야 합니다.',
  ro: '직접 쓸 수 없는 칸입니다. 눌러서 고르세요.', full: '고를 수 없게 막힌 항목입니다. 다른 것을 고르세요.', pw: '쓰지 못했습니다. 비밀번호는 사용자가 직접 넣으셔야 합니다.', press: '쓰는 칸이 아닙니다. 누르세요.', list: '쓰지 못했습니다. 목록에서 고르는 상자면 먼저 누르세요.',
};
const SHAPE = { date: '2026-12-28처럼', time: '15:00처럼', month: '2026-12처럼', number: '숫자만' };
const why = (r) => { const [k, ...x] = String(r ?? 'gone').split(':'), v = x.join(':'); return k === 'new' ? `누르지 않았습니다. 화면을 읽은 뒤에 이 버튼의 이름이 '${v}'(으)로 바뀌었습니다. 화면을 다시 읽고 정하세요.` : k === 'tel' ? `전화를 거는 링크입니다. 여기서는 걸지 못합니다. 번호는 ${v}입니다.` : k === 'blank' ? `칸이 받지 않는 모양이라 비어 있습니다. ${SHAPE[v] ?? '다른 모양으로'} 쓰세요.` : k === 'none' ? `그런 선택지가 없습니다. 고를 수 있는 것: ${v}` : WHY[k] ?? WHY.gone; };

/** 네이버 지도는 안쪽 창에 내용을 띄워서 읽지 못한다. 같은 내용을 글로 볼 수 있는 주소로 바꾼다 */
export function easy(url) {
  let u; try { u = new URL(url); } catch { return url; }
  if (!/(^|\.)map\.naver\.com$/.test(u.hostname)) return url;
  const train = /^\/p\/train\/?$/.test(u.pathname) && u.searchParams.get('trainPath'); if (/^end-train\//.test(train || '')) return `https://pt.map.naver.com/${train}`; // 기차 조회의 더보기
  const id = u.pathname.match(/\/(?:place|restaurant|hospital)\/(\d{5,})/)?.[1] ?? ['pinId', 'placeId', 'id'].map((k) => u.searchParams.get(k)).find((x) => /^\d{5,}$/.test(x ?? '')); if (id) return `https://m.place.naver.com/place/${id}/home`;
  const q = u.pathname.match(/\/search\/([^/]+)/)?.[1] ?? (/^\/search\/?$/.test(u.pathname) && u.hostname === 'm.map.naver.com' ? null : u.searchParams.get('query')); return q ? `https://m.map.naver.com/search?query=${encodeURIComponent(decodeURIComponent(q))}` : url;
}

/** native: {load(url, stay), run(js, act), loading(), back(), show(), hide(), said(), answer(list), depth()}. act: 누르거나 보내는 것이면 true, stay: 열린 새 창은 닫지 않고 그 안에서 연다
 *  depth: 홈페이지가 연 새 창이 몇 개 열려 있는지. 읽고 누르는 것은 늘 맨 위의 창이고, back은 더 돌아갈 데가 없으면 그 창을 닫는다
 *  said: 그사이 사이트가 띄운 창 [{type, text, ok}]. 화면에는 now(누르는 그 순간에 뜬 것)를 붙이고, did는 누른 뒤 화면이 바뀌었거나 무언가 보냈다, sent는 무언가 보냈다는 뜻이다. answer: 다음에 이 글과 똑같은 확인창이 뜨면 한 번만 확인으로 답한다 */
export function makeWeb(native) {
  const run = async (expr, act = false) => { const r = await native.run(`(()=>{try{${SETUP};return JSON.stringify({v:${expr}})}catch(e){return JSON.stringify({e:String(e&&e.stack||e)})}})()`, act); if (r == null) return null; const j = JSON.parse(r); if (j.e) throw new Error(`페이지 안 오류 ${j.e.slice(0, 300)}`); return j.v; };
  const loaded = async () => { for (let i = 0; i < 40 && (await native.loading()); i++) await wait(250); };
  const busy = async () => { let n = 0; while (n < 24 && (await run('__mallo.busy()').catch(() => false))) { n++; await wait(250); } if (n) await wait(200); };
  const settle = async () => { await wait(350); await loaded(); await wait(450); await busy(); };
  let from = 'top', last = '';
  const read = async () => {
    let s = null, was = null; const t0 = Date.now();
    for (let i = 0; i < 4 && Date.now() - t0 < 12000; i++) { s = await run(`__mallo.look(${JSON.stringify(from)})`).catch(() => null); const now = s?.items.length ? JSON.stringify(s.items) : null; if (s?.items.length > 2 || from === 'here' || now && now === was) break; was = now; await wait(900); }
    if (!s) throw new Error('페이지를 열지 못했습니다.');
    for (const e of s.items) { if (e.also) { const risk = (label) => ['ok', 'confirm', 'handoff'].indexOf(checkTap({ ...e, label }, s.title)), x = e.also.filter((t) => risk(t) > risk(e.label)).sort((a, b) => risk(b) - risk(a))[0]; if (x) e.label = e.label ? `${x} (${e.label})` : x; } delete e.also; } // 이름이 둘이면 더 위험한 쪽을 이름으로 삼는다
    return s;
  };
  const held = [], told = async () => [...held.splice(0), ...((await native.said?.().catch(() => null)) ?? [])], deep = async () => (await native.depth?.().catch(() => 0)) ?? 0;
  const NAME = { alert: '알림창', confirm: '확인창', prompt: '입력창' };
  /** 읽고, 그사이 사이트가 띄운 창의 글을 맨 앞에 붙인다. 지도처럼 못 읽는 주소로 갔으면 읽기 쉬운 주소로 바꿔 연다 */
  const look = async (hop = true, early = [], late = []) => {
    let s = await read(); const to = easy(s.url); if (hop && to !== s.url) { await native.load(to, true); await settle(); s = await read(); } if (await deep()) s.kid = true;
    const all = [...early.map((x) => ({ ...x, now: true })), ...late, ...(await told())], said = all.filter((x, i) => all.findIndex((y) => y.type === x.type && y.text === x.text && y.ok === x.ok) === i);
    if (said.length) { s.said = said; s.items = [...said.map((x, i) => ({ id: -1 - i, role: NAME[x.type] ?? NAME.alert, label: x.text })), ...s.items]; }
    last = JSON.stringify(s.items); return s;
  };
  /** 누르거나 보낸 뒤: 달라진 것이 없으면 조금 더 기다려 보고, 채우지 않아 막혔으면 어느 칸인지 말한다 */
  const after = () => run('__mallo.after()').catch(() => null);
  const landed = async (at, yes = 0, old = []) => {
    const early = await told(), done = async () => ((await deep()) === at ? after() : null); await settle(); let a = await done(); if (a?.same) { await wait(1200); await loaded(); await busy(); a = await done(); } // 새 창이 열리거나 닫혔으면 다른 화면이다
    const late = await told(), asked = (l) => l.some((x) => x.type === 'confirm'); // 서버에 물어보고 나서 되묻는 쪽도 있다. 네라고 하신 창이 뜨기를 조금 더 기다린다
    if (yes && !asked(early) && !asked(late)) { for (let i = 0; i < 12 && !asked(late); i++) { await wait(400); late.push(...(await told())); } if (asked(late)) { await settle(); a = await done(); } }
    await native.answer?.([]); const s = await look(true, early, [...old, ...late]); if (s.said) Object.assign(s, { did: !a?.same || a.sent, sent: !a || a.sent }); if (!a?.same || s.said) return s;
    if (a.bad.length) s.bad = a.bad.map(([n, m]) => `${n || '이름 없는 칸'}(${m})`).join(', '); else s.same = true; return s;
  };
  return {
    /** 다시 읽기. 늦게 뜨는 결과를 기다렸다가 읽는다. 아까와 똑같으면 바뀌기를 잠깐 더 기다려 본다 */
    async look() { await loaded(); await busy(); const was = last; let s = await look(); for (let i = 0; i < 4 && last === was; i++) { await wait(400); await busy(); s = await look(); } return s; },
    async open(url) { from = 'top'; await native.load(easy(url)); await settle(); return look(); },
    async tap(id) { from = 'top'; const at = await deep(), old = await told(), r = await run(`__mallo.tap(${Number(id)})`, true); if (r !== true) { held.push(...old); throw new Error(why(r)); } return landed(at, 0, old); }, // old: 누르기 전에, 때가 되어 저절로 뜬 창
    /** 방금 누른 것을 한 번 더 누르되, 이 글들과 똑같은 확인창에는 확인으로 답한다. 사용자가 네라고 하신 뒤에만 쓴다. id: 화면이 새로 그려져 그 버튼이 바뀌었을 때 누를 것 */
    async again(yes, id) { from = 'top'; await native.answer?.(yes); const at = await deep(), r = await run('__mallo.kept() ? __mallo.redo() : ' + (id > 0 ? `__mallo.tap(${Number(id)})` : '"gone"'), true); if (r !== true) { await native.answer?.([]); throw new Error(why(r)); } return landed(at, yes.length); },
    async type(id, text, submit) { from = 'top'; const at = await deep(), old = await told(), r = await run(`__mallo.type(${Number(id)},${JSON.stringify(String(text ?? ''))},${!!submit})`, true); if (r !== true) { held.push(...old); throw new Error(why(r)); } if (submit) return landed(at, 0, old); held.push(...old); await settle(); return look(); },
    async scroll(d) {
      await run(`__mallo.scroll(${JSON.stringify(d)})`); from = 'here'; await wait(700); await busy(); let s = await look(); if (d === 'up') return s;
      if (!s.more) { await run('__mallo.deep(1)'); await wait(900); await busy(); await run('__mallo.deep(0)'); s = await look(); if (!s.more) s.end = true; } return s;
    },
    async back() { from = 'top'; await native.back(); await settle(); let s = await look(false); if (easy(s.url) !== s.url) { await native.back(); await settle(); s = await look(false); } return s; },
    row: (id) => run(`__mallo.row(${Number(id)})`),
    show: () => native.show(), hide: () => native.hide(),
  };
}
