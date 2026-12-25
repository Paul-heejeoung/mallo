// 다른 앱에서 공유로 보내신 사진과 글. 휴대폰에서는 사진에 적힌 글자를 그 안에서 이미 읽어 두었으니, 무엇을 들으실지 한 번만 여쭌다.
// AI로 보내는 것은 매번 따로 여쭙는다. 다른 앱이 몰래 말로를 열 수도 있어서, 직접 공유하신 것이 아닐 때의 길도 말한다
import * as eyes from './eyes.js';
import * as photo from './photo.js';
import { suspect } from './messages.js';

/** 사진에서 읽은 줄들. 몇 글자 안 되면 무늬를 잘못 읽은 것일 때가 많아 글이 있는 사진으로 보지 않는다 */
export const words = (lines) => { const l = eyes.order(eyes.clean(lines ?? [])); return l.join('').replace(/[^\p{L}\p{N}]/gu, '').length >= 3 ? l : null; };
const NO = /^(아니|아냐|싫|됐|안\s?(볼|들|할|해|봐)|괜찮|취소|그만|나중|관둬|둘\s?다\s?(아니|싫|안)|지워)/;
/** "내가 공유한 거 아니야" */
const NOTME = /공유\s?(한\s?((거|것|게)\s?(이\s?)?)?(아니|아냐|아닌)|한\s?적(이|은)?\s?없|안\s?(했|한)|하지\s?않)/;
/** 두 가지를 여쭌 데 대한 대답: 'text' 글자, 'photo' 어떤 사진인지, 'both', 'no', null 다른 부탁 */
export function pick(t) {
  t = t.trim(); if (NO.test(t) || NOTME.test(t)) return 'no'; if (/^(그냥\s?)?(둘\s?다|모두|전부(\s?다)?|다)(요|\s?(해|읽어|들려|설명해|알려)\s?(줘|주세요)(요)?)?[.!]*$/.test(t)) return 'both';
  if (/^(그\s?|이\s?)?(사진|그림)(이?요?|을|은|으로|도)?\s?(좀\s?)?(봐\s?(줘|주세요))?[.!]*$|^(두\s?번째|뒤에\s?거)|설명(?!서)|모습|(어떤|무슨)\s?(사진|그림)|(사진|그림).*(뭐가\s?(있|보)|누가|뭐야|뭔지)/.test(t) && !/읽어/.test(t)) return 'photo';
  return /글|읽|내용/.test(t) && /^(사진\s?(을\s?|에\s?|속에?\s?)?)?((거기|적힌|있는|써\s?있는|쓰인|좀|그냥)\s?)*((글|글자|글씨|내용)(이?요?|를|을|만|부터|은)?\s?)?((좀|먼저|다|그냥)\s?)*(읽\S*(\s?(줘|봐|주세요|줄래|주실래)(요)?)?)?[.!?]*$/.test(t) || /^(첫\s?번째|앞에\s?거)|^(네|예|응|그래|좋아|어)(요)?[.!]*$/.test(t) ? 'text' : null;
}
/** c: 말하기와 여쭙기, AI 연결을 app.js가 넘겨준다. 사진은 잠깐 들고 있어서, 들으신 뒤에 "사진 설명해 줘"라고 하셔도 된다 */
export async function go(c, { image, lines }) {
  c.keep(image); const l = words(lines); if (!l) return show(c, image, { first: true });
  const a = await c.ask('공유하신 사진을 받았어요. 적힌 글자를 읽어 드릴까요, 어떤 사진인지 설명해 드릴까요? 직접 공유하신 것이 아니면 아니요라고 하세요.', { hint: '글자 읽기, 사진 설명, 아니요' }).catch((e) => { c.drop(image); throw e; }), w = pick(a);
  if (w === 'no') { c.drop(image); return c.tell('네, 사진은 지웠어요.'); } if (!w) return c.later(a);
  if (w === 'photo') return show(c, image);
  const how = await c.paper({ lines: l }); if (w === 'both') return show(c, image);
  return how && how !== 'stopped' ? c.tell('어떤 사진인지도 들으시려면, 사진 설명해 줘라고 하세요.', { remember: false }) : undefined;
}
/** 어떤 사진인지 AI에게 묻는다. first: 사진을 받았다고 아직 말씀드리지 않았다 */
export async function show(c, image, { first = false, ask = '이 사진을 설명해 줘.' } = {}) {
  const yes = (t, end) => c.confirm(`${first ? '공유하신 사진을 받았어요. 적힌 글자는 찾지 못했어요. ' : ''}${t}${first ? ' 직접 공유하신 것이 아니면 아니요라고 하세요.' : ''} ${end}`, (t) => (NOTME.test(t) ? { as: 'no' } : null)).catch((e) => { c.drop(image); throw e; }), no = (t) => { c.drop(image); return c.tell(t); };
  if (!c.ai()) {
    if (!(await yes('어떤 사진인지 설명해 드리려면 AI를 연결해야 해요.', '지금 연결할까요?'))) return no('네, 사진은 지웠어요.');
    first = false; if (!(await c.connect())) return no('AI가 연결되지 않아서, 공유하신 사진은 보지 않고 지웠어요.');
  }
  const { by, learn } = photo.to(c.ai());
  return (await yes(`어떤 사진인지 설명해 드리려면 ${by}로 보내야 해요. 얼굴과 글자도 함께 가요.${learn}`, '보낼까요?')) ? c.describe(image, ask) : no('네, 보내지 않고 지웠어요.');
}
/** 공유하신 글을 귀로 듣기 좋은 덩어리로. 줄과 문장에서만 나눈다. 인터넷 주소는 점이 많아 문장으로 잘리므로 먼저 바꾸고, 주소만 있는 줄은 뺀다(들어 있다는 말은 letter가 한다) */
export function parts(text, max = 110) {
  const out = []; let b = '';
  for (const x of String(text).replace(/https?:\/\/\S+/g, '인터넷 주소').split(/\s*\n\s*|(?<=[.!?。…])\s+/).map((x) => x.trim()).filter((x) => x && x !== '인터넷 주소')) { if (b && b.length + x.length > max) { out.push(b); b = ''; } b += (b ? (/[.!?。…,:]$/.test(b) ? ' ' : '. ') : '') + x; }
  if (b) out.push(b); return out;
}
/** 밖에서 온 글. 말로가 쓴 글이 아니라고 먼저 밝히고, 돈이나 정보를 노리는 글처럼 보이면 읽기 전에 말한다 */
export function letter(text) {
  const l = parts(text), w = suspect(String(text)) ?? '', bad = /^조심/.test(w);
  if (w && !bad) { if (l.length > 1) l.push(w); else l[0] = l[0] ? `${l[0]}${/[.!?。…]$/.test(l[0]) ? '' : '.'} ${w}` : w; }
  return { summary: `밖에서 온 글이에요. ${bad ? `${w} ` : ''}${l[0] ?? ''}`.trim(), details: l.slice(1) };
}
