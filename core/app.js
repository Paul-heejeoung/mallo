// 말로의 지휘부. 들은 말을 알아듣고, 맞는 일을 시키고, 소리로 전한다.
import * as sound from './sound.js'; import * as memory from './memory.js'; import * as alarms from './alarms.js'; import { Recipes } from './recipes.js';
import { understand } from './helper.js';
import { PrivacyGate } from './gate.js';
import { Speaker, wait } from './speaker.js';
import { Agent, Cancelled } from './agent.js';
import { Services, CATALOG } from './services.js';
import { AiError } from './llm.js';
import * as skills from './skills.js'; import * as screen from './screen.js'; import * as aim from './aim.js';
import * as desk from './desk.js';
import * as peek from './peek.js';
import { PEOPLE } from './names.js'; import { finishLogin, connectAi, loadAi, forgetAi, saveAi, ANSWERS, GUIDE } from './connect.js';
import { josa } from './text.js';
import { said } from './said.js';
import { stuck } from './stuck.js';
import * as eyes from './eyes.js'; import * as board from './board.js';
import * as update from './update.js';
import * as photo from './photo.js';
import * as outside from './outside.js';
import * as share from './shared.js';
import { urgent, advice, cross, eased } from './urgent.js';
import * as basic from './basic.js'; import * as direct from './direct.js';
import * as lite from './lite.js';
import { detect, isHealth, mask } from './privacy.js';
import { denies, fits, more } from './fits.js';
import { parse, told, trap, leak, scam, verdict, CALL, ASK1394, undo, match, tell, ago, hidden, appName, kakaoSend } from './messages.js';

const SURE = 0.5;
const CONTROL = new Set(['stop', 'next', 'prev', 'repeat', 'all', 'restart', 'unmask', 'slower', 'faster', 'louder', 'quieter']);
export const SIGNALS = [
  ['listen', '듣고 있다는 뜻이에요. 이때 말씀하시면 돼요.'], ['heard', '알아들었다는 뜻이에요.'], ['work', '일하고 있다는 뜻이에요.'], ['done', '다 됐다는 뜻이에요.'],
  ['answer', '대답을 기다린다는 뜻이에요.'], ['private', '개인정보가 들어 있다는 뜻이에요.'], ['error', '문제가 생겼다는 뜻이에요.'],
];

const among = (hint) => (hint.includes(',') ? `${hint} 가운데 하나로` : `${josa(hint, '이라고/라고')}`);

/** 일하는 도중에 그만두시라는 말. 일에 대한 말("기차표 취소해 줘")은 AI에게 넘긴다 */
const HALT = /^(?!.*다\s?됐(어|네|나|니|지))((아|아니|아니야|야|응|어|저기|아이고|말로|말로야|그냥|일단|이제|인제|인자|전부|이거|그거|지금\s?하는\s?(거|일)|하던\s?(거|일)|방금\s?(거|것))\s?)*((잠깐|잠시)(만)?(요)?(\s?(멈춰|기다려|있어))?(\s?(봐|봐요|줘|주세요))?|(멈춰|기다려)(라|\s?봐|\s?줘|\s?주세요)?|됐(어|네|다|고|거든|습니다)|관(둬|두자|둘래|둘게)|안\s?(해도|찾아도|보내도)\s?(돼|되|됩니다|되겠다)|안\s?(할래|할게|보낼래|보낼게|찾을래)|(하|찾|보내|누르|열)지\s?(마|마라|마세요|말아|말아\s?줘|말아\s?주세요|말라고|말자|말고)|(스톱|스탑|끝|끝내|종료|중단|중지|정지|취소|포기)(해|해라|\s?줘|해\s?줘|해\s?주세요|하자|할래|할게)?|(이제\s?)?필요\s?없(어|어졌어)|(놔|냅|내버려\s?)둬(라)?|(좀\s?)?(그만|고만)\s?(좀\s?)?(해|해라|해\s?줘|해\s?주세요|하세요|하이소|하자|할래|할게|둬|두자|두세요|둘래|둘게|찾아|찾아도\s?돼|눌러)?)(요)?[.!?]*$/;
/** 막 시작한 일을 물리시는 말. "아빠 말고 엄마" */
const TURN = /^(아니|아니야|아니요|아냐|싫어)[.!]?$|^\S+\s말고(\s\S{1,8})?[.!]?$/;
/** 기다리지 않고 결과만 받으시겠다는 말 */
const TELL = /^(다\s?(되|하|끝나|찾으|됐으)면|끝나면|되면|마치면|결과\s?(가\s?)?나오면)\s?(나한테\s?|좀\s?|꼭\s?)?(알림\s?(으로)?\s?)?(알려|말해|불러|얘기해|보내)\s?(줘|줘요|주세요|줄래)[.!?]*$/;
/** 곁에 계시던 분이 가셨다는 말, 이제 읽어도 된다는 말. 묻는 말은 아니다 */
const GONE = new RegExp(`^(이제\\s?|방금\\s?|다\\s?)*((?:(?:${PEOPLE})\\s?){1,2})\\s?(이|가|은|는|들)?\\s?(다\\s?|방금\\s?|이제\\s?)*(갔|가셨|나갔|나가셨|돌아갔|돌아가셨)(어|어요|다|네|네요|습니다)[.!]?$|^이제\\s?(개인정보\\s?)?(읽어도|말해도|들어도)\\s?(돼|되|괜찮아)(요)?[.!]?$`);
/** 알림을 듣고 하시는 대답 */
const TOOK = /^(응\s?|네\s?|어\s?)?(약\s?)?(방금\s?|지금\s?|벌써\s?|이미\s?|다\s?)*(먹었|드셨|챙겼|했|알았|알겠)(어|어요|다|습니다)[.!]?$/;
/** 보내기 직전에 마음을 바꾸신 말. "아니 내가 할게"는 그만두시라는 말이다 */
const FIX = (t) => (/^(아니(다|야|요)?|아냐|잠깐(만)?|아)[,.\s]/.test(t) || /\s말고\s|바꿔/.test(t)) && /바꿔|말고\s\S|(한테|에게)(\s|$)|(라고|다고|자고)(\s|$|[.!])|(\d|[한두세네섯곱덟홉열])\s?시(\s|$|에|로|쯤|반)/.test(t)
  && !/하지\s?마|보내지\s?마|말아|내가|제가|직접|됐어|괜찮|다음에|나중에|이따|전화(할|해|로)/.test(t) ? { as: 'fix' } : null;
/** 보낼 글을 여쭀을 때 그만두시는 말. 앞에 "아니야"가 붙기도 한다 */
const QUIT = /^((아니(야|요|오)?|아냐|아|음|그냥|그럼|일단|이제)[,.]?\s*)*(안\s?(할래|보낼래|할게|보낼게|해|보내)|됐어|관둘래|취소할래|취소해\s?줘|나중에(\s?(할게|보낼게|할래|하자|다시\s?할게))?|다음에(\s?(할게|보낼게|하자))?|이따가?\s?(할게|보낼게)|하지\s?마|보내지\s?마)(요)?$/;
/** 가까운 분의 부고. 여기에 AI를 연결하시겠냐고 여쭈면 안 된다 */
const LOSS = new RegExp(`(^|\\s)(${PEOPLE})(이|가|께서|님이|님께서)?\\s?(방금|어제|오늘|아까|새벽에)?\\s?(돌아가셨|세상을\\s?떠)[가-힣]{1,4}[.!]*$`);
/** 고침 말 앞에 붙는 군말 */
const LEAD = /^((아니(다|야|요)?|아냐|잠깐(만)?|아|네|예|응|그래)[,.\s]+)+/;
/** 보낼까요에서 고쳐 달라고 하신 받는 분과 새 내용. 바뀐 것이 없으면 null */
function change(t, to, body) {
  const s = t.trim().replace(/[.!]+$/, '').replace(LEAD, ''), no = s.match(/^(\S+?)(?:한테|에게)?\s말고\s(.+)$/), was = no && (no[1] === to || to.startsWith(no[1]));
  const p = (no ? no[2] : s).match(/^(?:우리\s|내\s)?(\S+?)(?:\s?(?<!아저|아가)씨)?(?:한테|에게)(?:\s(.*))?$/) ?? (was ? no[2].match(/^(?:우리\s|내\s)?(\S+?)(?:\s?(?<!아저|아가)씨)?(?:(?:으로|로)?(?:\s(?:보내|해)\s?(?:줘|줘요|주세요)?)?)$/) : null);
  if (p && !/^(나|저|내|누구|문자|카톡|카카오톡|메시지|다른.*|아무.*)$/.test(p[1]) && p[1] !== to && !to.startsWith(p[1])) {
    const more = /(라고|다고|자고|냐고)$/.test(p[2] ?? '') && !/^(좀\s)?(보내|전해|말해|해)/.test(p[2]) ? `${p[2]} 보내 줘` : p[2], q = more && parse(`${p[1]}한테 ${more}`);
    return { who: p[1], text: q?.do === 'send' && q.text ? q.text : body };
  }
  if (/바꿔|말고\s\S/.test(s)) return {};
  const h = s.match(/(\d+|[가-힣]+)\s?시(\s|$|에|로|쯤|반)/), flat = (x) => x.replace(/\s/g, '');
  if (h && !flat(body).includes(flat(`${h[1]}시`))) return {};
  return /(라고|다고|자고)(\s|$)/.test(s) && !/그대로|뭐라고|(보내|전하|하|해)(라|달라|\s달라)고$/.test(s) && !flat(s).includes(flat(body)) ? {} : null;
}
/** 웹 버전에서 말로 자신을 찾으시는 말. "코레일 홈페이지 열어 줘"는 아니다 */
function about(t) {
  const s = t.replace(/[\s.,!?~]/g, '').replace(/^(말로야|저기)/, ''), END = '(을|를|로|에|좀)*(알려|가르쳐|열어|보여|가|찾아)?(줘|줘요|주세요|주라)?(요)?';
  if (new RegExp(`^(말로)?(를|을)?(홈화면|바탕화면)(에)?(말로)?(를|을)?(추가|두|놓|넣|깔)(기|는법|는방법|하는법|하는방법|고싶어|하고싶어|해|을래)?${END}$`).test(s)) return 'screen';
  if (new RegExp(`^(말로|이거|이앱)?(를|을|도)?(앱|어플)?(을|를)?(설치|다운로드|다운|까는|깔고싶어)(하는|받는|하고|할|받고)?(방법|법|싶어|싶은데|래|수있어|해)?${END}$`).test(s)) return 'install';
  if (new RegExp(`^(말로)?(의)?홈페이지(주소)?${END}$`).test(s)) return 'home';
  return null;
}
const GO_ON = /^(하던|아까\s?하던|멈춘|방금)?\s?(일|거|것)?\s?(을|를)?\s?(계속|이어서|마저|이어)\s?(좀\s?)?(해|하자|진행해|가|부탁해)?\s?(줘|줘요|주세요|봐|봐요)?[.!?]?$/;

/** 화면 이야기인지. 버튼을 찾아 달라는 말을 먼저 본다 */
const seen = (t, pf) => { const a = pf.phone?.aim ? aim.wants(t, !!pf.pc) : null; return a && a.sure !== false ? a : screen.wants(t, !!pf.pc) ?? a; };
export class Mallo {
  constructor(platform, { now = Date.now } = {}) {
    this.platform = platform; this.now = now;
    this.listeners = new Set(); this.tickMs = 4000; this.quietMs = 15000; this.firstMs = 2000;
    this.gate = new PrivacyGate({ store: platform.store, now });
    this.speaker = new Speaker({ platform, gate: this.gate, emit: (e) => this.emit(e), askPrivacy: (why, route) => this.#askPrivacy(why, route) });
    this.services = new Services(platform);
    this.pending = null; this.agent = null; this.busy = null; this.queue = []; this.log = [];
    this.autoListen = true; this.follow = platform.kind === 'android'; this.voice = 'auto';
    // 다른 화면으로 넘어가기 전에, 화면 낭독기가 안내를 다 읽게 둔다
    // away: 그 화면에서 이어서 하실 일이 있다. 돌아오실 때까지 마이크를 다시 켜지 않는다. 119(sos)는 기다리지 않으므로 여기에 넣지 않는다
    for (const [o, k, away] of [[platform, 'openUrl', 1], [platform, 'oauth'], [platform, 'share', 1], [platform.phone, 'openSettings'], [platform.messages, 'openSettings'], [platform.messages, 'open', 1], [platform.outside, 'dial', 1], [platform.outside, 'sms', 1], [platform.outside, 'showAlarms', 1], [platform.outside, 'pick']]) { const f = o?.[k]; if (f) o[k] = async (...a) => { const n = this.stops; await this.speaker.settled(); if (this.stops !== n) throw new Cancelled(); if (away) this.out = true; return f.apply(o, a); }; }
    platform.reader?.onChange?.(() => this.setVoice(this.voice, false));
    platform.onRoute?.((r) => this.speaker.routeChanged(r));
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(e) { for (const f of this.listeners) f(e); }
  #state(state, label) { this.emit({ type: 'state', state, label }); }

  /** quiet: 로그인하고 돌아오셨거나 공유로 여셨으면 인사하지 않고 바로 그 일을 한다 */
  async start({ quiet = false } = {}) {
    const st = this.platform.store;
    await this.gate.load();
    this.speaker.rate = (await st.get('rate')) ?? 1; this.speaker.length = (await st.get('length')) ?? 'normal';
    this.speaker.volume = (await st.get('volume')) ?? 1; this.speaker.tone = (await st.get('tone')) ?? '';
    await this.setVoice((await st.get('voice')) ?? ((await st.get('reader')) ? 'reader' : 'auto'), false);
    this.follow = (await st.get('follow')) ?? this.follow;
    this.autoListen = (await st.get('autoListen')) ?? true;
    this.about = (await st.get('about')) ?? ''; this.recipes = new Recipes(st); await this.recipes.load();
    await this.services.load();
    this.ai = await loadAi(this.platform);
    this.emit({ type: 'ready', ai: !!this.ai });
    if (!(await st.get('welcomed'))) return this.#guard(() => this.#welcome());
    const seq = this.listenSeq ?? 0;
    if (quiet) return this.#state('idle');
    await this.speaker.say(this.platform.trial?.hello ?? (this.speaker.reader ? '말로예요. 무엇을 도와드릴까요?' : '말로예요. 말하기 버튼을 누르고 시키실 일을 말씀하세요.') + (this.platform.lite && !this.ai && (await st.get('ai')) ? ' AI는 여실 때마다 다시 연결해야 해요. 필요하실 때 AI 연결해 줘라고 하세요.' : ''));
    if (!this.hearing) this.#state('idle');
    if (await this.#lost()) return;
    this.#news(() => (this.listenSeq ?? 0) === seq && !this.busy && !this.pending).catch((e) => this.platform.log?.(String(e)));
  }

  /** 켜 두셨던 권한이 저절로 꺼졌으면(강제 종료, 오래 안 씀) 그 자리에서 알려 드린다. 꺼진 줄 모르고 헤매지 않게 */
  async #lost() {
    const st = this.platform.store, off = [];
    for (const [k, o, name] of [['on.phone', this.platform.phone, this.platform.pc ? '다른 프로그램 대신 쓰기' : '다른 앱 대신 쓰기'], ['on.letters', this.platform.messages, '카카오톡과 문자 읽기'], ['on.peek', this.platform.peek && { ready: async () => peek.isOn(await this.platform.peek.ready()) }, '어디서든 부르기']]) {
      if (!o || this.platform.trial) continue;
      const on = await o.ready(), was = await st.get(k); if (on && !was) await st.set(k, true); if (!on && was) { off.push(name); await st.set(k, null); }
    }
    const al = this.platform.alarms && (await this.#alarmList().catch(() => null)); // 여는 김에 휴대폰에 다시 걸고, 놓친 것은 알린다
    if (al?.l.length && al.allowed === false) await this.speaker.say('맞춰 두신 알림이 있는데, 말로의 알림 권한이 꺼져 있어서 소리가 나지 않아요. 휴대폰 설정의 말로 앱 정보에서 알림을 켜 주세요.', { remember: false });
    await this.#callKey();
    if (this.platform.peek) await peek.half(this.platform, (t) => this.speaker.say(t, { remember: false }));
    if (off.length) await this.speaker.say(`켜 두셨던 ${off.join(', ')} 권한이 꺼져 있어요. ${this.platform.pc ? '말로를 새 버전으로 바꾸면 꺼지기도 해요.' : '휴대폰이 앱을 정리하면서 끄기도 해요.'} ${off[0]} 켜 줘라고 하시면 다시 켜는 화면을 열어 드려요.`, { remember: false });
    return off.length > 0;
  }

  /** 누가 읽을지. auto: 화면 낭독기가 켜져 있으면 화면 낭독기, 아니면 말로 목소리 */
  async setVoice(v, save = true) {
    this.voice = v; const was = this.speaker.reader;
    this.speaker.reader = v === 'reader' || v === 'auto' && !!(await this.platform.reader?.on?.());
    if (save) await this.platform.store.set('voice', v);
    if (was !== this.speaker.reader) { if (this.speaker.reader) this.platform.tts.stop(); this.emit({ type: 'settings' }); }
  }

  // ── 새 버전 ─────────────────────────────────
  /** 하루에 한 번 새 버전을 알아본다. 같은 판은 한 번만 알리고, 이미 무언가 시작하셨으면 끼어들지 않는다 */
  async #news(quiet) {
    const st = this.platform.store, day = Math.floor(this.now() / 864e5);
    if (!this.platform.version || (await st.get('update.off')) || (await st.get('update.day')) === day) return;
    const n = await update.check(this.platform); await st.set('update.day', day);
    if (!n || (await st.get('update.told')) === n.version) return;
    if (!quiet()) { await st.set('update.day', null); return; }
    await st.set('update.told', n.version);
    await this.speaker.say('말로 새 버전이 나왔어요. 받으시려면 업데이트해 줘라고 말씀하세요. 지금 안 하셔도 괜찮아요.', { remember: false });
  }
  async #update(what) {
    const say = (t) => this.speaker.say(t), pf = this.platform, st = pf.store;
    if (what === 'later') return say('네, 지금은 하지 않을게요. 하시고 싶을 때 업데이트해 줘라고 말씀하세요.');
    if (what === 'off') { await st.set('update.off', true); return say('네, 새 버전이 나와도 먼저 알리지 않을게요. 궁금하실 때 업데이트해 줘라고 말씀하세요.'); }
    if (what === 'on') { await st.set('update.off', null); return say('네, 새 버전이 나오면 알려 드릴게요.'); }
    if (!pf.version) return say('이 기기에서는 버전을 확인할 수 없어요.');
    let n; try { n = await update.check(pf); } catch { return say('새 버전을 확인하지 못했어요. 인터넷 연결을 확인하고 다시 말씀해 주세요.'); }
    if (!n) return say(`지금 쓰시는 말로는 ${pf.version}이고, 최신 버전이에요.`);
    if (!(await this.confirm(`${what === 'which' ? `지금 쓰시는 말로는 ${pf.version}이에요. ` : ''}새 버전 ${n.version}이 나왔어요. 크기는 ${n.mb}메가바이트${n.mb > 100 ? '라, 와이파이에서 받으시는 게 좋아요' : '예요'}. 지금 받을까요?`))) return say('네, 나중에 업데이트해 줘라고 말씀하세요.');
    if (await say(update.how(pf)) === 'stopped') return;
    await pf.openUrl(n.url);
  }

  // ── 듣기 ─────────────────────────────────
  /** 버튼 하나로 듣기를 켜고 끈다 (이어폰 버튼, 떠 있는 판) */
  press() { if (this.hearing) { this.listenSeq = (this.listenSeq ?? 0) + 1; this.hearing = false; this.platform.stt.stop?.(); this.#state(this.pending ? 'waiting' : this.busy ? 'working' : 'idle'); return null; } return this.listen(); }
  /** soft: 대답한 뒤 이어서 듣는 것. 아무 말씀이 없으면 조용히 끝낸다 */
  async listen({ soft = false } = {}) {
    this.speaker.stop();
    const my = (this.listenSeq = (this.listenSeq ?? 0) + 1); this.hearing = true; this.out = false;
    this.platform.signal('listen');
    this.#state('listening', '듣고 있어요');
    if (this.speaker.reader) { await wait(this.earMs ?? 260); if (my !== this.listenSeq) return null; } // 화면 낭독기가 조용해지고 신호음이 끝난 뒤에 마이크를 연다
    let r; try { r = await this.platform.stt.listen(); } catch (e) { r = { error: String(e.message ?? e) }; }
    this.speaker.readyAt = Date.now() + (this.earMs ?? 450);
    if (my !== this.listenSeq) return null;
    this.hearing = false;
    if (this.deaf && (r?.text || r?.error === 'silence')) { this.deaf = 0; this.platform.store.get('autoListen').then((v) => { this.autoListen = v ?? true; }); } // 받아쓰기가 다시 된다. 멈춰 둔 이어 듣기를 정해 두신 대로 돌린다
    if (r?.text) {
      this.#state('idle'); await this.hear(r.text);
      if (this.follow && this.autoListen && !this.out && this.platform.stt.available !== false && this.listenSeq === my + 1 && !this.pending && !this.busy && !this.agent) {
        await this.speaker.settled(); // 말로 하신 부탁은, 답을 들으신 뒤 이어서 말씀하실 수 있게 한 번 더 듣는다
        if (this.listenSeq === my + 1 && !this.pending && !this.busy) this.listen({ soft: true });
      }
      return r.text;
    }
    this.#state(this.pending ? 'waiting' : this.busy ? 'working' : 'idle');
    if (r?.tell && !soft && !(this.pending && (this.pending.auto && this.speaker.reader || r.error === 'silence' && !this.pending.silent))) { await this.speaker.say(r.tell, { remember: false }); return null; } // 받아쓰기가 먹통이거나 거듭 못 들었을 때, 무엇을 하시면 되는지를 기기가 함께 준다(ui/ear.js)
    if (r?.error === 'cancelled' || soft && r?.error !== 'permission') return null;
    if (!['silence', 'permission'].includes(r?.error)) this.deaf = (this.deaf ?? 0) + 1; // 말씀이 아니라 받아쓰기가 안 된 횟수. 까닭을 모르는 고장도 두 번 이어지면 다시 말씀하시라고 하지 않는다
    const unable = '여기서는 말하기 버튼을 쓸 수 없어요. 글 입력란에서 키보드의 받아쓰기로 말씀하시면 돼요.', deaf = { offline: '인터넷이 끊겨서 말씀을 알아듣지 못했어요. 글로 입력하시거나, 인터넷을 확인한 뒤 다시 말씀해 주세요.', nomic: '마이크를 찾지 못했어요. 글로 입력해 주세요.', unable,
      none: this.platform.kind === 'android' ? '이 휴대폰의 받아쓰기를 쓸 수 없어요. 글 입력란에 적어 주세요. 키보드에 마이크 버튼이 있으면, 그 버튼으로 말씀하셔도 돼요.' : unable }[r?.error] ?? (this.deaf > 1 ? '지금 받아쓰기가 안 되고 있어요. 글 입력란에 적어 주시거나, 조금 뒤에 다시 말씀해 주세요.' : null);
    if (deaf) { if (r.error !== 'offline' || this.deaf > 1) this.autoListen = false; await this.speaker.say(deaf, { remember: false }); return null; } // 인터넷은 금방 돌아오기도 해서, 한 번 끊긴 것으로는 이어 듣기를 멈추지 않는다
    if (this.pending && this.speaker.reader && this.pending.auto) { this.pending.auto = false; return null; } // 고르시는 중일 수 있다. 초점을 빼앗지 않는다
    if (r?.error === 'permission') await this.speaker.say(this.platform.kind === 'desktop' ? MIC[this.platform.os === 'darwin' ? 'mac' : 'win'] : this.platform.lite || this.platform.trial ? '마이크가 막혀 있어요. 이 인터넷 앱의 설정에서 이 화면의 마이크를 허용해 주세요. 글로 입력하셔도 돼요.' : '마이크 권한을 허용해 주셔야 들을 수 있어요. 권한을 묻는 창이 나오면 허용을 눌러 주세요. 글로 입력하셔도 돼요.');
    else if (this.pending && (this.pending.silent = (this.pending.silent ?? 0) + 1) < 2) { await this.speaker.say(`잘 못 들었어요. ${this.pending.hint ? `${among(this.pending.hint)} 말씀해 주세요.` : '한 번 더 말씀해 주세요.'}`, { remember: false }); return this.listen(); }
    else await this.speaker.say(this.pending ? '준비되시면 말하기 버튼을 누르고 대답해 주세요.' : '잘 못 들었어요. 말하기 버튼을 누르고 다시 말씀해 주세요.', { remember: false });
    return null;
  }

  /** 말이나 글이 들어오는 문. 버튼도 이 문으로 말을 넣는다. */
  async hear(text, forced, { later = false, at = this.now() } = {}) {
    text = text.trim(); if (!text) return;
    // 글자나 버튼으로 대답하면 열려 있던 듣기를 닫는다. 안 닫으면 일하는 도중에 "잘 못 들었어요"가 끼어든다.
    this.listenSeq = (this.listenSeq ?? 0) + 1; this.hearing = false; this.platform.stt.stop?.();
    this.speaker.stop();
    if (!later) this.emit({ type: 'user', text });
    // 앞 대답을 듣다가 바로 다음 부탁을 하는 일이 흔하다. 말하던 것을 접고 새 부탁을 받는다.
    const sos = !forced && calls(text); if (sos && sos !== 'call' && (this.agent || this.pending || this.busy)) await this.stop(true); if (sos && sos !== 'call') { this.platform.signal('heard'); return this.#guard(() => this.#call(sos)); } // 무엇을 하는 도중이라도 119는 바로 받는다. 멈췄다는 말로 시간을 쓰지 않는다
    if (this.busy && !forced && quick(text) === 'stop' && !this.pending) return this.stop(); // 그만은 한순간도 미루지 않는다
    if (this.busy && !this.agent && !this.pending && !forced && (HALT.test(text) || TURN.test(text))) return this.stop(); // 보내는 중의 "보내지 마"도 그렇다
    // 일하는 중에 곁에 누가 오면 AI에게 넘기지 않고 바로 가린다
    if ((this.agent || this.pending) && !forced) {
      const u = quick(text) ?? understand(text).intent, p = this.pending;
      if (['company', 'alone', 'earphones'].includes(u) && (quick(text) || fits(u, text))) {
        if (!p) return this.#stateChange(u);
        if (u === 'company' && !(p.want && 'company' in p.want)) { await this.gate.confirm('company', await this.platform.audioRoute()); this.speaker.cover(); if (p.want) { await this.speaker.say('네, 개인정보는 가리고 읽을게요.', { remember: false }); return this.#again(p); } }
      }
    }
    if (this.picking && !forced && quick(text) !== 'stop') { // 사진을 기다리는 중
      if (/안\s?(찍을|고를|할|볼|할래|볼래)|필요\s?없|싫(어|다|은)/.test(text) && text.length < 16) return this.platform.camera.drop(); // "사진이 안 찍혀"는 도와 달라는 말이다
      if (/사진|카메라|앨범|찍|고르|고를/.test(text) && text.length < 16) return this.speaker.say('카메라는 말로 열 수 없어요. 화면의 사진 찍기 버튼을 한 번 눌러 주세요.', { remember: false });
      this.picking = 'quiet'; this.platform.camera.drop();
    }
    if (this.busy && !this.pending && !this.agent) { this.speaker.hush = true; try { for (let i = 0; i < 40 && this.busy && !this.pending && !this.agent; i++) await wait(20); } finally { this.speaker.hush = false; this.queue.push(...this.speaker.missed.splice(0)); this.#drain(); }
      if (this.pending && !forced && !this.#another(text)) { const p = this.pending, x = p.aside?.(text); if (x?.say) await this.speaker.say(x.say, { remember: false }); return this.pending === p ? this.#again(p) : undefined; } } // 아직 들려드리지 못한 물음이다. 방금 하신 말씀을 그 대답으로 듣지 않는다
    // 다치셨다는 말은 여쭙던 것보다 먼저다. 보낼 글처럼 말씀을 그대로 받는 물음에서는 듣지 않는다
    const p1 = this.pending, hurt = !forced && !sos && (!p1 || p1.want?.yes != null && p1.want.no != null && !p1.aside?.(text)) && urgent(text);
    if (hurt) { this.platform.signal('heard'); if (this.agent || this.busy && !p1) await this.stop(); else if (p1) await this.#drop(); return this.#guard(() => this.#urgent(hurt, text)); }
    // 무엇을 여쭙는 중이라도 다른 부탁을 하시면 바로 그 일로 넘어간다. "먼저 그만이라고 하세요"라고 시키지 않는다
    if (!forced && !this.agent && this.#another(text)) {
      const strict = this.pending.strict; await this.#drop();
      if (strict) await this.speaker.say('앞의 일은 하지 않고 넘어갈게요.', { remember: false });
    }
    const turn = !forced && !this.pending && !this.agent && !this.busy && text.match(/^(다른\s?(?:앱|프로그램)\s?(대신\s?쓰기|조작)|접근성|손쉬운\s?사용|카카오톡과\s?문자(\s?읽기)?|알림\s?(접근|읽기))\s?(권한)?\s?(을|를)?\s?(다시\s?)?켜\s?(줘|줘요|주세요|기)[.!?]?$/);
    if (turn) { const o = /다른|접근성|손쉬운/.test(turn[1]) ? 'phone' : 'letters'; if (this.platform[o === 'phone' ? 'phone' : 'messages']) { this.platform.signal('heard'); return this.setup(o, true); } }
    let pill = false; if (this.ringAsk && !forced && !this.pending && !this.agent && !this.busy) { const a = this.ringAsk; this.ringAsk = null; if (this.now() - a.at < 120000) { const f = alarms.fill(a.text, text); if (f) { pill = alarms.pill(f); text = f; } } } // "몇 시에 알려 드릴까요?"에 "일곱 시"라고만 답하신 말
    if (!forced && !this.pending && !this.agent && !this.busy && !/\?$/.test(text) && GONE.test(text) && !(/돌아가셨/.test(text) && !/손님|기사|간호사|복지사|보호사|지원사|간병인|직원/.test(text))) { this.platform.signal('heard'); return this.#guard(() => this.#gone()); }
    if (!forced && !this.ai && !this.pending && !this.agent && !this.busy && LOSS.test(text)) { this.platform.signal('heard'); return this.speaker.say(basic.condole(this.platform), { remember: false }); }
    if (!forced && !this.pending && !this.agent && !this.busy && this.rang && this.now() - this.rang.at < 1800000 && TOOK.test(text)) { this.platform.signal('heard'); return this.speaker.say('네, 알겠어요.', { remember: false }); }
    const me = !forced && !this.pending && !this.agent && !this.busy && basic.self(text, this.platform, !!this.ai, !!this.worker?.history?.length); // 말로 자신에 대한 말씀
    if (me) { this.platform.signal('heard'); if (me === 'again') return this.speaker.repeat(); return this.#guard(() => (me === 'edition' ? this.#edition() : me === 'kakao' ? this.speaker.say(basic.KAKAO_SAY) : this.#help())); }
    const site = this.platform.site && !forced && !this.pending && !this.agent && !this.busy && (about(text) ?? lite.usage(text)); if (site) { this.platform.signal('heard'); return this.#guard(() => this.#toSite(site)); }
    if (!forced && !this.pending && !this.agent && !this.busy && this.sky && this.now() - this.sky.at < 300000) { const d = text.match(/^(그럼\s?|그러면\s?|그리고\s?)?(오늘|내일|모레|글피|주말|이번\s?주말|[월화수목금토일]요일)(은|는|에는|엔)?(요|\s?어때|\s?어때요|\s?날씨(는)?)?[.!?]*$/); if (d) { this.platform.signal('heard'); return this.#guard(() => this.#route(`${this.sky.city} ${d[2]} ${this.sky.of ?? '날씨'}`, 'weather', 1)); } }
    const care = !forced && !this.pending && !this.agent && !this.busy && ((scam(text) ? null : trap(text)) ?? undo(text) ?? cross(text));
    if (care) { this.platform.signal('heard'); return this.#guard(() => this.speaker.say(care)); }
    const out = !forced && !this.pending && !this.agent && !this.busy && !this.platform.lite && leak(text); // 웹은 보낼 말을 여쭐 때 함께 알린다
    if (out) { this.platform.signal('heard'); let go = false; await this.#guard(async () => { go = await this.confirm(out); if (!go) await this.speaker.say('네, 보내지 않을게요.', { remember: false }); }); if (!go) return; }
    const bad = !forced && !this.pending && !this.agent && !this.busy && scam(text); if (bad) { this.platform.signal('heard'); return this.#guard(() => this.#scam(bad)); }
    const both = !forced && !this.pending && !this.agent && !this.busy && this.platform.alarms && this.queue.length < 5 && alarms.split(text, at);
    if (both) { this.queue.push({ text: both[1], at }); text = both[0]; } // "7시에 깨워 주고 뉴스 틀어 줘"는 두 가지 부탁이다
    let ring = forced || direct.opens(text) ? null : alarms.wants(text) ?? alarms.parse(text, at) ?? alarms.untimed(text); if (pill && ring && !ring.do && ring.every == null) ring.daily = true;
    if (!ring && !forced && (/(라고|야\s?(해|돼|한다고|된다고)|기로\s?(했|한)\S*)\s?(꼭|잘)?\s?기억해/.test(text) || /(오늘|내일|모레|글피|다음\s?주|이번\s?주|\d\s?일)/.test(text) && /(?<![았었했갔왔됐났샀였])다고\s?(꼭|잘)?\s?(기억해|적어|메모해)/.test(text))) { ring = alarms.parse(text.replace(/\s?(꼭|잘)?\s?(기억해|적어|메모해)\s?(줘|둬|두어|놔|줄래|주세요|두세요)?(요)?[.!?]?$/, ' 알려 줘'), at); if (ring?.do) ring = null; } // 때가 있으면 알림이다
    if (ring?.maybe && (!this.platform.alarms || !alarms.hits((await this.#alarmList()).l, ring, at).length)) ring = null;
    const p0 = this.pending, open = !!ring && !!this.agent && !!p0 && !p0.want && !ring.do; // AI가 자유롭게 답하실 것을 여쭙는 중
    const twice = open && this.queue.some((x) => x.text === text); if (twice) this.queue = this.queue.filter((x) => x.text !== text); // 같은 말을 두 번 하셨으면 답으로 하신 말이다
    const q0 = p0?.question ?? '', words = /뭐라고|보낼|내용|메모/.test(q0);
    // 답일 수 있는 말은 AI에게 넘기되, 알림이 안 맞춰졌으면 끝나고 여쭌다
    if (twice || open && (!(ring.say || ring.run) || words || /언제|시각|며칠|날짜|알림|알려|아침|점심|저녁|오전|오후|시에|시가|시로|몇\s?시|요일|매일|약/.test(q0))) this.askedRing = { text, at, letter: words };
    else if (ring && this.agent && (!p0 || open)) { // 받아만 두고 잊지 않게 줄을 세운다
      if (!this.queue.some((x) => x.text === text)) this.queue.push({ text, at });
      return this.speaker.say(`네, ${ring.do ? '알림은' : '알림은 아직 맞추지 않았어요.'} 하던 일이 끝나면 바로 여쭤볼게요.${p0 ? ` ${p0.question}` : ''}`, { remember: false }).then(async (r) => { await this.speaker.settled(); if (p0 && this.pending === p0) { this.platform.signal('answer'); this.#state('waiting', '대답을 기다려요'); if (this.autoListen && r !== 'stopped' && this.platform.stt.available !== false) this.listen(); } return r; });
    }
    // 알람 이야기인데 알아듣지 못했다. 알림을 못 맞추는 곳이면 AI를 연결하시라고 헛걸음시키지 않는다
    if (!ring && !forced && !direct.opens(text) && alarms.about(text) && (!this.platform.alarms || !this.ai) && basic.what(text)?.k !== 'appnotice') ring = { do: 'tell', say: '언제 알려 드릴지 알아듣지 못했어요. 10분 뒤에 알려 줘, 또는 아침 8시에 약 먹으라고 알려 줘처럼 말씀해 주세요.' };
    if (ring?.do === 'tell' && (ring.asked || /^(그날\s)?몇 시에 알려/.test(ring.say)) && !this.pending && !this.agent && !this.busy) this.ringAsk = { text: ring.asked ?? text, at: this.now() };
    if (ring && !this.pending && !this.agent && !this.busy) { this.platform.signal('heard'); return this.#guard(() => this.#alarms(ring, text)); }
    const mem = !forced && !this.pending && !this.agent && !this.busy && memory.wants(text, this.about, !!this.ai);
    if (mem) { this.platform.signal('heard'); return this.#guard(() => this.#memory(mem)); }
    const by = !forced && !this.pending && !this.agent && !this.busy && text.match(/^(?:(화면\s?낭독기|톡백|보이스\s?오버|센스\s?리더|엔브이디에이|NVDA)|(말로|네|니)?\s?(?:목소리|음성))(?:으로|로)\s?(?:만\s?)?(?:읽어|말해|들려|들을래|듣기|답해|바꿔)\s?(?:줘|줘요|주세요|줄래)?[.!?]?$/i);
    if (by && (by[1] || by[2])) { this.platform.signal('heard'); return this.#guard(async () => { await this.setVoice(by[1] ? 'reader' : 'mallo'); return this.speaker.say(by[1] ? '네, 이제 답은 화면 낭독기가 읽어요. 되돌리시려면 말로 목소리로 읽어 줘라고 하세요.' : '네, 이제 제 목소리로 읽을게요.'); }); }
    const by2 = !forced && !this.pending && !this.agent && !this.busy && sound.ofReader(text); if (by2) { this.platform.signal('heard'); return this.#guard(() => this.#readerVoice(by2)); } // 톡백의 빠르기와 목소리
    const din = !forced && !this.pending && !this.agent && !this.busy && sound.twice(text); if (din) { this.platform.signal('heard'); return this.#guard(() => this.#din(din)); } // 말로 목소리와 톡백이 함께 들리신다
    if (this.platform.callKey && !forced && !this.pending && !this.agent && !this.busy) { const d = desk.wants(text) ?? desk.wants(text.split(/(?<=[.?!])\s+/).at(-1)); if (d) { this.platform.signal('heard'); return this.#guard(() => this.#desk(d)); } }
    const idle = !forced && !this.pending && !this.agent && !this.busy, dk = this.speaker.deck, held = this.worker?.held;
    if (idle && this.platform.peek?.up() && HALT.test(text) && !/잠깐|잠시|기다려|멈춰|지\s?(?:마|말)|(?:거|것|일)\s?취소/.test(text)) { this.platform.signal('heard'); return this.#guard(() => this.#peek({ do: 'shut' })); } // 다른 앱 위에서 "이제 됐어"는 말로를 치워 달라는 말씀이다
    if (idle && HALT.test(text)) return this.#control('stop').then(() => this.#state('idle'));
    // "계속"은 가장 나중에 하던 것을 잇는 말이다. 멈춘 일보다 뒤에 듣던 소식이 있으면 그 다음 소식이다
    if (idle && dk && (!held || dk.t >= held.at && dk.at < dk.items.length - 1) && /^(계속|이어서|마저|나머지(도)?|넘겨|다음(거|것|꺼)?)(으로)?(해|읽어|들려|말해|넘어가|가)?(줘|줘요|주세요|봐)?$/.test(text.replace(/[\s.,!?~]/g, ''))) { this.platform.signal('heard'); return this.#guard(() => this.speaker.move(1)); }
    if (!forced && !this.pending && !this.agent && !this.busy && GO_ON.test(text) && (this.worker?.held && this.ai || /하던|멈춘|일|이어서|마저/.test(text))) {
      this.platform.signal('heard');
      return this.#guard(() => (this.worker?.held && this.ai ? this.#task(text, true) : this.speaker.say('이어서 할 일이 없어요. 하고 싶은 일을 처음부터 말씀해 주세요.')));
    }
    if (!forced && !this.pending && !this.agent && !this.busy && this.sized && this.looked && this.now() - this.looked.at < 120000 && /^(다시\s?)?(원래대로|아까처럼|전처럼|되돌려)(로)?\s?(해|돌려|바꿔)?\s?(놔|놓아)?\s?(줘|줘요|주세요)?[.!]?$/.test(text)) { this.platform.signal('heard'); return this.#guard(() => this.#setLook({ undo: true })); }
    if (!forced && !this.pending && LENGTH(text)) return this.setLength(LENGTH(text));
    const now = !forced && !this.pending && !this.agent && !this.busy && direct.wants(text, this.platform, !!this.ai); // 노래 멈추기, 손전등, 진동, 와이파이 스위치처럼 기기가 바로 할 수 있는 일. AI가 있어도 이쪽이 빠르고 틀리지 않는다
    if (now) { this.platform.signal('heard'); return this.#guard(() => this.#direct(now)); }
    const way = this.platform.outside && !forced && !this.pending && !this.agent && !this.busy && outside.wants(text, this.platform); // 전화, 문자 쓰기, 택시, 버스와 길, 방의 불은 휴대폰이 가진 화면으로 잇는다
    if (way) { this.platform.signal('heard'); return this.#guard(() => this.#outside(way, text)); }
    const letter = this.platform.messages && !forced && !this.pending && !this.agent ? parse(text) : null;
    if (letter && !this.busy) { this.platform.signal('heard'); return this.#guard(() => this.#letters(letter, text)); }
    const plate = !forced && !this.pending && !this.agent && !this.busy && board.wants(text, { open: this.#plate() }), app = plate && !plate.gear && plate.do === 'where' && !!this.platform.peek?.up(); if (plate && !app) { this.platform.signal('heard'); return this.#guard(() => this.#gear(plate, text)); } // app: 다른 앱 위에서 기계 이름 없이 물으셨다. 그 앱의 화면에 없으면 방금 보신 버튼판에서 찾는다
    // 다른 앱 위에 떠 있을 때의 "여기"와 "이거"는 그 앱의 화면이다. 119를 부르는 말과 "다음" 같은 짧은 말은 가로채지 않는다
    const pk = this.platform.peek && !forced && !this.pending && !this.agent && !this.busy && [null, 'press', 'read_screen'].includes(quick(text)) && !calls(text) && peek.wants(text, this.platform.peek.up(), !this.platform.phone);
    if (pk) { const n = this.stops; let mine = true; if (pk.sure !== false) this.platform.signal('heard'); await this.#guard(async () => { mine = await this.#peek(app ? { ...pk, sure: false } : pk); }); if (mine || n !== this.stops) return undefined; this.unseen = text; }
    if (app) return this.#guard(() => this.#gear(plate, text));
    const on = this.platform.phone && !forced && !this.pending && !this.agent && !this.busy && seen(text, this.platform);
    if (on && on.sure !== false && !on.into) { this.platform.signal('heard'); return this.#guard(() => this.#onScreen(on, text)); }
    if (this.platform.eyes && this.paper && this.now() - this.paper.at < 600000 && !forced && !this.pending && !this.agent && !this.busy && eyes.wantsCheck(text)) { this.platform.signal('heard'); return this.#guard(() => this.#seeAgain()); }
    if (this.platform.eyes && !forced && !this.pending && !this.agent && !this.busy && eyes.wantsMoney(text)) { this.platform.signal('heard'); return this.#guard(() => this.#seeMoney()); }
    if (this.platform.eyes && !forced && !this.pending && !this.agent && !this.busy && (eyes.wants(text) || eyes.wantsDate(text) || eyes.wantsToss(text) || photo.flip(text, this.paper, this.now()) || !this.ai && eyes.wantsPill(text))) { this.platform.signal('heard'); return this.#guard(() => (eyes.wantsDate(text) ? this.#seeDate() : this.#see(eyes.wantsToss(text)))); }
    if (this.platform.full === false && !forced && !this.pending && !this.agent && !this.busy) { const r = parse(text); if (r && !r.soft && !(this.platform.peek?.up() && peek.about(text))) { this.platform.signal('heard'); return this.#guard(() => this.#lettersBasic(r)); } }
    if (!forced && !this.pending && !this.agent && !this.busy) {
      const up = update.wants(text), pic = up ? null : photo.wants(text);
      const T = this.platform.trial ?? this.platform.lite, cam = this.platform.camera, paper = eyes.wants(text) || eyes.wantsDate(text) || eyes.wantsToss(text) || cam && photo.flip(text, this.shot, this.now()), no = T && (up ? T.update : cam ? (pic === 'screen' ? T.screen : null) : pic || paper ? T.eyes : null);
      if (cam && !no && !up && (pic || paper)) { this.platform.signal('heard'); return this.#guard(() => this.#photo(pic ?? 'paper', text)); }
      if (no) { this.platform.signal('heard'); return this.#guard(() => this.speaker.say(no)); }
      if (up) { this.platform.signal('heard'); return this.#guard(() => this.#update(up)); }
      if (pic) { this.platform.signal('heard'); return this.#guard(() => this.#photo(pic, text)); }
      if (/^(말로\s?)?(말\s?)?(연습|사용법|쓰는\s?법)\s?(을|를)?\s?(좀\s?)?(하기|할래|하자|해\s?볼래|해\s?볼게|배우기|배울래|배우고\s?싶어|알려\s?줘|가르쳐\s?줘|시작|해\s?줘)?[.!?]?$/.test(text)) { this.platform.signal('heard'); return this.#guard(() => this.#practice()); }
    }
    // 컴퓨터에는 알림과 카메라가 없다. AI를 이어도 안 되는 일이니 헛걸음시키지 않는다
    if (!this.platform.messages && this.platform.full === undefined && !forced && !this.pending && !this.agent && !this.busy) {
      const r = parse(text), paper = !this.platform.eyes && (eyes.wants(text) || eyes.wantsDate(text) || eyes.wantsMoney(text) || eyes.wantsToss(text));
      if (this.platform.lite) { // 웹: 방금 드린 글을 보내 달라고 하시거나, 보낼 글을 고치신다
        const d = this.draft && this.now() - this.draft.at < 600000 ? this.draft : null, fix = d?.mine && FIX(text) && change(text, d.who ?? '', d.text), s = lite.pass(text, !!d, !!this.ai), g = fix ? { do: 'send', app: d.app, who: fix.who ?? d.who, text: fix.text ?? null } : s && (s.it || s.copy || s.text) || !r || r.soft ? s : r;
        if (g) { this.platform.signal('heard'); return this.#guard(() => this.#give(g)); }
      }
      if (r && !r.soft || paper) { this.platform.signal('heard'); return this.#guard(() => (!paper && this.platform.pc && r.app !== 'sms' && !/문자/.test(text) ? this.#deskTalk(r, text) : this.speaker.say(paper ? '컴퓨터에서는 카메라로 종이를 읽지 못해요. 휴대폰 말로에서는 할 수 있어요. 그림 파일이면 열어 두시고, 그림에 있는 글자 읽어 줘라고 하세요.' : `컴퓨터에서는 ${this.platform.pc ? '문자를' : '카카오톡과 문자를'} 읽거나 보내지 못해요. 휴대폰 말로에서는 할 수 있어요.`))); }
    }
    if (!forced && !this.agent) {
      const call = calls(text), mixed = call === 'call' && this.ai && this.platform.outside; // "번호 찾아서 전화해 줘"처럼 다른 말이 섞인 전화 부탁은 AI가 번호를 찾아 전화 화면을 연다
      if (call && (call !== 'call' || !this.pending && !this.busy)) { if (this.pending) await this.stop(); this.platform.signal('heard'); return this.#guard(() => (mixed ? this.#task(text) : this.#call(call))); }
      const again = this.sized && this.big && this.now() - this.sized < 60000 && text.replace(/[\s.!?]/g, '').match(/^(조금|좀|한번|한단계)?더(크게|작게|키워|줄여)(줘|해|해줘|해주세요)?$/); // "더 크게"는 방금 바꾼 것이 글자일 때만 글자
      const voice = !this.pending && !this.busy && sound.wants(text);
      if (voice) { this.platform.signal('heard'); return this.#guard(() => this.#sound(voice)); }
      const look = !this.pending && !this.busy && (again ? { size: /크게|키워/.test(again[2]) ? 1 : -1 } : looks(text));
      if (look) { this.platform.signal('heard'); return this.#guard(() => this.#setLook(look)); }
      if (!this.pending && !this.busy && /^(말로\s?)?설정\s?(을|화면|화면을)?\s?(좀\s?)?(열어|보여|켜)\s?(줘|줘요|주세요|봐)?[.!?]?$/.test(text)) { this.platform.signal('heard'); return this.#guard(() => this.#settings('설정')); }
      if (!this.pending && !this.busy && this.platform.openApp && /^(휴대폰|핸드폰|스마트폰|폰)(의)?\s?설정\s?(을|화면|화면을)?\s?(좀\s?)?(열어|보여|켜)/.test(text)) forced = 'open_app';
      if (!this.pending && !this.busy && this.read && /^(누가|누구|보낸\s?사람)(한테서|한테|에게서)?\s?(이|은|만|을)?\s?(보냈어|보낸\s?거야|왔어|온\s?거야|야|알려\s?줘|말해\s?줘)?(요)?[.!?]?$/.test(text)) { this.platform.signal('heard'); return this.#guard(() => this.speaker.say(`${this.read.talks.map((t) => (t.group ? `${t.who} 방` : t.who)).join(', ')}에게서 왔어요.`)); }
    }
    let { intent: guess, score } = forced ? { intent: forced, score: 1 } : understand(text);
    // 도우미는 낱말 하나로도 자신 있게 고른다. 말 전체가 그 뜻일 때만 받고, 아니면 AI에게 맡긴다
    if (!forced && !quick(text) && this.pending && denies(guess, text)) { guess = 'unsure'; score = 1; } // "나중에 혼자 있을 때"는 지금 혼자라는 말이 아니다
    if (!forced && !quick(text) && !(this.pending?.want && guess in this.pending.want) && (!this.pending || CONTROL.has(guess)) && (!fits(guess, text) || this.ai && more(text))) { guess = 'unsure'; if (this.ai || score >= SURE) score = Math.max(score, SURE); }
    // '네'와 '아니요'는 일을 벌이는 말이라 훨씬 확실할 때만 받아들인다
    if (this.agent && !this.pending && TELL.test(text)) {
      this.tell = true; const ok = await this.platform.notice?.allow().catch(() => false); if (ok) await this.platform.store.set('notice.off', null);
      return this.speaker.say(ok ? '네, 결과가 나오면 알림으로도 알려 드릴게요.' : '네, 결과가 나오면 바로 말씀드릴게요.', { remember: false });
    }
    if (this.agent && !this.pending && HALT.test(text)) return this.stop(); // 일하는 중에 그만두시라는 말
    if (this.pending?.aside && !forced && quick(text) !== 'stop' && this.pending.aside(text)) return this.#answer(text, 'unsure');
    const opens = guess === 'open_app' && /(열어|켜|실행해)\s?(줘|줘요|주세요|봐|줄래)?[.!?]?$/.test(text); // 모르는 앱 이름이라 자신이 없어도 여는 말은 분명하다
    const intent = (this.pending?.strict && consent(text, this.pending.question)) || (quick(text) ?? (opens || score >= (guess === 'yes' || guess === 'no' ? 0.85 : SURE) ? guess : 'unsure'));
    // 자유롭게 답하는 질문에서는 딱 떨어지는 명령만 명령으로 본다 ("수원이요"를 "다음"으로 듣지 않게)
    const free = this.pending && !this.pending.want && !forced;
    if (CONTROL.has(intent) && !(this.pending?.want && intent in this.pending.want) && (!free || intent === 'stop' && quick(text) || /^(다시|다시 말해 ?줘|뭐라고요?|천천히|빨리)$/.test(text))) { await this.#control(intent); if (!this.pending && !this.busy && !this.agent) this.#state('idle'); return; }
    if (this.pending) return this.#answer(text, intent);
    if (this.agent) {
      if (intent === 'progress') return this.speaker.say(this.lastProgress ?? '아직 하고 있어요. 조금만 기다려 주세요.');
      this.agent.addInstruction(text);
      return this.speaker.say('네, 그렇게 할게요.', { remember: false });
    }
    if (this.busy) { if (this.queue.length >= 5) return this.speaker.say('기다리는 부탁이 다섯 개라 더 받지 못했어요. 하나 끝난 뒤에 다시 말씀해 주세요.', { remember: false }); this.queue.push({ text, at }); return this.speaker.say('네, 지금 하는 일이 끝나면 바로 할게요.', { remember: false }); }
    this.platform.signal('heard');
    return this.#guard(() => this.#route(text, intent, score));
  }

  /** 여쭌 것을 다시 들려드리고 대답을 기다린다 */
  async #again(p) {
    const r = await this.speaker.say(p.question); await this.speaker.settled();
    if (this.pending === p) { this.platform.signal('answer'); this.#state('waiting', '대답을 기다려요'); if (this.autoListen && r !== 'stopped' && this.platform.stt.available !== false) this.listen(); }
  }

  /** 여쭌 것에 대한 대답이 아니라 새 부탁인지 */
  #another(text) {
    const p = this.pending; if (!p?.want || p.tries || p.aside?.(text)) return false;
    if (consent(text, p.question) != null || quick(text) && quick(text) !== 'weather' || /무슨\s?(말|뜻|소리)|뭐라고|왜\s?(물어|묻)|모르겠|그게\s?뭐|이게\s?뭐/.test(text)) return false; // 되묻는 말은 여쭌 것에 대한 말씀이다
    if (this.platform.peek?.up() && (peek.wants(text, true) ?? { sure: false }).sure !== false) return true;
    const { intent, score } = understand(text); if (intent in p.want && score > 0.3) return false;
    if (memory.wants(text) && !/기억/.test(p.question) || !/알림|드릴까요\?|바꿀까요/.test(p.question.replace(/(열어|연결해) 드릴까요/, '')) && (alarms.wants(text) || alarms.parse(text, this.now()) || alarms.untimed(text)) || this.platform.full === false && basic.what(text) || this.platform.lite && lite.cannot(text, this.platform.lite, true)) return true;
    if (parse(text) && !parse(text).soft || sound.wants(text) || eyes.wants(text) || eyes.wantsDate(text) || photo.wants(text) || update.wants(text) || looks(text) || this.platform.outside && outside.wants(text, this.platform) || !this.agent && direct.wants(text, this.platform, !!this.ai)) return true;
    if (ANSWERS[intent] || ['yes', 'no', 'stuck', 'help', 'earphones', 'alone', 'company', 'free_way', 'paid_way', 'login_way', 'have_key', 'hello', 'thanks'].includes(intent)) return false;
    return !CONTROL.has(intent) && (score >= 0.8 || text.length >= 7 && /(줘|줘요|주세요|줄래|줄래요|봐|봐요|어때|뭐야|뭐예요|이야|인가요|있어|있나요)[.?!]*$/.test(text));
  }
  /** 여쭙던 것을 조용히 거둔다 */
  async #drop() {
    for (let i = 0; i < 4 && this.pending; i++) { const p = this.pending; this.pending = null; p.reject(new Cancelled()); await wait(0); }
    this.emit({ type: 'ask', choices: [] }); for (let i = 0; i < 60 && this.busy; i++) await wait(10);
  }

  async #control(i) {
    const s = this.speaker, st = this.platform.store;
    if (i === 'stop') { const idle = !this.agent && !this.pending && !this.busy; await this.stop(); return idle ? s.say('네.', { remember: false }) : undefined; }
    if (i === 'next') return s.move(1);
    if (i === 'prev') return s.move(-1);
    if (i === 'repeat') return s.repeat();
    if (i === 'all') return s.readAll();
    if (i === 'restart') return s.restart();
    if (i === 'unmask') { await s.readHeld(); if (!s.held.length && this.bill && this.bill.due > this.now() && !this.pending && !this.agent) await this.#guard(() => this.#billDay(this.bill)); return; }
    if (i === 'slower' || i === 'faster') {
      if (s.reader) return s.say(BY_READER, { remember: false });
      const was = s.rate; await this.setRate(was + (i === 'faster' ? 0.2 : -0.2));
      return s.say(s.rate === was ? (i === 'faster' ? '이게 가장 빠른 말이에요.' : '이게 가장 느린 말이에요.') : i === 'faster' ? '이 빠르기로 말할게요.' : '이만큼 천천히 말할게요.', { remember: false });
    }
    if (i === 'louder' || i === 'quieter') {
      if (this.platform.setVolume) await this.platform.setVolume(i === 'louder' ? 1 : -1);
      else { s.volume = clamp(s.volume + (i === 'louder' ? 0.2 : -0.2), 0.2, 1); await st.set('volume', s.volume); }
      return s.say('이 크기로 말할게요.', { remember: false });
    }
  }
  // ── 말로 목소리와 빠르기 ──────────────────
  async setRate(v) { this.speaker.rate = clamp(v, sound.MIN, sound.MAX); await this.platform.store.set('rate', this.speaker.rate); this.emit({ type: 'settings' }); }
  async setTone(id) { this.speaker.tone = id; await this.platform.store.set('tone', id || null); this.emit({ type: 'settings' }); }
  /** 고르자마자 그 소리로 들려 드린다 */
  sample() { this.speaker.stop(); return this.speaker.say('안녕하세요, 말로예요. 이 목소리와 빠르기로 말할게요.', { remember: false, show: false }); }
  async #sound(what) {
    if (this.speaker.reader) return this.speaker.say(BY_READER);
    if (what === 'faster' || what === 'slower') return this.#control(what);
    return what === 'voice' ? this.#pickVoice() : this.#pickRate();
  }
  async #pickRate() {
    for (let i = 0; i < 15; i++) {
      const step = await this.ask('지금 이 빠르기는 어떠세요?', { want: { yes: 0, slower: -0.2, faster: 0.2, no: 0 }, hint: '괜찮아요, 더 천천히, 더 빨리' });
      if (!step) break;
      await this.setRate(this.speaker.rate + step);
    }
    return this.speaker.say('네, 이 빠르기로 말할게요.');
  }
  /** 목소리를 하나씩 들려 드리고 고르시게 한다. 그만두시면 쓰시던 목소리로 돌아간다 */
  async #pickVoice() {
    const list = (await this.platform.tts.voices?.()) ?? [], was = this.speaker.tone;
    if (list.length < 2) return this.speaker.say(`이 기기에는 제가 쓸 수 있는 한국말 목소리가 ${list.length ? '하나뿐이에요' : '없어요'}.${this.platform.kind === 'android' ? ' 휴대폰 설정에서 글자 읽어주기를 찾으시면 목소리를 더 받으실 수 있어요.' : ''}`);
    let at = list.findIndex((v) => v.id === was), done = false;
    await this.#sayOrStop(`목소리가 ${list.length}개 있어요. 하나씩 들려 드릴게요.`);
    at = (at + 1) % list.length;
    try {
      for (let said = 0; said < 60; said++) {
        this.speaker.tone = list[at].id;
        const r = sound.reply(await this.ask(`${list[at].name}. 저는 말로예요. 이 목소리로 할까요?`, { hint: '이 목소리로, 다음 목소리, 원래대로' }));
        if (r === 'keep') { done = true; await this.setTone(list[at].id); return this.speaker.say('네, 이제 이 목소리로 말할게요. 빠르기도 바꾸시려면 말 빠르기 바꿔 줘라고 하세요.'); }
        if (r === 'back') break;
        if (r) at = (at + (r === 'next' ? 1 : -1) + list.length) % list.length; else await this.#sayOrStop('이 목소리로, 다음 목소리, 원래대로 가운데 하나로 말씀해 주세요.');
      }
    } finally { if (!done) this.speaker.tone = was; }
    return this.speaker.say('네, 쓰시던 목소리로 말할게요.');
  }
  async setLength(v, tell = true) {
    this.speaker.length = v; await this.platform.store.set('length', v); this.emit({ type: 'settings' });
    if (tell) return this.speaker.say(v === 'short' ? '앞으로 결론만 짧게 말할게요. 더 들으시려면 다음이라고 하세요.' : v === 'long' ? '앞으로 자세한 내용까지 이어서 읽을게요.' : '앞으로 결론을 먼저 말하고, 자세한 내용은 하나씩 읽을게요.', { remember: false });
  }
  /** 무엇을 하고 있든 멈춘다. quiet: 119처럼 바로 이어 할 일이 있어 멈췄다는 말을 하지 않는다 */
  async stop(quiet = false) {
    if (this.askedRing) { this.queue.push(this.askedRing); this.askedRing = null; }
    this.stops = (this.stops ?? 0) + 1; const rung = this.queue.filter((q) => q.say || q.do), left = this.queue.filter((q) => q.text).length; this.queue = rung; // 이미 울린 알림은 버리지 않고, 멈춘 뒤에 말씀드린다
    this.listenSeq = (this.listenSeq ?? 0) + 1; this.hearing = false;
    this.platform.stt.stop?.();
    this.platform.oauthCancel?.();
    const was = this.agent || this.pending || this.busy, working = this.agent;
    this.speaker.stop();
    this.agent?.cancel(); this.platform.localClaude?.stop();
    const p = this.pending; this.pending = null; p?.reject(new Cancelled());
    this.#state('idle');
    if (quiet) return;
    if (this.pressed) return this.speaker.say('보내기를 이미 눌렀어요. 잘 갔는지 볼게요.', { remember: false });
    if (was) { await wait(50); const far = working?.soFar; await this.speaker.say(far ? `네, 멈췄어요. ${far} 이어서 해 줘라고 하시면 거기서부터 할게요.${left ? ' 기다리던 부탁은 하지 않았어요.' : ''}` : `네, 멈췄어요.${left ? ' 기다리던 부탁도 하지 않았어요.' : ''}`, { remember: false }); }
    this.#drain();
  }

  // ── 묻고 답하기 ───────────────────────────
  /** want: {뜻: 돌려줄 값}. 없으면 들은 말을 그대로 돌려준다. */
  async ask(question, { want = null, hint = '', tries = 0, strict = false, mute = false, aside = null, short = null } = {}) {
    const answer = new Promise((resolve, reject) => { this.pending = { question, want, hint, tries, strict, aside, short, resolve, reject }; }); // aside: 이 물음에서만 하실 법한 말
    answer.catch(() => {});
    this.emit({ type: 'ask', choices: hint ? hint.split(', ') : [] });
    const p = this.pending;
    if (mute) { this.#state('waiting', '대답을 기다려요'); return answer; }
    const how = await this.speaker.say(question);
    if (this.agent && this.pending === p) this.#notice('ask');
    if (this.speaker.reader && this.pending === p) this.#state('waiting', '대답을 기다려요');
    await Promise.race([this.speaker.settled(), answer.catch(() => {})]); // 다 읽기 전에 고르셔도 바로 이어 간다
    if (this.pending === p) {
      this.platform.signal('answer'); this.#state('waiting', '대답을 기다려요');
      if (this.autoListen && how !== 'stopped' && this.platform.stt.available !== false) { await wait(350); if (this.pending === p && !this.hearing) { p.auto = true; this.listen(); } }
    }
    return answer;
  }
  async confirm(question) { return (await this.#sure(question)) === true; }
  /** 네, 아니요에 더해 고쳐 달라는 말('fix')까지 받는다 */
  #sure(question, aside = null) { return this.ask(this.speaker.reader ? question : `${question} 네, 아니요로 말씀해 주세요.`, { want: { yes: true, no: false, ...(aside ? { fix: 'fix' } : {}) }, hint: '네, 아니요', strict: true, aside }); }

  async #answer(text, intent) {
    const p = this.pending, own = p.want && p.aside?.(text);
    if (!own && p.want && 'free_way' in p.want) { if (/얼마|비싸|비용|차이/.test(text)) intent = 'cost'; else if (/유료/.test(text) && !/얼마|뭐|무엇|뭔|왜|어떻게|차이|비싸|\?$|무료|안\s?(할|해|써|쓸)|말고|싫/.test(text)) intent = 'paid_way'; else if (/공짜|꽁짜|돈\s?(은|을)?\s?안|안\s?드는|아무\s?거나|알아서/.test(text)) intent = 'free_way'; else if (/^(몰라|모르겠|잘\s?몰라)/.test(text)) intent = 'stuck'; }
    if (!p.want) { this.pending = null; this.platform.signal('heard'); p.resolve(text); return; }
    if ('company' in p.want && !(intent in p.want) && (HALT.test(text) || /나중에|이따|안\s?(들을|들어|읽)/.test(text))) { this.pending = null; this.emit({ type: 'ask', choices: [] }); p.resolve(null); return this.speaker.say('네, 읽지 않고 둘게요.', { remember: false }); }
    // 보내기처럼 되돌릴 수 없는 일이 있어서, 네/아니요 질문은 분명한 승낙만 받는다. "괜찮아요"는 사양일 때가 많고 "어"는 머뭇거림일 때가 많다
    const vague = p.strict && /^(괜찮아|괜찮아요|괜찮습니다|괜찮은데|괜찮은데요|어+|음+|으+음*|글쎄|글쎄요|아)$/.test(text.replace(/[\s.,!?~…]/g, ''));
    if (p.strict) intent = vague || /^(네|예|응|그래|그래요|맞아|맞아요|정말|진짜)\s?\?+$/.test(text.trim()) ? 'unsure' : consent(text, p.question) ?? (intent === 'yes' && quick(text) !== 'yes' && /안|못|싫|않|아니|말|둘게|취소|그만|나중|이따/.test(text) ? 'unsure' : intent); // 거절하는 낱말이 섞였으면 승낙으로 듣지 않는다
    if (own?.as) intent = own.as;
    if (own?.say) {
      if (await this.speaker.say(own.say, { remember: false }) === 'stopped' || this.pending !== p) return undefined;
      const r = own.wait ? 'stopped' : await this.speaker.say(p.short ?? p.question, { remember: false }); this.speaker.last = { text: p.question, private: false, guide: true }; await this.speaker.settled(); // 기다려 달라고 하셨으면 재촉하지 않는다
      if (this.pending === p) { if (!own.wait) this.platform.signal('answer'); this.#state('waiting', '대답을 기다려요'); if (this.autoListen && r !== 'stopped' && this.platform.stt.available !== false) this.listen(); }
      return undefined;
    }
    if (intent in p.want) { this.pending = null; this.platform.signal('heard'); this.emit({ type: 'ask', choices: [] }); p.resolve(p.want[intent]); return; }
    if (p.tries && --p.tries === 0) { this.pending = null; this.emit({ type: 'ask', choices: [] }); p.resolve(null); return; }
    // 묻는 도중에 되물을 수 있다. 대답을 듣고 원래 질문으로 돌아온다.
    let aside = ANSWERS[intent];
    if (!aside && intent === 'have_key') aside = ANSWERS.what_ai;
    if (!aside && ['stuck', 'help'].includes(intent)) aside = ['괜찮아요, 천천히 하셔도 돼요.', p.want.login_way ? '잘 모르시면 처음이에요라고 말씀하시면 돼요. 제가 하나씩 알려 드려요.' : p.want.free_way ? '잘 모르시면 무료를 고르세요. 나중에 언제든 바꿀 수 있어요.' : `지금은 ${p.hint} 가운데 하나를 말씀하시면 돼요. 그만두시려면 그만이라고 하세요.`];
    if (aside) for (const a of aside) if (await this.speaker.say(a, { remember: false }) === 'stopped') return;
    if (this.pending !== p) return;
    const back = await this.speaker.say(aside ? p.question : vague ? '하라는 말씀인지, 말라는 말씀인지 헷갈려요. 하시려면 네, 안 하시려면 아니요라고 말씀해 주세요.' : `${among(p.hint)} 말씀해 주세요.`); await this.speaker.settled();
    if (this.pending === p) { this.platform.signal('answer'); this.#state('waiting', '대답을 기다려요'); if (this.autoListen && back !== 'stopped' && this.platform.stt.available !== false) this.listen(); }
  }

  async #askPrivacy(why, route) {
    this.platform.signal('private');
    const q = route.headphones
      ? `${josa(why, '이/가')} 있어요. 이어폰이 연결되어 있는데, 지금 귀에 끼고 계신가요?`
      : `${josa(why, '이/가')} 있어요.${route.headphones === false ? ' 소리가 밖으로 나가요.' : ''} 지금 혼자, 아니면 다른 분과 같이 있어요?`;
    const outer = this.pending; this.pending = null;
    try {
      const r = await this.ask(route.headphones ? `${q} 이어폰, 또는 같이 있어요라고 말씀해 주세요.` : q, {
        want: route.headphones ? { earphones: 'earphones', yes: 'earphones', alone: 'alone', company: 'company', no: 'company' } : { alone: 'alone', company: 'company', earphones: 'say-ear' },
        hint: route.headphones ? '이어폰, 같이 있어요, 혼자' : '혼자, 같이 있어요',
      });
      if (r !== 'say-ear') return r;
      const now = await this.platform.audioRoute();
      if (now.headphones) return 'earphones';
      if (now.headphones === null) return (await this.confirm(NOEAR)) ? 'earphones' : 'company';
      await this.speaker.say('아직 이어폰이 이어지지 않아서, 가리고 읽을게요.', { remember: false });
      return 'company';
    } catch { return null; } finally { this.pending ??= outer; }
  }

  // ── 일 나누기 ─────────────────────────────
  async #guard(fn) {
    const token = (this.busy = {}), stops = this.stops;
    try { await fn(); }
    catch (e) {
      if (!(e instanceof Cancelled) && this.stops === stops) { // 멈추신 뒤의 오류는 말하지 않는다
        this.platform.signal('error'); this.emit({ type: 'trouble' });
        this.platform.log?.(String(e?.detail ?? e?.stack ?? e));
        await this.speaker.say(e instanceof AiError ? e.spoken : /fetch|network|Load failed|ENOTFOUND|timeout|aborted|resolve host/i.test(String(e)) ? new AiError('net').spoken : '일하다가 문제가 생겼어요. 한 번 더 말씀해 주시겠어요?');
      }
    } finally { if (this.busy === token) this.busy = null; if (!this.pending) this.#state('idle'); this.#drain(); }
  }

  async #route(text, intent, score) {
    if (['weather', 'news', 'calendar'].includes(intent)) this.#state('working', '찾고 있어요');
    const { platform: pf, speaker: sp } = this, n0 = this.stops, live = () => { if (this.stops !== n0) throw new Cancelled(); }; // 멈추신 뒤에 늦게 온 결과를 읽지 않는다
    const say = (t) => { live(); return sp.say(t); };
    const show = (r) => { live(); return sp.present(r); };
    const ui = { confirm: (q) => this.confirm(q) };
    // 화면 낭독기로 들으시는 분은 기다리는 동안 아무 소리도 못 들으신다. 2초가 넘으면 한 번만 알린다. 초점은 옮기지 않는다
    const slow = (p) => { const t = setTimeout(() => { if (sp.reader && this.stops === n0 && !this.pending) this.emit({ type: 'announce', text: '찾고 있어요' }); }, this.slowMs ?? 2000); return p.finally(() => clearTimeout(t)); };
    // 짧은 앱 열기 말고 뒤에 할 일이 더 붙었으면 큰일이다
    const bigger = /(에서|한테|에게|(?<!찾)[아어해]서|하고|다음에)\s/.test(text) || text.length > 24;
    if (bigger && ['open_app', 'press', 'calendar', 'connect_service', 'settings', 'notifications', 'unsure'].includes(intent)) intent = 'task';

    if (pf.phone && ['open_app', 'task', 'unsure', 'read_screen'].includes(intent)) { const w = seen(text, pf); if (w && (w.sure === false || w.into) && await pf.phone.ready().catch(() => false) && await this.#onScreen(w, text)) return; }
    // AI가 없으면, 말씀 가운데 지금 창에서 바로 할 수 있는 것부터 한다. 못 하면 창이라도 읽어 드린다
    if (pf.pc && !this.ai && ['task', 'unsure', 'read_screen'].includes(intent)) {
      for (const t of text.split(/(?<=[.?!,])\s+/)) { const w = screen.wants(t, true); if (w && w.sure !== false && w.do !== 'windows' && !w.into) return this.#onScreen(w, t); }
      if (/(화면|창|팝업|페이지|공지|오류|에러|경고|표|단추|버튼)/.test(text) && /(읽어|말해|알려|찾아|뭐|뭘|무슨|왜|됐)/.test(text) && await pf.phone.ready().catch(() => false)) return this.#onScreen({ do: 'read', part: true }, text);
    }
    // 다른 앱 위에서 AI 없이 그 화면에 대해 물으셨다. 골라 읽지는 못해도 화면은 읽어 드린다
    if (pf.peek?.up() && !this.ai && ['task', 'unsure'].includes(intent) && /화면|여기|이거|이것|이\s?(앱|글|페이지|창)/.test(text) && /읽어|말해|알려|찾아|뭐|뭘|무슨|왜|얼마|언제|몇/.test(text)) return this.#peek({ do: 'read', part: true });
    const viewed = this.ai && this.shot && this.now() - this.shot.at < 600000 && basic.what(text)?.k === 'where'; // 사진을 보신 뒤의 "여기가 어디야"는 사진 속의 곳을 물으신 것이다
    const no = !viewed && pf.full === false && basic.what(text);
    if (no && pf.peek && this.unseen !== text && /^(press|screen)$/.test(no.k) && !/어떻게|방법/.test(text) && await this.#peek(no.k === 'screen' ? { do: 'read' } : peek.wants(text, true) ?? { do: 'press', name: '' })) return; // 기본판도 측면 버튼으로 부르시면 화면을 읽고 자리를 알려 드린다
    const way = no && (pf.peek && await peek.instead(pf, no.k, this.speaker.reader) || basic.reply(no)); if (way) return this.#cannot(way); // AI를 이어도 못 하는 일이면 AI를 권하지 않는다
    const bare = !this.ai && pf.full !== false && !pf.lite && !pf.trial && direct.bare(text, pf); if (bare) return this.#cannot(bare); // AI를 연결하지 않으신 전체판과 컴퓨터: 연결만 권하지 않고 지금 되는 길을 함께 알려 드린다
    const web = !viewed && pf.lite && !['weather', 'time', 'date'].includes(intent) && (intent === 'news' ? lite.news(pf.lite) : lite.cannot(text, pf.lite, !!this.ai)); if (web) return this.#web(web); // 웹에서는 AI를 이어도 못 하는 일이다
    const cant = (pf.trial ?? pf.lite)?.[intent]; if (cant) return say(cant);
    if (ANSWERS[intent]) { for (const a of ANSWERS[intent]) if (await say(a) === 'stopped') return; return; }
    switch (intent) {
      case 'hello': return say('안녕하세요. 무엇을 도와드릴까요?');
      case 'thanks': return say('도움이 됐다니 기뻐요.');
      case 'who': return say('저는 말로예요. 시키신 일을 대신 하고, 결과를 소리와 진동으로 알려 드려요.');
      case 'help': case 'stuck': return this.#help();
      case 'yes': case 'no': case 'alone': case 'earphones': case 'company': return this.#stateChange(intent);
      case 'time': return say(skills.time(this.now()));
      case 'date': return say(skills.date(this.now(), text));
      case 'battery': { const b = await pf.battery?.(); return say(b ? `배터리는 ${b.percent}퍼센트 남았어요.${b.charging ? ' 충전하고 있어요.' : b.percent <= 20 ? ' 곧 충전하시는 게 좋겠어요.' : ''}` : '이 기기에서는 배터리를 알 수 없어요.'); }
      case 'weather': {
        let city = skills.cityIn(text) ?? (await slow(skills.namedCity(pf, text))) ?? (this.sky && this.now() - this.sky.at < 300000 ? this.sky.city : null) ?? (await pf.store.get('city'));
        for (let n = 0; !city; n++) {
          if (n === 3) return say('도시를 알아듣지 못했어요. 부산 날씨 알려 줘처럼 도시 이름을 넣어서 말씀해 주세요.');
          const a = await this.ask(n ? '서울, 부산, 양평처럼 시나 군 이름을 말씀해 주세요. 그만두시려면 그만이라고 하세요.' : '어느 도시에 사세요? 도시 이름만 말씀해 주세요.');
          if (/^(몰라|모르|됐|아니|안\s?해|싫|나중)/.test(a)) return say('네, 다음에 부산 날씨 알려 줘처럼 말씀해 주세요.');
          city = skills.cityIn(a) ?? (/(줘|주세요|몇\s?시|뭐야|어때)[.!?]?$/.test(a) ? null : await slow(skills.findCity(pf, a)));
          if (city) await pf.store.set('city', city); else if (/(줘|주세요|줄래|몇\s?시야?|뭐야)[.!?]?$/.test(a)) { this.queue.push({ text: a, at: this.now() }); return undefined; }
        }
        const r = await slow(skills.sky(pf, city, text)); this.sky = { city, at: this.now(), of: r.of }; return show(r);
      }
      case 'news': return show(await slow(skills.news(pf)));
      case 'calendar': if (pf.calendar) { try { return show(await slow(skills.calendar(pf, text, this.now()))); } catch (e) { if (!/권한/.test(e?.message)) throw e; return say('달력을 볼 수 있는 권한이 없어서 일정을 읽지 못했어요. 한 번 더 말씀하시고, 물으면 허용을 눌러 주세요. 묻지 않으면 휴대폰 설정의 말로 앱 정보에서 권한, 캘린더를 허용으로 바꿔 주세요.'); } } break;
      case 'notifications': if (pf.messages) return this.#letters({ do: 'read', who: null, app: null }, text); break;
      case 'open_app': {
        if (!pf.openApp) break;
        const name = skills.appIn(text).replace(/^(휴대폰|핸드폰|스마트폰|폰)(의)?\s?(?=설정$)/, '');
        const names = pf.apps && !pf.pc, r = names && outside.vague(name) ? null : await this.#slowly(pf.openApp(name));
        if (!r && this.ai && !/앱|어플|프로그램/.test(text) && (pf.pc && /\s/.test(name) || /(켜|틀어|꺼|가)\s?(줘|줘요|주세요|줄래|봐)?[.!?]?$|열어(요)?[.!?]?$/.test(text))) return this.#task(text); // "티비 켜 줘", "불 켜 줘"는 앱 이름이 아니라 집 안 물건이나 노래다
        if (!r && names) { const o = await outside.alike(this.#lend(), name); return o ? show({ summary: `${josa(o, '을/를')} 열었어요.`, moved: true }) : undefined; } // 비슷한 이름을 권한다
        return r ? show({ summary: `${josa(r, '을/를')} 열었어요.`, moved: true }) : say(`${josa(name, '이라는/라는')} ${pf.pc ? '프로그램' : '앱'}을 찾지 못했어요.`);
      }
      case 'read_screen': if (pf.peek && (!pf.phone || pf.peek.up())) return this.#peek({ do: 'read' }); if (pf.phone) return this.#onScreen({ do: 'read' }, text); return say(pf.full === false ? basic.SCREEN : '이 컴퓨터에서는 다른 프로그램의 화면을 읽지 못해요.');
      case 'press': if (pf.peek && (!pf.phone || pf.peek.up())) { const w = this.unseen === text ? null : peek.wants(text, true) ?? (this.ai || /어떻게|방법/.test(text) ? null : { do: 'press', name: '' }); if (w && await this.#peek(w)) return; break; } if (pf.phone) return this.#onScreen({ do: 'press' }, text); break;
      case 'connect': case 'login_way': case 'have_key': return this.#connect();
      case 'free_way': case 'paid_way': return this.#tier(intent === 'free_way' ? 'free' : 'normal', text);
      case 'disconnect': if (await this.confirm('AI 연결을 끊을까요?')) { await forgetAi(pf); this.ai = null; this.worker = null; this.shot = null; this.emit({ type: 'ready', ai: false }); return say(pf.lite ? '연결을 끊었어요. 날씨와 시간은 계속 물어보실 수 있어요.' : `연결을 끊었어요. ${pf.messages ? '날씨나 카카오톡 읽기' : pf.eyes ? '날씨나 종이 읽기' : '날씨나 뉴스'} 같은 기본 기능은 계속 쓰실 수 있어요.`); } return say('네, 그대로 둘게요.');
      case 'connect_service': return this.#connectService(text);
      case 'vibration': return this.#learnSignals();
      case 'privacy_hours': return this.#hours(text);
      case 'forget_habit': await this.gate.forgetHabits(); this.gate.forgetNow(); return say('이어폰 습관을 지웠어요. 다음부터는 다시 여쭤볼게요.');
      case 'progress': return say('지금은 하고 있는 일이 없어요.');
      case 'settings': return this.#settings(text);
    }
    if (score < 0.25 && text.length < 5 && !/아파|아프|외로|무서|심심|졸려|배고|막혀|어디|언제|누구|얼마|왜|급해|울렁|어지|슬퍼|우울/.test(text)) return say(`${josa(text, '이라고/라고')} 들었는데, 무슨 뜻인지 모르겠어요. 한 번 더 말씀해 주시겠어요?`);
    const tip = stuck(text, { kind: pf.kind, os: pf.os, reader: sp.reader, full: !!pf.phone }); if (tip) return say(tip); // 막히셨다는 말에 AI 연결을 권하지 않는다
    return this.#task(text);
  }

  // ── 컴퓨터에 설치한 말로 ─────────────────────
  async #desk(w) {
    const pf = this.platform, say = (t) => this.speaker.say(t);
    if (w.do === 'quit') { if (!(await this.confirm('말로를 완전히 끌까요? 끄시면 단축키로 부를 수 없어요.'))) return say('네, 켜 둘게요.'); await say('네, 말로를 끌게요.'); await this.speaker.settled(); return pf.quit(); }
    if (w.do === 'startup') return say((await pf.startup(w.on)) ? '네, 이제 컴퓨터를 켜면 말로도 함께 켜져요. 창은 띄우지 않고 기다릴게요.' : '네, 컴퓨터를 켤 때 말로는 켜지지 않아요.');
    if (w.do === 'net') { if (!(await pf.online())) return say('인터넷이 끊겨 있어요. 공유기가 켜져 있는지, 와이파이가 켜져 있는지 봐 주세요.'); const ok = await update.reach(pf); return say(ok ? '인터넷에 연결되어 있어요.' : '공유기에는 연결되어 있는데, 인터넷이 열리지 않아요. 공유기를 껐다 켜 보세요.'); }
    if (w.do === 'speaker') { const r = await pf.audioRoute(); return say(r.name ? `소리는 지금 ${josa(r.name, '으로/로')} 나가요.` : '소리가 어디로 나가는지 이름을 알 수 없어요.'); }
    if (w.do === 'recent') return this.#recent(w.open); if (w.do === 'power') return say(desk.turnOff(w.how, pf.os === 'darwin'));
    const k = await pf.callKey(), now = k.key ? `말로를 부르는 단축키는 ${josa(desk.spoken(k.key), '이에요/예요')}.` : '지금은 말로를 부르는 단축키가 없어요.';
    if (w.do === 'call') return say(`${now}${k.extra ? ` ${josa(desk.spoken(k.extra), '으로/로')}도 부르실 수 있어요.` : ''} 다른 프로그램을 쓰시다가 누르면 제가 들어요. 바꾸시려면 단축키 바꿔 줘라고 하세요.`);
    const l = k.all.filter((x) => x !== k.key), a = await this.ask(`${now} 무엇으로 바꿀까요?`, { hint: [...l.map(desk.spoken), '그대로 둘래요'].join(', ') });
    const flat = (x) => x.replace(/\s/g, ''), to = l.find((x) => flat(a).includes(flat(desk.spoken(x)))) ?? (/^(첫|1|하나)/.test(a.trim()) ? l[0] : /^(두\s?번|둘째|2)/.test(a.trim()) ? l[1] : /^(세\s?번|셋째|3)/.test(a.trim()) ? l[2] : null); // "그대로 둘래요"의 "둘"은 두 번째가 아니다
    if (!to) return say('네, 그대로 둘게요.');
    const r = await pf.callKey(to); this.emit({ type: 'settings' });
    return say(r.key === to ? `네, 이제 ${josa(desk.spoken(to), '으로/로')} 부르세요.` : `${josa(desk.spoken(to), '은/는')} 다른 프로그램이 쓰고 있어서 바꾸지 못했어요.`);
  }
  /** 가장 나중에 받은 파일. 이름을 들려 드리고 여쭌 뒤에 연다. 설치 파일처럼 실행되는 것은 열지 않는다 */
  async #recent(open) {
    const pf = this.platform, say = (t) => this.speaker.say(t); let f; try { f = await pf.recent(); } catch (e) { pf.log?.(String(e)); return say(pf.os === 'darwin' ? '다운로드 폴더를 볼 수 없어요. 맥이 허용할지 물으면 허용을 눌러 주시고, 다시 말씀해 주세요.' : '다운로드 폴더를 볼 수 없어요.'); }
    if (!f) return say('다운로드 폴더에 파일이 없어요.');
    const at = new Date(f.at), n = new Date(this.now()), day = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5), when = `${day === 0 ? '오늘' : day === 1 ? '어제' : `${at.getMonth() + 1}월 ${at.getDate()}일`} ${at.getHours() < 12 ? '오전' : '오후'} ${at.getHours() % 12 || 12}시 ${at.getMinutes()}분`;
    if (f.part) return say(`${josa(f.name, '은/는')} 아직 받는 중이에요. 다 받으면 다시 말씀해 주세요.`);
    const about = `가장 나중에 받은 파일은 ${josa(f.name, '이에요/예요')}. ${when}에 받았어요.`; if (!open) return say(about);
    if (f.runs) { if (!(await this.confirm(`${about} 설치하거나 실행하는 파일이라 제가 대신 열지 않아요. 다운로드 폴더를 열고 이 파일로 옮겨 드릴까요?`))) return say('네, 그대로 둘게요.'); await pf.openRecent(f.name, true); return this.speaker.present({ summary: '다운로드 폴더를 열고 그 파일을 선택해 두었어요. 믿을 수 있는 파일일 때만 여세요.', moved: true }); }
    if (!(await this.confirm(`${about} 열까요?`))) return say('네, 열지 않았어요.');
    return (await pf.openRecent(f.name)) ? this.speaker.present({ summary: `${josa(f.name, '을/를')} 열었어요. 다 열리면 지금 창 읽어 줘라고 하세요.`, moved: true }) : say('파일을 열지 못했어요. 이 파일을 여는 프로그램이 없을 수 있어요.');
  }
  /** 다른 프로그램이 단축키를 먼저 쓰고 있으면, 눌러도 아무 일이 없다. 켤 때 살펴서 알려 드린다 */
  async #callKey() {
    const pf = this.platform, k = await pf.callKey?.().catch(() => null); if (!k || k.key === k.want || (await pf.store.get('call.told')) === `${k.key}`) return;
    await pf.store.set('call.told', `${k.key}`);
    await this.speaker.say(k.key ? `${josa(desk.spoken(k.want), '을/를')} 다른 프로그램이 쓰고 있어서, 말로를 부르는 단축키를 ${josa(desk.spoken(k.key), '으로/로')} 바꿨어요.` : '말로를 부르는 단축키를 다른 프로그램이 모두 쓰고 있어요. 말로 창에서 말하기 버튼을 눌러 주세요.', { remember: false });
  }

  // ── 지금 쓰시는 창과 화면 ─────────────────────
  /** 한 일이 있으면 true. 말씀하신 창이나 칸이 없으면 false */
  async #onScreen(w, text) {
    const pf = this.platform, dev = pf.phone, opt = { pc: !!pf.pc, mac: pf.os === 'darwin' }, ui = { confirm: (q) => this.confirm(q), reader: this.speaker.reader, clip: pf.pc && pf.clipboard ? () => pf.clipboard.read() : null };
    if (w.do === 'see' ? !(await this.#needSee()) : !(await this.#needPhone())) return true;
    if (w.do === 'dictate') return this.#dictate();
    this.#state('working', '화면을 보고 있어요');
    const n = this.stops; let r; ui.stopped = () => n !== this.stops;
    try {
      r = await this.#slowly({
        read: async () => screen.describe(await dev.look(), opt), see: async () => screen.describe(await dev.see(), opt), press: () => skills.press(pf, w.text ?? text, ui),
        aim: async () => aim.run(dev, w, { ...opt, reader: this.speaker.reader, used: ((await pf.store.get('aimed')) ?? 0) > 2, stopped: () => n !== this.stops }), this: () => aim.what(dev), nameless: () => aim.nameless(dev),
        spot: () => screen.spot(dev, opt), boxes: () => screen.boxes(dev, w, opt), focus: () => screen.focus(dev, w, opt), check: () => screen.check(dev, w, ui, opt), checks: () => screen.checks(dev, w, opt), extras: () => screen.extras(dev, w, ui, opt), dismiss: () => screen.dismiss(dev, w, { ...opt, ui }), back: () => screen.back(dev, opt), copy: () => screen.copy(dev, w, ui, opt),
        desktop: async () => { if (!opt.mac) { await dev.key('win+d'); return { summary: '바탕 화면으로 왔어요.', moved: true }; } const o = await pf.openApp('바탕 화면'); return { summary: o ? '바탕 화면 폴더를 열었어요.' : '바탕 화면을 열지 못했어요.', moved: !!o }; },
        where: () => screen.where(dev, opt), taps: () => screen.taps(dev, false, opt), menu: () => screen.taps(dev, true, opt), scroll: () => screen.scroll(dev, w, opt), type: () => screen.type(dev, w, ui, opt),
        windows: () => screen.windows(dev), go: () => screen.go(dev, w, pf.names), key: () => screen.key(dev, w, ui, opt), close: () => screen.close(dev, w, opt, pf.names),
      }[w.do]());
    } catch (e) { if (e instanceof Cancelled) throw e; pf.log?.(String(e)); r = { summary: screen.sorry(e, { ...opt, did: ['press', 'type', 'key', 'close', 'check', 'extras', 'dismiss', 'back', 'copy', 'desktop'].includes(w.do) }) }; }
    if (n !== this.stops) throw new Cancelled();
    if (!r) return false;
    if (w.part) r = { ...r, details: ['말씀하신 것만 골라서 들으시거나 여러 단계를 맡기시려면 AI를 연결해야 해요. AI 연결해 줘라고 하세요.', ...(r.details ?? [])] };
    if (r.pick) { // 비슷한 버튼이 여럿이면 어느 것인지 여쭌다
      const a = await this.ask(r.summary, { hint: r.pick.names[0] }), to = r.pick.to(a); if (!to) { if (/^(됐|아니|안\s?해|싫|나중|몰라|모르|그만)/.test(a)) return !!(await this.speaker.say('네, 옮기지 않았어요.')) || true; this.queue.push({ text: a, at: this.now() }); return true; }
      r = to;
    }
    if (r.aim && dev.mark) dev.mark(r.aim.id).catch(() => {}); // 함께 보시는 분은 말이 끝나기 전에 자리를 아신다
    await this.speaker.present(r); if (r.aim) await this.#point(r.aim); return true;
  }
  /** 답을 다 들으신 뒤, 화면 낭독기의 초점을 그 버튼에 대 놓는다. 누르는 것은 본인이 하신다 */
  async #point(a, stay = false) {
    const n = this.stops, pf = this.platform; await this.speaker.settled(); if (n !== this.stops) throw new Cancelled();
    this.emit({ type: 'aimed', stay }); const bad = await aim.go(pf.phone, a, { pc: !!pf.pc, stay }); if (n !== this.stops) throw new Cancelled();
    if (bad) await this.speaker.say(bad); else await pf.store.set('aimed', ((await pf.store.get('aimed')) ?? 0) + 1);
  }
  /** 측면 버튼으로 불려 다른 앱 위에 떠 있을 때의 화면 부탁과, 어디서든 부르기(peek.js). 이 부탁이 아니면 false */
  async #peek(w) {
    const pf = this.platform, n = this.stops, live = () => { if (this.stops !== n) throw new Cancelled(); }, turn = ['on', 'off', 'way', 'status'].includes(w.do);
    if (!turn && pf.peek.up()) this.#state('working', '화면을 보고 있어요');
    const p = peek.run(w, { platform: pf, ai: !!this.ai, reader: this.speaker.reader, memo: (this.peeked ??= {}), more: () => { const d = this.speaker.deck; return !this.speaker.reader && !!d && d === this.peeked.deck && d.at < d.items.length - 1; }, confirm: (q) => this.confirm(q), say: (t) => this.#sayOrStop(t), present: (r) => this.speaker.present(r), settled: () => this.speaker.settled(),
      until: async (f, max = 180) => { for (let i = 0; i < max; i++) { await wait(this.pollMs ?? 1000); live(); if (await f()) return true; } return false; } });
    const r = await (turn ? p : this.#slowly(p)), sp = this.speaker, L = sp.length; live(); if (!r) return r !== false;
    if (r.all) sp.length = 'long'; try { await sp.present(r); } finally { if (r.all) sp.length = L; } if (w.do === 'read') this.peeked.deck = sp.deck; return true; // "화면 다 읽어 줘"는 이번만 끝까지 읽는다
  }
  /** 컴퓨터의 카카오톡: 창을 열어 보이는 것을 읽는다. 보내기는 AI가 창을 보며 하고, 보내기 전에 여쭙는다 */
  async #deskTalk(r, text) {
    if (this.ai) return this.#task(text);
    if (r.do !== 'read') return this.#task(text);
    if (!(await this.#needPhone())) return undefined;
    this.#state('working', '카카오톡을 열고 있어요'); const n = this.stops, ok = await this.#slowly(this.platform.openApp('카카오톡')); if (n !== this.stops) throw new Cancelled();
    return ok ? this.#onScreen({ do: 'read' }, text) : this.speaker.say('이 컴퓨터에서 카카오톡을 찾지 못했어요.');
  }
  /** 오래 걸리면 신호음으로 일하고 있다고 알린다. 다른 창을 보고 계시면 글로는 알 수 없다 */
  async #slowly(p) { const t = setInterval(() => { if (!this.pending) this.platform.signal('work'); }, this.slowMs ?? 2000); try { return await p; } finally { clearInterval(t); } }
  /** 하시는 말씀을 지금 커서가 있는 칸에 적는다 */
  async #dictate() {
    const pf = this.platform, dev = pf.phone, s = await dev.look(), box = s.items?.filter((e) => e.role === '입력칸') ?? [];
    if (!box.some((e) => e.focus) && box.length !== 1) { await this.speaker.say('글을 쓸 칸을 찾지 못했어요. 쓰실 칸에 커서를 두고 다시 말씀해 주세요.'); return true; }
    const t = await this.ask('적을 말씀을 하세요.'); this.#state('working', '적고 있어요');
    await this.speaker.present((await screen.type(dev, { into: '', text: t }, null, { pc: !!pf.pc })) ?? { summary: '글을 쓸 칸을 찾지 못했어요.' }); return true;
  }

  // ── 전화와 급한 일 ─────────────────────────
  /** 전화는 스스로 걸지 않는다. 119와 112는 여쭙지도 기다리지도 않고, 번호를 채운 전화 화면부터 연다 */
  async #call(kind) {
    const pf = this.platform, O = pf.outside, say = (t) => this.speaker.say(t), num = kind.split('').join(' ');
    if (O && kind === 'call') return this.#outside({ do: 'call', who: null, num: null }, '');
    if (O?.sos) { // 전화 화면이 먼저 덮어 이 말을 못 들으셨으면, 돌아오셨을 때 다시 읽는다
      const told = `${num}를 눌러 두었으니, 통화 버튼만 누르세요.`; this.out = true;
      if (await O.sos(kind, this.speaker.reader ? told : null).catch((e) => { pf.log?.(String(e)); return false; })) return this.speaker.say(told, { keep: true });
      this.out = false; return say(`전화 화면을 열지 못했어요. 휴대폰의 전화 앱에서 ${num}를 누르시거나, 옆에 계신 분께 도와 달라고 하세요.`);
    }
    if (O?.tel) { this.emit({ type: 'link', label: `${num.replace(/\s/g, '')}에 전화 걸기`, url: `tel:${kind}` }); return say(`화면의 ${num}에 전화 걸기 버튼을 누르세요.`); }
    if (!pf.phone && !pf.eyes) return say(kind !== 'call' ? `저는 전화를 걸지 못해요. 휴대폰으로 ${num}에 전화하시거나, 옆에 계신 분께 도와 달라고 하세요.` : '여기서는 전화를 걸지 못해요. 안드로이드 휴대폰에 설치한 말로에서는 번호를 채워서 전화 화면을 열어 드려요.');
    if (kind !== 'call') { const r = await pf.openApp?.('전화').catch(() => null); return say(`저는 전화를 걸지 못해요. ${r ? '전화 앱을 열었어요. 거기서 ' : '휴대폰의 전화 앱에서 '}${num}를 누르시거나, 옆에 계신 분께 도와 달라고 하세요.`); }
    if (!(await this.confirm('저는 전화를 걸지 못해요. 대신 전화 앱을 열어 드릴까요?'))) return say('네, 열지 않을게요.');
    return say((await pf.openApp?.('전화').catch(() => null)) ? '전화 앱을 열었어요.' : '전화 앱을 찾지 못했어요.');
  }
  /** 전화, 문자, 택시, 버스와 길, 방의 밝기. 말과 차례는 outside.js에 있고, 여기서는 말하기와 여쭙기를 빌려준다 */
  #outside(w, text) { return outside.go(this.#lend(), w, text); }
  #lendShared() { return { ...this.#lend(), confirm: async (q, aside) => (await this.#sure(q, aside)) === true, ai: () => this.ai, connect: async () => { await this.#connect(); return !!this.ai; }, tell: (t, o) => this.speaker.say(t, o), describe: (i, ask) => this.#describe(i, ask), paper: (r) => this.#paper(r, true), keep: (image) => { const g = this.given = { at: this.now(), image }; setTimeout(() => { if (this.given === g) this.given = null; }, 600000).unref?.(); }, drop: (i) => { if (this.given?.image === i) this.given = null; } }; }
  #lend() {
    return { pf: this.platform, now: this.now, ai: !!this.ai && !this.agent, snapMs: this.snapMs, say: (t) => this.#sayOrStop(t), tell: (t) => this.speaker.say(t), ask: (q, o) => this.ask(q, o), confirm: (q) => this.confirm(q),
      task: (t) => this.#task(t), alarms: (r) => this.#alarms(r), later: (t) => { this.queue.push({ text: t, at: this.now() }); }, link: (label, url) => this.emit({ type: 'link', label, url }), state: (t) => this.#state('working', t) };
  }
  /** 부르지는 않으셨지만 급한 말. 잘못 들었을 수 있으니 전화 앱을 바로 열지 않고 한 번만 여쭙는다 */
  async #urgent(u, text) {
    const pf = this.platform;
    if (pf.pc || !pf.phone && !pf.eyes) { await this.speaker.say(advice(u)); return this.#call(u.to); } // 여쭙는 동안 시간만 간다
    if (await this.#sure(`${advice(u)} 전화 앱을 열어 드릴까요?`, (t) => (eased(t) ? { as: 'no' } : urgent(t) ? { as: 'yes' } : null)) === true) return this.#call(u.to);
    if (u.why === 'sad') return this.speaker.say('네. 힘드실 때 언제든 다시 말씀해 주세요.');
    await this.speaker.say(`네, 열지 않을게요. 급해지면 ${u.to.split('').join(' ')} 불러 줘라고 말씀하세요.`, { remember: false });
    return this.ai ? this.#task(text) : undefined; // 급하지 않으시면 물어보신 것으로 듣는다
  }
  /** 글자 크기와 화면 색을 말로 바꾼다 */
  async #setLook(l) {
    const st = this.platform.store, v = (await st.get('look')) ?? {}, S = [1, 1.3, 1.7, 2.4], f = this.platform.fontScale ?? 1;
    const kept = { at: this.now(), was: { ...v }, kind: l.theme ? 'theme' : 'size' }, back = this.looked;
    let word;
    if (l.undo) { const k = back.kind; if (back.was[k] == null) delete v[k]; else v[k] = back.was[k]; word = k === 'theme' ? '화면 색을 되돌렸어요.' : '글자 크기를 되돌렸어요.'; }
    else if (l.reset) { v.size = 1; word = '글자를 보통 크기로 바꿨어요.'; }
    else if (l.size) {
      const now = v.size ?? S.reduce((a, x) => (Math.abs(x - f) < Math.abs(a - f) ? x : a)), i = S.indexOf(now), to = S[clamp(i + l.size, 0, 3)];
      word = to === now ? (l.size > 0 ? '글자가 벌써 가장 커요. 휴대폰의 확대 기능을 함께 쓰시면 더 크게 보여요.' : '글자가 벌써 가장 작아요.') : `말로 화면의 글자를 한 단계 ${l.size > 0 ? '키웠어요. 더 크게라고 하시면 더 키워요' : '줄였어요'}.`; v.size = to;
    } else { v.theme = l.theme; word = { dark: '검은 바탕에 흰 글자로 바꿨어요.', yellow: '검은 바탕에 노란 글자로 바꿨어요.', light: '흰 바탕에 검은 글자로 바꿨어요.', soft: '눈부심이 적은 바탕으로 바꿨어요.' }[l.theme]; }
    this.looked = kept; await st.set('look', v); this.sized = this.now(); this.big = l.size || l.reset; this.emit({ type: 'settings' }); return this.speaker.say(word);
  }

  // ── 카메라로 종이 읽기 ─────────────────────
  async #see(toss = false) {
    const r = await this.#look(); if (!r) return; const pay = toss && eyes.bill(r.lines), how = await this.#paper(r, false, toss);
    if (toss && !pay && how !== 'stopped') await this.speaker.say('버리실 때는 이름과 주소가 적힌 곳을 찢어 주세요.', { remember: false }); // 버려도 되는지는 정해 드리지 않는다. 듣고 정하신다
  }
  /** 읽은 글을 들려드린다. given: 카메라가 아니라 공유하신 사진에서 읽었다 */
  async #paper(r, given = false, toss = false) {
    const all = r.lines.join(' '), p = eyes.pieces(r.lines), pay = eyes.bill(r.lines);
    if (pay) p.unshift(`${toss ? '돈을 내는 고지서예요. 내신 것이 확실할 때만 버리세요. ' : ''}${eyes.billSay(pay, r.doubt)}`);
    const care = /(1일|하루)\s?\d\s?(회|번)|식후|식전|복용|투약|mg|밀리그램/i.test(all) && !this.toldPill;
    const how = await this.speaker.present({ summary: `${given ? '공유하신 사진에 적힌 글이에요. ' : ''}${r.cut ? '끝이 조금 잘렸을 수 있어요. ' : ''}${p[0]}`, details: p.slice(1), private: true });
    if (care) { this.toldPill = true; await this.speaker.say((r.doubt?.length ? '숫자가 읽을 때마다 조금 달라요. ' : '') + '약 이름이나 먹는 양은 제가 잘못 읽을 수 있어요. 중요한 것은 약국에 한 번 더 확인해 주세요.', { remember: false }); }
    if ((given || toss) && !pay) return how;
    if (!pay?.due || !this.platform.calendar || pay.due <= this.now()) return;
    if (how === 'masked' || how === 'stopped') { this.bill = pay; return; } // 가리고 전했으면 내는 날도 소리 내지 않는다. 다 들으신 뒤에 여쭌다
    if (this.speaker.length !== 'short') await this.#billDay(pay);
  }
  async #billDay(pay) {
    this.bill = null; const d = pay.due, z = (n) => String(n).padStart(2, '0'), day = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, title = '고지서 내는 날', on = `${d.getMonth() + 1}월 ${d.getDate()}일`;
    if (!(await this.confirm('내는 날을 휴대폰 달력에 넣어 드릴까요?'))) return;
    const had = await this.platform.calendar.list?.(day, day).catch(() => null);
    if (had?.some((x) => x.title === title) && !(await this.confirm(`${on}에 ${josa(title, '이/가')} 벌써 들어 있어요. 다른 고지서라서 하나 더 넣을까요?`))) return void await this.speaker.say('네, 더 넣지 않았어요.');
    await this.platform.calendar.add({ title, start: `${day}T09:00` });
    const eve = new Date(d); eve.setDate(eve.getDate() - 1); eve.setHours(9, 0, 0, 0);
    if (!this.platform.alarms || eve.getTime() <= this.now()) return void await this.speaker.say(`${on} 달력에 넣었어요.`);
    await this.speaker.say(`${on} 달력에 넣었어요.`);
    if (!(await this.confirm(`하루 전인 ${alarms.when({ at: eve.getTime(), every: null }, this.now())}에 알려 드릴까요?`))) return void await this.speaker.say('네, 달력에만 넣어 둘게요.');
    const a = await this.#setAlarm({ at: eve.getTime(), every: null, say: `${on}이 ${title}이에요.` }, true); await this.speaker.say(a.text);
  }
  /** 앞에 읽은 종이를 처음부터 다시 보고, 숫자가 같은지 견준다 */
  async #seeAgain() {
    const old = this.paper.lines, r = await this.#look({ intro: '같은 종이를 다시 볼게요. 아까처럼 들어 주세요.' }); if (!r) return;
    const had = eyes.numbers(old); if (!had.length) return this.speaker.say('비교할 숫자가 없는 글이었어요. 글을 다시 들으시려면 종이 읽어 줘라고 말씀해 주세요.');
    const gone = eyes.differ(old, r.lines);
    if (gone.length === had.length) return this.speaker.say('아까와 다른 종이 같아요. 숫자가 하나도 같지 않아요. 새로 읽으시려면 종이 읽어 줘라고 말씀해 주세요.');
    if (!gone.length) return this.speaker.say(`숫자 ${had.length}개가 아까와 모두 같아요. 같은 카메라로 본 것이라, 아주 중요한 것은 다른 분께도 확인해 주세요.`);
    return this.speaker.present({ summary: `숫자 ${had.length}개 가운데 ${gone.length}개가 다르게 읽혔어요. 이 숫자는 믿지 마세요. ${gone.slice(0, 5).map(eyes.spoken).join(', ')}`, details: ['다른 분께 확인하시거나, 밝은 곳에서 다시 읽어 보세요.'], private: true });
  }
  async #seeDate() {
    const now = this.now(), r = await this.#look({ enough: (l) => !!eyes.expiry(l, now), limit: 60000, intro: this.toldDate ? '카메라로 날짜를 찾을게요.' : '카메라로 날짜를 찾을게요. 물건에서 한 뼘 반쯤 떼고, 천천히 돌려 주세요.' }); this.toldDate = true; if (!r) return;
    return this.speaker.present({ summary: (eyes.expiry(r.lines, now) && `${eyes.expiry(r.lines, now)}${r.doubt?.length ? ' 숫자가 읽을 때마다 조금 달라요. 한 번 더 비춰 보세요.' : ''}`) ?? '날짜를 찾지 못했어요. 밝은 곳에서 다른 면을 비춰 보세요.', details: r.found ? [] : eyes.pieces(r.lines).slice(0, 3) });
  }
  /** "이 돈 얼마야". 지폐에 적힌 글자로만 안다. 동전과 가짜 돈은 모른다 */
  async #seeMoney() {
    const r = await this.#look({ enough: (l) => !!eyes.money(l), limit: 30000, miss: '지폐의 글자가 아직 안 보여요. 지폐를 펴서 뒤집어 보시거나, 휴대폰을 조금 더 위로 들어 보세요.', intro: '카메라로 지폐를 볼게요. 지폐 한 장을 펴서 바닥에 놓고, 휴대폰을 그 위로 한 뼘 반쯤 들어 주세요.' }); if (!r) return;
    const w = eyes.money(r.lines);
    return this.speaker.say(!w ? '지폐의 글자를 찾지 못했어요. 밝은 곳에서 지폐 한 장만 펴 놓고 다시 해 보세요. 동전은 제가 알아보지 못해요.' : w.length > 1 ? '지폐가 여러 장 보여요. 한 장씩 보여 주세요.' : `${w[0]}짜리 지폐 같아요. 글자만 보고 하는 말이라 틀릴 수 있어요.`);
  }
  async #look({ enough = null, limit = this.seeLimit, intro = null, miss } = {}) {
    const say = (t) => this.speaker.say(t, { remember: false }); const stops = this.stops; this.#state('working', '카메라로 보고 있어요');
    await say(intro ?? (this.toldCam ? '카메라로 볼게요.' : '카메라를 켤게요. 읽을 것을 바닥에 놓고, 휴대폰을 그 위로 두 뼘쯤 들어 주세요. 잘 보이면 제가 알아서 읽어요.')); this.toldCam ||= !intro;
    let r; try { r = await eyes.read({ eyes: this.platform.eyes, say: (t) => { say(t); }, tick: () => this.platform.signal('work'), stopped: () => this.stops !== stops, limit, enough, miss }); }
    catch (e) { this.platform.signal('error'); await say(/권한/.test(e.message) ? '카메라 권한이 필요해요. 다시 말씀하시면 권한을 묻는 창이 나와요. 허용을 눌러 주세요.' : '카메라를 켜지 못했어요. 다른 앱이 카메라를 쓰고 있으면 닫고 다시 말씀해 주세요.'); return null; }
    if (this.stops !== stops) throw new Cancelled();
    if (!r) { this.platform.signal('error'); await say('글자를 찾지 못했어요. 밝은 곳에서 종이를 펴 놓고 다시 해 보세요. 종이가 뒤집혀 있을 수도 있어요.'); return null; }
    this.platform.signal('done'); this.paper = { at: this.now(), lines: r.lines }; return r;
  }

  // ── 가전 버튼판: 기계의 버튼 이름을 휴대폰 화면에 같은 자리로 ────
  /** 방금 보신 버튼판. 조금 지나면 이어지는 말로 듣지 않는다 */
  #plate() { return this.pad && this.now() - this.pad.at < 300000 ? this.pad.b : null; }
  async #boards() { const v = await this.platform.store.get('boards'); return Array.isArray(v) ? v.filter((b) => b?.name && Array.isArray(b.rows)) : []; }
  async #keep(b) { const l = (await this.#boards()).filter((x) => x.name !== b.name); await this.platform.store.set('boards', [b, ...l]); }
  /** 다 들으신 뒤에 화면을 버튼판으로 바꾼다. at: 톡백을 대 놓을 칸 */
  async #lift(b, at) { const n = this.stops; await this.speaker.settled(); if (this.stops !== n) return; if (this.platform.peek) await peek.front(this.platform); if (this.stops !== n) return; this.pad = { b, at: this.now() }; this.emit({ type: 'pad', board: b, at }); }
  async #gear(w, text) {
    const pf = this.platform, say = (t) => this.speaker.say(t), l = await this.#boards(), open = this.#plate(), key = (s) => s.replace(/\s/g, '');
    if (w.risk === 'never') return say('비밀번호를 누르는 기계나 몸에 쓰는 의료기기는 제가 잘못 알려 드리면 위험해서 버튼판을 만들지 않아요. 제조사 고객센터나 믿을 수 있는 분께 물어봐 주세요.');
    if (w.risk === 'hot') { // 손으로 더듬다 데거나 켜질 수 있다
      if (!pf.eyes) return say(`${josa(w.gear, '은/는')} 손으로 버튼을 찾다가 데거나 켜질 수 있어서 버튼판을 만들지 않아요.`);
      return (await this.confirm(`${josa(w.gear, '은/는')} 손으로 버튼을 찾다가 데거나 켜질 수 있어서, 자리는 알려 드리지 않아요. 적힌 글자만 읽어 드릴까요?`)) ? this.#see() : say('네. 자주 쓰시는 버튼에는 볼록 스티커를 붙여 두시는 것이 안전해요. 가전 회사 고객센터에 점자 스티커가 있는지 물어보세요.');
    }
    if (w.do === 'list') return say(l.length ? `저장한 버튼판이 ${l.length}개 있어요. ${josa(l.map((b) => b.name).join(', '), '이에요/예요')}. ${l[0].name} 버튼판 열어 줘라고 하시면 열어요.` : pf.eyes ? '저장한 버튼판이 없어요. 기계 앞에서 세탁기 버튼 읽어 줘라고 하시면 만들어 드려요.' : '저장한 버튼판이 없어요.');
    // 기계 이름을 안 부르셨으면 방금 보신 것, 하나뿐이면 그것
    let name = w.gear ?? open?.name ?? (l.length === 1 ? l[0].name : null);
    if (!pf.eyes && !(w.do === 'drop' && l.length)) return this.#sample(w, open);
    if (!name && l.length) { const a = await this.ask(`어느 버튼판이요? ${josa(l.map((b) => b.name).join(', '), '이/가')} 있어요.`, { hint: l.map((b) => b.name).join(', ') }); name = l.find((b) => key(a).includes(key(b.name)))?.name; if (!name) return say('그런 버튼판은 없어요.'); }
    if (!name) return say('저장한 버튼판이 없어요. 기계 앞에서 세탁기 버튼 읽어 줘라고 말씀해 주세요.');
    const had = l.find((b) => key(b.name) === key(name)) ?? (open && key(open.name) === key(name) ? open : null);
    if (w.do === 'drop') { if (!had) return say(`${name} 버튼판은 저장한 적이 없어요.`); if (!(await this.confirm(`${name} 버튼판을 지울까요?`))) return say('네, 그대로 둘게요.'); await pf.store.set('boards', l.filter((b) => b !== had)); if (this.pad?.b.name === had.name) this.pad = null; return say(`${name} 버튼판을 지웠어요.`); }
    // "세탁기 전원 버튼"은 스마트홈 앱의 버튼일 수도 있다. 저장한 것이 없으면 지금 화면부터 본다
    if (w.do === 'where' && !had && pf.phone) { const s = seen(text, pf); if (s?.sure === false && await pf.phone.ready().catch(() => false) && await this.#onScreen(s, text)) return; }
    if (w.do === 'where' && !had && pf.peek?.up()) { const k = peek.wants(text, true); if (k && await this.#peek({ ...k, sure: false })) return; }
    let b = had; if (w.do === 'read' && had && !w.again) { if (!(await this.confirm(`저장해 둔 ${name} 버튼판이 있어요. 그것을 열까요?`))) b = null; }
    else if (w.do === 'read') b = null; else if (!had && !(await this.confirm(`${name} 버튼은 아직 본 적이 없어요. 지금 카메라로 볼까요?`))) return say(`네, ${name} 앞에서 ${name} 버튼 읽어 줘라고 말씀해 주세요.`);
    if (!b) { b = await this.#readBoard(name, had); if (!b) return; if (w.do === 'read' || w.do === 'open') return this.#lift(b); }
    if (w.do === 'mark') {
      const g = board.find(b, w.name); if (!g) return say(`${name} 버튼판에 ${josa(w.name, '이라는/라는')} 버튼은 없어요. 버튼 이름을 다시 말씀해 주세요.`);
      b = { ...b, mark: g.c.t }; await this.#keep(b); this.pad = { b, at: this.now() }; return say(`네, ${g.c.t} 버튼에 스티커를 붙이셨다고 기억할게요. 이제 다른 버튼을 물으시면 거기서 몇 칸인지도 알려 드려요.`);
    }
    if (w.do === 'where') { const r = board.where(b, w.name); this.pad = { b, at: this.now() }; await this.speaker.present(r); return r.at ? this.#lift(b, r.at) : undefined; }
    if (had && l[0] !== had && !had.sample) await this.#keep(had);
    await say(`${name} 버튼판을 열게요. 화면을 손가락으로 짚어 보세요. 여기서는 눌러도 기계가 돌아가지 않아요.`); return this.#lift(b);
  }
  /** 카메라로 기계의 버튼을 읽어 저장한다 */
  async #readBoard(name, had) {
    const pf = this.platform, stops = this.stops, say = (t) => this.speaker.say(t, { remember: false }), first = !(await pf.store.get('board.told')); this.#state('working', '카메라로 보고 있어요');
    await say(first ? `${name} 버튼을 볼게요. 휴대폰 뒷면을 버튼이 있는 쪽에 댔다가, 두 뼘쯤 천천히 떼어 주세요. 몇 초 그대로 계시면 제가 알아서 읽어요. 사진은 저장하지 않아요.` : `${name} 버튼을 볼게요. 휴대폰을 댔다가 두 뼘쯤 천천히 떼어 주세요.`);
    let rows; try { rows = await board.scan({ eyes: pf.eyes, say: (t) => { say(t); }, tick: () => pf.signal('work'), stopped: () => this.stops !== stops, limit: this.seeLimit }); }
    catch (e) { pf.signal('error'); await say(/권한/.test(e.message) ? '카메라 권한이 필요해요. 다시 말씀하시면 권한을 묻는 창이 나와요. 허용을 눌러 주세요.' : '카메라를 켜지 못했어요. 다른 앱이 카메라를 쓰고 있으면 닫고 다시 말씀해 주세요.'); return null; }
    if (this.stops !== stops) throw new Cancelled();
    const b = { name, at: this.now(), rows: rows ?? [], ...(had?.mark ? { mark: had.mark } : {}) }, n = board.count(b);
    if (n < 3) { pf.signal('error'); await say(`${n ? `버튼 이름을 ${n === 1 ? '하나' : '둘'}밖에 읽지 못했어요.` : '버튼 이름을 읽지 못했어요.'} 밝은 곳에서 다시 해 보세요. 버튼에 그림만 있거나, 전원을 켜야 글자가 나오는 기계일 수도 있어요.`); return null; }
    await pf.store.set('board.told', true); await this.#keep(b); pf.signal('done'); this.pad = { b, at: this.now() };
    // 화면 낭독기로 들으시면 곧 버튼판을 짚어 보실 것이라, 줄마다의 이름을 여기서 늘어놓지 않는다
    const summary = `${name}에서 버튼 이름 ${n}개를 읽고 저장했어요. 그림만 있는 버튼은 빠졌을 수 있어요. 이제 화면이 ${name} 버튼판으로 바뀌어요. 손가락으로 짚으면 이름을 읽어요. 여기서는 눌러도 기계가 돌아가지 않아요.`;
    if (this.speaker.reader) await this.speaker.say(summary); else await this.speaker.present({ summary, details: [...board.lines(b), `손으로 세어 보신 것과 다르면 ${name} 버튼 다시 읽어 줘라고 하세요.`, `다음부터는 ${name} ${board.names(b)[1] ?? board.names(b)[0]} 어디 있어처럼 물어보세요.`] });
    return b;
  }
  /** 카메라가 없는 곳. 휴대폰의 체험판에서는 연습용 세탁기를 짚어 보실 수 있다 */
  async #sample(w, open) {
    const pf = this.platform, say = (t) => this.speaker.say(t); if (pf.pc) return say('가전 버튼 읽기는 카메라로 하는 일이라, 휴대폰 말로에서 할 수 있어요.');
    const b = open ?? board.SAMPLE; if (w.do === 'where' && board.find(b, w.name)) { const r = board.where(b, w.name); this.pad = { b, at: this.now() }; await this.speaker.present(open ? r : { ...r, summary: `여기서는 카메라로 읽지 않아서, 연습 세탁기로 보여 드릴게요. ${r.summary}` }); return this.#lift(b, r.at); }
    if (w.do === 'mark' && open) { const g = board.find(b, w.name); if (g) { this.pad = { b: { ...b, mark: g.c.t }, at: this.now() }; return say(`네, ${g.c.t} 버튼에 스티커를 붙이셨다고 기억할게요. 이제 다른 버튼을 물어보세요.`); } }
    await say('여기서는 카메라로 읽지 않아서, 연습 세탁기를 보여 드릴게요. 이제 화면이 버튼판으로 바뀌어요. 손가락으로 짚으면 이름을 읽어요. 마음껏 눌러 보세요.'); return this.#lift(b);
  }

  // ── 사진과 눈앞의 모습 풀어 주기 ──────────────
  async #photo(kind, text) {
    const pf = this.platform, say = (t) => this.speaker.say(t);
    let ask = '이 사진을 설명해 줘.';
    if (this.given && this.now() - this.given.at >= 600000) this.given = null; const g = this.given;
    if (g && (kind === 'photo' || kind === 'more' && !(this.shot?.at >= g.at)) && await pf.front?.()) return share.show(this.#lendShared(), g.image, kind === 'more' ? { ask: text } : {}); // 방금 공유하신 사진
    if (kind === 'more') {
      if (!this.shot || this.now() - this.shot.at > 600000) return say('방금 본 사진이 없어요. 사진이 있는 화면에서 사진 설명해 줘라고 말씀해 주세요.');
      return this.#describe(this.shot.image, text);
    }
    const over = kind !== 'scene' && !!pf.peek?.up(); if (pf.peek && !pf.phone && !over && kind !== 'scene' && await this.#peek({ do: 'photo' })) return; if (over && !this.ai && kind === 'screen') return this.#peek({ do: 'read', part: 'art' }); // 다른 앱 위에 떠 있으면 부르신 때의 화면에서 본다
    if (!pf.camera && (kind === 'scene' ? !pf.eyes?.snap : !over && !pf.phone?.photo)) return say(pf.full === false && kind !== 'scene' ? `말로 기본판은 다른 앱의 ${kind === 'screen' ? '화면을' : '사진을'} 바로 보지 못해요. ${kind === 'screen' ? '화면을 캡처한 뒤' : '그 사진을 크게 연 뒤'} 공유 버튼을 누르고, 목록에서 말로를 고르세요. 그러면 글자를 읽고 설명해 드려요.` : kind === 'scene' ? '카메라로 보는 일은 휴대폰 말로에서 할 수 있어요.' : '이 컴퓨터에서는 화면의 사진을 볼 수 없어요. 휴대폰 말로에서는 할 수 있어요.');
    if (!this.ai && pf.camera) { if (!(await this.confirm('사진 설명과 종이 읽기는 AI를 연결해야 쓰실 수 있어요. 지금 연결할까요?'))) return say('네, 하지 않을게요. 필요하실 때 AI 연결해 줘라고 말씀하세요.'); return this.#connect(text); }
    if (!this.ai) {
      if (!(await this.confirm('사진 설명은 AI를 연결해야 쓰실 수 있어요. 지금 연결할까요?'))) return say(pf.pc ? '네. 그림에 적힌 글자는 AI 없이도 읽어 드려요. 그림에 있는 글자 읽어 줘라고 말씀해 보세요.' : '네. 종이에 적힌 글은 AI 없이도 읽어 드려요. 종이 읽어 줘라고 말씀해 보세요.');
      await this.#connect(); if (!this.ai) return;
      if (kind !== 'scene') return say('이제 사진이 있는 화면에서 한 번 더 말씀해 주세요.');
    }
    let image, what;
    if (pf.camera) {
      image = await this.#pick(kind); if (!image) return; what = '고르신 사진';
      ask = kind === 'paper' ? `종이나 물건에 적힌 글자를 읽어 달라는 부탁이다. 무엇인지 먼저 말하고, 중요한 것부터 적힌 그대로 읽는다. 약이면 이름과 먹는 법, 고지서면 낼 돈과 내는 날, 먹을 것이면 소비기한이 먼저다. 부탁: ${text}` : `부탁: ${text}`;
    } else if (kind === 'scene') { image = await this.#snap(); if (!image) return; what = '방금 찍은 사진'; ask = `카메라로 찍은 눈앞의 모습이다. 부탁: ${text}`; }
    else {
      if (!over && !(await (pf.pc ? this.#needSee() : this.#needPhone()))) return;
      let r; try { r = await (over ? pf.peek : pf.phone).photo(kind === 'screen'); } catch (e) { pf.log?.(String(e)); return say(pf.pc ? screen.sorry(e, { pc: true }) : /안드로이드 11/.test(e.message) ? '이 휴대폰은 안드로이드가 오래되어 화면의 사진을 볼 수 없어요. 앞에 뭐가 있어라고 하시면 카메라로는 볼 수 있어요.' : /막아/.test(e.message) ? '이 앱은 화면을 찍지 못하게 막아 두었어요. 그래서 설명해 드릴 수 없어요.' : '화면의 사진을 보지 못했어요. 잠시 뒤에 다시 말씀해 주세요.'); }
      if (r.none) return say('열려 있는 창이 없어요. 사진이 있는 창을 먼저 여세요.');
      if (r.self) return say('지금은 말로 화면이에요. 사진이 있는 앱을 먼저 여시고, 그 화면에서 접근성 버튼을 누른 뒤 사진 설명해 줘라고 말씀해 주세요.');
      if (r.password || photo.SECRET_APP.test(r.title ?? '')) return say('비밀번호나 돈과 관계있는 화면이라 밖으로 보내지 않을게요. 글자는 화면 읽어 줘라고 하시면 이 ' + (pf.pc ? '컴퓨터' : '휴대폰') + ' 안에서만 읽어 드려요.');
      image = r.image; what = r.whole ? (pf.pc ? `${r.title} 창을 찍은 그림` : '지금 화면 전체') : '화면에 있는 사진';
      ask = r.whole ? `${pf.pc ? '컴퓨터 창' : '휴대폰 화면'}을 찍은 그림이다. 메뉴나 버튼, 시계 같은 것은 빼고, 사진이나 그림이 있으면 그것을 설명해 줘. 부탁: ${text}` : `부탁: ${text}`;
    }
    const { by, learn } = photo.to(this.ai);
    if (!(await this.confirm(`${josa(what, '을/를')} ${by}로 보낼까요? 얼굴과 글자도 함께 가요.${learn}`))) return say('네, 보내지 않고 지웠어요.');
    return this.#describe(image, ask);
  }
  async #describe(image, ask) {
    this.#state('working', '사진을 보고 있어요'); const stops = this.stops; this.platform.signal('work');
    const told = this.speaker.say('네, 사진을 보고 있어요.', { remember: false, show: false }); let spoke = Date.now(); // 답까지 십몇 초가 걸린다. 말이 없으면 멈춘 줄 아신다
    const tick = setInterval(() => { this.platform.signal('work'); if (Date.now() - spoke > this.quietMs) { spoke = Date.now(); this.speaker.say('아직 보고 있어요. 멈추시려면 그만이라고 말씀하세요.', { remember: false, show: false }); } }, this.tickMs); let gone;
    let m;
    try {
      m = await Promise.race([this.ai.chat(photo.messages(image, ask), null, { deny: true }), new Promise((_, no) => { gone = setInterval(() => { if (this.stops !== stops) no(new Cancelled()); }, 100); })]);
    } catch (e) {
      if (e.code === 'nofree') return this.speaker.say('지금은 사진을 학습에 쓰지 않는 무료 AI가 없어서 설명하지 못했어요. 유료로 바꿔 줘라고 하시면 쓰실 수 있어요.');
      if (e.code === 'other') { this.platform.log?.(String(e.detail)); return this.speaker.say('지금 연결된 AI는 사진을 볼 수 없는 것 같아요. 다른 AI를 연결하시면 돼요.'); }
      throw e;
    } finally { clearInterval(tick); clearInterval(gone); }
    const r = photo.split(photo.words(m)); await told;
    if (!r.summary) return this.speaker.say('AI가 사진을 설명하지 못했어요. 한 번 더 말씀해 주세요.');
    this.shot = { at: this.now(), image, by: this.ai.provider, talk: [...(this.shot?.image === image ? this.shot.talk : []), { ask: ask.split('부탁: ').at(-1), said: [r.summary, ...r.details].join(' ') }] }; this.platform.signal('done'); // talk: 이어서 "언제 먹으래?"라고 물으시면 AI가 알고 답하게
    if (await this.speaker.present({ ...r, private: !this.platform.camera }) === 'stopped') return undefined; // 웹에서는 방금 스스로 고르신 사진이다. 번호가 있으면 그래도 여쭌다
    if (!this.toldShot) { this.toldShot = true; return this.speaker.say('AI가 잘못 볼 수도 있어요. 중요한 것은 다른 분께 확인해 주세요. 더 궁금하신 것은 이어서 물어보세요. 방금 사진에 글자 있어처럼요.', { remember: false }); }
    return undefined;
  }
  /** 브라우저: 버튼을 누르셔야 카메라나 앨범이 열린다 */
  async #pick(kind) {
    const C = this.platform.camera, stops = this.stops; await this.speaker.say('사진 찍기나 저장된 사진 고르기 버튼을 누르세요. 그만두시려면 그만이라고 하세요.', { remember: false }); this.picking = true; this.emit({ type: 'camera', on: true }); this.#state('waiting', '사진을 기다려요');
    const off = this.on((e) => { if (e.type === 'state' && this.stops !== stops) C.drop(); }), tick = setInterval(() => { if (this.stops !== stops) C.drop(); }, 200);
    let x; try { x = await C.ask(); } finally { off(); clearInterval(tick); this.emit({ type: 'camera', on: false }); if (this.picking === 'quiet') x = null; }
    const quiet = this.picking === 'quiet'; this.picking = null; if (quiet) throw new Cancelled();
    if (x === 'none') { await this.speaker.say(`사진을 고르지 않으셨어요. 다시 하시려면 ${kind === 'paper' ? '약 봉투 읽어 줘' : '사진 설명해 줘'}라고 말씀해 주세요.`); return null; }
    if (this.stops !== stops) throw new Cancelled();
    if (x === 'bad') { await this.speaker.say('이 사진은 열 수 없었어요. 다른 사진으로 다시 해 주세요.'); return null; }
    if (!x) await this.speaker.say('네, 사진은 보지 않을게요.'); return x;
  }
  /** 브라우저를 열었을 때: 로그인하고 돌아오셨거나, 다른 앱에서 공유하셨으면 이어서 한다 */
  async arrive({ back, shared } = {}) {
    if (shared && this.agent) { this.queue.push({ do: () => this.arrive({ shared }) }); return this.speaker.say(`공유하신 것은 하던 일이 끝나면 볼게요.${this.pending ? ` ${this.pending.question}` : ''}`, { remember: false }); }
    if (shared && !back && (this.pending || this.busy || this.hearing)) await this.stop(true); // 다른 앱에서 막 공유하셨다. 앞에 여쭙던 것보다 이것이 먼저다
    let wish = shared || !back?.wish || !(this.now() - back.wish.at < 600000) ? null : back.wish.text, go = false; // 연결하러 떠나시기 전에 하신 부탁
    if (back) await this.#guard(async () => {
      const c = { platform: this.platform, say: (t, last) => this.#sayOrStop(t, last), ask: (q, o) => this.ask(q, o), confirm: (q) => this.confirm(q), wish };
      if (!back.code || back.got !== back.state) return this.speaker.say('로그인이 끝나지 않았어요. 괜찮아요, 언제든 AI 연결해 줘라고 말씀하시면 다시 해 드릴게요.');
      const ai = await finishLogin(c, back); if (ai) this.#join(ai);
      if (wish && c.done) { await this.speaker.settled(); go = await this.confirm(wish.length > 40 || detect(wish).length || isHealth(wish) ? '아까 부탁하신 것을 이어서 할까요?' : `아까 하신 말씀이에요. ${wish.replace(/([^.!?])$/, '$1.')} 이어서 할까요?`); if (!go) await this.speaker.say('네, 하지 않을게요. 무엇을 도와드릴까요?'); }
    });
    if (go) return this.hear(wish);
    if (!shared) return undefined;
    const kept = this.platform.shared;
    if (shared.image === 'bad') return this.#guard(() => this.speaker.say('공유하신 사진을 열 수 없었어요. 화면을 캡처한 사진이나 다른 사진으로 다시 공유해 주세요.'));
    if (shared.image && !this.platform.lite) return this.#guard(() => share.go(this.#lendShared(), shared)); // 휴대폰: 적힌 글자는 이미 읽어 왔다
    if (shared.image) return this.#guard(async () => {
      if (!this.ai) { // 로그인하러 다녀오시는 동안 사진을 맡아 둔다. 다시 공유하시게 하지 않는다
        if (back) { await kept?.drop(); return this.speaker.say('AI가 연결되지 않아서, 공유하신 사진은 보지 않고 지웠어요.'); }
        await kept?.keep(shared.image);
        if (!(await this.confirm('공유하신 사진을 받았어요. 직접 공유하신 것이 아니면 아니요라고 하세요. 설명해 드리려면 AI를 연결해야 해요. 지금 연결할까요?').catch(async (e) => { await kept?.drop(); throw e; }))) { await kept?.drop(); return this.speaker.say('네, 사진은 지웠어요.'); }
        try { await this.#connect(); } catch (e) { await kept?.drop(); throw e; }
        if (!this.ai) { if (this.platform.left) return undefined; await kept?.drop(); return this.speaker.say('AI가 연결되지 않아서, 공유하신 사진은 보지 않고 지웠어요.'); }
      }
      await kept?.drop();
      if (!(await this.confirm('공유하신 사진을 AI 회사로 보내서 설명해 드릴까요? 직접 공유하신 것이 아니면 아니요라고 하세요. 사진 속 얼굴과 글자도 함께 가요.'))) return this.speaker.say('네, 보내지 않고 지웠어요.');
      return this.#describe(shared.image, '이 사진을 설명해 줘.');
    });
    if (shared.text) return this.#guard(async () => {
      if (!(await this.confirm('밖에서 온 글이 있어요. 직접 공유하신 것이 아니면 믿지 마세요. 읽어 드릴까요?'))) return this.speaker.say('네, 읽지 않고 지웠어요.');
      return this.speaker.present({ ...share.letter(shared.text), private: true });
    });
    return this.#guard(() => this.speaker.say('공유하신 것을 받지 못했어요. 한 번 더 공유해 주세요.'));
  }
  async #snap() {
    const E = this.platform.eyes, stops = this.stops, say = (t) => this.speaker.say(t, { remember: false }); this.#state('working', '카메라로 보고 있어요');
    await say(this.toldSnap ? '카메라로 찍을게요. 그대로 계세요.' : '카메라로 찍을게요. 휴대폰을 가슴 앞에 세워 들고, 뒷면이 보고 싶은 쪽을 향하게 해 주세요. 셋을 센 뒤에 찍어요. 길을 건너거나 위험을 살피는 데는 쓰지 마세요.'); 
    let image = null;
    try {
      const cam = await E.open(); if (!this.toldSnap) await say('하나, 둘, 셋.'); else await wait(this.snapMs ?? 900); this.toldSnap = true;
      let f = await E.snap(); if (f.light < 45 && cam?.flash) { await E.light(true); await say('어두워서 불을 켰어요.'); f = await E.snap(); }
      image = f.image; if (f.light < 20) { image = null; await say('너무 어두워서 보이지 않아요. 불을 켜거나, 카메라를 손으로 가리지 않았는지 확인하고 다시 말씀해 주세요.'); }
    } catch (e) { this.platform.signal('error'); await say(/권한/.test(e.message) ? '카메라 권한이 필요해요. 다시 말씀하시면 권한을 묻는 창이 나와요. 허용을 눌러 주세요.' : '카메라를 켜지 못했어요. 다른 앱이 카메라를 쓰고 있으면 닫고 다시 말씀해 주세요.'); }
    finally { await E.close().catch(() => {}); }
    if (this.stops !== stops) throw new Cancelled();
    return image;
  }

  // ── 기본판: 알림과 다른 앱 화면을 볼 수 없으므로, 보낼 글만 담아 친구 고르는 화면까지 열어 드린다
  async #lettersBasic(r) {
    if (r.do === 'read' && this.platform.peek) return this.#peek({ do: 'letters' }); // 대화방을 열고 부르시면 그 화면은 읽어 드릴 수 있다
    const say = (t) => this.speaker.say(t), sms = r.app === 'sms' || r.find === 'code';
    // 온 메시지는 볼 수 없다. 톡백으로 들으실 수 있게 그 앱을 열어 드린다
    if (r.do === 'read') return this.#cannot({ ask: `말로 기본판이라 온 ${sms ? '문자를' : r.app === 'kakao' ? '카카오톡을' : '메시지를'} 대신 읽지 못해요. 앱을 열면 톡백으로 들으실 수 있어요. ${sms ? '문자 앱을' : '카카오톡을'} 열어 드릴까요?`, app: sms ? '메시지' : '카카오톡' });
    if (sms && this.platform.outside?.sms) return this.#outside({ do: 'sms', who: r.who, num: null, text: r.text }, '');
    if (sms) return this.#cannot({ ask: '문자는 제가 대신 보내지 못해요. 문자 앱을 열어 드릴까요?', app: '메시지', no: '네, 열지 않을게요. 카카오톡으로는 보낼 글을 담아 드릴 수 있어요. 엄마한테 지금 간다고 카톡 보내 줘처럼 말씀해 주세요.' });
    // 답장도 새로 보내는 길로 간다. 그만두시는 말은 글로 담지 않되, 정말 그렇게 보내시려는 것일 수 있으니 한 번 여쭌다
    const quit = async (t, sent) => { const s = t.trim().replace(/[.!]+$/, ''); return (HALT.test(s) || QUIT.test(s)) && !(sent && (await this.confirm(`${josa(s, '이라고/라고')} 보내 달라는 말씀이세요?`))); };
    let { who, text: body } = r;
    if (!who) {
      const a = await this.ask('누구에게 보낼까요? 이름을 말씀해 주세요.'), p = parse(a); if (await quit(a)) return say('네, 보내지 않았어요.');
      if (p?.do === 'send' && p.who) return this.#lettersBasic({ ...p, text: p.text ?? body, app: p.app ?? r.app }); who = a.replace(/[.!?]+$/, '').replace(/(한테|에게|께)?(요|이요)?$/, '').trim();
    }
    if (body == null) { const a = await this.ask(`${who}에게 뭐라고 보낼까요? 보낼 말만 그대로 말씀해 주세요.`); if (await quit(a, true)) return say('네, 보내지 않았어요.'); body = told(a); }
    for (;;) {
      let said = null; const ok = await this.#sure(`${body}, 이 글을 카카오톡에 담을까요? 받는 분은 직접 고르셔야 해요.`, (t) => { if (/^(네|예|응|그래|좋아|맞아)?(요)?[,\s]*(그렇게|이렇게|그대로)?\s?보내\s?(줘|줘요|주세요)?[.!]?$/.test(t.trim())) return { as: 'yes' }; if (!FIX(t) || /지\s?말/.test(t)) return null; const c = change(t, who, body); if (!c) return { say: '아직 담지 않았어요. 다시 읽어 드릴게요.' }; said = c; return { as: 'fix' }; });
      if (ok === true) break; if (ok !== 'fix') return say('네, 보내지 않았어요.');
      if (said.who) { who = said.who; body = said.text ?? body; continue; }
      const a = await this.ask(`아직 보내지 않았어요. ${who}에게 뭐라고 보낼까요? 보낼 말만 그대로 말씀해 주세요.`);
      if (await quit(a) || quick(a) === 'no') return say('네, 보내지 않았어요.'); if (quick(a) !== 'yes' && !/^((아까|원래)\s?(거|것|대로)|그대로|이대로)/.test(a.trim())) body = told(a);
    }
    await say(`카카오톡에서 받는 분을 고르는 화면이 열려요. ${josa(who, '을/를')} 찾아 고르고, 확인을 누르면 보내져요.`);
    if (await this.platform.share('com.kakao.talk', body)) return;
    if (!this.platform.outside?.sms) return say('이 휴대폰에 카카오톡이 없어서 열지 못했어요. 문자로 보내시려면 문자 앱 열어 줘라고 말씀해 주세요.');
    return (await this.confirm('이 휴대폰에 카카오톡이 없어요. 대신 문자로 보낼까요?')) ? this.#outside({ do: 'sms', who, num: null, text: body }, '') : say('네, 보내지 않았어요.');
  }
  /** 기기가 바로 할 수 있는 일. 말과 차례는 direct.js에 있고, 여기서는 말하기와 여쭙기를 빌려준다 */
  #direct(w) {
    const pf = this.platform, sp = this.speaker, n = this.stops, live = () => { if (this.stops !== n) throw new Cancelled(); };
    return direct.run({ pf, reader: sp.reader, live, ms: this.flipMs, say: (t) => { live(); return sp.say(t); }, present: (r) => { live(); return sp.present(r); }, confirm: (q) => this.confirm(q), settled: () => sp.settled(), leave: () => { this.out = true; }, home: () => pf.phone?.finish?.(), radio: async () => { const o = await outside.alike(this.#lend(), '라디오'); return o ? sp.present({ summary: `${josa(o, '을/를')} 열었어요.`, moved: true }) : undefined; } }, w);
  }
  /** AI를 이어도 못 하는 일. 말과 차례는 basic.js에 있고, 여기서는 말하기와 여쭙기를 빌려준다 */
  #cannot(r) {
    const pf = this.platform, say = (t) => this.speaker.say(t), open = (n) => this.#slowly(pf.openApp(n));
    return basic.go({ say, ask: (q, hint) => this.ask(q, { hint }), confirm: (q) => this.confirm(q), parse: (t) => alarms.parse(t, this.now()), alarms: (a) => this.#alarms(a), later: (t) => { this.queue.push({ text: t, at: this.now() }); },
      open: async (n) => { const x = (await open(n)) || (basic.ALSO[n] && (await open(basic.ALSO[n]))); return x ? this.speaker.present({ summary: `${josa(x, '을/를')} 열었어요.`, moved: true }) : say(`휴대폰에서 ${n} 앱을 찾지 못했어요. 다른 이름이면, 그 이름에 열어 줘를 붙여 말씀해 주세요.`); } }, r);
  }
  /** 전체판과 기본판이 무엇이 다른지 */
  async #edition() {
    const pf = this.platform, say = (t) => this.speaker.say(t), url = `${update.LIST.replace(/[^/]+$/, '')}install.html#android`, more = '전체판은 카카오톡과 문자를 읽고 답장하고, 다른 앱을 대신 눌러 드려요. 대신 휴대폰 설정에서 권한을 켜셔야 해요.';
    if (pf.full) return say(`지금 쓰시는 것이 말로 전체판이에요. ${more} 기본판은 그 두 가지가 빠진 대신 설치가 쉬워요.`);
    if (pf.lite) { await say(`전체판과 기본판은 안드로이드 휴대폰에 설치하는 말로예요. ${more} 기본판은 그 두 가지가 빠진 대신 설치가 쉬워요.`); return this.#toSite('install'); }
    if (pf.full !== false) return say(`전체판과 기본판은 안드로이드 휴대폰에 설치하는 말로예요. ${more} 기본판은 그 두 가지가 빠진 대신 설치가 쉬워요. 지금 쓰시는 말로에는 판이 따로 없어요.`);
    if (!(await this.confirm(`지금 쓰시는 것은 말로 기본판이에요. ${more} 기본판에 이어서 설치하셔도 설정은 그대로 남아요. 설치 방법을 열어 드릴까요?`))) return say('네, 필요하실 때 다시 말씀해 주세요.');
    await say('인터넷 앱에서 설치 방법이 열려요.'); return pf.openUrl(url);
  }

  // ── 카카오톡과 문자 ─────────────────────────
  async #needLetters() {
    const L = this.platform.messages;
    if (await L.ready()) return true;
    if (!(await this.confirm('카카오톡과 문자를 읽고 답장하려면, 휴대폰 설정에서 말로가 알림을 볼 수 있게 켜야 해요. 메시지는 이 휴대폰 안에서만 읽고 저장하지 않아요. 설정을 열어 드릴까요?'))) { await this.speaker.say('네, 필요하실 때 다시 말씀해 주세요.'); return false; }
    await this.speaker.say('알림 접근 화면이 열려요. 말로 스위치를 켜고, 허용할지 물으면 허용을 누르세요. 목록이 나오면 말로, 카카오톡과 문자 읽기를 먼저 누르세요. 다 되면 뒤로 가서 말로로 돌아오세요.');
    await L.openSettings();
    const stops = this.stops;
    for (let i = 0; i < 120; i++) { await wait(1000); if (this.stops !== stops) throw new Cancelled(); if (await L.ready()) { await wait(700); await this.speaker.say('잘 켜졌어요.'); return true; } }
    await this.speaker.say('아직 켜지지 않았어요. 스위치가 흐리거나 제한된 설정이라고 나오면, 휴대폰 설정의 말로 앱 정보에서 더보기, 제한된 설정 허용을 먼저 눌러 주세요.');
    return false;
  }
  async #letters(r, text) {
    const L = this.platform.messages;
    if (r.do === 'send' && r.app !== 'sms' && !(await L.ready()) && await this.platform.phone?.ready()) return this.#send(r); // 화면을 눌러 보낼 수 있으면 알림 권한은 없어도 된다
    if (r.do === 'send' && r.app === 'sms' && this.platform.outside?.sms && !(await L.ready())) return this.#outside({ do: 'sms', who: r.who, num: null, text: r.text }, ''); // 문자 화면에 써 드리는 데는 알림 권한이 필요 없다
    if (!(await this.#needLetters())) return;
    if (r.do !== 'read') return this.#send(r);
    const seen = (this.seen ??= new Map()), all = (await L.list()).filter((t) => !r.app || t.kind === r.app), name = r.app === 'sms' ? '문자' : r.app === 'kakao' ? '카카오톡' : '메시지';
    const end = (t) => t.items.at(-1).time, veil = ((await L.veiled?.()) ?? []).filter((t) => t.fresh && (!r.app || t.kind === r.app) && end(t) > (seen.get(t.id) ?? 0)).sort((a, b) => end(b) - end(a)); // 왔는데 휴대폰이 가린 것. 없다고 말하면 안 된다
    if (r.find === 'code') {
      const hit = all.flatMap((t) => t.items.filter((x) => x.from !== '나' && /인증|코드|OTP/i.test(x.text) && /\d{4,8}/.test(x.text)).map((x) => ({ t, x }))).sort((a, b) => b.x.time - a.x.time)[0];
      if (veil.length && end(veil[0]) > (hit?.x.time ?? 0)) return this.#veiled(veil); // 더 새것이 가려져 있으면, 읽을 수 있는 예전 인증번호를 새것처럼 읽지 않는다
      if (!hit) return this.speaker.say('인증번호가 든 문자를 찾지 못했어요. 요즘 휴대폰은 인증번호를 다른 앱에 보여 주지 않기도 해요. 그럴 때는 문자 앱에서 톡백으로 들어 주세요.');
      return this.speaker.present({ summary: { text: () => `${ago(hit.x.time, this.now())} 온 문자예요. ${hit.x.text}` }, details: ['인증번호는 누구에게도 알려 주지 마세요.'], private: true });
    }
    if (r.maybe && !match(all, r.who).length) r = { ...r, who: null };
    let list = r.who ? match(all, r.who) : all.filter((t) => t.items.some((x) => x.from !== '나') && t.fresh && t.items.filter((x) => x.from !== '나').at(-1).time > (seen.get(t.id) ?? 0));
    if (r.who && !list.length) { if (r.soft) return this.#route(text, 'unsure', 0.5); if (veil.length) return this.#veiled(veil, `${josa(r.who, '이/가')} 보낸 ${josa(name, '은/는')} 찾지 못했어요. 그런데 `); return this.speaker.say(`${josa(r.who, '이/가')} 보낸 ${josa(name, '을/를')} 찾지 못했어요. 저는 알림으로 온 것만 읽을 수 있어요.`); }
    if (!list.length && veil.length) return this.#veiled(veil);
    if (!list.length) {
      list = all.filter((t) => t.items.some((x) => x.from !== '나')).slice(0, 1);
      if (!list.length) return this.speaker.say(`새로 온 ${josa(name, '은/는')} 없어요. 저는 알림으로 온 것만 읽을 수 있어요.`);
      if (!(await this.confirm(`새로 온 ${josa(name, '은/는')} 없어요. 마지막에 온 것을 다시 읽어 드릴까요?`))) return this.speaker.say('네.');
    } else {
      const n = list.reduce((a, t) => a + Math.max(1, t.items.filter((x) => x.from !== '나' && x.time > (seen.get(t.id) ?? 0)).length), 0);
      const n0 = this.stops; if (!r.who) await this.speaker.say(list.length === 1 ? `새 ${josa(name, '이/가')} ${n}개 왔어요.` : `새 ${josa(name, '이/가')} ${list.length}곳에서 ${n}개 왔어요.`, { remember: false });
      if (this.stops !== n0) return;
    }
    list = list.slice(0, 8);
    if (list.every(hidden)) { for (const t of list) seen.set(t.id, t.items.at(-1).time); return this.speaker.say(`${list.map((t) => t.who).slice(0, 5).join(', ')}에게서 왔어요. 그런데 내용은 알림에 나오지 않아서 읽을 수 없어요. ${appName(list[0])} 설정의 알림에서 메시지 미리보기를 켜시면 읽어 드릴 수 있어요.`); }
    // 들려드린 것만 읽음으로 친다. "3분 전"은 들려드리는 순간의 때로 말한다
    const lines = list.map((t) => { const since = r.who && !t.fresh ? 0 : seen.get(t.id) ?? 0, at = t.items.at(-1).time; return { talk: t, text: () => tell(t, since, this.now()), done: () => seen.set(t.id, Math.max(at, seen.get(t.id) ?? 0)) }; });
    const p = this.speaker.present({ summary: lines[0], details: lines.slice(1), private: true, first: true });
    this.read = { talks: list, at: this.now() }; if (await p === 'stopped') return;
    const more = r.who ? [] : veil.filter((t) => end(t) > ((this.veils ??= new Map()).get(t.id) ?? 0)); if (more.length && !this.pending) return this.#veiled(more, '그리고 ');
    if (this.gate.trust?.how === 'company' && !this.toldWho) { this.toldWho = true; await this.speaker.say('누가 보냈는지만 들으시려면, 누가 보냈어라고 물어보세요.', { remember: false }); }
    if (this.speaker.length !== 'short' && !this.toldReply && list[0].canReply && !this.pending) { this.toldReply = true; await this.speaker.say('답장하시려면 답장해 줘라고 말씀하세요.', { remember: false }); }
  }
  /** 안드로이드 15부터는 휴대폰이 인증번호나 대표번호로 온 문자를 가려서 다른 앱에 보여 주지 않기도 한다. 온 것을 알리고, 그 대화를 열어 드린다. 가린 것을 몰래 읽지는 않는다 */
  async #veiled(l, lead = '') {
    const pf = this.platform, t = l[0], n = l.length, k = { sms: '문자', kakao: '카카오톡' }[t.kind] ?? '메시지', end = (x) => x.items.at(-1).time, say = (x, o) => this.speaker.say(x, o), rd = this.speaker.reader;
    this.veils ??= new Map(); for (const x of l) this.veils.set(x.id, end(x));
    if (!(await this.confirm(`${lead}${ago(end(t), this.now())} 온 ${josa(n > 1 ? `${k} ${n}개` : k, '은/는')} 휴대폰이 중요한 내용일 수 있다고 보고 가려 두어서, 저는 읽지 못해요. ${rd ? '열면 톡백이 소리 내어 읽어요. ' : ''}${n > 1 ? '가장 새로 온' : '그'} ${josa(k, '을/를')} 열까요?`))) return say('네.');
    this.seen.set(t.id, end(t));
    await say(rd ? '네, 열게요. 맨 아래에 있는 것이 새로 온 글이에요.' : `네, 열게요.${pf.phone && await pf.phone.ready() ? ' 열린 뒤에 저를 불러 지금 화면 읽어 줘라고 하시면 읽어 드려요.' : ''}`, { remember: false });
    if (await pf.messages.open(t.id)) return;
    const r = await pf.openApp?.(k).catch(() => null); return say(r ? `그 대화로 바로 가지는 못해서 ${r} 앱을 열었어요.` : `열지 못했어요. ${k === '메시지' ? '그' : k} 앱에서 직접 들어 주세요.`);
  }
  /** "이 문자 사기야?" 정해진 조언만 하지 않고, 그 문자를 보고 의심되는 점을 말한다. 보낸 분과 내용은 소리 내지 않는다 */
  async #scam({ of }) {
    const say = (t) => this.speaker.say(t), L = this.platform.messages, now = this.now(); if (of === 'call') return say(CALL);
    const GEN = `잘 모르는 번호로 온 문자의 주소는 누르지 마세요. 택배, 벌금, 부고처럼 급해 보여도 사기일 때가 많아요. ${ASK1394}`;
    if (this.platform.peek && (this.platform.peek.up() || !L || !(await L.ready())) && await this.#peek({ do: 'scam', tail: GEN })) return; // 측면 버튼으로 부르셨으면 보고 계신 글이 "이 문자"다
    if (!L || !(await L.ready())) return say(this.platform.full === false ? `말로 기본판이라 온 문자를 바로 보지 못해요. 그 글을 길게 눌러 공유하고 말로를 고르시면, 의심되는 점을 말씀드려요. ${GEN}` : GEN);
    const last = (t) => t.items.filter((x) => x.from !== '나').at(-1), ok = (t) => (!of || t.kind === of) && !!last(t), read = this.read && now - (this.read.at ?? 0) < 600000 && this.read.talks.length === 1 ? this.read.talks[0] : null;
    const l = (await L.list()).filter(ok).sort((a, b) => last(b).time - last(a).time), t = read && ok(read) ? l.find((x) => x.id === read.id) ?? read : l[0]; // 방금 들으신 것이 먼저다
    const name = (k) => (k === 'sms' ? '문자' : k === 'kakao' ? '카카오톡' : '메시지'), v = read ? null : ((await L.veiled?.()) ?? []).filter((x) => x.fresh && (!of || x.kind === of)).sort((a, b) => b.items.at(-1).time - a.items.at(-1).time)[0];
    if (v && v.items.at(-1).time > (t ? last(t).time : 0)) return say(`${ago(v.items.at(-1).time, now)} 온 ${josa(name(v.kind), '은/는')} 휴대폰이 내용을 가려 두어서 보지 못했어요. ${GEN}`);
    if (!t) return say(`알림으로 온 ${josa(name(of), '이/가')} 없어서 보지 못했어요. ${GEN}`);
    if (hidden(t)) return say(`온 ${name(t.kind)}의 내용이 알림에 나오지 않아서 보지 못했어요. ${GEN}`);
    const end = last(t).time; return say(verdict(t.items.filter((x) => x.from !== '나' && end - x.time < 600000).slice(-4).map((x) => x.text).join('\n'), ago(end, now), name(t.kind)));
  }
  /** 받는 사람과 내용을 소리로 확인하고 나서만 보낸다 */
  async #send(r) {
    const L = this.platform.messages, say = (t) => this.speaker.say(t); const all = (await L.ready()) ? await L.list() : [];
    let talk = null, who = r.who;
    if (r.do === 'send' && !who) {
      const a = await this.ask('누구에게 보낼까요? 이름을 말씀해 주세요.'), p = parse(a); if (p?.do === 'send' && p.who) return this.#send({ ...p, app: p.app ?? r.app });
      who = a.replace(/[.!?]+$/, '').replace(/\s?(한테|에게|께)\s?(좀\s?)?(보내|전해|해)\s?(줘|줘요|주세요)?$/, '').replace(/(한테|에게|께)?(요|이요)?$/, '').trim();
    }
    if (r.do === 'reply') {
      const dk = this.speaker.deck, near = [...new Set((dk?.items ?? []).map((x) => x.talk?.who).filter(Boolean))], lost = this.speaker.reader && near.length > 1 && !dk.moved; // 화면 낭독기로 여러 분 것을 한꺼번에 올렸으면 어느 것을 듣고 계신지 모른다
      talk = lost ? null : dk?.items[dk.at]?.talk ?? (this.read?.talks.length === 1 ? this.read.talks[0] : null);
      if (!talk) { who = await this.ask(lost ? `누구에게 답장할까요? ${near.slice(0, 5).join(', ')} 가운데 이름을 말씀해 주세요.` : '누구에게 답장할까요? 이름을 말씀해 주세요.'); who = who.replace(/(한테|에게|께)?(요|이요)?$/, '').trim(); }
      else who = talk.who;
    }
    if (!talk) {
      const c = match(all.filter((t) => (!r.app || t.kind === r.app)), who);
      if (c.length > 1 && !c.every((t) => t.who === c[0].who)) {
        const pick = match(c, await this.ask(`비슷한 이름이 있어요. ${c.slice(0, 3).map((t) => t.who).join(', ')} 가운데 누구인가요?`).then((x) => x.replace(/^(네|응|예)[,.]?\s/, '').replace(/(한테|에게|께)?\s?(요|이요|이에요|예요)?[.!?]?$/, ''))); if (pick.length !== 1) return say('누구인지 정하지 못해서 보내지 않았어요.'); talk = pick[0];
      } else talk = c[0] ?? null;
    }
    const how = talk ? appName(talk) : r.app === 'sms' ? '문자' : '카카오톡', to = talk?.who ?? who;
    if (!talk && r.app === 'sms' && r.do === 'send' && this.platform.outside?.sms) return this.#outside({ do: 'sms', who, num: null, text: r.text }, ''); // 온 문자가 없어도, 받는 분을 고르시면 써 드린다
    if (!talk && r.app === 'sms') return say(`${josa(who, '이/가')} 보낸 문자가 알림에 있어야 답장할 수 있어요. 카카오톡으로는 먼저 보낼 수 있어요.`);
    const heard = r.text ?? (await this.ask(`${to}${talk?.group ? ' 방' : ''}에 뭐라고 보낼까요? 보낼 말만 그대로 말씀해 주세요.`.replace(/^(.*)에 뭐라고/, talk?.group ? '$1에 뭐라고' : '$1에게 뭐라고')));
    if (!r.text && /^(안\s?(할래|보낼래|할게|보낼게)|됐어|취소할래|취소해\s?줘|나중에\s?(할게|보낼게)|하지\s?마)(요)?[.!]?$/.test(heard.trim()) && !(await this.confirm(`${josa(heard.trim().replace(/[.!]$/, ''), '이라고/라고')} 보내 달라는 말씀이세요?`))) return say('네, 보내지 않았어요.');
    let body = r.text ?? told(heard); // "지금 간다고 해"는 "지금 간다"로
    if (!talk?.canReply && this.platform.trial) return say(this.platform.trial.friend);
    if (!talk?.canReply && !(await this.#needPhone())) return;
    for (;;) {
      let said = null; const ok = await this.#sure(`${talk?.group ? `여러 명이 있는 ${to} 방에` : `${to}에게`} ${how === '문자' ? '문자로' : `${how}으로`}, ${body}, 이렇게 보낼까요?`, (t) => { if (!FIX(t) || /지\s?말/.test(t)) return null; const c = change(t, to, body); if (!c) return { say: '아직 안 보냈어요. 다시 읽어 드릴게요.' }; said = c; return { as: 'fix' }; });
      if (ok === true) break; if (ok !== 'fix') return say('네, 보내지 않았어요.');
      // 받는 분을 바꾸셨으면 처음부터 다시 여쭌다. 내용은 끼워 맞춰 짐작하지 않고 새로 듣는다
      if (said.who) return this.#send({ do: 'send', who: said.who, text: said.text, app: r.app });
      const a = await this.ask(`아직 안 보냈어요. ${to}${talk?.group ? ' 방에' : '에게'} 뭐라고 보낼까요? 보낼 말만 그대로 말씀해 주세요.`);
      if (HALT.test(a) && !/^(잠깐|잠시|기다려)/.test(a.trim()) || /^(아니(요|오|야)?\s?|그냥\s?)?(아니(요|오|야)?|아뇨|싫어|안\s?(보내|해)|취소\S*)(요)?[.!]?$/.test(a.trim())) return say('네, 보내지 않았어요.');
      if (/^(네|예|응|그래|맞아)?(요)?[,\s]*((아까|원래)\s?(거|것|그거|대로)?|그대로|이대로)?(로)?\s?(보내|해)?\s?(줘|줘요|주세요)?[.!]?$/.test(a.trim())) continue; // 원래 글로 다시 여쭌다
      body = told(a);
    }
    const n = this.stops, check = () => { if (this.stops !== n) throw new Cancelled(); }; // 답장이 안 되어 다른 길로 가는 동안의 그만도 그만이다
    if (talk?.canReply) { try { await L.reply(talk.id, body); this.platform.signal('done'); return say(`${to}${talk.group ? ' 방에' : '에게'} 보냈어요.${this.platform.trial?.sent ?? ''}`); } catch (e) { this.platform.log?.(String(e)); if (talk.kind !== 'kakao') return say('답장할 수 있는 시간이 지났어요. 보내지 못했어요.'); check(); if (!(await this.#needPhone())) return; check(); } }
    if (talk && talk.kind !== 'kakao') return say('이 문자에는 답장할 수 없게 되어 있어요. 보내지 않았어요.');
    this.#state('working', '카카오톡을 열고 있어요'); await this.speaker.say('카카오톡을 열어서 보낼게요. 잠깐만 기다려 주세요.', { remember: false, show: false });
    check();
    let x; try { x = await kakaoSend(this.platform.phone, to, body, { check, press: () => { this.pressed = true; } }); }
    catch (e) { if (this.pressed) return say('도중에 멈췄어요. 보내졌는지 확실하지 않으니 카카오톡에서 한 번 확인해 주세요.'); throw e; }
    finally { this.pressed = false; await this.platform.phone.finish?.(); }
    if (x.ok) { this.platform.signal('done'); return say(`${to}에게 보냈어요.`); }
    this.platform.signal('error');
    return say(x.ok === null ? '보내기를 눌렀는데, 잘 갔는지는 확인하지 못했어요. 카카오톡에서 한 번 확인해 주세요.'
      : { noapp: '이 휴대폰에 카카오톡이 없어서 보내지 못했어요.', many: `${josa(to, '이라는/라는')} 이름이 여럿이라 보내지 않았어요. 카카오톡에 저장된 이름을 다르게 바꾸시면 보낼 수 있어요.`,
        none: x.near?.length ? `${josa(to, '이라는/라는')} 이름은 없어요. 비슷한 이름으로 ${josa(x.near.join(', '), '이/가')} 있어요. 그 이름으로 다시 말씀해 주세요.` : `카카오톡 친구 가운데 ${josa(to, '이라는/라는')} 이름을 찾지 못해서 보내지 않았어요. 카카오톡에 저장된 이름으로 말씀해 주세요.` }[x.why] ?? '카카오톡 화면이 제가 아는 모양과 달라서, 보내지 않고 멈췄어요.');
  }

  /** AI가 시킨 보내기도 똑같이 사람에게 확인받는다 */
  async #sendFor(who, text) { await this.#send({ do: 'send', who, text, app: null }); const said = this.speaker.last?.text ?? ''; if (this.askedRing?.letter && /보냈어요/.test(said)) this.askedRing = null; /* 보낼 말이었다 */ return said; }

  // ── 때맞춰 알려 드리기 ─────────────────────
  /** 휴대폰에 정말 걸려 있는 것만 본다. 따로 적어 둔 목록을 믿으면 이미 울린 것이 또 울리거나, 없는 것을 있다고 말하게 된다 */
  async #alarmList() { const r = await this.platform.alarms.list(); return { ...r, l: (r?.list ?? []).map((a) => ({ ...a, every: a.every == null ? null : /^\d$/.test(a.every) ? Number(a.every) : a.every })).sort((a, b) => a.at - b.at) }; }
  async #alarms(r, text = '') {
    const say = (t) => this.speaker.say(t), now = this.now(), pf = this.platform, bell = /알람|모닝콜/.test(text), clock = bell && !!pf.outside?.nextAlarm; if (bell && !r.do) r = { ...r, bell };
    if (!pf.alarms) return say(`여기서는 때맞춰 알려 드리지 못해요. ${pf.trial || pf.lite ? '안드로이드 휴대폰에 설치한' : '휴대폰'} 말로에서 할 수 있어요. 급하시면 휴대폰의 시계 앱에서 알람을 맞춰 주세요.`);
    if (r.do === 'tell') return say(r.say);
    if (r.do === 'loud') { await pf.alarms.loud(r.on); return say(r.on ? '네, 휴대폰이 잠겨 있어도 알림 내용을 바로 읽을게요. 옆 사람이 들을 수 있어요.' : '네, 휴대폰이 잠겨 있으면 알림이 왔다고만 할게요.'); }
    const { l } = await this.#alarmList();
    if (!r.do && /^((이거|그거|이것|그것)\s)?(다시(\s?한\s?번(\s?만)?(\s?더)?)?|또(\s?한\s?번(\s?더)?)?|한\s?번\s?(만\s?)?더(\s?다시)?)\s알림이에요\.$/.test(r.say ?? '')) { // "10분 뒤에 다시 알려 줘". 방금 울린 것을 이어받는다
      const last = ((await pf.alarms.rang?.()) ?? (this.rang ? [this.rang] : [])).filter((x) => now - x.at < 3600000 && (x.run || x.say && !/^알려 달라고 하신/.test(x.say))), same = (x) => x.run ?? alarms.core(x.say), one = [...new Map(last.map((x) => [same(x), x])).values()];
      if (one.length === 1) r = { ...r, say: one[0].run ? '' : one[0].say, run: one[0].run ?? null, more: true };
      else r = { ...r, ...alarms.phrase((await this.ask('무엇을 알려 드릴까요? 약 먹으라고처럼 말씀해 주세요.')).replace(/\s?(알려|해)\s?(줘|줘요|주세요)[.!]?$/, '').trim()) };
    }
    const up = /^(list|move|drop)$/.test(r.do ?? '') ? await outside.upcoming(pf, now) : ''; if (r.do === 'list' && (up || clock) && !l.length) return say(`말로에 맞춰 둔 알림은 없어요. ${up || '시계 앱에도 울릴 알람이 없어요.'}`);
    if (r.do === 'list') return l.length ? this.speaker.present({ first: true, summary: `맞춰 둔 알림이 ${l.length}개 있어요. 첫 번째, ${alarms.label(l[0], now)} 알려 드려요.`, details: l.slice(1).map((a) => `${alarms.label(a, now)} 알려 드려요.`).concat(up || []) }) : say('맞춰 둔 알림이 없어요. 매일 아침 8시에 날씨 알려 줘처럼 말씀해 보세요.');
    if (clock && (r.do === 'move' || r.do === 'drop') && (up || !l.length) && !alarms.hits(l, r, now).length) return outside.clocks(this.#lend(), r.do === 'move' ? '바꿀' : '지울', !l.length, up);
    if (r.do === 'move') {
      if (!l.length) return say('말로에 맞춰 둔 알림이 없어요.');
      let hit = alarms.hits(l, { text: r.text }, now); if (!hit.length && l.length === 1) hit = l;
      if (r.dated) { hit = hit.filter((a) => a.every == null); if (!hit.length) return say(alarms.ONEDAY.say); }
      hit = [...hit].sort((a, b) => (a.every == null) - (b.every == null) || new Date(a.at).getHours() * 60 + new Date(a.at).getMinutes() - new Date(b.at).getHours() * 60 - new Date(b.at).getMinutes()); // 되풀이는 하루의 차례대로 아침 것부터 여쭌다
      if (!hit.length) return say('어느 알림인지 찾지 못했어요. 맞춰 둔 알림 알려 줘라고 하시면 하나씩 읽어 드려요.');
      if (!hit.some((a) => alarms.moved(a, r, now, true))) return say('언제로 바꿀지 알아듣지 못했어요. 약 알림 아침 9시로 바꿔 줘처럼 말씀해 주세요.');
      const no = []; for (const a of hit) {
        const to = alarms.moved(a, r, now, true), x = { ...a, ...to }; if (!to || to.at <= now) { no.push(`${alarms.label(a, now)} 알려 드리는 알림은 ${to ? '그 시각이 이미 지나서' : '날이 바뀌어서'} 옮기지 못했어요.`); continue; }
        if (!(await this.confirm(`${alarms.label(a, now)} 알려 드리는 알림을 ${josa(alarms.when(x, now), '으로/로')} 바꿀까요?`))) continue;
        await this.#putAlarm(x, now); if (to.left) await this.#putAlarm({ ...a, every: null }, now); await pf.alarms.drop([a.id]); // 새로 건 다음에 지운다. 도중에 잘못돼도 약 알림이 사라지지 않는다
        const first = alarms.when({ at: x.at, every: null }, now).replace(/\s(오전|오후|낮|밤|새벽|아침|저녁).*$/, ''), late = x.every != null && x.at !== alarms.next(new Date(now).setHours(new Date(x.at).getHours(), new Date(x.at).getMinutes(), 0, 0), x.every, now);
        return say(`바꿨어요. ${alarms.when(x, now)}에 알려 드릴게요.${to.left ? ` 오늘 것은 ${alarms.when({ at: a.at, every: null }, now).replace(/^오늘\s/, '')}에 그대로 한 번 울려요.` : late ? ` ${first}부터예요.` : ''}`);
      }
      return say(no.length === hit.length ? `${no.join(' ')} 언제로 바꿀지 다시 말씀해 주세요.` : `네, 그대로 둘게요.${no.length ? ` ${no.join(' ')}` : ''}`);
    }
    if (r.do === 'drop') {
      let hit = alarms.hits(l, r, now);
      if (!l.length) return say('말로에 맞춰 둔 알림이 없어요.'); 
      if (!hit.length) { // 못 찾은 것을 없다고 하면, 끊은 약의 알림이 계속 울린다
        if (l.length === 1) hit = l; else { if (!(await this.confirm(`딱 맞는 알림을 찾지 못했어요. 맞춰 둔 알림이 ${l.length}개 있는데, 하나씩 읽어 드릴 테니 지울 것을 고르시겠어요?`))) return say('네, 그대로 둘게요.'); hit = l; }
      }
      if (hit.length > 1 && !r.all) { // 여럿이면 하나씩 읽어 드리고 고르시게 한다
        const pick = []; for (const a of hit) if (await this.confirm(`${alarms.label(a, now)} 알려 드리는 알림을 지울까요?`)) pick.push(a.id);
        if (!pick.length) return say(`네, 그대로 둘게요.${clock ? ' 시계 앱의 알람을 지우시려면 시계 앱 열어 줘라고 하세요.' : ''}`); await pf.alarms.drop(pick); return say(`${pick.length}개를 지웠어요.`);
      }
      if (!(await this.confirm(hit.length === 1 ? `${alarms.label(hit[0], now)} 알려 드리는 알림을 지울까요?` : `알림 ${hit.length}개를 모두 지울까요?`))) return say('네, 그대로 둘게요.');
      await pf.alarms.drop(hit.map((a) => a.id)); return say('지웠어요.');
    }
    let o = await this.#setAlarm(r.daily ? { ...r, every: 'day' } : r); if (o.no && r.daily) o = await this.#setAlarm(r); // 약은 날마다인지 먼저 여쭙는다
    await say(o.text);
    if (o.done && o.exact === false && !(await pf.store.get('alarm.exact'))) {
      await pf.store.set('alarm.exact', true); await this.speaker.settled();
      if (await this.confirm('제시간에 울리게 하는 권한을 켤까요?')) { await say('설정 화면이 열리면 스위치를 켜고 뒤로 가세요. 알림은 이미 맞춰 뒀어요.'); await pf.alarms.grant(); }
    }
    return undefined;
  }
  /** 여쭙고 하나 맞춘다. 휴대폰에 정말 걸린 뒤에만 맞췄다고 한다 */
  /** sure: 앞에서 벌써 그러라고 하셨다 */
  async #setAlarm(r, sure = false) {
    const again = () => { if (r.every != null && r.at <= this.now()) r.at = alarms.next(r.at, r.every, this.now()); }; again(); // 되풀이는 여쭙는 사이 때가 지나도 다음 때부터 울린다
    const pf = this.platform, now = this.now(), due = () => `지금이 알려 달라고 하신 시간이에요. ${r.run ? '' : r.say}`.trim();
    const w = !pf.messages && r.run?.match(/^(카카오톡|문자|메시지) 읽어 줘$/)?.[1]; if (w) r = { ...r, run: null, say: `${w} 확인하라고 하셨어요.`, lead: `말로 기본판은 온 ${josa(w, '을/를')} 읽지 못해요. 대신 ` }; // 그때 가서 못 할 일을 약속하지 않는다
    if (r.every == null && r.at <= now + 3000) return { text: due() }; // 하던 일을 기다리는 동안 때가 됐다
    const { l } = await this.#alarmList(), same = l.find((a) => String(a.every) === String(r.every ?? null) && alarms.core(a.say) === alarms.core(r.say) && (a.run ?? null) === (r.run ?? null) && Math.abs(a.at - r.at) < 60000);
    if (same) return { text: `${alarms.label(same, now)} 알려 드리는 알림은 이미 맞춰져 있어요.` };
    if (l.length >= 20) return { text: '알림은 스무 개까지 맞출 수 있어요. 필요 없는 것을 먼저 지워 주세요.' };
    // 되풀이를 알아듣지 못했을 때 귀로 알아채시게 한다. 첫날만 울리고 다음 날부터 약을 거르시면 안 된다
    const once = r.every == null && r.at - now > 2 * 3600000 && (r.wake || /약|인슐린|혈압|혈당/.test(r.say ?? '')) ? '한 번만 울리는 알림이에요. ' : '';
    const at0 = (t) => t.replace(/^.*말고\s/, '').replace(LEAD, '').replace(/\s?맞아(요)?[.!]?$/, '').replace(/\s?(으로|로|에)?\s?(바꿔|해|맞춰|알려|깨워)?\s?(줘|줘요|주세요)?[.!]?$/, '');
    for (let said = ''; !sure;) {
      const bell = outside.bell(r, now, pf), lead = r.lead ?? (bell === 'far' ? outside.FAR : once); // 깨우는 알람은 끄실 때까지 울리는 시계 앱에 맞춘다
      const ok = await this.#sure(bell === true ? `휴대폰 시계 앱에 ${alarms.when(r, now)} 알람을 맞출까요?` : `${lead}${alarms.label(r, now)} ${r.more ? '한 번 더 ' : ''}${r.wake ? '깨워' : '알려'} 드릴까요?${r.wake || r.bell ? ' 알람처럼 계속 울리지 않고, 알림 소리가 한 번 나요.' : ''}`, (t) => { const n = /시/.test(t) && alarms.moved(r, { to: at0(t), shift: 0 }, now), f = n && n.at > this.now() ? { as: 'fix' } : /시/.test(t) ? FIX(t) : null; if (f) said = t; return f; });
      if (ok === true && bell === true) { const x = await outside.ring(pf, r, this.now(), this.clockMs); if (x) return { done: true, text: x }; r = { ...r, plain: true, lead: outside.MISS }; continue; }
      if (ok === true) break;
      if (ok === 'fix') { // "아니 아홉 시로". 새 시각을 다시 확인받는다
        const n = alarms.moved(r, { to: at0(said), shift: 0 }, now);
        if (n && n.at > this.now()) { r = { ...r, ...n, lead: null }; continue; }
      }
      return { no: true, text: '네, 맞추지 않았어요. 시간이 다르면 오전이나 오후를 붙여서 다시 말씀해 주세요.' };
    }
    again(); if (r.at <= this.now()) return { text: due() };
    const at = alarms.when(r, now), o = await this.#putAlarm(r, now);
    if (o?.allowed === false) return { done: true, text: '시간은 맞췄는데, 말로의 알림이 꺼져 있어서 소리가 나지 않아요. 휴대폰 설정의 말로 앱 정보에서 알림을 켜 주세요.' };
    const first = r.say && !(await pf.store.get('alarm.told')); if (first) await pf.store.set('alarm.told', true);
    return { done: true, exact: o?.exact, text: `네, ${at}에 알림으로 알려 드릴게요.${o?.exact === false ? ' 휴대폰이 쉬고 있으면 한 시간까지 늦을 수 있어요. 꼭 맞춰야 하는 약은 휴대폰 알람도 함께 쓰세요.' : ''}${outside.hushed(o?.ringer)}${first ? ' 휴대폰이 잠겨 있어도 내용을 읽어요. 싫으시면, 잠겨 있으면 알림 읽지 마라고 하세요.' : ''}` };
  }
  /** 휴대폰에 건다. 잠긴 화면에서도 읽을 수 있게 때와 할 일을 글로 함께 넘긴다 */
  #putAlarm(r, now) {
    const at = alarms.when(r, now), d = new Date(r.at), full = r.every == null ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${at.replace(/^(오늘|내일|모레|\d+월 \d+일)\s?/, '')}` : at;
    return this.platform.alarms.add({ at: r.at, every: r.every == null ? null : String(r.every), run: r.run ?? null, say: r.say ?? '', when: full, hide: memory.secret(r.say ?? ''), title: r.run ? `${josa(alarms.what(r), '을/를')} 들으실 시간이에요. 두 번 탭하면 읽어 드려요.` : r.say || '알려 달라고 하신 시간이에요.' });
  }
  /** 온 알림을 누르셨을 때. 다른 일을 하는 중이면 끝나고 알린다 */
  async alarm(a) {
    this.rang = { at: this.now(), run: a?.run ?? null, say: a?.say ?? '' };
    const q = a?.run ? { text: a.run, at: this.now() } : { say: a?.say || '알려 달라고 하신 시간이에요.' };
    this.queue.push(q); this.#drain();
  }
  /** 하던 일이 끝나면, 기다리던 부탁을 차례로 한다 */
  #drain() {
    if (this.askedRing && !this.agent) { const a = this.askedRing; this.askedRing = null; if (!this.queue.some((x) => x.text === a.text)) this.queue.push(a); }
    if (!this.queue.length || this.busy || this.pending || this.agent || this.speaker.hush) return; // 소리를 막아 둔 틈에 꺼내면 알림이 말없이 사라진다
    setTimeout(async () => { await this.speaker.settled(); /* 앞의 답을 다 들으신 뒤에 꺼낸다 */ if (this.speaker.hush || this.busy || this.pending || this.agent || !this.queue.length) return; const q = this.queue.shift(); if (q.show) await this.#guard(() => this.speaker.present(q.show)); else if (q.say) await this.#guard(() => this.speaker.say(q.say)); else if (q.do) await q.do(); else await this.hear(q.text, undefined, { later: true, at: q.at }); this.#drain(); }, 0);
  }

  // ── 기억하기 ──────────────────────────────
  async setAbout(t) { this.about = t; await this.platform.store.set('about', t); if (this.worker) this.worker.about = t; this.emit({ type: 'settings' }); }
  async #memory({ do: what, text, hit }) {
    const l = memory.lines(this.about);
    if (hit) return this.speaker.present({ summary: hit.length > 1 ? `적어 두신 것이 ${hit.length}가지 있어요.` : `적어 두신 것은, ${hit[0]}.`, details: hit.length > 1 ? hit : [], private: hit.some(isHealth) }); // "뭐 사야 된다고 했지"
    const plates = await this.#boards(), ways = [this.recipes.list.length && `해 보신 일을 빨리 하려고, 앱에서 누른 버튼 순서도 ${this.recipes.list.length}개 기억하고 있어요.`, plates.length && `가전 버튼판도 ${plates.length}개 있어요. ${josa(plates.map((b) => b.name).join(', '), '이에요/예요')}.`].filter(Boolean).join(' ');
    if (what === 'list') return l.length ? this.speaker.present({ summary: `${l.length}가지를 기억하고 있어요.`, details: ways ? [...l, ways] : l, private: true }) : this.speaker.say(ways ? `말씀해 주신 것은 아직 없어요. ${ways}` : '아직 기억해 둔 것이 없어요. 기차는 늘 창가 자리로 기억해 줘처럼 말씀해 보세요.');
    if (what === 'clear') {
      if (!l.length && !this.recipes.list.length && !plates.length) return this.speaker.say('기억해 둔 것이 없어요.');
      if (!(await this.confirm('기억해 둔 것을 모두 지울까요?'))) return this.speaker.say('네, 그대로 둘게요.');
      await this.setAbout(''); await this.recipes.forget(); await this.platform.store.set('boards', null); this.pad = null; if (this.worker) this.worker.history = []; return this.speaker.say('모두 지웠어요.');
    }
    if (what === 'drop') {
      const key = (s) => s.replace(/[\s.,]/g, ''), hit = l.filter((x) => key(x).includes(key(text)));
      if (!hit.length) return this.speaker.say('그런 내용은 기억해 두지 않았어요. 기억한 것 알려 줘라고 하시면 읽어 드려요.');
      await this.setAbout(l.filter((x) => !hit.includes(x)).join('\n')); return this.speaker.say(`지웠어요. ${hit.join('. ')}`);
    }
    if (what === 'what') return this.speaker.say('무엇을 기억할지 내용을 같이 말씀해 주세요. 기차는 늘 창가 자리로 기억해 줘처럼요.');
    text = memory.dated(text, this.now());
    if (memory.secret(text)) return this.speaker.say('번호나 비밀번호 같은 것은 안전하지 않아서 기억해 두지 않아요.');
    if (l.includes(text)) return this.speaker.say('이미 기억하고 있어요.');
    if (l.length >= 30) return this.speaker.say('기억할 자리가 다 찼어요. 기억한 것 알려 줘라고 하신 뒤, 필요 없는 것을 지워 주세요.');
    await this.setAbout([...l, text].join('\n')); return this.speaker.say(`네, 기억할게요. ${text}${this.platform.trial ? ' 체험판이라 이 화면을 닫으면 잊어요.' : ''}`);
  }
  /** AI가 기억하자고 할 때는 먼저 여쭌다 */
  async #remember(text) {
    text = text.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!text || memory.secret(text)) return '기억하지 않았습니다. 번호나 개인정보는 기억할 수 없습니다.';
    if (memory.lines(this.about).includes(text)) return '이미 기억하고 있습니다.';
    if (!(await this.confirm(`${text}. 이렇게 기억해 둘까요?`))) return '사용자가 기억하지 말라고 했습니다.';
    await this.setAbout([...memory.lines(this.about), text].join('\n')); return '기억했습니다.';
  }

  /** 찾아야 아는 것을 AI 없이 물으셨다. 연결부터 권하지 않고, 찾은 화면을 열어 드릴지 여쭌다 */
  async #hunt(q) {
    const pf = this.platform, say = (t) => this.speaker.say(t);
    if (!(await this.confirm(`AI를 연결하시면 제가 찾아서 읽어 드려요. 지금은 네이버에서 ${josa(q, '을/를')} 찾은 화면을 열어 드릴 수 있어요. 열까요?`))) return say('네, 열지 않을게요. AI를 연결하시려면 AI 연결해 줘라고 하세요.');
    await say(pf.pc ? '네이버 화면이 열려요. 열린 뒤에 저를 부르고 지금 창 읽어 줘라고 하시면 읽어 드려요.' : '네이버 화면이 열려요.');
    try { await pf.openUrl(lite.naver(q).url); if (this.worker) this.worker.away = true; } catch (e) { pf.log?.(String(e)); return say('인터넷 앱을 열지 못했어요.'); }
  }
  /** "카카오택시 불러 줘": AI 없이는 앱까지만 연다. 가실 곳을 고르고 부르는 일은 그 앱에서 하신다 */
  async #ride(name) {
    const r = await this.#slowly(this.platform.openApp(name));
    if (!r) return this.speaker.say(`${josa(name, '이라는/라는')} 앱을 찾지 못했어요. 장애인 콜택시는 장애인 콜택시 불러 줘라고 하시면 전화 화면을 열어 드려요.`);
    return this.speaker.present({ summary: `${josa(r, '을/를')} 열었어요. 가실 곳을 고르고 부르는 일은 그 앱에서 직접 하셔야 해요.`, moved: true });
  }

  async #task(text, resume = false) {
    const n = this.stops;
    if (this.platform.trial) return this.speaker.say(this.platform.trial.task);
    // 말끝과 사투리만 다른 부탁이면 고친 말로 한 번 더 길을 찾는다. 그래도 길이 없으면 하신 말씀 그대로 AI에게 맡긴다
    const again = this.mend?.to === text ? this.mend : null, better = !again && !resume && said(text); this.mend = null;
    if (better && (!this.ai || known(better))) { this.mend = { to: better, of: text }; this.queue.unshift({ text: better, at: this.now() }); return; }
    const heard = text; if (again) text = again.of;
    if (!this.ai) {
      const ride = outside.ride(heard, this.platform); if (ride) return this.#ride(ride);
      const q = !resume && outside.hunts(this.platform) ? lite.find(heard) : null; if (q) return this.#hunt(q);
      const web = this.platform.lite, yes = await this.confirm(web ? lite.link(this.toldLink) : '이 일은 AI를 연결해야 할 수 있어요. 지금 연결할까요?'); if (web) this.toldLink = true;
      if (!yes && web) { const l = lite.instead(text); return l ? this.#web(l) : this.speaker.say('네. 시간과 날씨는 지금도 알려 드릴 수 있어요.'); }
      if (!yes) return this.speaker.say(`네. ${josa(basic.free(this.platform), '은/는')} 지금도 해 드릴 수 있어요.`);
      await this.#connect(text);
      if (!this.ai) return;
    }
    if (this.platform.phone) this.phoneOk = await this.platform.phone.ready();
    const over = !this.phoneOk && !!this.platform.peek?.up() && /화면|여기|이\s?(앱|글|페이지|창)|이거|이것/.test(text); // 측면 버튼으로 부르셨고, 보고 계신 화면 이야기다. 접근성 없이 읽는다
    if (this.platform.phone && !this.phoneOk && !over && (this.platform.pc ? /프로그램|창|문서|파일|폴더|엑셀|한글|워드|톡|메일|앱|열어|눌러|저장/ : /앱|톡|켜|꺼|열|코레일|씽큐|쿠팡|배달/).test(text)) { if (!(await this.#needPhone())) return; }
    this.worker ??= new Agent({
      ai: this.ai, platform: this.#agentPlatform(), services: this.services, now: this.now, about: this.about,
      ui: { progress: (t) => this.#progress(t), ask: (q, l) => this.ask(q, { hint: (l ?? []).map((x) => x.replace(/\s*,\s*/g, ' ').trim()).filter(Boolean).join(', ') }), remember: (t) => this.#remember(t),
        alarm: this.platform.alarms && (async (a) => { const r = alarms.made(a, this.now()); if (!r) return '때가 맞지 않습니다. time은 지금보다 뒤의 YYYY-MM-DD HH:mm 이어야 합니다.'; const same = (q, asked) => q?.text && alarms.twin(alarms.parse(q.text, q.at), r, asked); if (same(this.askedRing, true)) this.askedRing = null; this.queue = this.queue.filter((q) => !same(q)); /* 같은 것을 두 번 여쭙지 않는다 */ const o = await this.#setAlarm(r); return o.done ? `${/확인하지 못했어요/.test(o.text) ? '맞춰 달라고는 했지만 확인하지 못했습니다' : '알림을 맞췄습니다'}. 사용자에게 이렇게 전하세요: ${o.text}` : `알림을 맞추지 않았습니다. ${o.text}`; }), confirm: (q) => this.confirm(q), handoff: (w, where, spot) => this.#handoff(w, where, spot),
        message: (who, t) => this.#sendFor(who, t), outside: (a, permit) => outside.asked(this.#lend(), a, permit),
        look: async () => (this.paper && this.now() - this.paper.at < 600000 ? this.paper : await this.#look())?.lines ?? null },
    });
    this.worker.ai = this.ai; this.worker.platform = this.#agentPlatform();
    if (this.shot && this.shot.by === this.ai.provider && this.now() - this.shot.at < 600000) { const { image } = this.shot; this.worker.showed(this.shot.talk); this.worker.platform.shot = async (q) => photo.words(await this.ai.chat(photo.messages(image, q), null, { deny: true })); } // 보내도 된다고 하신 그 AI에게만, 방금 보신 사진 이야기를 이어 준다
    this.lastSpoke = Date.now(); this.lastProgress = null;
    this.#state('working', '일하고 있어요');
    await this.speaker.say('네, 해 볼게요.', { remember: false, show: false });
    if (this.stops !== n) throw new Cancelled(); // 시작하기도 전에 멈추셨다
    this.agent = this.worker; this.lastSpoke = Date.now(); this.early = true; // 무엇을 하는지는 2초 뒤에 바로 말씀드리고, 그다음부터 9초마다 말씀드린다
    const first = setTimeout(() => { if (this.agent && this.early && this.lastProgress) this.#progress(this.lastProgress); }, this.firstMs);
    const tick = setInterval(() => {
      if (this.pending) return;
      this.platform.signal('work');
      // 오래 걸려도 말없이 두지 않는다
      if (Date.now() - this.lastSpoke > this.quietMs) { this.lastSpoke = Date.now(); this.speaker.say('아직 하고 있어요. 멈추시려면 그만이라고 말씀하세요.', { remember: false, show: false }); }
    }, this.tickMs);
    let r; const from = Date.now();
    const path = resume ? null : this.recipes.find(text)?.steps;
    const here = over || !!this.platform.phone && this.phoneOk && (/화면|여기|이\s?앱|이거|이것/.test(text) || !!this.platform.pc && /(^|\s)(이|지금|방금\s?뜬)\s?(창|페이지|문서|글|프로그램|사이트|홈페이지|메일|표|파일)|대화\s?상자|팝업|오류/.test(text)); // 보고 계신 화면을 가리키셨다
    try { r = await this.worker.run(text, { resume, path, here }); }
    catch (e) {
      if (e instanceof AiError && e.code !== 'nofree' && this.worker.held?.done.length) { // 하던 일은 남아 있으니, 풀리면 이어서 하시게 한다
        this.platform.signal('error'); this.platform.log?.(String(e.detail ?? e.stack ?? e));
        return this.speaker.say(e.code === 'limit' ? `${e.spoken} ${this.worker.soFar} 내일 처음부터 다시 말씀해 주세요.` : `${e.spoken} ${this.worker.soFar} 15분 안에 이어서 해 줘라고 하시면 거기서부터 할게요.`);
      }
      if (e.code === 'nofree') {
        clearInterval(tick); clearTimeout(first); this.agent = null;
        if (this.ai.allowLearning) return this.#freeBlocked();
        if (await this.confirm('지금 쓸 수 있는 무료 AI는 대화 내용을 AI 학습에 쓸 수 있어요. 그래도 괜찮으세요?')) {
          this.ai.allowLearning = true;
          await saveAi(this.platform, { provider: this.ai.provider, tier: this.ai.tier, allowLearning: true });
          return this.#task(text);
        }
        return this.speaker.say('네, 하지 않을게요. 유료로 바꿔 줘라고 하시면 대화를 학습에 쓰지 않는 AI를 쓰실 수 있어요.');
      }
      throw e;
    } finally { clearInterval(tick); clearTimeout(first); this.agent = null; if (this.stops === n) this.#notice('done'); this.tell = false; }
    if (!this.worker.away) await this.platform.phone?.finish?.(); // 방금 열어 드린 전화나 문자 화면을 말로가 다시 덮지 않는다
    await this.platform.web?.hide?.();
    this.#state('idle');
    if (!r.stuck && !resume && !/못\s?(했|찾|하|봤)|없어요/.test(r.summary)) await this.recipes.learn(text, r.path); else if (path) await this.recipes.forget(text);
    const more = this.platform.lite && lite.after(r, text, [text, this.about, ...this.worker.history.filter((x) => x.role === 'user').map((x) => this.worker.vault.restore(x.content)), ...(this.shot?.talk ?? []).flatMap((x) => [x.ask, x.said])]); // 웹의 AI가 외운 번호면 그렇다고 밝힌다
    if (await this.speaker.present(r) !== 'stopped' && !r.details?.length && Date.now() - from > (this.longMs ?? 15000)) await this.#offerNotice(n);
    if (r.letter && this.stops === n) return this.#give({ do: 'wrote', text: r.letter }); // 웹에서 써 드린 글
    if (more && this.stops === n) return this.#web(more);
  }
  /** 웹: 남에게 보낼 글을 버튼에 담아 드린다. 차례와 말은 lite.js에 있고, 여기서는 말하기와 여쭙기를 빌려준다 */
  #give(r) {
    const sp = this.speaker, d = sp.deck, l = this.draft, now = this.now();
    return lite.give({ pf: this.platform, say: (t, o) => sp.say(t, o), ask: (q) => this.ask(q), quit: (a) => { const s = a.trim().replace(/[.!]+$/, ''); return HALT.test(s) || QUIT.test(s); },
      made: () => (l && now - l.at < 600000 && !(d?.t > l.at) ? l : d && now - d.t < 1800000 ? { text: d.items.map((x) => x.text).join('\n'), held: d.items.some((x) => sp.held.includes(x)) } : null),
      card: (text, o) => { this.draft = { text, ...o, at: this.now() }; this.emit({ type: 'share', text }); } }, r);
  }
  /** 웹 버전: 못 하는 까닭이나 다음 길을 말하고, 누르실 버튼을 함께 드린다 */
  #web({ say, link, aside }) { if (link) this.emit({ type: 'link', ...link }); return this.speaker.say(say, { remember: !aside }); }
  /** 오래 걸린 일이 처음 끝났을 때 한 번만, 다음부터 알림으로 알려 드릴지 여쭌다 */
  async #offerNotice(n) {
    const N = this.platform.notice, st = this.platform.store; if (!N || this.platform.pc || !this.speaker.reader || await st.get('notice.asked')) return;
    await st.set('notice.asked', true); if (await N.allowed()) return;
    await this.speaker.settled(); if (this.stops !== n || this.queue.length) return;
    if (!(await this.confirm('오래 걸리는 일은 결과가 나오면 알림으로 알려 드릴까요?'))) { await st.set('notice.off', true); return this.speaker.say('네, 알림은 보내지 않을게요.'); }
    return this.speaker.say((await N.allow()) ? '네, 말로를 보고 계시지 않을 때만 알려 드릴게요.' : '알림이 꺼져 있어서 켜지 못했어요. 휴대폰 설정에 있는 말로의 알림에서 켜실 수 있어요.');
  }
  /** 배우는 데 써도 된다고 했는데도 막히면, 오픈라우터 쪽 설정이 꺼져 있는 것이다 */
  async #freeBlocked() {
    const q = '오픈라우터 설정에서 무료 AI가 꺼져 있어요.';
    if (!this.platform.openUrl) return this.speaker.say(`${q} 오픈라우터에 로그인해서 개인정보 설정으로 들어간 뒤, 무료 모델을 허용하는 스위치를 켜 주세요.`);
    if (await this.confirm(`${q} 그 설정 화면을 열어 드릴까요?`)) { if (this.platform.link) { this.emit({ type: 'link', label: '설정 화면 열기', url: 'https://openrouter.ai/settings/privacy' }); return this.speaker.say('화면의 설정 화면 열기 버튼을 누르세요. 영어 화면이 열려요. 프리 모델이라고 읽는 스위치를 켜고 돌아와서, 방금 하신 부탁을 다시 말씀해 주세요.'); }
      await this.speaker.say('영어 화면이 열려요. 프리 모델이라고 읽는 스위치를 켜고 돌아와서, 방금 하신 부탁을 다시 말씀해 주세요.'); await this.platform.openUrl('https://openrouter.ai/settings/privacy'); }
    return undefined;
  }
  /** 말로를 보고 계시지 않으면 알림을 보낸다. 말로 목소리로 들으시는 분께는 소리로 이미 말씀드렸으니, 알려 달라고 하신 때만 */
  async #notice(kind) { if (kind === 'done' && this.worker?.away && !this.tell || this.platform.pc && !this.tell) return; /* 컴퓨터에서는 말로 창이 앞으로 와서 답한다 */ if (this.platform.notice && (this.tell || this.speaker.reader && !(await this.platform.store.get('notice.off')))) await this.platform.notice.show(kind).catch(() => {}); }
  #agentPlatform() { const { phone, pc, peek: eye, ...rest } = this.platform; return Object.assign(Object.create(null), rest, this.phoneOk ? { phone, ...(pc ? { pc } : {}) } : eye?.up() ? { phone: eye } : {}, { http: this.platform.http }); } // 다른 앱 위에 떠 있기만 하면 읽기만 된다

  #progress(t) {
    this.lastProgress = t;
    this.#state('working', mask(t).text); // 화면 낭독기가 이 글도 읽는다
    if (Date.now() - this.lastSpoke > (this.early ? this.firstMs - 50 : 9000) && !this.pending) { this.early = false; this.lastSpoke = Date.now(); this.speaker.say(t, { remember: false, show: false }); }
  }
  async #handoff(what, where = 'phone', spot = null) { // 아직 본 화면이 없으면 열어 드릴 창도 없다
    if (!/^(phone|pc)$/.test(where) && this.platform.web?.show && this.speaker.reader) { // 인터넷 창이 말로를 덮으므로, 할 일을 먼저 듣고 여신다. 컴퓨터의 창에는 돌아가기 버튼이 없다. 닫으시면 돌아온다
      const desk = this.platform.kind === 'desktop'; await this.ask(`직접 하실 차례예요. ${what} 열기를 누르면 그 화면이 나와요. 끝나면 ${desk ? '그 창을 닫으세요.' : '맨 위에 있는 돌아가기를 누르세요.'}`, { hint: '열기' });
      await this.platform.web.show(); try { await this.ask('', { mute: true, hint: desk ? '다 했어요' : '' }); } finally { await this.platform.web.hide?.(); } this.lastSpoke = Date.now(); return; // 그만두셔도 창이 말로를 덮고 있지 않게 치운다
    }
    if (where === 'pc') { // 쓰시던 창으로 데려다 드리고, 다 하실 때까지 기다린다
      const q = `직접 하실 차례예요. ${what} 끝나면 말로를 다시 불러서 다 했어요라고 말씀해 주세요.`;
      const a = await this.ask(q, { hint: '그 창으로 가기, 다 했어요' });
      if (/가기|그\s?창|이동/.test(a)) { await this.platform.home?.(); await this.ask('', { mute: true, hint: '다 했어요' }); }
      this.lastSpoke = Date.now(); return;
    }
    if (where === 'phone' && spot && this.platform.phone?.aim) { // 직접 누르실 버튼에 톡백을 대 놓고, 다 하실 때까지 마이크를 켜지 않고 기다린다
      await this.speaker.say(`직접 하실 차례예요. ${what} ${this.speaker.reader ? '톡백을 거기로 옮길게요.' : `${spot.at ? `${spot.at}에 ` : ''}테두리를 둘러 놓을게요.`} 끝나면 다 했어요라고 말씀해 주세요.`);
      const done = this.ask('', { mute: true, hint: '다 했어요' }); done.catch(() => {}); await this.#point(spot, true); await done; this.lastSpoke = Date.now(); return;
    }
    if (where !== 'phone') await this.platform.web?.show?.();
    try { await this.ask(`직접 하실 차례예요. ${what} 끝나면 다 했어요라고 말씀해 주세요.`, { hint: '다 했어요' }); }
    finally { if (where !== 'phone') await this.platform.web?.hide?.(); }
    this.lastSpoke = Date.now();
  }

  /** 화면의 켜기 버튼 */
  setup(what, tell = false) { if (!this.busy && !this.pending) return this.#guard(async () => { if (tell && await (what === 'phone' ? this.platform.phone : this.platform.messages).ready()) return this.speaker.say('이미 켜져 있어요. 바로 쓰시면 돼요.'); const ok = await (what === 'phone' ? this.#needPhone() : this.#needLetters()); this.emit({ type: 'ready', ai: !!this.ai }); return ok; }); }

  async #needPhone() {
    if (this.platform.pc) return this.#needHands();
    if (this.phoneOk || (this.phoneOk = await this.platform.phone.ready())) return true;
    if (!(await this.confirm('다른 앱의 화면을 읽고 누르려면 접근성 설정에서 말로를 켜야 해요. 켜면 화면의 글자를 읽을 수 있게 돼요. 설정을 열어 드릴까요?'))) { await this.speaker.say('네, 필요하실 때 다시 말씀해 주세요.'); return false; }
    await this.speaker.say('접근성 화면이 열려요. 설치된 앱을 찾아 누르고, 말로를 누른 뒤, 스위치를 켜 주세요. 허용할지 물으면 허용을 누르세요. 다 되면 뒤로 가서 말로로 돌아오세요.');
    await this.platform.phone.openSettings();
    const stops = this.stops;
    for (let i = 0; i < 120; i++) { await wait(1000); if (this.stops !== stops) throw new Cancelled(); if (await this.platform.phone.ready()) { this.phoneOk = true; await this.platform.phone.finish?.(); await wait(this.earMs ?? 600); await this.speaker.say('잘 켜졌어요. 이제 다른 앱도 도와드릴 수 있어요.'); return true; } }
    await this.speaker.say('아직 켜지지 않았어요. 스위치가 흐리게 나오고 눌리지 않으면, 휴대폰 설정의 말로 앱 정보에서 더보기, 제한된 설정 허용을 먼저 눌러 주세요.');
    return false;
  }

  /** 컴퓨터: 윈도우는 늘 되고, 맥은 손쉬운 사용에서 한 번 켜셔야 한다 */
  async #needHands() {
    const P = this.platform.phone, st = this.platform.store, say = (t) => this.speaker.say(t);
    if ((this.phoneOk = await P.ready())) { if (!(await st.get('on.phone'))) await st.set('on.phone', true); return true; }
    if (this.platform.os !== 'darwin') { await say('이 컴퓨터에서는 다른 프로그램의 화면을 읽을 수 없어요. 말로를 껐다가 다시 켜 보세요.'); return false; }
    const was = await st.get('on.phone'), menu = this.platform.macos >= 27 ? '기기 제어 및 데이터 접근' : '손쉬운 사용'; // 맥 27부터 메뉴 이름이 바뀌었다. 옆 목록의 '손쉬운 사용'은 다른 화면이다
    if (!(await this.confirm(`${was ? '말로가 새 버전으로 바뀌면서, 맥이 권한을 다시 물어봐요.' : `다른 프로그램의 화면을 읽고 누르려면 맥 설정의 ${menu}에서 말로를 켜야 해요. 켜면 말로가 화면의 글자를 읽을 수 있게 돼요.`} 설정을 열어 드릴까요?`))) { await say('네, 필요하실 때 다시 말씀해 주세요.'); return false; }
    await say(`${menu} 설정이 열려요. 목록에서 말로를 찾아 스위치를 켜 주세요. 맥 암호를 물으면 직접 넣어 주세요. 다 되면 제가 말씀드릴게요.`); await this.speaker.settled();
    await P.openSettings(!!was);
    if (!(await this.#until(async () => P.ready()))) { await say('아직 켜지지 않았어요. 켜신 다음에 다시 말씀해 주세요.'); return false; }
    this.phoneOk = true; await st.set('on.phone', true); await say('잘 켜졌어요. 이제 다른 프로그램도 읽고 눌러 드려요.'); await this.speaker.settled(); return true;
  }
  /** 화면을 찍어서 읽기. 맥은 화면 기록 권한이 따로 있다 */
  async #needSee() {
    if (!(await this.#needPhone())) return false; const P = this.platform.phone, say = (t) => this.speaker.say(t);
    if (!P.can) return true; let c = await P.can();
    if (c.see && c.ocr) return true;
    if (c.see && !c.ocr) { await say('이 컴퓨터에는 한국어 글자를 읽는 기능이 없어요. 윈도우 설정의 언어에서 한국어를 추가하시면 돼요.'); return false; }
    const menu = this.platform.macos >= 15 ? '화면 및 시스템 오디오 녹음' : '화면 기록';
    if (!(await this.confirm(`화면을 찍어서 글자를 읽으려면 맥 설정의 ${menu}에서 말로를 켜야 해요. 찍은 화면은 글자만 읽고 바로 지워요. 설정을 열어 드릴까요?`))) { await say('네, 필요하실 때 다시 말씀해 주세요.'); return false; }
    await say(`${menu} 설정이 열려요. 목록에서 말로를 찾아 스위치를 켜 주세요. 말로를 다시 열어야 한다고 나오면 그렇게 하세요.`); await this.speaker.settled();
    await P.openSettings(false, 'see');
    if (!(await this.#until(async () => (await P.can(true)).see))) { await say('아직 켜지지 않았어요. 켜신 다음에 다시 말씀해 주세요.'); return false; }
    await say('잘 켜졌어요.'); await this.speaker.settled(); return true;
  }
  async #until(f, n = 120) { const stops = this.stops; for (let i = 0; i < n; i++) { await wait(this.pollMs ?? 1000); if (this.stops !== stops) throw new Cancelled(); if (await f().catch(() => false)) return true; } return false; }

  // ── 연결 ─────────────────────────────────
  async #connect(wish) {
    const stop = this.#guideLogin();
    try {
      const ai = await connectAi({ platform: this.platform, say: (t, last) => this.#sayOrStop(t, last), ask: (q, o) => this.ask(q, o), confirm: (q) => this.confirm(q), wish: wish ? { text: wish, at: this.now() } : undefined });
      if (ai) this.#join(ai);
    } finally { stop(); }
  }
  /** 하던 일은 버리지 않고 AI만 바꾼다. 연결이 끊겨 다시 하신 분이 이어서 하실 수 있게 */
  #join(ai) {
    if (this.worker && this.worker.ai?.provider !== ai.provider) this.worker = null; // 다른 회사로는 하던 일의 화면 글을 넘기지 않는다
    if (this.shot?.by !== ai.provider) this.shot = null; // 사진도 보내도 된다고 하신 그 회사에만
    this.ai = ai; if (this.worker) { this.worker.ai = ai; this.worker.blind = false; } this.emit({ type: 'ready', ai: true });
  }
  /** last: 마지막 말이면 다 읽기를 기다리지 않고 끝내, 바로 다음 부탁을 하실 수 있게 한다 */
  async #sayOrStop(t, last = false) { const my = this.busy, n = this.stops; await this.speaker.say(t); if (!last) await this.speaker.settled(); if (this.busy !== my || this.stops !== n) throw new Cancelled(); }
  async #connectService(text) {
    let e = CATALOG.find((c) => text.includes(c.name));
    if (!e) {
      const pick = await this.ask('카카오와 노션을 연결할 수 있어요. 어느 것을 연결할까요?', { hint: '카카오, 노션' });
      e = CATALOG.find((c) => pick.includes(c.name));
      if (!e) return this.speaker.say('그 서비스는 아직 연결할 수 없어요.');
    }
    await this.speaker.say(e.about);
    if (!(await this.confirm(`${e.name}에 로그인하는 화면을 열까요?`))) return this.speaker.say('네, 나중에 해요.');
    const stop = this.#guideLogin();
    try {
      const n = await this.services.connect(e);
      this.worker = null;
      await this.speaker.say(n ? `${josa(e.name, '이/가')} 연결됐어요. 쓸 수 있는 기능이 ${n}가지예요.${this.ai ? '' : ' AI까지 연결하시면 말로 시키실 수 있어요.'}` : `${josa(e.name, '이/가')} 연결됐는데, 아직 쓸 수 있는 기능이 없어요. ${e.id === 'kakao' ? '카카오 도구함에 기능을 담으신 뒤 다시 연결해 주세요.' : ''}`);
    } catch (err) {
      if (err instanceof Cancelled) throw err;
      this.platform.log?.(String(err));
      await this.speaker.say(`${josa(e.name, '을/를')} 연결하지 못했어요. 잠시 뒤에 ${e.name} 연결해 줘라고 다시 말씀해 주세요.`);
    } finally { stop(); }
  }
  /** 로그인 화면이 떠 있는 동안 우리말로 풀어 준다 (안드로이드, 접근성 켜짐) */
  #guideLogin() {
    const ph = this.platform.phone; let on = true;
    if (!ph || !this.platform.guide) return () => {};
    (async () => {
      let last = '';
      while (on) {
        await wait(1500);
        if (!on || !this.platform.oauthOpen?.() || this.pending || !(await ph.ready())) continue;
        const s = await ph.look().catch(() => null);
        if (!s || !on || s.self) continue;
        s.all = s.items.map((e) => e.label ?? '').join(' | ');
        s.find = (re) => s.items.find((e) => e.tap && re.test((e.label ?? '').trim()));
        const g = GUIDE.find((x) => x.test(s));
        if (!g || g.id === last) continue;
        last = g.id;
        try {
          if (g.press) { if (await this.confirm(g.say(s))) { const n = await ph.look(); const e = n.items.find((x) => x.tap && g.press.test((x.label ?? '').trim())); if (e) await ph.tap(e.id); } else await this.speaker.say('네, 직접 하시면 돼요.'); }
          else await this.speaker.say(g.say(s));
        } catch { /* 그만 */ }
      }
    })();
    return () => { on = false; };
  }
  async #tier(tier, text) {
    if (!this.ai) return this.#connect();
    if (this.ai.provider !== 'openrouter' && tier === 'free') return this.speaker.say('무료는 오픈라우터로 연결했을 때만 쓸 수 있어요. AI 연결해 줘라고 말씀해 주세요.');
    if (tier === 'normal' && /똑똑|좋은/.test(text) && this.ai.tier === 'normal') tier = 'smart';
    if (tier !== 'free' && this.ai.tier === 'free' && !(await this.platform.store.get('ai'))?.capped) { // 예전에 무료로 연결하신 키에는 한도가 없다
      if (!(await this.confirm('이 연결에는 금액 한도가 없어서, 충전하신 금액까지 나갈 수 있어요. 한도를 정하시려면 AI 연결해 줘라고 하시고 유료로 다시 연결하세요. 그래도 지금 바꿀까요?'))) return this.speaker.say('네, 무료로 계속 쓸게요.');
    }
    this.ai.tier = tier;
    await saveAi(this.platform, { provider: this.ai.provider, tier, allowLearning: this.ai.allowLearning, capped: (await this.platform.store.get('ai'))?.capped });
    return this.speaker.say(tier === 'free' ? '무료로 바꿨어요. 하루에 네다섯 번 정도 쓰실 수 있어요.' : tier === 'smart' ? '가장 똑똑한 AI로 바꿨어요. 요금이 스무 배쯤 더 들어요.' : '유료 AI로 바꿨어요. 충전하신 금액에서 쓴 만큼 나가요.');
  }

  // ── 안내 ─────────────────────────────────
  async #welcome() {
    const say = (t) => this.#sayOrStop(t);
    this.#state('idle', '인사하고 있어요');
    this.platform.signal('done');
    await this.platform.store.set('welcomed', true);
    const pf = this.platform, first = `오늘 날씨 알려 줘${pf.messages ? ', 카카오톡 읽어 줘' : ''}${pf.pc ? (pf.os === 'darwin' ? ', 메모 열어 줘' : ', 메모장 열어 줘') : pf.phone ? ', 에어컨 켜 줘' : ''}`, call = pf.callKey && desk.spoken((await pf.callKey().catch(() => null))?.key);
    // 화면 낭독기를 쓰시면 빠르기도 읽는 법도 이미 정해 두셨다. 묻지 않고 바로 쓰시게 한다
    if (this.speaker.reader) return this.speaker.say(`안녕하세요, 저는 말로예요. 하고 싶은 일을 말이나 글로 부탁하시면 제가 대신 하고, 여기에 답을 남겨요. 답이 오면 화면 낭독기가 바로 읽어요. ${pf.pc || pf.kind === 'desktop' ? `탭 키를 누르시면 말하기 버튼과 글자 쓰는 칸이 나와요.${call ? ` 다른 프로그램을 쓰실 때는 ${josa(call, '을/를')} 누르고 말씀하시면 돼요.${pf.pc ? ' 지금 창 읽어 줘, 저장 버튼 눌러 줘도 돼요.' : ''}` : ''}` : '옆으로 넘기면 말하기 버튼과 글자 쓰는 칸이 나와요.'} ${josa(first, '이라고/라고')} 해 보세요.`);
    await say(`안녕하세요. 저는 말로예요. 시키실 일을 말씀하시면, 제가 대신 하고 결과를 소리${this.platform.kind === 'android' ? '와 진동으' : ''}로 알려 드려요.`);
    const r = await this.ask('제 말 빠르기가 괜찮으세요? 괜찮아요, 천천히, 빨리 가운데 하나로 말씀해 주세요.', { want: { yes: 0, slower: -0.25, faster: 0.35, no: -0.25 }, hint: '괜찮아요, 천천히, 빨리' });
    let step = r;
    for (let i = 0; i < 4; i++) {
      await this.setRate(this.speaker.rate + step);
      if (!step || i === 3) break;
      step = await this.ask('이 빠르기는 어떠세요? 괜찮아요, 더 천천히, 더 빨리 가운데 하나로 말씀해 주세요.', { want: { yes: 0, slower: -0.2, faster: 0.2, no: 0 }, hint: '괜찮아요, 더 천천히, 더 빨리' });
    }
    this.emit({ type: 'settings' });
    await say('네, 이 빠르기로 말할게요. 다른 목소리로 들으시려면 목소리 바꿔 줘라고 하세요. 그만이라고 하시면 언제든 멈춰요.');
    if (this.platform.kind === 'desktop') await say(`${call ? `다른 프로그램을 쓰시다가도 ${josa(call, '을/를')} 함께 누르면 제가 들어요. ${pf.pc ? '지금 창 읽어 줘, 저장 버튼 눌러 줘라고 하셔도 돼요. ' : ''}` : ''}멈출 때는 ESC 키를 누르세요. 글로 입력하셔도 돼요.`);
    await say(`이제 ${josa(first, '이라고/라고')} 해 보세요. 쓰는 법을 배우시려면 연습하기라고 말씀하세요.${pf.kind === 'desktop' ? ' 화면 낭독기를 쓰시면, 화면 낭독기로 읽어 줘라고 하시면 돼요.' : ''}`);
  }
  /** 읽어서 배우지 않고, 한 번씩 해 보면서 배운다 */
  async #practice() {
    const say = (t) => this.#sayOrStop(t), mic = this.platform.stt.available !== false;
    const step = (q, word, intent) => this.ask(q, { want: { [intent]: true }, hint: word, tries: 3 });
    await say('말로 쓰는 법을 연습해 볼게요. 1분이면 돼요. 그만두시려면 멈추기 버튼을 누르세요.');
    const ok = await step(mic ? `첫 번째예요. 물어본 뒤에 소리가 나면 그때 말씀하시면 돼요. ${this.autoListen ? '' : '말하기 버튼을 누르고, '}지금 몇 시야라고 말씀해 보세요.` : '첫 번째예요. 메시지 입력란에 지금 몇 시야라고 써 보세요.', '지금 몇 시야', 'time');
    await say(`${ok ? '잘하셨어요. ' : '괜찮아요, 이렇게 대답해요. '}${skills.time(this.now())}`);
    if (await step('두 번째예요. 못 들으셨을 때는 다시라고 하시면 돼요. 다시라고 말씀해 보세요.', '다시', 'repeat')) await say(skills.time(this.now()));
    if (await step('세 번째예요. 긴 이야기는 중요한 것부터 나눠서 말해요. 더 듣고 싶을 때 다음이라고 하세요. 다음이라고 말씀해 보세요.', '다음', 'next')) await say('네, 이렇게 다음 이야기로 넘어가요.');
    if (await step('마지막이에요. 언제든 그만이라고 하시면 멈춰요. 그만이라고 말씀해 보세요.', '그만', 'stop')) await say('네, 멈췄어요.');
    await say('제가 말하는 도중에는 멈추기 버튼을 누르셔도 되고, 말하기 버튼을 누르고 바로 다른 일을 시키셔도 돼요.');
    if (await this.confirm(this.platform.kind === 'android' ? '진동의 뜻도 배워 볼까요?' : '소리의 뜻도 배워 볼까요?')) await this.#learnSignals();
    this.platform.signal('done');
    return say('연습이 끝났어요. 잘하셨어요. 또 하시려면 연습하기라고 말씀하세요.');
  }
  async #help() {
    if (this.platform.trial) return this.speaker.present({ summary: '체험판에서는 카카오톡 읽어 줘라고 해 보세요.', details: ['엄마한테 답장해 줘라고 하시면 답장도 해 보실 수 있어요. 진짜로 나가지는 않아요.', '지금 몇 시야, 오늘 날씨도 돼요.', '글자 크게, 화면 어둡게라고 하시면 화면이 바뀌어요.', '다시, 다음, 천천히, 그만은 언제든 말씀하실 수 있어요.', '약 봉투 읽기, 다른 앱 대신 쓰기는 휴대폰에 설치한 말로에서 돼요.'] });
    const lite = this.platform.lite, d = [lite ? '지금 몇 시야, 오늘 날씨처럼 말씀하시면 돼요. 이건 늘 무료예요.' : '지금 몇 시야, 오늘 날씨, 뉴스 읽어 줘, 카카오톡 열어 줘처럼 말씀하시면 돼요. 이건 늘 무료예요.'];
    if (lite) d.push('약 봉투 읽어 줘, 사진 설명해 줘라고 하시면 사진을 찍거나 골라서 AI에게 물어봐요. AI를 연결하셔야 해요. 보내기 전에 꼭 여쭤봐요.', '카카오톡 읽기와 다른 앱 대신 쓰기는 안드로이드 휴대폰에 설치한 말로에서 돼요.');
    if (this.platform.messages) d.push('카카오톡 읽어 줘, 답장해 줘, 엄마한테 지금 간다고 카톡 보내 줘처럼 말씀하세요. 이것도 늘 무료예요.');
    else if (this.platform.full === false && this.platform.share) d.push('엄마한테 지금 간다고 카톡 보내 줘라고 하시면, 보낼 글을 카카오톡에 담아 드려요. 받는 분만 직접 고르시면 돼요. 이것도 늘 무료예요.');
    if (this.platform.eyes) d.push('약 봉투나 우편물은 카메라로 읽어 줘라고 하시면 읽어 드려요. 이것도 늘 무료예요.', '세탁기 버튼 읽어 줘라고 하시면 버튼 이름과 자리를 휴대폰 화면에 옮겨 드려요. 아직 시험판이라 틀릴 수 있어요.');
    if (this.platform.eyes?.snap) d.push(`${this.platform.phone ? '사진 설명해 줘, ' : ''}앞에 뭐가 있어라고 하시면 AI가 보고 설명해요. 보내기 전에 꼭 여쭤봐요.`);
    if (this.platform.pc) d.push('지금 창 읽어 줘, 저장 버튼 눌러 줘라고 하시면 쓰시던 프로그램을 읽고 눌러 드려요. 이것도 늘 무료예요.', '저장 버튼 어디 있어라고 하시면 키보드의 자리를 그 버튼으로 옮겨 놓아요. 누르는 것은 직접 하시면 돼요.', `열려 있는 창 알려 줘, ${this.platform.os === 'darwin' ? '메모로' : '메모장으로'} 가 줘, 아래로 내려 줘, 버튼 이름 알려 줘도 돼요.`, '이름 없이 그림으로만 된 창은 찍어서 읽어 줘라고 하세요. 이 컴퓨터 안에서만 읽어요.');
    else if (this.platform.phone) d.push('화면 읽어 줘, 확인 눌러 줘라고 하시면 다른 앱의 화면도 읽고 눌러 드려요.', '결제 버튼 어디 있어라고 하시면 그 버튼에 톡백을 대 놓아요. 누르는 것은 직접 하시면 돼요.');
    if (this.platform.direct) d.push(`손전등 켜 줘, 벨소리 키워 줘, 진동으로 바꿔 줘, 노래 꺼 줘, 무슨 앱 있어도 돼요. ${(await this.platform.phone?.ready().catch(() => false)) ? '와이파이 켜 줘라고 하시면 설정에 가서 켜 드려요' : '와이파이 켜 줘라고 하시면 그 설정 화면을 열어 드려요'}. 이것도 늘 무료예요.`);
    else if (this.platform.setting) d.push('와이파이 켜 줘, 블루투스 연결해 줘라고 하시면 꼭 맞는 설정 화면을 열어 드려요.');
    if (this.platform.peek) { const s = await this.platform.peek.ready().catch(() => null); if (s) d.push(peek.isOn(s) ? `다른 앱을 쓰시다가 ${peek.call(s)} ${s.can ? '제가 들어요. 화면 읽어 줘, 확인 버튼 어디 있어처럼 말씀하시면 그 화면을 읽어 드려요' : '말로가 열려요'}. 이것도 늘 무료예요.` : '어디서든 부르기 켜 줘라고 하시면, 다른 앱을 쓰시다가 말로를 부르실 수 있어요. 이것도 늘 무료예요.'); }
    if (!lite) d.push(this.ai ? `내일 부산 가는 기차 찾아 줘, ${this.platform.pc ? '이 문서에서 날짜만 읽어 줘' : this.platform.phone ? '에어컨 켜 줘' : '근처 치과 전화번호 찾아 줘'} 같은 일도 시키실 수 있어요. 하는 도중에 아니 버스로처럼 바꿔 말씀하셔도 되고, 멈춘 일은 이어서 해 줘라고 하시면 돼요.` : `AI를 연결하면 ${this.platform.phone ? '기차표 찾기나 앱 조작' : '기차 시간이나 전화번호 찾기'}도 할 수 있어요. AI 연결해 줘라고 말씀하세요.`);
    if (this.platform.kind === 'desktop') { const k = await this.platform.callKey?.().catch(() => null); d.push(`${k?.key ? `다른 프로그램을 쓰시다가 ${josa(desk.spoken(k.key), '을/를')} 함께 누르면 제가 들어요. ` : ''}멈출 때는 ESC 키를 누르세요. 답을 들으신 뒤에 ESC 키를 누르시면 쓰시던 창으로 돌아가요.`, '컴퓨터 켤 때 같이 켜 줘, 단축키 바꿔 줘, 말로 끝내 줘도 돼요.'); }
    if (this.platform.alarms) d.push('10분 뒤에 약 먹으라고 알려 줘, 매일 아침 8시에 날씨 알려 줘처럼 말씀하시면 때맞춰 알려 드려요.');
    if (this.platform.outside?.dial) d.push('엄마한테 전화해 줘, 문자 보내 줘, 강남역 가는 길 알려 줘라고 하시면 그 화면을 열어 드려요. 서울에 사시면 복지콜 불러 줘도 돼요. 전화를 걸고 문자를 보내는 버튼은 직접 누르셔야 해요.', '다른 앱의 사진이나 글도 읽어 드려요. 그 앱에서 공유 버튼을 누르고, 목록에서 말로를 고르시면 돼요.');
    d.push('곁에 누가 있을 때는 옆에 사람 있어라고 하세요. 개인정보를 가리고 읽어요.', '앞으로도 알아 두면 좋은 것은 기억해 줘라고 말씀하세요. 기억한 것 알려 줘, 기억한 것 지워 줘도 돼요.');
    d.push(`글자 크게, 화면 어둡게, 노란 글씨로라고 하시면 화면이 바뀌어요. ${lite ? '답은 처음에 고르신 대로 읽어요. 톡백으로 읽어 줘, 말로 목소리로 읽어 줘라고 하시면 바뀌어요.' : this.platform.kind === 'desktop' ? '화면 낭독기를 켜 두시면 화면 낭독기가 읽고, 꺼져 있으면 제 목소리로 읽어요.' : '톡백을 켜 두시면 톡백이 읽고, 꺼져 있으면 제 목소리로 읽어요.'}`);
    d.push('제 목소리는 목소리 바꿔 줘, 빠르기는 말 빠르기 바꿔 줘라고 하시면 바뀌어요.', `다시, 다음, 천천히, 그만은 언제든 말씀하실 수 있어요. ${this.platform.kind === 'android' ? '진동 배우기라고 하시면 진동의' : '소리 배우기라고 하시면 신호음의'} 뜻을 알려 드려요.`, `연습하기라고 하시면 쓰는 법을 같이 해 봐요.${lite ? '' : ' 업데이트해 줘라고 하시면 새 버전을 받아 드려요.'}`);
    return this.speaker.present({ summary: '말로 시키시면 대신 해 드려요.', details: d });
  }
  async #stateChange(i) {
    if (i === 'yes' || i === 'no') return this.speaker.say('무엇을 도와드릴까요?');
    const route = await this.platform.audioRoute();
    if (i === 'earphones' && route.headphones === false) return this.speaker.say('아직 이어폰이 연결되지 않았어요. 이어폰을 꽂거나 켠 뒤 다시 말씀해 주세요.');
    if (i === 'earphones' && route.headphones == null) { // 꽂혔는지 모르는 기기(웹 버전)에서는 여쭌 뒤에만 믿는다
      if (this.agent) return this.speaker.say('네, 알겠어요. 개인정보가 나오면 한 번 더 여쭤볼게요.', { remember: false });
      if (!(await this.confirm(NOEAR))) i = 'company';
    }
    await this.gate.confirm(i, route);
    if (i === 'company') { this.speaker.cover(); return this.speaker.say('네, 개인정보는 가리고 읽을게요.'); }
    return this.speaker.say(`네, 이제 개인정보도 읽어 드릴 수 있어요.${this.speaker.held.length ? ' 가려 둔 내용이 있어요. 가린 것 읽어 줘라고 말씀해 보세요.' : ''}`);
  }
  async #learnSignals() {
    await this.speaker.say(this.platform.kind === 'android' ? '진동과 소리를 하나씩 들려 드릴게요.' : '신호음을 하나씩 들려 드릴게요.');
    for (const [name, mean] of SIGNALS) { this.platform.signal(name); await wait(900); await this.#sayOrStop(mean); await wait(300); }
  }
  async #hours(text) {
    let h = /스물네|24|하루/.test(text) ? 24 : /두\s?시간|2/.test(text) ? 2 : /다섯|5/.test(text) ? 5 : null;
    h ??= await this.ask('개인정보를 읽기 전에 얼마마다 여쭤볼까요? 두 시간, 다섯 시간, 하루 가운데 하나로 말씀해 주세요.', { hint: '두 시간, 다섯 시간, 하루' }).then((t) => (/스물네|24|하루/.test(t) ? 24 : /두|2/.test(t) ? 2 : 5));
    await this.gate.setHours(h);
    if ((await this.platform.audioRoute()).headphones == null) return this.speaker.say(h === 2 ? '두 시간에 한 번 여쭤볼게요.' : '이 기기로는 이어폰이 빠진 것을 알 수 없어요. 그래서 길어도 두 시간에 한 번은 여쭤볼게요.');
    return this.speaker.say(`${h === 24 ? '하루' : h === 2 ? '두 시간' : '다섯 시간'}에 한 번 여쭤볼게요. 이어폰이 빠지면 그때는 바로 다시 여쭤봐요.`);
  }
  async #settings(text) {
    if (/톡백|보이스오버|낭독/.test(text)) { if (/(톡백|보이스오버|낭독기?)\s?(목소리)?(으로|로)/.test(text)) { await this.setVoice('reader'); return this.speaker.say('이제 화면 낭독기 목소리로 읽어요.'); } if (this.ai) return this.#task(text); }
    const seen = /글자|글씨|색|화면/.test(text) && !/설정/.test(text); this.emit({ type: 'open-settings', at: !seen ? null : /색/.test(text) && !/글자\s?크기|글씨\s?크기/.test(text) ? 'theme' : 'look' }); // 부탁하신 칸으로 바로 간다
    // 화면 낭독기의 초점은 열린 설정에 두고, 이 말은 초점을 옮기지 않고 들려드린다
    if (seen) return this.speaker.say(`말로 설정의 화면 보기를 열었어요. ${/색/.test(text) ? '검은 바탕에 노란 글씨로라고 하시면 바로 바꿔' : '글자 크게라고 하시면 바로 키워'} 드려요.`, { show: !this.speaker.reader });
    return this.speaker.say(`말로 설정을 열었어요. ${this.speaker.reader ? '' : '맨 위에서 목소리와 빠르기를 고르실 수 있어요. '}${this.platform.kind === 'android' && this.platform.openApp ? '휴대폰 설정은 휴대폰 설정 열어 줘라고 하세요.' : this.platform.setting ? '컴퓨터 설정은 컴퓨터 설정 열어 줘라고 하세요.' : ''}`, { show: !this.speaker.reader });
  }
  /** 곁에 계시던 분이 가셨다고 하실 때. 분명히 혼자라고 하셔야 푼다 */
  async #gone() {
    if (this.gate.trust?.how !== 'company' && !this.speaker.held.length) return this.speaker.say('네, 알겠어요.');
    return (await this.confirm('이제 혼자 계세요?')) ? this.#stateChange('alone') : this.speaker.say('네, 개인정보는 계속 가릴게요.');
  }
  /** 화면 낭독기의 빠르기·목소리·크기. 크기는 휴대폰에서 바로 바꾸고, 목소리는 그 설정을 열고, 빠르기는 어느 화면에서든 쓰실 수 있는 손짓을 알려 드린다 */
  async #readerVoice(w) {
    const pf = this.platform, tell = sound.howReader(w, pf.kind, pf.os), phone = pf.kind === 'android' && !/보이스오버/.test(w.name);
    if (phone && /er$/.test(w.k) && pf.setVolume) { await pf.setVolume(w.k === 'louder' ? 1 : -1); return this.speaker.say(`${w.k === 'louder' ? '키웠어요' : '줄였어요'}. 더 ${w.k === 'louder' ? '키우시려면' : '줄이시려면'} 한 번 더 말씀하세요.`, { remember: false }); }
    if (phone && w.k === 'voice' && pf.direct?.setting) { await this.speaker.say('톡백의 목소리는 휴대폰에서 글자를 읽어 주는 목소리를 따라가요. 그 설정 화면을 열게요.'); await this.speaker.settled(); return (await pf.direct.setting('voice', null)) ? undefined : this.speaker.say('설정 화면을 열지 못했어요.'); }
    return this.speaker.say(tell);
  }
  /** 화면 낭독기 이름을 말씀하지 않으셨으면 여쭌 뒤에 바꾼다. 꺼져 있는데 바꾸면 아무 소리도 나지 않는다 */
  async #din(how) {
    if (this.speaker.reader) return this.speaker.say('지금도 답은 화면 낭독기만 읽고, 저는 말소리를 내지 않아요. 다른 앱에서 나는 소리일 수 있어요.');
    if (how !== 'sure' && !(await this.confirm('톡백이나 보이스오버 같은 화면 낭독기와 제 목소리가 함께 들리시나요?'))) return this.speaker.say('네, 그대로 둘게요. 제 목소리를 끄시려면 화면 낭독기로 읽어 줘라고 말씀하세요.');
    await this.setVoice('reader'); return this.speaker.say('네, 이제 제 목소리는 끄고, 답은 화면 낭독기가 읽어요. 되돌리시려면 말로 목소리로 읽어 줘라고 하세요.');
  }
  /** 웹 버전: 말로 홈페이지의 알맞은 화면으로 가는 버튼을 드린다 */
  async #toSite(what) {
    if (what === 'mic') return this.speaker.say(lite.MIC);
    const [label, page, tell] = { iphone: ['홈 화면에 추가하는 방법 열기', 'homescreen.html', '아이폰에서는 설치하지 않고 이 화면에서 바로 쓰시면 돼요. 홈 화면에 추가하시면 앱처럼 열려요. 카카오톡 읽기는 안드로이드 휴대폰에서만 돼요.'], install: ['설치 방법 열기', 'install.html', '카카오톡 읽기와 다른 앱 대신 쓰기는 안드로이드 휴대폰에 설치하시면 돼요.'], home: ['말로 홈페이지 열기', 'index.html', ''], screen: ['홈 화면에 추가하는 방법 열기', 'homescreen.html', ''] }[what];
    this.emit({ type: 'link', label, url: this.platform.site + page }); return this.speaker.say(`${tell ? `${tell} ` : ''}화면의 ${label} 버튼을 누르세요.`);
  }
}

const MIC = { mac: '마이크 권한을 허용해 주셔야 들을 수 있어요. 시스템 설정의 개인정보 보호 및 보안에서 마이크를 고르고, 말로를 켜 주세요. 글로 입력하셔도 돼요.', win: '마이크 권한을 허용해 주셔야 들을 수 있어요. 윈도우 설정의 개인 정보 및 보안에서 마이크를 고르고, 데스크톱 앱이 마이크에 액세스하도록 허용을 켜 주세요. 글로 입력하셔도 돼요.' };
const BY_READER = '지금은 화면 낭독기가 읽고 있어요. 목소리와 빠르기는 화면 낭독기의 설정에서 바꾸실 수 있어요.';
const NOEAR = '이 기기로는 이어폰이 꽂혔는지 알 수 없어요. 소리가 이어폰으로만 들리시나요?';
const clamp = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)) * 100) / 100;
/** 네/아니요 질문에 풀어서 한 대답. 묻는 일과 같은 일을 하라는 말만 승낙으로 본다 */
function consent(t, q) {
  const s = t.replace(/[\s.,!?~…]/g, '');
  if (/^(아냐|아니야|아니에요|아녜요|아니|아니요|아뇨|안돼|싫어|됐어|됐어요|관둬|관둘래|안할래|안할게|안할거야|하지말자)/.test(s) || /지(는)?(마|말|않)|말아(줘|주세요)?$/.test(s) || /^안(보내|보낼|해|할|열|이을|이어|넣|눌|누를|받)/.test(s)) return 'no';
  const V = [['보내', /보낼까요/], ['열어', /열(까요|어 드릴까요)/], ['이어', /연결할까요|이어 (드릴|볼)까요/], ['연결해', /연결할까요|이어 (드릴|볼)까요/], ['넣어', /넣(을까요|어 드릴까요)/], ['눌러', /누를까요|눌러 드릴까요/], ['받아', /받을까요/], ['담아', /담을까요/], ['끊어', /끊을까요/], ['알려', /알려 드릴까요/], ['지워', /지울까요/], ['읽어', /읽어 드릴까요/], ['찾아', /찾아볼까요/], ['맞춰', /맞출까요/]].filter(([, w]) => w.test(q)).map(([v]) => v).concat('해');
  return new RegExp(`^(네|예|응|그래|그래요|좋아|좋아요|맞아|맞아요)*(이렇게|그렇게|그대로)?(${V.join('|')})(줘|줘요|주세요|주십시오|요|봐)?$`).test(s) || /^(네|예|응)+(그래|그래요|좋아|좋아요|맞아|맞아요|그렇게요|부탁해|부탁해요)$/.test(s) ? 'yes' : null;
}
/** 급한 말(119, 112)이나 전화 부탁(call). 묻는 말("112에 전화하면 돈 들어?")은 아니고, 시키는 말만 */
function calls(t) {
  t = t.trim().replace(/[.!?~]+$/, ''); if (/(라고|다고|자고)\s/.test(t) || t.length > 30) return null;
  if (/^(사람\s?)?(살려|도와주세요\s?살려)\s?(줘|줘요|주세요)?$/.test(t)) return '119';
  const m = t.match(/(119|일일구|구급차|응급차|앰뷸런스|소방서|112|일일이(?=에)|경찰)(에|를|을|로|한테|서에)?\s?(번호|구급대)?\s?(좀\s?|빨리\s?|얼른\s?)*(전화|신고|연락)?(를|을)?\s?(좀\s?|빨리\s?|얼른\s?)*(불러|걸어|해|연결해|눌러)\s?(줘|줘요|주세요|줄래)(\s?(제발|빨리|얼른))?$/);
  if (m) return /112|일일이|경찰/.test(m[1]) ? '112' : '119';
  const q = t.match(/^(아\s?|야\s?|저기\s?)?(빨리\s?|얼른\s?|좀\s?)?(119|일일구|구급차|응급차|앰뷸런스|소방서|112|일일이(?=에)|경찰)(에|를|을|로|한테|서에)?\s?(좀\s?|빨리\s?|얼른\s?)?(전화|신고|연락)?(를|을)?\s?(좀\s?|빨리\s?)?(불러|걸어|해|연결해|눌러|좀)?(라|라고)?(요)?$/);
  if (q && !/^일일이\s?(불러|해)$/.test(t)) return /112|일일이|경찰/.test(q[3]) ? '112' : '119';
  const WHO = '(사람|남편|아내|집사람|마누라|영감|엄마|아빠|어머니|아버지|할머니|할아버지|딸|아들|아이|애|아기|친구|옆\\s?사람|동생|언니|오빠|누나|형)(이|가)\\s?';
  if (new RegExp(`^(지금\\s?|여기\\s?|갑자기\\s?|(우리\\s?)?집에?\\s?|(부엌|주방|방|옆집|거실)에?\\s?|우리\\s?)*(불이야|불이?\\s?났(어|어요|다|습니다)|${WHO}(갑자기\\s?)?쓰러(졌|지셨)(어|어요|다|습니다)|(${WHO})?숨(이|을)?\\s?(안\\s?쉬어(져)?|안\\s?쉬셔|못\\s?쉬겠어|못\\s?쉬어|막혀)(요)?)$`).test(t)) return '119';
  return /(전화|통화)(를)?\s?(좀\s?)?(걸어|해|연결해|시켜)\s?(줘|줘요|주세요|줄래|줄래요)$/.test(t) || /^(?!.*(나|저|우리)(한테|에게)\s)(\S+\s)?\S+(한테|에게|께)\s?((빨리|얼른|지금|좀)\s?)*(전화|통화)(를|좀)?\s?(좀\s?)?(걸어|해|걸어\s?봐|해\s?봐|부탁해)?(요|라)?$|^((빨리|얼른|지금|좀)\s?)*전화(를|좀)?\s?(좀\s?)?(걸어|걸어\s?봐|부탁해|하고\s?싶어|할래)(요)?$/.test(t) ? 'call' : null;
}
/** 글자 크기와 화면 색에 대한 말. "흰색 약이 뭐야"를 화면 색으로 듣지 않게, 말 전체가 화면 이야기일 때만 */
function looks(t) {
  const s = t.replace(/[\s.,!?~]/g, '').replace(/^(말로야|저기|이제|좀)/, '');
  const DO = '(해|해줘|해줘요|해주세요|바꿔|바꿔줘|바꿔주세요|보여줘|해봐|키워줘|할래|볼래)?', M = '(좀|더|너무|한단계|잘|조금|많이|아주)*';
  const is = (r) => new RegExp(`^${r}$`).test(s), W = '(말로)?(화면|앱)?(의|에)?(글자|글씨|글)(크기|색|색깔)?(가|를|이|는|을)?';
  if (is(`${W}(제일|가장|최대로|최대한|끝까지)${M}(크게|키워|큰걸로)${DO}`)) return { size: 9 }; if (is(`${W}(제일|가장|최대한)${M}(작게|줄여)${DO}`)) return { size: -9 };
  if (is(`${W}(두배|세배|배)(로)?${M}(크게|키워|확대)${DO}`)) return { size: 2 };
  if (is(`${W}(원래|처음|보통|기본)(대로|크기로|으로)?(돌려|돌려줘|돌려놔줘)?${DO}`)) return { reset: true };
  if (is(`(말로)?화면(을|이|좀)?${M}(크게|키워|확대)${DO}`) || is(`${W}${M}(키워|크게해)(줄래|줄래요|볼래)`) || is(`(더)?큰(글자|글씨)(로)?${DO}`) || is(`(글자|글씨)(가|이)?${M}(작아서|작아)(서)?(잘)?안보(여|여요|이네)`)) return { size: 1 };
  if (is(`(검은바탕)?(고대비|고대비모드)(로|으로|모드로|켜|켜줘)?${DO}`)) return { theme: 'yellow' }; if (is(`(다크|어두운)(모드|테마)(로|으로|를|켜|켜줘|를켜줘)*${DO}`)) return { theme: 'dark' }; if (is(`(라이트|밝은)(모드|테마)(로|으로|를|켜|켜줘|를켜줘)*${DO}`)) return { theme: 'light' };
  if (is(`${W}${M}(크게|키워|키워줘|확대|확대해줘)${DO}`) || is(`${W}${M}(안보여|안보여요|안보이네|작아|작아요|작네|작다)`)) return { size: 1 };
  if (is(`${W}${M}(작게|줄여|줄여줘)${DO}`) || is(`${W}${M}(커|커요|크다|크네)`)) return { size: -1 };
  if (is(`(검은|검정|까만)?(바탕|화면)?(에)?(노란|노랑|노란색|노랑색)(글씨|글자|글)(색)?(로|으로)?${DO}`) || is(`${W}${M}(노란색|노랗게|노랑|노란색으로)(으로)?${DO}`)) return { theme: 'yellow' };
  const B = '(말로)?(화면|바탕|배경|바탕색|배경색|화면색)(색|색깔)?(을|를|이|은|으로)?';
  if (is(`${B}${M}(어둡게|까맣게|검게|검은색으로|검정으로|검정색으로|까만색으로)${DO}`) || is(`(검은|검정|까만|어두운)(색)?(바탕|화면|배경)(색)?(으로|로)?${DO}`) || is(`${B}${M}(밝아|밝아요|눈부셔|눈부셔요)`) || is(`눈(이|에)?${M}(부셔|부셔요|부시네|부시다)`)) return { theme: 'dark' };
  if (is(`${B}${M}(밝게|하얗게|흰색으로|하얀색으로)${DO}`) || is(`(흰|하얀|밝은)(색)?(바탕|화면|배경)(색)?(으로|로)?${DO}`) || is(`${B}${M}(어두워|어두워요)`)) return { theme: 'light' };
  return null;
}
/** 짧고 중요한 대답은 신경망에 맡기지 않는다 */
/** "짧게 말해 줘" 같은 말에서 말 길이를 알아낸다 */
function LENGTH(t) {
  const s = t.replace(/\s/g, '');
  if (/^(말|말이|답|답이|대답|대답이|설명|설명이)?(너무|왜이렇게|왜이리)+(길어|길다|길어요|기네)$/.test(s)) return 'short';
  if (/^(이제|앞으로|좀|더)*(짧게|간단히|간단하게|결론만|요점만)(만|좀)?(말해|말해줘|말해주세요|읽어줘|읽어|알려줘|해줘)?(요)?$/.test(s)) return 'short';
  if (/^(이제|앞으로|좀|더)*(자세히|자세하게|길게|전부|끝까지)(말해|말해줘|말해주세요|읽어줘|해줘)(요)?$/.test(s) && !/^(전부|끝까지)읽/.test(s)) return 'long';
  if (/^(이제|앞으로)*(보통|원래대로|평소처럼)(으로)?(말해|말해줘|말해주세요)(요)?$/.test(s)) return 'normal';
  return null;
}
/** AI 없이 바로 알아듣는 말인지 */
const known = (t) => { const i = quick(t) ?? (fits(understand(t).intent, t) ? understand(t).intent : null); return !!i && !['task', 'unsure', 'yes', 'no'].includes(i); };
/** 말로가 내는 소리와 진동의 뜻을 물으신 말: "신호음이 무슨 뜻이야", "띵 소리가 뭐야" */
const BEEP = /^(?:말로)?(?:방금|아까|지금|이|그|저)*(?:난|나온|울린)?(?:(?:신호음|신호|진동|효과음|소리|(?:띵|둥|딩|뚜|삐|띠|띠링|띵동|딩동|부르르)+(?:하는|거리는)?(?:소리|진동)?)(?:들)?(?:이|가|은|는|의)?(?:다|각각)?(?:뭔|무슨|뭐|무엇|어떤)?(?:뜻|의미)(?:이|가|을|를)?|(?:띵|둥|딩|뚜|삐|띠|띠링|띵동|딩동|부르르)+(?:하는|거리는)?(?:소리|진동)(?:는|가|은|이)?)(?:뭐|무엇|뭔지|무엇인지|무슨소리)?(?:야|예요|이에요|이야|지|인지|이지|일까)?(?:좀)?(?:알려줘|가르쳐줘|설명해줘|알려주세요)?(?:요)?$/;
/** "개인정보 가려 줘", "화면 좀 가려 줘" */
const HIDE = /^(?:말로야?)?(?:내)?(?:개인정보|내용|화면|화면글|화면글자|글자|글|메시지|문자)(?:를|을|은|는|도)?(?:좀|다|모두|전부|안보이게|빨리)*(?:가려|숨겨|감춰)(?:줘|줘요|주세요|줄래|봐)?$/;
/** "뭐 해 줄 수 있어", "할 줄 아는 게 뭐야" */
const CAN = /^(?:말로야?|말로는|너는|너|넌|네가|니가|니는|여기서|이거는|이건|이걸로|이앱은|그럼|근데|도대체|대체)*(?:(?:뭐|뭘|뭐를|무엇을?|뭐뭐|어떤(?:거|걸|것|것을|일|일을)|무슨일을?)(?:까지)?(?:할|해줄|도와줄|시킬|부탁할)(?:수있|줄아|줄알)[가-힣]{1,5}|(?:할수있|할줄아|해줄수있|도와줄수있|시킬수있)는(?:게|것이|거|건|것은|일이|일은)(?:뭐|무엇|뭔|뭐뭐|어떤거)[가-힣]{0,4})$/;
function quick(t) {
  const s = t.replace(/[\s.,!?~]/g, '');
  if (/^(말로)?(목소리|소리|말소리|볼륨)(를|을)?(좀|더|조금)*(크게|키워|올려|높여)(줘|봐|해|해줘|해주세요|주세요|말해줘)?$/.test(s)) return 'louder';
  if (/^(말로)?(목소리|소리|말소리|볼륨)(를|을)?(좀|더|조금)*(작게|줄여|낮춰|내려)(줘|봐|해|해줘|해주세요|주세요|말해줘)?$/.test(s)) return 'quieter';
  if (/^(네|예|응|어|네네|그래|그래요|좋아|좋아요|맞아|맞아요|해줘|해주세요|오케이|부탁해요|네해주세요|괜찮아요|괜찮아)$/.test(s)) return 'yes';
  if (/^(아니|아니요|아니오|아뇨|싫어|싫어요|싫습니다|하지마|하지마세요|안돼|안돼요|안해|안할래|안할래요|안할게|안할게요|아냐|아니야|아니에요|됐어|됐어요|누르지마|나중에|나중에요|필요없어요)$/.test(s)) return 'no';
  if (/^(그만|그만해|그만해요|그만하세요|이제그만|멈춰|멈춰요|멈추세요|스톱|정지|중지|취소|조용히해)$/.test(s)) return 'stop';
  if (/^(고마해|고마해라|고만해|고만|됐다마|치아라|시끄러|시끄러워|말그만해?)$/.test(s)) return 'stop';
  if (/^(나)?(좀)?도와(줘|주세요|줘요|주라|주이소)$/.test(s)) return 'help';
  if (/^여보세요+$/.test(s)) return 'hello';
  if (BEEP.test(s)) return 'vibration';
  if (CAN.test(s)) return 'help';
  if (HIDE.test(s)) return 'company';
  if (/^(이거|말로|이앱)?(는|은)?(정말|진짜|다)?(무료|공짜|유료)(야|예요|에요|이야|인가|인가요|맞아|맞아요|지)$|^(이거|말로|이앱)?(쓰면|쓰는데)?돈(이|은)?(안)?(나가|나가요|나가나|들어|들어요|드나|드나요|내야돼|내야돼요|내야해|내야하나|내야되나)$/.test(s)) return 'cost';
  if (/^(말로|네)?(목소리|말|말소리|말하는거|말하는게|읽는거|읽는게)(가|이)?(너무|좀|왜이렇게|왜이리)+(빨라|빠르다|빠르네|빨라요|빨라서못듣겠어)$/.test(s)) return 'slower';
  if (/^(말로|네)?(목소리|말|말소리|말하는거|말하는게|읽는거|읽는게)(가|이)?(너무|좀|왜이렇게|왜이리)+(느려|느리다|느리네|느려요)$/.test(s)) return 'faster';
  if (/^다음(뉴스|소식|기사)(는|은|를|을)?(좀)?(읽어|들려|알려|말해)?(줘|줘요|주세요|봐)?$/.test(s)) return 'next';
  if (/^(이|지금)?화면(을|좀)?(다시|한번더|한번만더)(읽어|봐|말해)(줘|주세요|줄래)?$/.test(s)) return 'read_screen';
  if (/^(뭐라꼬|뭐라꼬요|뭐라구|뭐라구요|안들렸어|안들렸어요|못들었는데|잘못들었어)(다시(말해|말해줘|말해주세요|읽어줘)?)?$|^(미안|죄송한데|아까거|방금거|방금그거)?(다시한번|한번더|다시)(말해|읽어|들려)(줘|주세요|줄래|줘봐|봐)?(요)?$/.test(s)) return 'repeat';
  if (/^(이제|좀|인자)?(뉴스|날씨|소식|이야기|얘기)?(는|은|를|을)?(이제|좀)?(그만|그만해|그만해줘|그만읽어|그만읽어줘|그만말해|그만들을래|그만할래|그만틀어|꺼줘|꺼|꺼주세요|멈춰줘|멈춰주세요|잠깐멈춰|잠깐멈춰줘)(요)?$|^(읽지마|말하지마|그만읽으라고)(세요)?$/.test(s) && !/^날씨꺼|^(뉴스|소식)꺼내/.test(s)) return 'stop';
  if (/^(뭔|무슨|먼)소리(여|야|고|예요|인지)?$|^뭐라(고|카노|캤노|노)$|^못들었어(요)?$/.test(s)) return 'repeat';
  if (skills.asks(t)) return 'weather';
  if (s.length < 18 && !/(켜|꺼|불러|틀어|열어|닫아|찾아|사|보내|해|올려|내려)(줘|주|라|봐|줄)|니까|이불|옷장/.test(s) && !/(한테|에게|알려달라|카톡|문자|영화|옷|노래|방송|드라마)/.test(s) && /(비|눈)(가|는|이|도)?(오|올|와|내리)(나|남|냐|니|려나|까|는지|겠|요|지)|(춥|덥|추울|더울|추워|더워)(나|냐|니|까|지|려나|요|$)|우산(챙|필요|가져)/.test(s)) return 'weather';
  if (/눌러(줘|줘요|주세요|줄래|줄래요|봐)?$/.test(s) && !/어떻게/.test(s)) return 'press';
  // 곁에 누가 있다는 말. 잘못 들어도 가리기만 하니 넓게 받는다
  if (new RegExp(`^(아|저기|지금|방금|여기|집에|옆에|우리)*(누가|누군가|둘이|여럿|여러명|(?:${PEOPLE}){1,2})(이|가|도|은|는|께서)?(지금|방금|다|많이|막|같이)*(왔어|왔네|왔다|왔나봐|들어왔어|와있어|있어|이야|야|오셨어|오셨네|오셨다|오셨나봐|들어오셨어|와계셔|와계세요|계셔|계세요|계시네)(요)?$|^(아직|나|난|지금|나는)*혼자(가|는)?(있지)?(않아|아니야|아니에요|아냐)(요)?$`).test(s) && !/^(?!손님|여럿|둘이|여러명|사람|식구|가족|애들|아이들)\S*[^있]야$/.test(s)) return 'company';
  if (/^(아까)?(가린|가려둔|숨긴)(거|것|내용)(을|를)?(이제|다시|다|전부|좀)*(읽어|들려|보여|말해)(줘|줘요|주세요)?$/.test(s)) return 'unmask';
  if (/^혼자(야|예요|에요|있어|있어요|입니다)?$/.test(s)) return 'alone';
  return null;
}
