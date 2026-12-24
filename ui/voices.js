// 컴퓨터와 브라우저에 들어 있는 한국말 목소리. 안드로이드는 껍데기(Voice.java)가 따로 모은다
const NAMES = { yuna: '유나', eddy: '에디', flo: '플로', grandma: '할머니', grandpa: '할아버지', reed: '리드', rocko: '로코', sandy: '샌디', shelley: '셸리', sora: '소라', minsu: '민수', jian: '지안', suhyun: '수현', heami: '혜미', sunhi: '선희', 'sun-hi': '선희', injoon: '인준', hyunsu: '현수' };
let known = null; // 말할 때마다 다시 찾으면 그동안 멈추기가 듣지 않는다
const raw = () => (known ??= find().then((v) => { if (!v.length) setTimeout(() => { known = null; }, 10000); return v; }));
const find = () => new Promise((r) => { if (!window.speechSynthesis) return r([]); const v = speechSynthesis.getVoices(); if (v.length) return r(v); speechSynthesis.onvoiceschanged = () => r(speechSynthesis.getVoices()); setTimeout(() => r(speechSynthesis.getVoices()), 1500); });
const korean = async () => (await raw()).filter((x) => /^ko/i.test(x.lang));
const best = /premium|enhanced|고품질|natural|online|google/i;
const label = (v) => { const k = Object.keys(NAMES).find((n) => new RegExp(`\\b${n}`, 'i').test(v.name)); const name = k ? NAMES[k] : /google/i.test(v.name) ? '구글' : v.name.replace(/^Microsoft\s+/i, '').replace(/\s*[-(].*$/, ''); return name + (/premium|enhanced|고품질|natural/i.test(v.name + v.voiceURI) ? ', 좋은 소리' : ''); };
export async function list() {
  const seen = new Map();
  return (await korean()).map((v) => { const l = label(v), n = (seen.get(l) ?? 0) + 1; seen.set(l, n); return { id: v.voiceURI, name: n > 1 ? `${l} ${n}` : l }; });
}
/** 고르신 목소리. 없어졌거나 고르신 적이 없으면 가장 듣기 좋은 것 */
export async function choose(id) { const v = await korean(); return v.find((x) => id && x.voiceURI === id) ?? v.find((x) => best.test(x.name)) ?? v.find((x) => /yuna|유나|heami|sunhi|sun-hi/i.test(x.name)) ?? v[0] ?? null; }
