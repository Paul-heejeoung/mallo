// 보기 설정: 고른 값은 이 기기에만 남는다. 이 파일이 없어도 모든 내용을 읽고 내려받을 수 있다.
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
    const m = document.getElementById('mine'), u = navigator.userAgent;
    const os = /android/i.test(u) ? 'android' : /iphone|ipad/i.test(u) ? 'ios' : /windows/i.test(u) ? 'win' : /mac/i.test(u) ? 'mac' : '';
    if (m && os === 'ios') { m.textContent = '지금 쓰시는 아이폰용은 아직 없어요. 안드로이드 휴대폰이나 컴퓨터에서 받아 주세요.'; m.hidden = false; }
    else if (m && os) { const a = document.querySelector(`[data-os=${os}]`), l = document.createElement('a'); l.href = a.href; l.download = ''; l.textContent = `지금 쓰시는 기기용 바로 내려받기: ${a.querySelector('strong').textContent}`; m.append(l); m.hidden = false; }
  });
})();
