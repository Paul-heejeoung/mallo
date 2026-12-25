// 뜻이 있는 소리와 진동. [시작음, 끝음, 길이ms, 쉬는ms]
export const TONES = {
  listen: [[520, 880, 130, 0]], heard: [[700, 700, 60, 50], [930, 930, 70, 0]], work: [[210, 190, 45, 0]],
  done: [[523, 523, 110, 10], [659, 659, 110, 10], [784, 784, 260, 0]], answer: [[660, 660, 90, 60], [660, 990, 200, 0]],
  private: [[300, 300, 200, 110], [300, 300, 200, 0]], error: [[440, 400, 110, 60], [340, 300, 110, 60], [250, 200, 200, 0]],
};
export const VIBES = { listen: [0, 45], heard: [0, 35, 80, 35], work: [0, 12], done: [0, 320], answer: [0, 60, 90, 240, 90, 60], private: [0, 330, 160, 330], error: [0, 110, 70, 110, 70, 110] };
let ac, nap;
/** 소리 장치가 켜져 있는지. 켜 두면 휴대폰은 말로가 음악을 트는 줄 안다 */
export const awake = () => ac?.state === 'running';
export function tone(name) {
  try {
    ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume().catch(() => {});
    let t = ac.currentTime + 0.01;
    for (const [a, b, ms, gap] of TONES[name] ?? []) {
      const o = ac.createOscillator(), g = ac.createGain(), d = ms / 1000;
      o.type = name === 'work' ? 'sine' : 'triangle'; o.frequency.setValueAtTime(a, t); o.frequency.linearRampToValueAtTime(b, t + d);
      const v = name === 'work' ? 0.06 : 0.2;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v, t + d - 0.02); g.gain.linearRampToValueAtTime(0, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); t += d + gap / 1000;
    }
    // 한동안 조용하면 쉬게 한다. 켜 두면 배터리를 쓴다. 바로 끄지 않는 것은, 블루투스 이어폰이 깨어나는 동안 짧은 소리의 앞이 잘리기 때문이다
    clearTimeout(nap); nap = setTimeout(() => { if (awake()) ac.suspend().catch(() => {}); }, (t - ac.currentTime) * 1000 + 15000);
  } catch { /* 소리를 못 내도 일은 한다 */ }
}
