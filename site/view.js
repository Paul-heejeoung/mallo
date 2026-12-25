// 보기 설정: 고른 값은 이 기기에만 남는다. 이 파일이 없어도 모든 내용을 읽고 다운로드하을 수 있다.
(() => {
  const root = document.documentElement, KEY = 'mallo.view';
  let v = {}; try { v = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* 저장을 막아 둔 경우 */ }
  const set = (k, x) => (x ? root.setAttribute(k, x) : root.removeAttribute(k));
  const apply = () => { root.style.setProperty('--fs', v.size || 1); set('data-theme', v.theme); set('data-width', v.width); set('data-zoom', v.zoom); root.style.setProperty('--zoom', v.zoom || 1); };
  apply();
  addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('viewset'); box.hidden = false;
    const say = document.getElementById('viewsay');
    for (const s of box.querySelectorAll('select')) {
      s.value = v[s.name] || s.options[0].value;
      s.addEventListener('change', () => { v[s.name] = s.value === s.options[0].value ? '' : s.value; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 이번 화면에만 */ } apply(); say.textContent = `${s.labels[0].textContent}, ${s.selectedOptions[0].textContent}로 바꿨어요.`; });
    }
    const view = document.getElementById('view'); const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('pan').addEventListener('click', (e) => {
      const to = e.target.dataset.to; if (!to) return;
      if (to === 'off') { const z = box.querySelector('[name=zoom]'); z.value = z.options[0].value; z.dispatchEvent(new Event('change')); box.open = true; z.focus(); return; }
      const w = view.clientWidth * 0.6, h = view.clientHeight * 0.6, d = { left: [-w, 0], right: [w, 0], up: [0, -h], down: [0, h] }[to];
      const x = view.scrollLeft, y = view.scrollTop; view.scrollBy({ left: d[0], top: d[1], behavior: calm ? 'auto' : 'smooth' });
      const max = [view.scrollWidth - view.clientWidth, view.scrollHeight - view.clientHeight];
      if ((to === 'left' && x <= 1) || (to === 'up' && y <= 1) || (to === 'right' && x >= max[0] - 1) || (to === 'down' && y >= max[1] - 1)) say.textContent = '끝이에요.';
    });
    // 지금 쓰는 기기용을 맨 앞에 놓는다
    const m = document.getElementById('mine'), list = document.getElementById('files'); if (!m) return;
    const u = navigator.userAgent; const front = (ids, text) => { for (const id of ids.reverse()) { const li = list.querySelector(`[data-os=${id}]`); li.classList.add('mine'); list.prepend(li); } m.textContent = text; m.hidden = false; };
    if (/android/i.test(u)) front(['basic', 'android'], '지금 쓰시는 휴대폰용이 맨 앞에 있어요. 기본판을 먼저 받으세요.');
    else if (/iphone|ipad/i.test(u)) { m.textContent = '지금 쓰시는 아이폰용은 아직 없어요. 안드로이드 휴대폰이나 컴퓨터에서 받아 주세요.'; m.hidden = false; }
    else if (/windows/i.test(u)) front(['win'], '지금 쓰시는 윈도우용이 맨 앞에 있어요.');
    else if (/mac/i.test(u)) {
      const both = () => front(['mac', 'macintel'], '맥은 칩에 따라 두 가지예요. 2020년 말부터 나온 맥이면 첫 번째를 받으세요.');
      if (navigator.userAgentData?.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['architecture']).then((h) => (h.architecture === 'arm' ? front(['mac'], '지금 쓰시는 애플 칩 맥용이 맨 앞에 있어요.') : h.architecture === 'x86' ? front(['macintel'], '지금 쓰시는 인텔 칩 맥용이 맨 앞에 있어요.') : both()), both);
      else both();
    }
  });
})();
