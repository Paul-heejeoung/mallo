import { tone, VIBES } from './signals.js';

// 설치하지 않고 써 보는 체험판. 두뇌는 앱과 같고, 메시지만 지어낸 것이다. 진짜 카카오톡과 문자에는 닿지 않는다.
const ONLY = '휴대폰에 설치한 말로에서 할 수 있어요.';
export function web() {
  const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition, mem = new Map(), ago = (m) => Date.now() - m * 60000;
  let read = false, found = null, cancel = null, rec = null;
  const voices = () => new Promise((r) => { if (!window.speechSynthesis) return r([]); const v = speechSynthesis.getVoices(); if (v.length) return r(v); speechSynthesis.onvoiceschanged = () => r(speechSynthesis.getVoices()); setTimeout(() => r(speechSynthesis.getVoices()), 1500); });
  const pick = async () => { const v = (await voices()).filter((x) => /^ko/i.test(x.lang)); return v.find((x) => /natural|premium|enhanced|google|online/i.test(x.name)) ?? v.find((x) => /yuna|유나|heami|sunhi/i.test(x.name)) ?? v[0] ?? null; };
  const talks = [
    { id: '1', kind: 'kakao', who: '엄마', group: false, fresh: true, canReply: true, items: [{ from: '엄마', text: '오늘 저녁에 올 때 두부 좀 사 와', time: ago(10) }] },
    { id: '2', kind: 'sms', who: '행복은행', group: false, fresh: true, canReply: false, items: [{ from: '행복은행', text: '국민연금 612,000원이 입금되었습니다. 잔액 1,840,500원', time: ago(42) }] },
    { id: '3', kind: 'kakao', who: '산악회', group: true, fresh: true, canReply: true, items: [{ from: '영수', text: '토요일 아침 9시에 관악산 입구에서 봐요', time: ago(65) }] },
  ];
  return {
    kind: 'web', signal: (n) => { try { navigator.vibrate?.(VIBES[n]?.slice(1) ?? []); } catch { /* 진동이 없는 기기 */ } tone(n); },
    trial: {
      hello: '말로 체험판이에요. 연습용 메시지가 세 개 와 있어요. 카카오톡 읽어 줘라고 말하거나 써 보세요.',
      sent: ' 체험판이라 진짜로 나가지는 않았어요.', friend: '체험판에서는 연습용 메시지를 보낸 엄마와 산악회에게만 답장해 보실 수 있어요.',
      eyes: `체험판에서는 카메라를 쓰지 않아요. 약 봉투나 고지서 읽기는 ${ONLY}`, update: '체험판은 늘 가장 새 판이에요.', task: `그 일은 체험판에서 하지 못해요. 기차표 찾기나 다른 앱 대신 쓰기는 ${ONLY}`,
      news: `새 소식은 ${ONLY}`, open_app: `다른 앱 열기는 ${ONLY}`, calendar: `달력은 ${ONLY}`, read_screen: `다른 앱 화면 읽기는 ${ONLY}`, press: `대신 누르기는 ${ONLY}`,
      connect: `인공지능 잇기는 ${ONLY}`, login_way: `인공지능 잇기는 ${ONLY}`, have_key: `인공지능 잇기는 ${ONLY}`, connect_service: `다른 서비스 잇기는 ${ONLY}`,
    },
    /** 브라우저는 사람이 한 번 누른 뒤에만 소리를 내게 한다. 시작하기를 누를 때까지 기다린다 */
    gate: () => new Promise((r) => { const b = document.getElementById('begin'); const c = document.getElementById('begin-reader'); c.disabled = b.disabled = false; b.onclick = c.onclick = (e) => { read = e.currentTarget === c; tone('done'); if (!read) try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch { /* 소리 없는 브라우저 */ } document.getElementById('intro').hidden = true; document.getElementById('app').hidden = false; if (!read) document.getElementById('talk').focus(); r(); }; }),
    reader: { on: async () => read, hush() {} }, // 누리집은 화면 낭독기가 켜져 있는지 알 수 없어, 시작할 때 고르신 대로 한다
    tts: {
      async speak(text, { rate = 1, volume = 1 } = {}) {
        (window.__said ??= []).push(text); const voice = await (found ??= pick()); if (!voice) return new Promise((r) => { const t = setTimeout(r, 400 + text.length * 60); cancel = () => { clearTimeout(t); r(); }; });
        await new Promise((done) => {
          const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = 'ko-KR'; u.rate = rate; u.volume = volume;
          const guard = setTimeout(end, 4000 + text.length * 400 / rate); function end() { clearTimeout(guard); cancel = null; done(); }
          u.onend = u.onerror = end; cancel = end; window.__u = u; speechSynthesis.speak(u); // __u: 말하는 도중에 치워지면 끝 신호가 오지 않는 브라우저가 있다
        });
      },
      stop() { window.speechSynthesis?.cancel(); cancel?.(); },
    },
    stt: {
      available: !!Rec,
      listen: () => new Promise((resolve) => {
        if (!Rec) return resolve({ error: 'none' });
        const x = (rec = new Rec()); let got = '', why = 'silence'; x.lang = 'ko-KR'; x.interimResults = false; x.maxAlternatives = 1;
        const guard = setTimeout(() => x.stop(), 15000);
        x.onresult = (e) => { got = [...e.results].map((r) => r[0].transcript).join(' '); }; x.onerror = (e) => { why = /not-allowed|service/.test(e.error) ? 'permission' : e.error === 'aborted' ? 'cancelled' : 'silence'; };
        x.onend = () => { clearTimeout(guard); if (rec === x) rec = null; resolve(got ? { text: got } : { error: why }); };
        try { x.start(); } catch { resolve({ error: 'silence' }); }
      }),
      stop() { rec?.abort(); },
    },
    store: { get: async (k) => (k === 'welcomed' ? true : mem.get(k)), set: async (k, v) => { mem.set(k, v); } }, // 아무것도 남기지 않는다
    secret: { get: async () => null, set: async () => {} },
    async http(r) { const x = await fetch(r.url, { method: r.method ?? 'GET' }); return { status: x.status, text: await x.text(), headers: {} }; },
    audioRoute: async () => ({ headphones: false, name: '스피커' }), onRoute() {},
    messages: { ready: async () => true, openSettings: async () => {}, list: async () => talks, async reply(id, text) { talks.find((t) => t.id === id).items.push({ from: '나', text, time: Date.now() }); } },
    async battery() { const b = await navigator.getBattery?.(); return b ? { percent: Math.round(b.level * 100), charging: b.charging } : null; },
    log() {},
  };
}
