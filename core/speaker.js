// 결과를 전하는 곳. 개인정보 원문이 밖으로 나오는 길은 present() 하나뿐이다.
// 화면 낭독기(톡백, 보이스오버)를 쓰는 분께는 말로가 소리를 내지 않는다. 글을 대화에 올리고 초점을 그 글로 옮기면 화면 낭독기가 읽는다.
import { detect, mask, kindsOf, isHealth } from './privacy.js';
import { speakable, chunks } from './text.js';
import { plain } from './words.js';

const NTH = ['', '첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
/** 사람이 보낸 메시지는 번호만 가려서는 안 된다. 통째로 가린다. 은행이나 공단의 답장할 수 없는 안내 문자는 금액과 번호만 가리고 읽는다 */
const ORG = /은행|뱅크|카드|농협|신협|수협|금고|우체국|공단|연금|보험|증권|페이|택배|관리사무소|구청|시청|군청|주민센터|세무서|전력|가스|수도/;
/** 빚 이야기는 금액을 가려도 곁에서 들으면 난처하시다 */
const DEBT = /연체|체납|미납|독촉|압류|추심|대출|대부|채무|파산|회생|부결/;
/** 문자 앱은 은행 문자에도 답장 버튼을 달아 둔다. 그래서 문자는 통신사가 맨 앞에 붙이는 [Web발신]으로 알아본다. 사람이 손으로 쓴 글에는 붙지 않는다 */
const BULK = /^\s*\[Web발신\](?!\s*\[국제발신\])/i;
const notice = (k) => { const l = k.kind === 'sms' ? (k.items ?? []).filter((x) => x.from !== '나').slice(-5).map((x) => x.text) : [], bulk = l.length > 0 && l.every((t) => BULK.test(t)); return (k.canReply === false || bulk) && (ORG.test(k.who ?? '') || bulk && l.every((t) => ORG.test(t.slice(0, 60)))); };
const whole = (it) => !!it.talk && !(notice(it.talk) && !isHealth(it.text) && !DEBT.test(it.text));
export class Speaker {
  /** @param {{platform, gate, emit:(e)=>void, askPrivacy:(why:string, route)=>Promise<'earphones'|'alone'|'company'>}} o */
  constructor({ platform, gate, emit, askPrivacy }) {
    Object.assign(this, { platform, gate, emit, askPrivacy });
    this.rate = 1; this.volume = 1; this.tone = ''; // tone: 고르신 말로 목소리. 비면 기본
    this.length = 'normal';    // short: 결론만, normal: 결론과 남은 개수, long: 끝까지
    this.reader = false;       // true면 톡백·보이스오버가 읽는다
    this.fresh = '';           // 올렸지만 아직 초점을 옮기지 않은 글
    this.readyAt = 0;          // 마이크가 막 닫힌 뒤에는 화면 낭독기가 아직 말을 못 한다
    this.deck = null;          // {items:[{text,private}], at}
    this.last = null;          // 다시 듣기용 {text, private}
    this.held = [];            // 가리고 읽은 것
    this.seq = 0;
    this.fullOnAir = false;
    this.missed = [];          // 새 부탁을 받느라 막아 둔 틈에 나온 결과. 새 부탁에 답한 뒤 말씀드린다
  }

  /** 안내 말. 혹시 번호가 섞여도 언제나 가린다. */
  async say(text, { remember = true, show = true, keepTerms = false, keep = false } = {}) { // keep: 다른 화면이 먼저 덮어 못 들으셨을 수 있는 말. 돌아오시면 다시 읽는다
    if (this.hush) { if (remember && !/\?$/.test(text)) this.missed.push({ say: text }); return 'stopped'; }
    const { text: safe } = mask(text);
    const out = speakable(keepTerms ? safe : plain(safe));
    if (remember) this.last = { text, private: false, guide: true };
    if (show) this.emit({ type: 'say', text: out });
    if (this.reader) { if (show) { this.kept ||= keep; this.#lead(out); } else this.emit({ type: 'announce', text: out }); return 'done'; }
    return this.#voice(out);
  }
  /** 잇달아 올라온 글은 한 덩어리로 모아, 초점을 한 번만 옮긴다 */
  #lead(text, away = false) {
    this.fresh += ` ${text}`; this.away = away; clearTimeout(this.leading);
    this.leading = setTimeout(() => this.#flush(), Math.max(140, this.readyAt - Date.now()));
  }
  #flush() { clearTimeout(this.leading); if (!this.fresh) return 0; const n = this.away ? 0 : this.fresh.length; this.fresh = ''; this.unread = n; this.emit({ type: 'focus', ...(this.away ? { away: true } : {}), ...(this.kept ? { keep: true } : {}) }); this.away = this.kept = false; return n; }
  /** 화면 낭독기가 방금 올린 글을 다 읽을 때까지 기다린다. 다른 화면을 열거나 마이크를 켜기 전에 부른다 */
  async settled() {
    if (!this.reader) return;
    const late = this.readyAt - Date.now(); if (this.fresh && late > 0) await wait(late);
    this.#flush(); const n = this.unread ?? 0; this.unread = 0; if (!n) return;
    const guess = this.platform.os === 'darwin' ? Math.min(20000, 700 + n * 125) : Math.min(15000, 700 + n * 95); // 맥 보이스오버의 처음 빠르기는 한 글자에 0.12초쯤이다
    let off = false; const over = (async () => { while (!off && !this.hush) await wait(40); })(); // 다음 부탁을 하시면 더 기다리지 않는다
    await Promise.race([this.platform.reader?.quiet ? this.platform.reader.quiet(guess) : wait(guess), over]); off = true;
  }

  /** 결과를 전한다. summary 먼저, details는 '다음'으로 하나씩. moved: 컴퓨터에서 다른 창이 앞에 떠서, 화면 낭독기가 그 창을 읽고 있다 */
  /** open: 누구나 보는 웹 글만 찾아보고 한 답(agent.js). 연금 금액이나 장애 정도 같은 낱말만으로는 가리지 않는다. 번호는 그래도 가린다 */
  async present({ summary, details = [], private: priv = false, first = false, moved = false, open = false }) {
    if (this.hush) { this.missed.push({ show: { summary, details, private: priv, first, moved, open } }); return 'stopped'; }
    // 글 대신 {text: 함수, done}도 받는다. "3분 전"처럼 때에 따라 바뀌는 글은 들려드리는 순간에 만든다
    const items = [summary, ...details].filter((t) => t && (t.text || String(t).trim())).map((t) => (t.text ? { get text() { return t.text(); }, private: priv, done: t.done, talk: t.talk } : { text: String(t), private: priv, open: open && !priv }));
    if (!items.length) return;
    this.deck = { items, at: 0, t: this.gate.now(), first }; // first: 결론이 첫 항목을 품고 있다. 다음 것이 두 번째다
    if (this.reader && moved && this.platform.pc) return this.#leave(items[0]);
    if (this.reader) return this.#lay(items);
    this.emit({ type: 'answer', items: items.map((it) => ({ text: this.#covered(it), private: this.#level(it) > 0 })) });
    this.platform.signal(this.#level(items[0]) ? 'private' : 'done');
    const how = await this.#read(items[0]);
    if (how === 'stopped') return how;
    const rest = items.length - 1;
    this.emit({ type: 'more', rest });
    if (this.length === 'long' && rest > 0) { const x = await this.readAll(); return x === 'done' ? how : x; }
    if (this.length === 'short') return;
    if (rest > 0) { const x = await this.say(rest === 1 ? '자세한 내용이 하나 더 있어요. 다음이라고 말씀해 주세요.' : `자세한 내용이 ${rest}개 있어요. 다음이라고 하시면 하나씩 읽어 드려요.`, { remember: false }); if (x === 'stopped') return x; }
    return how;
  }
  /** 가리고 넘어간 것을 맡아 둔다. 아직 듣지 못하신 같은 묶음도 함께. 이미 맡은 것은 다시 넣지 않는다 */
  #keep(item) {
    const pack = this.deck?.items.includes(item) ? this.deck.items.filter((x) => x === item || !x.heard && this.#level(x)) : [item];
    for (const x of pack) { if (!this.held.includes(x)) this.held.push(x); x.done?.(); }
  }
  #heard(...l) { for (const x of l) { x.heard = true; x.done?.(); } this.held = this.held.filter((x) => !l.includes(x)); }

  #covered(it) { if (!this.#level(it)) return speakable(plain(it.text)); const m = mask(it.text, it.open); return m.spans.length && !whole(it) ? speakable(plain(m.text)) : '개인적인 내용이라 가려 두었어요.'; }
  /** 새로 뜬 창은 화면 낭독기가 스스로 읽는다. 한 일만 대화에 적어 두고 초점은 빼앗지 않는다 */
  #leave(it) {
    this.last = it; it.heard = true; this.platform.signal('done');
    this.emit({ type: 'answer', items: [{ text: speakable(plain(mask(it.text).text)) }] }); this.#lead(it.text, true); return 'done';
  }
  /** 화면 낭독기용: 물어볼 것을 먼저 묻고, 결론과 자세한 내용을 한꺼번에 올린다. 넘기는 것은 화면 낭독기의 손짓이 한다 */
  async #lay(items) {
    this.last = items[0];
    const top = items.reduce((a, it) => (this.#level(it) > this.#level(a) ? it : a), items[0]), level = this.#level(top);
    this.platform.signal(level ? 'private' : 'done');
    const how = level ? await this.#allow(top, level) : 'full';
    if (!how) { for (const x of items) if (this.#level(x)) this.#keep(x); return 'stopped'; }
    this.last = items[0]; if (how === 'full') this.#heard(...items);
    this.emit({ type: 'answer', items: items.map((it) => (this.#level(it) ? { text: this.#covered(it), private: true, ...(how === 'full' ? { full: speakable(plain(it.text)) } : {}) } : { text: speakable(plain(it.text)) })) });
    this.fullOnAir = level > 0 && how === 'full';
    this.#lead(this.#covered(items[0]));
    if (how !== 'full') { for (const x of items) if (this.#level(x)) this.#keep(x); if (!this.toldHeld) { this.toldHeld = true; await this.say('혼자 계실 때 가린 것 읽어 줘라고 하시면 전부 보여 드려요.', { remember: false }); } return 'masked'; }
    return 'done';
  }

  async move(step) {
    const d = this.deck;
    if (!d) return this.say('지금은 넘길 내용이 없어요.');
    const to = d.at + step;
    if (to < 0) return this.say('처음이에요.');
    if (to >= d.items.length) return this.say('끝까지 다 읽었어요. 처음부터 들으시려면 처음부터라고 말씀해 주세요.');
    if (step > 0 && !this.reader) d.items[d.at].done?.(); // 듣다가 넘기신 것은 다 들으신 것으로 친다
    d.at = to; d.moved = true; this.emit({ type: 'more', rest: d.items.length - 1 - to });
    if (this.reader) return void this.emit({ type: 'focus', at: to });
    return this.#read(d.items[to], d.items.length > 2 && to > 0 ? `${NTH[to + (d.first ? 1 : 0)] ?? `${to + (d.first ? 1 : 0)}`} 번째. ` : '');
  }
  async readAll(fromStart = false) {
    const d = this.deck;
    if (!d) return this.say('지금은 읽을 내용이 없어요.');
    if (this.reader) return void this.emit({ type: 'focus', at: fromStart ? 0 : d.at });
    let out = 'done';
    for (let i = fromStart ? 0 : d.at + 1; i < d.items.length; i++) {
      d.at = i; const how = await this.#read(d.items[i]);
      if (how === 'stopped') return how; if (how === 'masked') out = how;
    }
    return out;
  }
  async restart() { if (this.deck) this.deck.at = 0; return this.move(0); }
  async repeat() {
    if (!this.last) return this.say('아직 말씀드린 것이 없어요.');
    if (this.reader) return this.held.includes(this.last) ? this.readHeld() : void this.emit({ type: 'focus', again: true });
    return this.last.guide ? this.say(this.last.text) : this.#read(this.last);
  }
  /** '가린 것 읽어 줘' */
  async readHeld() {
    if (!this.held.length) return this.say('가려 둔 내용이 없어요.');
    const list = [...this.held]; // 끝까지 들려드린 것만 하나씩 뺀다
    if (this.gate.trust?.how === 'company') this.gate.forgetNow(); // 상황이 바뀌었을 수 있으니 다시 확인
    this.deck = { items: list, at: 0, t: this.gate.now(), first: true }; // "다음"이 앞의 다른 소식이 아니라 가려 둔 다음 것으로 간다
    if (this.reader) return this.#lay(list);
    this.emit({ type: 'answer', items: list.map((it) => ({ text: this.#covered(it), private: true })) });
    for (const [i, it] of list.entries()) {
      this.deck.at = i; const how = await this.#read(it); if (how === 'stopped' || how === 'masked') return how;
    }
    return 'done';
  }

  stop() { this.seq++; this.fullOnAir = false; this.emit({ type: 'voice', on: false }); if (this.reader) { clearTimeout(this.leading); this.fresh = ''; this.platform.reader?.hush?.(); } this.platform.tts.stop(); }

  /** 이어폰 상태가 바뀜 */
  routeChanged(route) {
    const lost = this.gate.routeChanged(route);
    if (lost && this.fullOnAir) {
      this.stop(); this.cover();
      this.platform.signal('private');
      this.say('이어폰이 빠져서 읽기를 멈췄어요. 다시 들으시려면 다시라고 말씀해 주세요.', { remember: false });
    } else if (lost) this.cover();
  }
  /** 화면의 글을 다시 가린다. 화면 낭독기로 쓰시면 그 글은 다시 들으실 수 있게 맡아 둔다 */
  cover() {
    if (this.reader) for (const x of this.deck?.items ?? []) if (this.#level(x)) { x.heard = false; if (!this.held.includes(x)) this.held.push(x); }
    if (!this.reader && this.last && !this.last.guide && !this.last.heard && this.#level(this.last) && !this.held.includes(this.last)) this.#keep(this.last); // 듣다가 끊긴 것도 가려 둔 것이다
    this.emit({ type: 'remask' });
  }

  #level(item) {
    const spans = detect(item.text, item.open);
    return Math.max(0, ...spans.map((s) => s.level), item.private || isHealth(item.text, item.open) ? 1 : 0);
  }

  /** 읽어도 되는지. 모르면 묻는다. 'full' 그대로, 'mask' 가리고, null 대답을 못 들음 */
  async #allow(item, level) {
    let route = await this.platform.audioRoute();
    const d = this.gate.decide(level, route);
    if (d.action === 'ask') {
      const kinds = kindsOf(detect(item.text, item.open));
      const how = await this.askPrivacy(kinds.length ? kinds.slice(0, 2).join(', ') : '개인적인 내용', route);
      if (!how) return null;
      route = await this.platform.audioRoute();
      if (how === 'earphones' && route.headphones === false) { await this.say('이어폰이 빠져 있어서 가리고 읽을게요.', { remember: false }); return 'mask'; }
      await this.gate.confirm(how, route); if (how === 'company') this.cover();
      return how === 'company' ? 'mask' : 'full';
    }
    if (d.habit && !this.reader) await this.say('늘 쓰시던 이어폰이라 바로 읽어 드릴게요.', { remember: false, show: false });
    return d.action === 'full' ? 'full' : 'mask';
  }
  async #read(item, prefix = '') {
    this.last = item;
    const level = this.#level(item);
    const body = speakable(plain(item.text));
    if (!level) { this.emit({ type: 'result', text: prefix + body, at: this.deck?.items.indexOf(item) }); return this.#voice(prefix + body); }

    const how = await this.#allow(item, level);
    if (!how) { this.#keep(item); return 'stopped'; }

    this.last = item; // 방금 물어본 말이 아니라 결과를 다시 듣게
    if (how === 'full') {
      this.emit({ type: 'result', text: prefix + this.#covered(item), full: prefix + body, at: this.deck?.items.indexOf(item) });
      this.fullOnAir = true;
      const r = await this.#voice(prefix + body);
      this.fullOnAir = false; if (r !== 'stopped') this.#heard(item);
      return r;
    }
    this.#keep(item);
    const m = mask(item.text, item.open);
    const hidden = whole(item) || m.spans.length === 0; // 번호는 없지만 내용 자체가 개인적인 경우
    const text = hidden ? '개인적인 내용이라 읽지 않고 보관했어요.' : speakable(plain(m.text));
    this.emit({ type: 'result', text, at: this.deck?.items.indexOf(item) });
    const r = await this.#voice(`${prefix}${text}`);
    if (r !== 'stopped' && !this.toldHeld) { this.toldHeld = true; await this.say('혼자 계실 때 가린 것 읽어 줘라고 말씀하시면 전부 읽어 드려요.', { remember: false }); }
    return r === 'stopped' ? r : 'masked';
  }

  async #voice(text) {
    const my = ++this.seq; this.emit({ type: 'voice', on: true });
    try {
      for (const part of chunks(text)) {
        if (my !== this.seq) return 'stopped';
        await this.platform.tts.speak(part, { rate: this.rate, volume: this.volume, voice: this.tone });
      }
    } finally { if (my === this.seq) this.emit({ type: 'voice', on: false }); }
    return my === this.seq ? 'done' : 'stopped';
  }
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
