// 체험판에서는 첫 답장을 마치신 뒤에 한 번만 보인다. 초점은 옮기지 않는다
addEventListener('mallo-replied', () => { const t = document.getElementById('tell'); if (t && !t.dataset.done) { t.dataset.done = 1; t.hidden = false; } });
// 알려 주기: 휴대폰은 보내기 창을 열고, 없으면 주소를 복사한다. 누른 사람이 직접 고른 곳에만 간다
for (const b of document.querySelectorAll('.tellbtn')) b.onclick = async () => {
  const url = b.dataset.url, say = b.parentElement.querySelector('[role=status]');
  try { if (navigator.share) { await navigator.share({ title: '말로 써 보기', text: '화면을 안 보고 카톡에 답장해 보세요. 시각장애인을 위한 무료 AI 비서예요.', url }); return; } await navigator.clipboard.writeText(url); say.textContent = '주소를 복사했어요. 보내고 싶은 곳에 붙여 넣으세요.'; }
  catch (e) { if (e.name !== 'AbortError') say.textContent = `주소는 ${url} 이에요.`; }
};
