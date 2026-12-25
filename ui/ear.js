// 인터넷 앱의 받아쓰기(말하기 버튼). 아이폰에서는 듣기를 시작해도 아무 신호가 오지 않거나, 멈추지 않았는데 취소 신호만 오거나, 켜자마자 끝날 때가 있다(webkit 321436).
// 끝 신호만 기다리면 "듣고 있어요"에서 말없이 멈춘다. 여기서 스스로 끝을 맺고, 글로 쓰시는 길을 함께 돌려준다(tell).
const WRITE = '글 입력란에서 키보드의 받아쓰기로 말씀하셔도 돼요.';
const SHUT = `아직 말씀을 듣지 못하고 있어요. 마이크를 허용할지 묻는 창이 있으면 허용을 누르고, 말하기 버튼을 다시 누르세요. 잘 안 되면 ${WRITE}`;
const DEAF = `말씀을 듣지 못했어요. 말하기 버튼을 다시 누르시거나, ${WRITE}`;
const AGAIN = `잘 못 들었어요. 말하기 버튼을 누르고 다시 말씀해 주세요. 잘 안 되면 ${WRITE}`;
const WHY = { 'no-speech': 'silence', 'not-allowed': 'permission', 'service-not-allowed': 'unable', 'language-not-supported': 'unable', network: 'offline', 'audio-capture': 'nomic', aborted: 'stuck' };

/**
 * ask: 마이크를 허용할지 묻는 창을 읽고 누르실 시간. 이미 허용하셨으면(granted) soon만 기다린다
 * speak: 듣기 시작한 뒤 말씀을 기다리는 시간, hang: 멈추라고 한 뒤 끝 신호를 기다리는 시간, blink: 이보다 빨리 끝나면 말씀이 없으셨던 것이 아니다
 */
export function ear(Rec, { granted = async () => false, ask = 20000, soon = 7000, speak = 15000, hang = 1500, blink = 700 } = {}) {
  let cutNow = null, missed = 0;
  const me = {
    available: !!Rec,
    stop() { cutNow?.(); },
    listen: () => new Promise((resolve) => {
      if (!Rec) return resolve({ error: 'none' });
      cutNow?.(); let x; try { x = new Rec(); } catch { me.available = false; return resolve({ error: 'unable' }); }
      let got = '', why = null, began = 0, ours = false, late = false, over = false, clock = 0;
      const after = (ms, f) => { clearTimeout(clock); clock = setTimeout(f, ms); };
      const end = (signal) => {
        if (over) return; over = true; clearTimeout(clock); if (cutNow === cut) cutNow = null; x.onstart = x.onresult = x.onerror = x.onend = null;
        if (got) { missed = 0; return resolve({ text: got }); }
        if (ours) return resolve({ error: 'cancelled' });
        if (!signal) try { x.abort(); } catch { /* 이미 끝난 것 */ } // 먹통이 된 듣기가 마이크를 쥐고 있지 않게
        why ??= !began || !signal || !late && Date.now() - began < blink ? 'stuck' : 'silence';
        if (['stuck', 'permission', 'unable'].includes(why)) me.available = false; // 여쭐 때마다 저절로 켜서 같은 말을 되풀이하지 않는다. 말하기 버튼을 누르시면 다시 해 본다
        if (why === 'silence') missed++;
        resolve({ error: why, ...(why === 'stuck' ? { tell: began ? DEAF : SHUT } : why === 'silence' && missed > 1 ? { tell: AGAIN } : {}) });
      };
      const halt = () => { late = true; try { x.stop(); } catch { /* 이미 끝난 것 */ } after(hang, () => end(false)); };
      const cut = () => { if (ours) return; ours = true; try { x.abort(); } catch { /* 이미 끝난 것 */ } after(hang, () => end(false)); };
      cutNow = cut; x.lang = 'ko-KR'; x.interimResults = false; x.maxAlternatives = 1;
      x.onstart = () => { began = Date.now(); if (ours) return; me.available = true; after(speak, halt); };
      x.onresult = (e) => { got = [...e.results].map((r) => r[0].transcript).join(' ').trim(); if (got && !ours) after(hang, halt); }; // 말씀은 왔는데 끝 신호가 없을 때도 기다리시지 않게
      x.onerror = (e) => { why = WHY[e.error] ?? 'silence'; };
      x.onend = () => end(true);
      after(ask, halt); granted().then((yes) => { if (yes && !began && !ours && !late && !over) after(soon, halt); }).catch(() => {});
      try { x.start(); } catch { why = 'stuck'; end(false); }
    }),
  };
  return me;
}
