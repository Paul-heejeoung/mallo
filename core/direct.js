// 따로 허락받지 않고도 기기가 바로 할 수 있는 일. AI가 없어도, 기본판에서도 된다:
// 다른 앱의 소리 멈추기와 다음 곡, 손전등, 진동과 벨소리, 꼭 맞는 설정 화면, 유튜브에서 찾기, 깔린 앱 알려 드리기, 통화 기록 열기.
// 말 전체가 그 부탁일 때만 받는다. 하고 나서 정말 그렇게 되었는지 보고 말한다. 했는지 모르면 했다고 하지 않는다.
import { josa } from './text.js';
import { what, reply, ACT } from './basic.js';
import { wait } from './speaker.js';
import { near } from './outside.js';
import { turnOff, wants as desk } from './desk.js';

const LEAD = /^((말로야|말로|저기요?|있잖아요?|야|음+|어+|아|아이고|그럼|이제|인제|좀|빨리|얼른|혹시)[,.]?\s+)+/;
const clean = (t) => t.trim().replace(/[.!?~…]+$/, '').replace(LEAD, '').replace(/\s+/g, ' ').trim();
const GO = '\\s?(?:버려\\s?)?(?:줘|줘요|주세요|주라|주이소|줄래|줄래요|봐|봐요|놔|놓아|둬|다오)?(?:\\s?(?:줘|주세요))?(?:요)?', J = '\\s?(?:(?:을|를|이|가|은|는|도|로|으로|에서|에|좀|다시|한번|잠깐|빨리|얼른|이제|지금|당장|바로)\\s?)*';
const is = (re) => new RegExp(`^(?:${re})$`);
const SONG = '(?:노래|음악|트로트|뽕짝|찬송가|불경|클래식|자장가|라디오|팟캐스트|오디오북|유튜브|유투브|동영상|영상|영화|드라마|멜론|스포티파이)', MINE = '(?:(?:휴대폰|핸드폰|폰|전화기)\\s?(?:을|를|은|는|이|가|의)?\\s?)?';
const OFF = is(`(?:(?:지금\\s?)?(?:나오는|나오고\\s?있는|틀어\\s?놓은|듣던|켜\\s?놓은)\\s?)?(?:${SONG}(?:\\s?(?:소리|노래|음악|영상))?|(?:다른\\s?앱|나오는)\\s?소리|(?:듣던|틀어\\s?놓은|나오는)\\s?(?:거|것))${J}(?:꺼|멈춰|정지해|정지|중지해|중지|끊어|일시\\s?정지(?:해)?|그만\\s?(?:틀어|나오게\\s?해|들을래|들을게|해)?|안\\s?나오게\\s?해)${GO}`);
const ON = is(`(?:(?:아까|방금)\\s?)?(?:(?:듣던|멈춘|나오던)\\s?(?:거|것|노래|음악|라디오|영상)|${SONG})${J}(?:이어서?|다시|계속|마저)\\s?(?:틀어|재생해|들려|켜|들을래)${GO}|(?:(?:아까|방금)\\s?)?(?:그|듣던|멈춘|나오던)\\s?(?:거|것|노래|음악|라디오|영상)${J}(?:틀어|재생해|들려|켜)${GO}`);
/** 라디오: 깔린 방송국 앱이 먼저이고, 없으면 유튜브의 생방송 */
const RADIO = is(`(?:(.{1,14}?)\\s?)?(?:라디오|에프엠|FM|fm)(?:\\s?방송)?${J}(?:틀어|켜|들려|재생해|듣고\\s?싶어|들을래)${GO}`), BACK = /(^|\s)(다음|이전|지난|그|이|아까|방금|듣던|멈춘)(\s|$)/;
const TURN = is(`(?:(?:유튜브|유투브|멜론|스포티파이|음악|노래)(?:에서)?\\s?)?(다음|이전|앞의|앞|지난|바로\\s?전)\\s?(?:곡|노래|음악|영상|동영상|트랙)${J}(?:틀어|넘겨|들려|재생해|넘어가|가|건너뛰어)?${GO}`);
const LAMP = is(`(?:손전등|후레시|후레쉬|플래시|플래쉬|랜턴|손\\s?전등\\s?불|(?:휴대폰|핸드폰|폰)\\s?불(?:빛)?)${J}(켜|꺼|비춰)${GO}`);
const BELL = '(?:전화\\s?)?(?:벨\\s?소리|벨|소리)', SET = '(?:바꿔|해|돌려|켜|설정해|전환해|맞춰|하고\\s?싶어)';
const SHAKE = is(`${MINE}(?:${BELL}${J})?진동(?:\\s?모드)?${J}(?:만\\s?)?(?:(?:으로|로)\\s?)?(?:${SET}|나게\\s?해|울리게\\s?해)${GO}|(?:전화\\s?)?벨\\s?소리${J}(?:꺼|안\\s?나게\\s?해|안\\s?울리게\\s?해|없애)${GO}`), MUTE = is(`${MINE}(?:${BELL}${J})?무음(?:\\s?모드)?${J}(?:(?:으로|로)\\s?)?${SET}${GO}`);
const LOUD = is(`${MINE}(?:무음|진동)(?:\\s?모드)${J}(?:해제해|해제|풀어|꺼|끝내|취소해)${GO}|${MINE}무음${J}(?:해제해|해제|풀어|꺼)${GO}|${MINE}(?:벨\\s?소리|소리)\\s?모드${J}(?:(?:으로|로)\\s?)?${SET}${GO}|${MINE}(?:전화\\s?)?(?:벨\\s?소리|벨|전화\\s?소리)${J}(?:켜|나게\\s?해|들리게\\s?해|울리게\\s?해|나오게\\s?해)${GO}`);
const SIZE = is(`(전화\\s?벨\\s?소리|벨\\s?소리|전화\\s?소리|전화벨|알림\\s?소리|알림음|문자\\s?소리|카톡\\s?소리|카카오톡\\s?소리|${SONG}\\s?소리|미디어\\s?소리)${J}(?:(?:더|조금|조금만|많이|최대로|제일|아주)\\s?)*(크게|키워|올려|높여|작게|줄여|낮춰|내려)(?:\\s?해)?${GO}`);
const DEAF = is(`(?:(?:왜|지금|요즘|자꾸)\\s?)*${MINE}(?:전화\\s?)?(?:벨\\s?소리|전화\\s?소리|전화벨|벨)${J}(?:왜\\s?|자꾸\\s?|잘\\s?)*(?:안\\s?(?:나|나와|들려|울려|울리|들리)|못\\s?들(?:어|었|겠))(?:어|네|나|지|는데|는\\s?거야|어서)?(?:요)?|전화${J}(?:와도|오는데|왔는데)\\s?(?:${BELL}${J})?(?:안\\s?(?:나|나와|들려|울려)|못\\s?들(?:어|었))(?:어|네|나|지|는데)?(?:요)?`);
const HOWIS = is(`(?:지금\\s?)?${MINE}(?:지금\\s?)?(?:진동|무음|벨\\s?소리)(?:\\s?모드)?(?:이야|야|인가|인가요|이에요|예요|이지|지|이니|인지\\s?(?:알려|봐)${GO}|(?:으)?로\\s?(?:돼|되어)\\s?있(?:어|나|니|는지\\s?(?:알려|봐)${GO}))(?:요)?`);

const THING = '와이파이|인터넷|블루투스|비행기(?:\\s?(?:탑승\\s?)?모드)?|(?:모바일\\s?)?데이터|핫스팟|테더링|(?:화면\\s?)?밝기|화면|디스플레이|(?:알림\\s?|벨\\s?)?소리|진동|알림|접근성|톡백|화면\\s?낭독기|내레이터|보이스\\s?오버|위치|방해\\s?금지(?:\\s?모드)?|집중\\s?모드|배터리|절전(?:\\s?모드)?|보안|잠금\\s?화면', COMPUTER = '컴퓨터|노트북|맥북|맥|윈도우|윈도|시스템';
/** "와이파이 설정 열어 줘", "소리 설정 화면으로 가 줘": 그 설정 화면만 연다 */
const OPEN = is(`(?:${MINE}|(?:${COMPUTER})(?:의|에서)?\\s)(?:설정\\s?(?:에서|의|에)\\s?)?(${THING})\\s?(?:설정|세팅)(?:\\s?(?:화면|창|메뉴))?${J}(?:(?:열어|켜|보여|띄워|들어가|가|이동해|찾아|바꿔)${GO})?`), WHOLE = is(`(?:${COMPUTER})(?:의)?\\s?(?:환경\\s?)?(?:설정|세팅)(?:\\s?(?:화면|창|메뉴))?${J}(?:(?:열어|켜|보여|띄워|들어가|가|이동해|찾아)${GO})?`);
/** 설정 화면을 열어 달라는 말씀이면 그 설정의 이름. "알림 설정"만으로는 알람을 맞춰 달라는 말과 가릴 수 없다 */
export const opens = (text) => { const t = clean(text), m = t.match(OPEN); return m && !/^알림\s?(설정|세팅)(\S*\s*바꿔.*)?$/.test(t) ? m[1] : null; };
const RINGS = is(`(.{1,12}?)\\s?알림\\s?(?:설정|세팅)(?:\\s?(?:화면|창|메뉴))?${J}(?:열어|보여|띄워|들어가|가)${GO}`); // "카톡 알림 설정 열어 줘"

const CELL = /휴대폰|핸드폰|스마트폰|(^|\s)폰/;
/** 앱이 아니라 대화방 하나의 알림 */
export const ROOM = /(방|단톡|채팅|톡방)$/;
/** 설정 화면. [기기에 넘기는 이름, 하시는 말, 부르는 이름, 켜고 끄는 스위치가 맨 위에 있는지, 설정 안의 자리(갤럭시)] */
const PAGES = [
  ['wifi', /와이파이|와이\s?파이|wifi|^인터넷$/i, '와이파이', true, '연결'], ['bluetooth', /블루투스|이어폰|헤드폰|헤드셋|버즈|에어팟|보청기/, '블루투스', true, '연결'], ['airplane', /비행기/, '비행기 탑승 모드', true, '연결'], ['data', /데이터/, '모바일 데이터', false, '연결'],
  ['network', /핫스팟|테더링/, '모바일 핫스팟', false, '연결'], ['display', /밝기|회전|가로|세로|^화면$|디스플레이/, '디스플레이', false, ''], ['sound', /벨|알림\s?소리|알림음|무음|진동|소리/, '소리 및 진동', false, ''], ['access', /톡백|낭독기|접근성|내레이터|보이스\s?오버/, '접근성', false, ''],
  ['location', /위치|지피에스|gps/i, '위치', true, ''], ['dnd', /방해|집중/, '방해 금지', true, '알림'], ['battery', /절전|배터리/, '절전 모드', true, '배터리'], ['security', /잠금|비밀번호|지문|보안/, '잠금화면 및 보안', false, ''], ['notify', /^알림$/, '알림', false, ''],
];
export const page = (n) => PAGES.find(([, re]) => re.test(n)) ?? ['home', null, '휴대폰', false, ''];
/** 부르는 이름. 여러 가지가 있는 화면이면 하신 말 그대로 부른다 */
const called = (n) => { const [id, , name, sw] = page(n); return /밝기/.test(n) ? '화면 밝기' : /회전|가로|세로/.test(n) ? '화면 회전' : sw && !(id === 'bluetooth' && !/^블루투스$/.test(n)) || /network|data|notify/.test(id) ? name : n; };

/**
 * 바로 해 드릴 수 있는 부탁인지. ai: AI가 연결되어 있으면, AI가 더 잘하는 일(골라서 틀기)은 맡긴다.
 * @returns {null | {do:'media'|'torch'|'mode'|'louder'|'ringing'|'set'|'notify'|'calls'|'apps'|'play'|'radio', [x:string]:any}}
 */
export function wants(text, pf, ai = false) {
  const t = clean(text); let m; if (!t || t.length > 40 || /\n/.test(t)) return null;
  const d = pf.direct, pc = pf.kind === 'desktop', w = d || pc ? what(text) : null; if (!d && !w && !(pc && pf.setting)) return null;
  if (d?.media) {
    if (OFF.test(t)) return { do: 'media', key: 'pause' }; if (/다시|이어|계속|마저|그\s?|듣던|멈춘|나오던/.test(t) && ON.test(t)) return { do: 'media', key: 'play' };
    if ((m = t.match(TURN))) return { do: 'media', key: m[1] === '다음' ? 'next' : 'prev' };
    if ((m = t.match(LAMP))) return { do: 'torch', on: m[1] !== '꺼' };
    if (MUTE.test(t)) return { do: 'mode', to: 'silent' }; if (LOUD.test(t)) return { do: 'mode', to: 'normal' }; if (SHAKE.test(t)) return { do: 'mode', to: 'vibrate' };
    if ((m = t.match(SIZE))) return { do: 'louder', what: /벨|전화/.test(m[1]) ? 'ring' : /알림|문자|카톡|카카오톡/.test(m[1]) ? 'notice' : 'media', up: /크|키|올|높/.test(m[2]) };
    if (DEAF.test(t) || HOWIS.test(t)) return { do: 'ringing', ask: HOWIS.test(t) };
  }
  if (!ai && pf.openUrl && (m = t.match(RADIO)) && !BACK.test(m[1] ?? '')) return { do: 'radio', at: (m[1] ?? '').trim() };
  if (d?.setting || pc && pf.setting && !CELL.test(text)) { const name = opens(text) ?? (pc && WHOLE.test(t) ? '컴퓨터' : null); if (name) return { do: 'set', name, act: '열어', page: page(name)[0] }; if (d?.setting && (m = t.match(RINGS)) && !ROOM.test(m[1])) return { do: 'notify', name: m[1].trim().replace(/^(카톡|톡)$/, '카카오톡'), act: '열어' }; }
  if (!w) return null;
  if (w.k === 'pause' && d?.media) return { do: 'media', key: 'pause' };
  if (pc && CELL.test(text)) return null;
  if (w.k === 'set' && (d?.setting || pc && pf.setting) && !/^(톡백|화면\s?낭독기|비밀번호|지문)$/.test(w.name)) return { do: 'set', name: w.name, act: w.act, page: page(w.name)[0] };
  if (w.k === 'appnotice' && !ROOM.test(w.name)) { // "안 오게 해 줘"는 끄는 것이고, 소리만 안 나게 하는 것은 끄는 것이 아니다
    const hush = /소리\s?안\s?나게/.test(t), act = hush ? '해' : /안\s?(오게|뜨게|울리게)|그만\s?(오게|울리게)/.test(t) ? '꺼' : /(오게|울리게)\s?해/.test(t) ? '켜' : w.act;
    if (d?.setting) return { do: 'notify', name: w.name, act, ...(hush ? { hush } : {}) }; if (pc && pf.setting) return { do: 'set', name: '알림', act, page: 'notify' };
  }
  if (w.k === 'missed' && d?.calls) return { do: 'calls' };
  if (w.k === 'apps' && pf.apps && !pc) return { do: 'apps' };
  if (w.k === 'play' && !ai && pf.openUrl && !BACK.test(w.find)) return { do: 'play', find: w.find };
  return null;
}

const TUBE = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
/** 켜고 끄면 곤란해지실 수 있는 것은 먼저 여쭌다 */
const RISK = { bluetooth: [false, '블루투스를 끄면 블루투스 이어폰과 키보드가 끊겨요. 끌까요?'], airplane: [true, '비행기 탑승 모드를 켜면 전화와 인터넷이 모두 끊겨요. 켤까요?'] };
const how = (w, tap, reader) => {
  const [id, , , sw] = page(w.name); if (id === 'bluetooth' && /끊어|해제|꺼/.test(w.act) && called(w.name) !== '블루투스') return ` 끊으실 기기의 이름을 ${tap} 돼요.`;
  if (/연결|이어|잡아/.test(w.act) || id === 'wifi' && w.act === '바꿔') return ` ${id === 'wifi' ? '쓰실 와이파이' : '연결할 기기'}의 이름을 ${tap} 연결돼요.`;
  if (sw || id === 'network' || id === 'data') return ` ${sw && id !== 'airplane' ? '맨 위의' : `${page(w.name)[2]} 옆의`} 스위치를 ${tap} 켜지거나 꺼져요.`;
  return /밝기/.test(w.name) ? (reader ? ' 밝기 막대를 찾아 짚으신 뒤에 볼륨 버튼을 누르시면 바뀌어요.' : ' 밝기 막대를 오른쪽으로 미시면 밝아져요.') : '';
};
const flat = (s) => (s ?? '').toLowerCase().replace(/[\s‑‐-]/g, '');
const NAMED = { wifi: /와이파이|wifi/, bluetooth: /블루투스|bluetooth/, airplane: /비행기|airplane/, location: /위치|location/, dnd: /방해금지|방해금지모드|donotdisturb/, battery: /절전|batterysaver/, notify: /알림|notification/ };
/** 설정 화면의 맨 위에 있는, 그것을 켜고 끄는 스위치 하나. 다른 스위치를 잘못 누르지 않게 이름이 맞는 것만 고른다 */
export function main(s, id) {
  const l = s.items.filter((e) => e.role === '스위치' && !e.disabled), n = l.slice(0, 3).find((e) => NAMED[id]?.test(flat(e.label)) || /^(사용(중|안함|함)?|켜짐|꺼짐|켬|끔|on|off)$/.test(flat(e.label)));
  if (n && n.checked != null) return n;
  const b = id === 'dnd' && s.items.find((e) => e.role === '버튼' && !e.disabled && /^지금(사용설정|사용중지|켜기|끄기)$/.test(flat(e.label))); // 순정 안드로이드의 방해 금지는 스위치가 아니라 버튼이다
  return b ? { ...b, checked: /중지|끄기/.test(b.label) } : null;
}
/** 순정 안드로이드의 블루투스 스위치는 "연결 환경설정" 안의 "블루투스" 안에 있다. 그리로 가는 줄 */
const inner = (s, id) => (id === 'bluetooth' ? s.items.find((e) => e.role === '버튼' && !e.disabled && /^(연결환경설정|블루투스)/.test(flat(e.label))) : null);
/** 전체판: 설정 화면을 열어 스위치를 켜거나 끄고, 정말 바뀌었는지 보고 말한다 */
async function flip(c, id, name, on, app) {
  const dev = c.pf.phone, look = async () => { const s = await dev.look().catch(() => null); return s && !s.self && /settings|\.lool$/i.test(s.app ?? '') ? s : null; }, done = on ? '켰어요' : '껐어요', is = on ? '켜져' : '꺼져';
  const at = await c.pf.direct.setting(id, app); if (!at) return { bad: '설정 화면을 열지 못했어요.' }; if (at === 'home') return { home: true };
  let e = null, deep = 0; for (let i = 0; i < 12 && !e; i++) {
    await wait(c.ms ?? 400); c.live(); const s = await look(); e = s && main(s, id);
    const row = !e && s && i > 1 && deep < 2 && inner(s, id); if (row) { deep++; i = 0; await dev.tap(row.id); }
  }
  if (!e) return { open: true };
  if (e.checked === on) return { say: `${josa(name, '은/는')} 이미 ${is} 있어요.` };
  await dev.tap(e.id);
  let pop = null; for (let i = 0; i < 12; i++) {
    await wait(c.ms ?? 400); c.live(); const s = await dev.look().catch(() => null), x = s && !s.self && main(s, id); if (x && x.checked === on) return { say: `${josa(name, '을/를')} ${done}.` };
    pop = !x && s && !s.self ? asked(s) : null; if (pop && i > 2) break;
  }
  return { open: true, tried: true, pop };
}
/** 스위치를 누른 뒤에 휴대폰이 한 번 더 묻는 창("모바일 데이터를 끌까요? 취소, 확인"). 누르는 것은 직접 하시게 창의 글과 버튼을 읽어 드린다 */
export function asked(s) {
  const say = s.items.filter((e) => e.role === '글' && e.label).map((e) => e.label), can = s.items.filter((e) => e.role === '버튼' && e.label && !e.disabled).map((e) => e.label);
  return s.items.length <= 14 && can.length && can.length <= 4 && say.length ? `${say.join('. ').replace(/([.?!])\.(?=\s|$)/g, '$1').slice(0, 200)}${/[.?!]$/.test(say.at(-1)) ? '' : '.'} 버튼은 ${josa(can.join(', '), '이에요/예요')}.` : null;
}

/** c: pf, say, present, ask, confirm, live(멈추셨는지), settled, reader, home(말로로 돌아오기) 를 app.js가 빌려준다 */
export async function run(c, w) {
  const pf = c.pf, d = pf.direct, say = c.say, tap = c.reader ? '두 번 탭하시면' : '누르시면';
  switch (w.do) {
    case 'media': {
      if (w.key === 'play') { await say('이어서 틀게요.'); await c.settled(); } // 노래가 나온 뒤에 말하면 겹친다
      const r = await d.media(w.key); c.live();
      if (w.key === 'pause') return say(r.now ? `멈추게 했는데 소리가 아직 나는 것 같아요.${c.reader ? ' 톡백에서는 두 손가락으로 두 번 탭하시면 멈춰요.' : ' 그 앱을 열어서 멈춰 주세요.'}` : r.was ? `소리를 멈췄어요.${r.again ? ' 다시 들으시려면 노래 다시 틀어 줘라고 하세요.' : ''}` : '지금은 다른 앱에서 나오는 소리가 없는 것 같아요.');
      const name = r.title?.replace(/\s+/g, ' ').trim().slice(0, 60); // 제목은 그 앱이 알려 줄 때만 안다
      if (w.key === 'play') return r.now ? undefined : say('멈춘 것을 제가 다시 틀지는 못했어요. 듣던 앱의 이름에 열어 줘를 붙여 말씀하시면 열어 드려요. 유튜브 열어 줘처럼요.');
      return say(r.now ? `${w.key === 'next' ? '다음으로 넘겼어요.' : '이전 것으로 돌아갔어요.'}${name ? ` 제목은 ${josa(name, '이에요/예요')}.` : ''}` : '지금은 다른 앱에서 나오는 노래가 없는 것 같아요.');
    }
    case 'torch': {
      const r = await d.torch(w.on); return say(r == null ? '이 휴대폰에는 손전등으로 쓸 불이 없어요.' : !r ? '손전등을 바꾸지 못했어요. 카메라를 쓰는 앱이 켜져 있으면 닫고 다시 말씀해 주세요.' : w.on ? '손전등을 켰어요. 다 쓰시면 손전등 꺼 줘라고 하세요.' : '손전등을 껐어요.');
    }
    case 'mode': {
      let to = w.to; const now = await d.ring(), sad = async () => { await say('제가 바꾸지 못했어요. 소리 설정 화면을 열게요.'); await c.settled(); c.live(); c.leave(); return d.setting('sound'); };
      if (to === 'silent') { if (now.mode === 'silent') return say('이미 무음이에요. 전화가 와도 소리와 진동이 모두 없어요.'); if (!(await c.confirm('무음으로 하면 전화가 와도 모르고 지나갈 수 있어요. 소리 대신 진동으로 할까요?'))) { await say('네. 무음은 직접 바꾸셔야 해요. 소리 설정 화면을 열게요.'); await c.settled(); c.live(); c.leave(); return d.setting('sound'); } to = 'vibrate'; }
      if (now.mode === to && !(to === 'normal' && !now.vol)) return say(to === 'vibrate' ? '이미 진동이에요.' : `이미 벨소리가 나게 되어 있어요.${now.quiet ? ' 그런데 방해 금지가 켜져 있어서 안 울릴 수 있어요. 방해 금지 모드 꺼 줘라고 말씀해 보세요.' : ''}`);
      const r = await d.mode(to); if (r.mode !== to) return sad();
      return say(to === 'vibrate' ? '진동으로 바꿨어요. 벨소리로 돌리시려면 벨소리 켜 줘라고 하세요.' : `벨소리가 나게 바꿨어요.${r.quiet ? ' 그런데 방해 금지가 켜져 있어서 안 울릴 수 있어요. 방해 금지 모드 꺼 줘라고 말씀해 보세요.' : ''}`);
    }
    case 'louder': {
      const n = w.what === 'ring' ? '벨소리' : w.what === 'notice' ? '알림 소리' : '소리';
      if (w.what !== 'media') { const now = await d.ring(); if (now.mode !== 'normal') { if (!w.up) return say(`지금은 ${now.mode === 'vibrate' ? '진동' : '무음'}이라 ${josa(n, '이/가')} 나지 않아요.`); return (await c.confirm(`지금은 ${now.mode === 'vibrate' ? '진동' : '무음'}이라 소리가 나지 않아요. 벨소리가 나게 바꿀까요?`)) ? run(c, { do: 'mode', to: 'normal' }) : say('네, 그대로 둘게요.'); } }
      const r = await d.louder(w.what, w.up ? 1 : -1); if (r.now === r.was) return say(w.up ? `${josa(n, '은/는')} 이미 가장 커요.` : w.what === 'ring' && r.now > 0 ? '벨소리가 이미 가장 작아요. 소리를 없애시려면 진동으로 해 줘라고 하세요.' : `${josa(n, '은/는')} 이미 가장 작아요.`);
      return say(`${josa(n, '을/를')} ${w.up ? '키웠어요' : '줄였어요'}. 지금은 ${r.top}단계 가운데 ${r.now}단계예요.`);
    }
    case 'ringing': {
      const r = await d.ring(), n = r.mode === 'vibrate' ? '진동' : '무음';
      if (r.mode !== 'normal') return (await c.confirm(`지금은 ${josa(n, '으로/로')} 되어 있어서 벨소리가 나지 않아요. 벨소리가 나게 바꿀까요?`)) ? run(c, { do: 'mode', to: 'normal' }) : say('네, 그대로 둘게요.');
      if (r.quiet) return say('벨소리는 켜져 있는데, 방해 금지가 켜져 있어요. 그래서 전화가 와도 안 울릴 수 있어요. 방해 금지 모드 꺼 줘라고 말씀해 보세요.');
      if (r.vol * 4 <= r.max) return (await c.confirm('벨소리가 아주 작게 되어 있어요. 키울까요?')) ? run(c, { do: 'louder', what: 'ring', up: true }) : say('네, 그대로 둘게요.');
      return say(`지금은 벨소리가 나게 되어 있어요. 크기는 ${r.max}단계 가운데 ${r.vol}단계예요.${w.ask ? '' : ' 더 키우시려면 벨소리 키워 줘라고 하세요. 블루투스 이어폰이 연결되어 있으면 소리가 그쪽으로 나갈 수도 있어요.'}`);
    }
    case 'set': case 'notify': {
      if (pf.kind === 'desktop') { // 컴퓨터는 꼭 맞는 설정 화면을 열어 드리고, 거기서 누르는 것은 말씀하실 때 한다
        const id = page(w.name)[0], label = { bluetooth: '블루투스', display: '디스플레이', sound: '소리', access: '접근성' }[id] ?? (w.act === '열어' ? w.name : called(w.name)); await c.settled(); c.live(); if (id === 'home' && w.name !== '컴퓨터' || !(await pf.setting(id).catch(() => false))) return say(pcSet(w.name, pf.os === 'darwin'));
        return c.present({ summary: `${label} ${id === 'home' ? '설정을' : '설정 화면을'} 열었어요.${pf.pc ? ' 지금 창 읽어 줘라고 하시면 무엇이 있는지 읽어 드리고, 스위치도 눌러 드릴 수 있어요.' : ''}`, moved: true });
      }
      const note = w.do === 'notify', [id, , , sw, at] = note ? ['notify', null, '', true, ''] : page(w.name), label = note ? `${w.name} 알림` : called(w.name), on = /켜/.test(w.act) ? true : /꺼|막아|차단|끊어|해제/.test(w.act) ? false : null, only = sw && !(id === 'bluetooth' && label !== '블루투스'); // 이어폰 하나를 끊으려고 블루투스를 모두 끄지 않는다
      if (note) { const x = await d.app(w.name); if (!x) return say(`${josa(w.name, '이라는/라는')} 앱을 찾지 못했어요. 어느 앱의 알림인지, 앱 이름으로 말씀해 주세요.`); }
      const ask = note ? (on === false && /카톡|카카오톡|문자|메시지/.test(w.name) && pf.messages ? `${josa(label, '을/를')} 끄면 새 메시지가 와도 모르시고, 저도 읽어 드리지 못해요. 끌까요?` : on === false && /은행|뱅크|카드|페이|증권|결제|토스/.test(w.name) ? `${josa(label, '을/를')} 끄면 돈이 나가도 바로 모르실 수 있어요. 끌까요?` : null) : only && RISK[id]?.[0] === on ? RISK[id][1] : null;
      if (ask && !(await c.confirm(ask))) return say('네, 그대로 둘게요.');
      if (only && on != null && pf.phone && (await pf.phone.ready().catch(() => false))) {
        const r = await flip(c, id, label, on, note ? w.name : null); if (r.say) { await c.home(); return say(r.say); }
        if (r.bad) return say(r.bad); if (r.home) return c.present({ summary: `설정을 열었어요.${at ? ` ${josa(label, '은/는')} ${at} 안에 있어요.` : ''}`, moved: true });
        if (r.pop) return c.present({ summary: `${josa(label, '을/를')} 눌렀더니 휴대폰이 한 번 더 묻고 있어요. ${r.pop} 읽어 보시고 골라서 누르세요.`, moved: true });
        return c.present({ summary: r.tried ? `${josa(label, '을/를')} 눌렀는데 아직 바뀌지 않았어요. 설정 화면을 그대로 두었어요.` : `설정 화면을 열었는데 스위치를 찾지 못해서 누르지 않았어요.${how(note ? { name: '위치', act: w.act } : w, tap, c.reader)}`, moved: true });
      }
      if (w.act === '열어') { // 바꿔 달라고 하신 것이 아니라 그 화면을 열어 달라고 하셨다
        await say(id === 'access' ? `접근성 설정 화면을 열게요.${/접근성/.test(w.name) ? '' : ` ${josa(w.name, '은/는')} 그 안에 있어요.`}` : `${id === 'display' ? '디스플레이' : note ? label : w.name} 설정 화면을 열게요.${id === 'battery' ? '' : how(note ? { name: '위치', act: w.act } : w, tap, c.reader)}`); await c.settled(); c.live(); c.leave();
        const r = await d.setting(id, note ? w.name : null); return !r ? say('설정 화면을 열지 못했어요.') : r === 'home' ? c.present({ summary: `설정을 열었어요.${at ? ` ${josa(w.name, '은/는')} ${at} 안에 있어요.` : ''}`, moved: true }) : undefined;
      }
      await say(`${josa(label, '은/는')} ${/^(bluetooth|access)$/.test(id) && label !== '블루투스' ? `${page(w.name)[2]} ` : ''}설정 화면에서 바꾸실 수 있어요. 지금 열게요.${w.hush ? ' 소리만 끄는 것은 그 화면에서 직접 고르셔야 해요.' : note ? ` 맨 위의 스위치를 ${tap} 켜지거나 꺼져요.` : how(w, tap, c.reader)}`); await c.settled(); c.live(); c.leave();
      const r = await d.setting(id, note ? w.name : null); if (!r) return say('설정 화면을 열지 못했어요.');
      return r === 'home' && id !== 'home' ? c.present({ summary: `설정을 열었어요.${at ? ` ${josa(label, '은/는')} ${at} 안에 있어요.` : ''}`, moved: true }) : undefined;
    }
    case 'calls': await say(`통화 기록은 전화 앱의 최근 기록에 있어요. 지금 열게요.${pf.phone ? ' 열린 뒤에 화면 읽어 줘라고 하시면 읽어 드려요.' : ''}`); await c.settled(); c.live(); c.leave(); return (await d.calls()) ? undefined : say('전화 앱을 열지 못했어요.');
    case 'apps': {
      const l = [...new Set((await pf.apps()).map((a) => a.name))].sort((a, b) => a.localeCompare(b, 'ko')); const out = []; for (let i = 0; i < l.length; i += 8) out.push(`${l.slice(i, i + 8).join(', ')}.`);
      return c.present({ summary: `앱이 ${l.length}개 있어요. 이름을 말씀하시면 열어 드려요.`, details: out });
    }
    case 'radio': {
      const all = pf.pc ? [] : near('라디오', ((await pf.apps?.().catch(() => null)) ?? []).map((a) => a.name)), at = w.at.toLowerCase().replace(/\s/g, ''), own = at ? all.filter((n) => n.toLowerCase().replace(/\s/g, '').includes(at)) : all; c.live();
      if (own.length === 1 && at) { const r = await pf.openApp(own[0]); if (r) return c.present({ summary: `${josa(r, '을/를')} 열었어요.`, moved: true }); }
      return own.length ? c.radio() : run(c, { do: 'play', find: `${w.at} 라디오 생방송`.trim() });
    }
    case 'play': {
      const { find } = w; await say(`유튜브에서 ${josa(find, '을/를')} 찾은 화면을 열게요. ${pf.pc ? '들으실 영상의 이름에서 엔터를 누르시면 틀어져요.' : `들으실 영상을 ${tap} 틀어져요.`}`); await c.settled(); c.live();
      try { await pf.openUrl(TUBE(find)); } catch (e) { pf.log?.(String(e)); return say('유튜브를 열지 못했어요.'); } return undefined;
    }
  }
}

// ── AI를 연결하지 않으신 전체판과 컴퓨터 ──
/** AI가 있어야 하는 일과, 있어도 안 되는 일에 드리는 답. 연결만 권하고 끝내지 않고 지금 되는 것을 함께 말한다. basic.go가 그대로 해 준다 */
export function bare(text, pf) {
  const w = what(text); if (!w) return null;
  return pf.kind === 'desktop' ? pc({ ...w, how: desk(text)?.how }, pf.os === 'darwin', CELL.test(text)) : pf.phone ? phone(w) : null;
}
function phone(w) {
  const n = w.name, r = reply(w);
  switch (w.k) {
    case 'press': case 'screen': case 'move': case 'notice': case 'which': return null; // 다른 길이 있다
    case 'home': return { ...r, ask: `${w.act === '앱' ? '' : `${w.act === '봐' ? `${josa(n, '이/가')} 어떤지 제가 보려면` : `제가 대신 ${josa(w.part ? `${n} ${w.part}` : n, '을/를')} ${ACT[w.act]}려면`} AI를 연결하셔야 해요. 지금은 `}엘지 씽큐나 삼성 스마트싱스 앱을 열어 드릴 수 있어요. 어느 앱을 열까요?${w.act === '앱' ? '' : ' AI 연결이라고 하셔도 돼요.'}`, pick: [...r.pick, ...(w.act === '앱' ? [] : [['AI 연결', /AI|에이\s?아이|인공\s?지능|연결/i]])], as: { 'AI 연결': 'AI 연결해 줘' } };
    case 'app': if (/^말로를/.test(w.why)) return r; { const tip = w.why.split(/(?<=요\.)\s/).slice(1).join(' '); return { ask: `AI를 연결하시면 제가 대신 해 드려요. 지금은 ${josa(`${w.app}${/설정|스토어/.test(w.app) ? '' : ' 앱'}`, '을/를')} 열어 드릴 수 있어요.${tip ? ` ${tip}` : ''} 열까요?`, app: w.app }; }
    case 'bank': return { say: '통장 내용을 찾아서 읽어 드리려면 AI를 연결하셔야 해요. 은행 앱은 지금도 열어 드릴 수 있어요. 국민은행 열어 줘라고 하신 다음, 화면 읽어 줘라고 하시면 화면에 있는 대로 읽어 드려요.' };
    case 'hands': return { say: '손으로 하는 일은 제가 도와 드리지 못해요. 부탁하실 분이 계시면, 딸한테 좀 와 달라고 카톡 보내 줘처럼 말씀해 주세요.' };
    default: return r;
  }
}
/** 설정 화면을 열어 드리지 못할 때, 직접 여시는 법 */
const pcSet = (n, mac) => (/데이터/.test(n) || mac && /비행기|핫스팟|테더링|회전|가로|세로/.test(n)) ? `${josa(n, '은/는')} 이 컴퓨터에 없는 설정이에요. 휴대폰에서 바꾸시려면 휴대폰의 설정에서 하셔야 해요.` : `${josa(n, '은/는')} 제가 바꾸지 못해요. ${mac ? '화면 왼쪽 위의 애플 메뉴에서 시스템 설정을 고르시면 바꾸실 수 있어요.' : /와이파이|WIFI|wifi|이어폰|블루투스|밝기|방해|비행기|핫스팟|소리/.test(n) ? '윈도우 키와 A를 함께 누르시면 자주 쓰는 설정이 열려요. 화살표 키로 찾아 스페이스 바를 누르세요.' : '윈도우 키와 I를 함께 누르시면 설정이 열려요.'}`;
function pc(w, mac, cell) {
  const n = w.name, say = (t) => ({ say: t }), GALAXY = '갤럭시는 전원 버튼과 볼륨 내리기 버튼을 함께 길게 누르시면 전원 끄기가 나와요.';
  if (cell && /^(set|appnotice|apps|torch|mute|shot|talkback|odd|hang)$/.test(w.k)) return say(w.k === 'torch' || w.k === 'set' ? '휴대폰은 이 컴퓨터에서 바꾸지 못해요. 휴대폰에 설치한 말로에게 말씀하시면 돼요.' : '휴대폰은 이 컴퓨터에서 다루지 못해요. 휴대폰에 설치한 말로에게 말씀해 주세요.');
  switch (w.k) {
    case 'press': case 'screen': case 'move': return null;
    case 'home': return say(`이 컴퓨터에서는 ${w.act === '앱' ? '휴대폰 앱을 열지' : w.act === '봐' ? `${josa(n, '이/가')} 어떤지 보지` : `${josa(n, '을/를')} ${/^(켜|꺼|틀어)$/.test(w.act) ? '켜고 끄지' : '대신 다루지'}`} 못해요. 휴대폰의 엘지 씽큐나 삼성 스마트싱스 앱에서 하실 수 있어요.`);
    case 'notice': case 'which': return say(`휴대폰에 온 알림은 여기서 보지 못해요. 이 컴퓨터에 온 알림은 ${mac ? 'fn 키와 N을 함께 누르시면 열려요.' : '윈도우 11에서는 윈도우 키와 N, 윈도우 10에서는 윈도우 키와 A를 함께 누르시면 열려요.'}`);
    case 'set': return /^(톡백|화면\s?낭독기)$/.test(n) ? say(mac ? '맥의 화면 낭독기는 보이스오버예요. 커맨드 키와 F5를 함께 누르시면 켜지고 꺼져요.' : '윈도우의 화면 낭독기는 내레이터예요. 윈도우 키, 컨트롤, 엔터를 함께 누르시면 켜지고 꺼져요.') : say(pcSet(n, mac));
    case 'appnotice': if (ROOM.test(n)) return say('대화방 하나만 알림을 끄고 켜는 것은 카카오톡에서 하실 수 있어요. 채팅 목록의 그 방에서 마우스 오른쪽 버튼 메뉴를 여시면 채팅방 알림 끄기가 나와요.');
      return say(`${n} 알림은 제가 켜거나 끄지 못해요. ${mac ? '애플 메뉴의 시스템 설정에 있는 알림에서' : '윈도우 키와 I를 함께 눌러 설정을 여시고, 시스템의 알림에서'} 바꾸실 수 있어요.`);
    case 'missed': return say('통화 기록은 휴대폰에 있어서 이 컴퓨터에서는 보지 못해요. 휴대폰의 전화 앱에서 최근 기록을 보시면 돼요.');
    case 'pause': return say('다른 프로그램의 소리는 제가 멈추지 못해요. 키보드에 재생 키가 있으면 누르시고, 없으면 소리가 나오는 창으로 가서 스페이스 바를 눌러 보세요.');
    case 'play': return say('다른 프로그램에서 나오는 노래는 제가 넘기거나 다시 틀지 못해요. 키보드에 재생 키가 있으면 그 키로 하실 수 있어요. 새로 들으실 것은, 임영웅 노래 틀어 줘처럼 말씀해 주세요.');
    case 'hang': return say('전화는 휴대폰에서 받거나 끊으셔야 해요.');
    case 'shot': return say(`${mac ? '커맨드, 시프트, 3을 함께 누르시면 화면이 사진으로 찍혀서 바탕 화면에 저장돼요.' : '윈도우 키와 프린트 스크린 키를 함께 누르시면 화면이 사진으로 찍혀서 사진 폴더에 저장돼요.'} 화면에 적힌 글을 들으시려면 화면 찍어서 읽어 줘라고 하세요.`);
    case 'app': return say(/^말로를/.test(w.why) ? (mac ? '응용 프로그램 폴더에서 말로를 휴지통에 넣으시면 지워져요.' : '윈도우 키와 I를 함께 눌러 설정을 여시고, 앱의 설치된 앱에서 말로를 찾아 제거를 누르시면 지워져요.') : w.app === '카메라' ? '사진은 휴대폰에서 찍으셔야 해요.' : w.app === '갤러리' ? `${josa(w.thing ?? '사진', '을/를')} 보내는 것은 제가 하지 못해요. 카카오톡 창에서 직접 보내셔야 해요.` : w.app === '연락처' ? '연락처는 휴대폰에 있어서 여기서는 보지 못해요.' : w.app === '플레이 스토어' ? '프로그램을 설치하는 것은 제가 하지 못해요. 인터넷에서 받으시거나, 컴퓨터의 스토어에서 받으시면 돼요.' : w.app === '음성 녹음' ? `녹음은 제가 하지 못해요. ${mac ? '음성 메모 열어 줘' : '녹음기 열어 줘'}라고 하시면 녹음 프로그램을 열어 드려요.` : /지우는/.test(w.why) ? (mac ? '프로그램을 지우는 것은 제가 하지 못해요. 응용 프로그램 폴더에서 휴지통에 넣으시면 지워져요.' : '프로그램을 지우는 것은 제가 하지 못해요. 윈도우 키와 I를 함께 눌러 설정을 여시고, 앱의 설치된 앱에서 지우시면 돼요.') : w.why.replace(/휴대폰 /g, ''));
    case 'money': return say('돈을 보내는 일은 안전을 위해 제가 하지 않아요. 은행 홈페이지나 휴대폰의 은행 앱에서 직접 하셔야 해요.');
    case 'where': return say('저는 계신 곳을 알지 못해요. 휴대폰의 빅스비나 시리, 구글 어시스턴트에게 여기가 어디야라고 물어보세요.');
    case 'bank': return say('통장 내용은 제가 바로 보지 못해요. 은행 홈페이지를 열어 두셨으면, 지금 창 읽어 줘라고 하시면 읽어 드려요.');
    case 'torch': return say('컴퓨터에는 손전등이 없어요. 휴대폰에 설치한 말로에게 손전등 켜 줘라고 하시면 켜 드려요.');
    case 'power': return say(cell && !w.pc ? `휴대폰 전원은 여기서 끄지 못해요. ${GALAXY}` : turnOff(w.how ?? 'off', mac));
    case 'reach': return say('전화와 카카오톡은 휴대폰에 설치한 말로에서 해 드려요. 이 컴퓨터에 카카오톡이 있으면 카카오톡 열어 줘라고 하세요.');
    case 'later': return say('시간에 맞춰 보내는 것은 제가 하지 못해요. 보내실 때 다시 말씀해 주세요.');
    case 'frozen': return say(cell ? `휴대폰이 멈췄으면, 갤럭시는 전원 버튼과 볼륨 내리기 버튼을 함께 10초쯤 누르고 계세요. 꺼졌다가 다시 켜져요.` : mac ? '커맨드, 옵션, ESC 키를 함께 누르시면 멈춘 프로그램을 골라 끌 수 있어요.' : '컨트롤, 시프트, ESC 키를 함께 누르시면 작업 관리자가 열려요. 멈춘 프로그램을 골라 딜리트 키를 누르시면 꺼져요. 저장하지 않은 내용은 없어질 수 있어요.');
    case 'talkback': return say('톡백은 휴대폰의 화면 낭독기예요. 휴대폰에서 볼륨 올리기와 볼륨 내리기 버튼을 함께 3초쯤 눌러 보세요. 톡백이 켜질 수 있어요.');
    case 'odd': return say(`톡백이 이상할 때는 휴대폰을 껐다 켜시면 나아질 때가 많아요. ${GALAXY}`);
    case 'mute': return say('키보드에 소리를 키우는 키가 있으면 몇 번 눌러 보세요. 이어폰이나 블루투스 스피커가 연결되어 있으면 소리가 그쪽으로 나가요.');
    case 'apps': return say('프로그램 이름을 말씀하시면 열어 드려요. 메모장 열어 줘처럼 말씀해 주세요.'.replace('메모장', mac ? '메모' : '메모장'));
    case 'code': return say('큐알 코드와 바코드는 제가 읽지 못해요.');
    case 'took': return say(w.said ? '네. 드신 약은 제가 적어 두지 않아요. 두 번 드시지 않게, 드신 약은 따로 표시해 두세요.' : '약을 드셨는지는 제가 알지 못해요. 두 번 드시면 위험할 수 있으니, 남은 약을 세어 보시거나 약국에 물어보세요.');
    case 'hands': return say('손으로 하는 일은 제가 도와 드리지 못해요. 가까운 분께 부탁해 보세요.');
    default: return null;
  }
}
