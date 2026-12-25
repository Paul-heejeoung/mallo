// 답에 본인만 아는 것이 섞였을 수 있는지 지켜본다. 누구나 보는 웹 글만 찾아본 답이면, 연금 금액이나 장애 정도 같은 낱말만으로 가리지 않는다.
// 새는 쪽이 더 나쁘다. AI의 말만 믿지 않고, 하나라도 의심스러우면 본인 것으로 본다.
import { detect, isHealth } from './privacy.js';

const LOOK = /^(web_(search|open|look|tap|scroll|back|type)|ask_user)$/, OUT = /로그\s?아웃|log\s?-?out|sign\s?-?out/i;
/** 홈페이지의 이름. 로그인 화면과 그 안의 화면은 앞부분만 다르다: nid.naver.com, pay.naver.com */
const site = (u) => { try { const h = new URL(u).hostname.split('.'); return h.slice(h.length > 2 && /^(co|or|go|ac|ne|re|pe|com|net|org)$/.test(h.at(-2)) ? -3 : -2).join('.'); } catch { return ''; } };
const near = (t) => detect(t).length > 0 || isHealth(t);

export class Own {
  constructor(store) { this.store = store; this.sites = null; this.told = new WeakSet(); this.mine = true; this.web = false; this.words = []; }
  /** mixed: 멈춘 일을 잇거나, 쓰시던 앱의 화면에서 시작했다 */
  async start(mixed) {
    this.mine = mixed; this.web = false; this.words = [];
    if (!this.sites) { let l; try { l = await this.store?.get('web.own'); } catch { /* 적어 둔 것을 못 읽음 */ } this.sites ??= new Set(l ?? []); }
  }
  said(t) { this.words.push(t); }
  tool(name) { if (!LOOK.test(name)) this.mine = true; else if (name !== 'ask_user') this.web = true; }
  /** 로그인되어 있는 화면이거나, 전에 로그인하신 홈페이지다 */
  saw(s) { if (this.sites?.has(site(s.url)) || [s.title, ...(s.items ?? []).flatMap((e) => [e.label, e.value])].some((t) => OUT.test(t ?? ''))) this.mine = true; }
  /** 직접 하실 차례를 거친 홈페이지는 로그인이 남아 있을 수 있어, 다음에도 본인 것으로 본다 */
  handed(s) { this.mine = true; const h = site(s?.url); if (h && this.sites && !this.sites.has(h)) { this.sites.add(h); Promise.resolve(this.store?.set('web.own', [...this.sites])).catch(() => {}); } }
  /** r: AI가 끝내며 한 말. said: 부탁하신 말과 알아 둔 것, past: 앞에서 나눈 이야기 */
  open(r, said, past) {
    const words = [...said, ...this.words].filter(Boolean).join('\n');
    return r.private === false && this.web && !this.mine && !near(words) && !past.some((m) => this.told.has(m)) && !/\[가림:/.test(JSON.stringify([r.summary, r.details ?? '']));
  }
  /** 본인 이야기가 든 대화. 이어서 하신 부탁의 답에 섞일 수 있다 */
  keep(out, msgs) { if (!out.open && (out.private || near([out.summary, ...out.details].join('\n')))) for (const m of msgs) this.told.add(m); }
}
