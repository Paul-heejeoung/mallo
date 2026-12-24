// 인터넷이 없어도 열리게 하고, 휴대폰 홈 화면에 둘 수 있게 한다
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
let ask = null; const b = document.getElementById('put'), box = document.getElementById('putbox');
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; b.hidden = false; });
b.onclick = async () => { if (!ask) return; ask.prompt(); const r = await ask.userChoice; ask = null; if (r.outcome === 'accepted') { b.hidden = true; document.getElementById('putsay').textContent = '홈 화면에 두었어요. 다음부터는 홈 화면의 말로를 여시면 돼요.'; } };
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) box.hidden = true;
