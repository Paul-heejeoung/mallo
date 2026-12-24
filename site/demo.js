// 들어 보기: 누른 사람에게만 소리를 낸다. 이 파일이 없어도 대화와 신호 설명은 글로 읽을 수 있다.
import { tone, VIBES } from './signals.js';
const $ = (id) => document.getElementById(id), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const voices = () => new Promise((r) => { if (!window.speechSynthesis) return r([]); const v = speechSynthesis.getVoices(); if (v.length) return r(v); speechSynthesis.onvoiceschanged = () => r(speechSynthesis.getVoices()); setTimeout(() => r(speechSynthesis.getVoices()), 2000); });
const buzz = (n) => { try { navigator.vibrate?.(VIBES[n].slice(1)); } catch { /* 진동이 없는 기기 */ } tone(n); };
for (const li of $('signals').children) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '들어 보기'; b.setAttribute('aria-label', `${li.querySelector('strong').textContent}, 신호 들어 보기`); b.onclick = () => buzz(li.dataset.sig); li.prepend(b); }
const ko = (await voices()).filter((v) => /^ko/i.test(v.lang));
if (ko.length) {
  const voice = ko.find((v) => /natural|premium|enhanced|yuna|유나|heami|google/i.test(v.name)) ?? ko[0], play = $('play'); let run = 0; $('play-wrap').hidden = false;
  const say = (t, me) => new Promise((done) => { const u = new SpeechSynthesisUtterance(t); u.voice = voice; u.lang = 'ko-KR'; u.pitch = me ? 0.75 : 1.1; u.onend = u.onerror = done; setTimeout(done, 4000 + t.length * 350); speechSynthesis.speak(u); });
  const end = () => { run++; speechSynthesis.cancel(); play.textContent = '대화 들어 보기'; for (const l of $('chat').children) l.classList.remove('on'); };
  play.onclick = async () => {
    if (play.textContent === '멈추기') return end();
    const my = ++run; play.textContent = '멈추기'; await wait(900); // 스크린 리더가 단추 이름을 다 읽을 틈
    for (const [i, li] of [...$('chat').children].entries()) {
      if (my !== run) return; for (const l of $('chat').children) l.classList.toggle('on', l === li);
      const me = li.classList.contains('me'); if (!me) { buzz(i === 1 ? 'private' : 'done'); await wait(800); } if (my !== run) return;
      await say(li.querySelector('span').textContent, me); if (me && my === run) { buzz('heard'); await wait(500); }
    }
    if (my === run) end();
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') end(); }); addEventListener('pagehide', end);
}
