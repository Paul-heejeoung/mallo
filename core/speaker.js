// 결과를 소리로 전하는 곳. 개인정보 원문이 소리가 되는 길은 present() 하나뿐이다.
import { detect, mask, kindsOf, isHealth } from './privacy.js';
import { speakable, chunks } from './text.js';
import { plain } from './words.js';

const NTH = ['', '첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
export class Speaker {
  /** @param {{platform, gate, emit:(e)=>void, askPrivacy:(why:string, route)=>Promise<'earphones'|'alone'|'company'>}} o */
  constructor({ platform, gate, emit, askPrivacy }) {
    Object.assign(this, { platform, gate, emit, askPrivacy });
    this.rate = 1; this.volume = 1;
    this.length = 'normal';    // short: 결론만, normal: 결론과 남은 개수, long: 끝까지
    this.reader = false;       // true면 톡백·보이스오버가 대신 읽는다
    this.deck = null;          // {items:[{text,private}], at}
    this.last = null;          // 다시 듣기용 {text, private}
    this.held = [];            // 가리고 읽은 것
    this.seq = 0;
    this.fullOnAir = false;
  }

  /** 안내 말. 혹시 번호가 섞여도 언제나 가린다. */
  async say(text, { remember = true, show = true, keepTerms = false } = {}) {
    if (this.hush) return 'stopped';
    const { text: safe } = mask(text);
    const out = speakable(keepTerms ? safe : plain(safe));
    if (remember) this.last = { text, private: false, guide: true };
    if (show) this.emit({ type: 'say', text: out });
    return this.#voice(out);
  }

  /** 결과를 전한다. summary 먼저, details는 '다음'으로 하나씩. */
  async present({ summary, details = [], private: priv = false }) {
    if (this.hush) return 'stopped';
    const items = [summary, ...details].filter((t) => t && String(t).trim()).map((t) => ({ text: String(t), private: priv }));
    if (!items.length) return;
    this.deck = { items, at: 0 };
    this.platform.signal(this.#level(items[0]) ? 'private' : 'done');
    const how = await this.#read(items[0]);
    if (how === 'stopped') return how;
    const rest = items.length - 1;
    this.emit({ type: 'more', rest });
    if (this.length === 'long' && rest > 0) return this.readAll();
    if (this.length === 'short') return;
    if (rest > 0) await this.say(rest === 1 ? '자세한 내용이 하나 더 있어요. 다음이라고 말씀해 주세요.' : `자세한 내용이 ${rest}개 있어요. 다음이라고 하시면 하나씩 읽어 드려요.`, { remember: false });
  }

  async move(step) {
    const d = this.deck;
    if (!d) return this.say('지금은 넘길 내용이 없어요.');
    const to = d.at + step;
    if (to < 0) return this.say('처음이에요.');
    if (to >= d.items.length) return this.say('끝까지 다 읽었어요. 처음부터 들으시려면 처음부터라고 말씀해 주세요.');
    d.at = to; this.emit({ type: 'more', rest: d.items.length - 1 - to });
    return this.#read(d.items[to], d.items.length > 2 && to > 0 ? `${NTH[to] ?? `${to}`} 번째. ` : '');
  }
  async readAll(fromStart = false) {
    const d = this.deck;
    if (!d) return this.say('지금은 읽을 내용이 없어요.');
    for (let i = fromStart ? 0 : d.at + 1; i < d.items.length; i++) {
      d.at = i;
      if (await this.#read(d.items[i]) === 'stopped') return;
    }
  }
  async restart() { if (this.deck) this.deck.at = 0; return this.move(0); }
  async repeat() {
    if (!this.last) return this.say('아직 말씀드린 것이 없어요.');
    return this.last.guide ? this.say(this.last.text) : this.#read(this.last);
  }
  /** '가린 것 읽어 줘' */
  async readHeld() {
    if (!this.held.length) return this.say('가려 둔 내용이 없어요.');
    const list = this.held.splice(0);
    if (this.gate.trust?.how === 'company') this.gate.forgetNow(); // 상황이 바뀌었을 수 있으니 다시 확인
    for (const [i, it] of list.entries()) {
      if (await this.#read(it) === 'stopped') { this.held.unshift(...list.slice(i)); return; }
    }
  }

  stop() { this.seq++; this.fullOnAir = false; this.platform.tts.stop(); }

  /** 이어폰 상태가 바뀜 */
  routeChanged(route) {
    const lost = this.gate.routeChanged(route);
    if (lost && this.fullOnAir) {
      this.stop();
      this.emit({ type: 'remask' });
      this.platform.signal('private');
      this.say('이어폰이 빠져서 읽기를 멈췄어요. 다시 들으시려면 다시라고 말씀해 주세요.', { remember: false });
    } else if (lost) this.emit({ type: 'remask' });
  }

  #level(item) {
    const spans = detect(item.text);
    return Math.max(0, ...spans.map((s) => s.level), item.private || isHealth(item.text) ? 1 : 0);
  }

  async #read(item, prefix = '') {
    this.last = item;
    const level = this.#level(item);
    const body = speakable(plain(item.text));
    if (!level) { this.emit({ type: 'result', text: prefix + body }); return this.#voice(prefix + body); }

    let route = await this.platform.audioRoute();
    let d = this.gate.decide(level, route);
    if (d.action === 'ask') {
      const kinds = kindsOf(detect(item.text));
      const how = await this.askPrivacy(kinds.length ? kinds.slice(0, 2).join(', ') : '개인적인 내용', route);
      if (!how) { this.held.push(item); return 'stopped'; }
      route = await this.platform.audioRoute();
      await this.gate.confirm(how, route);
      d = { action: how === 'company' ? 'mask' : 'full' };
    } else if (d.habit) await this.say('늘 쓰시던 이어폰이라 바로 읽어 드릴게요.', { remember: false, show: false });

    this.last = item; // 방금 물어본 말이 아니라 결과를 다시 듣게
    if (d.action === 'full') {
      this.emit({ type: 'result', text: prefix + speakable(plain(mask(item.text).text)), full: prefix + body });
      this.fullOnAir = true;
      const r = await this.#voice(prefix + body);
      this.fullOnAir = false;
      return r;
    }
    this.held.push(item);
    const m = mask(item.text);
    const hidden = m.spans.length === 0; // 번호는 없지만 내용 자체가 개인적인 경우
    const text = hidden ? '개인적인 내용이라 읽지 않고 보관했어요.' : speakable(plain(m.text));
    this.emit({ type: 'result', text });
    const r = await this.#voice(`${prefix}${text}`);
    if (r !== 'stopped' && !this.toldHeld) { this.toldHeld = true; await this.say('혼자 계실 때 가린 것 읽어 줘라고 말씀하시면 전부 읽어 드려요.', { remember: false }); }
    return r;
  }

  async #voice(text) {
    const my = ++this.seq;
    if (this.reader) { this.emit({ type: 'announce', text }); await wait(Math.min(9000, 500 + text.length * 90 / this.rate)); return my === this.seq ? 'done' : 'stopped'; }
    for (const part of chunks(text)) {
      if (my !== this.seq) return 'stopped';
      await this.platform.tts.speak(part, { rate: this.rate, volume: this.volume });
    }
    return my === this.seq ? 'done' : 'stopped';
  }
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
