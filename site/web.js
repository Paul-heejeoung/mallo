// 인터넷이 없어도 열리게 하고, 휴대폰 홈 화면에 둘 수 있게 한다
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
let ask = null; const all = [...document.querySelectorAll('[data-put]')], box = document.getElementById('putbox');
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; for (const b of all) b.hidden = false; });
for (const b of all) b.onclick = async () => {
  const say = b.nextElementSibling, e = ask; ask = null; // 한 번 물은 창은 다시 쓸 수 없다
  if (!e) { say.textContent = '이 버튼으로는 지금 추가할 수 없어요. 인터넷 앱의 메뉴에서 홈 화면에 추가를 고르세요.'; return; }
  e.prompt(); if ((await e.userChoice).outcome !== 'accepted') { say.textContent = '추가하지 않았어요. 추가하시려면 인터넷 앱의 메뉴에서 홈 화면에 추가를 고르세요.'; return; }
  say.removeAttribute('role'); say.tabIndex = -1; say.textContent = '추가했어요. 다음부터는 홈 화면이나 앱 목록에서 말로를 여시면 돼요. 갤럭시에서는 앱스 화면에만 있을 수 있어요.'; say.focus(); // 누르신 버튼이 사라지면 화면 낭독기가 화면 맨 위로 돌아간다. 먼저 이 글로 옮긴다
  for (const x of all) x.hidden = true;
};
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) box.hidden = true;
