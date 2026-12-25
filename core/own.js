// 답에 본인만 아는 것이 섞였을 수 있는지 지켜본다. 누구나 보는 웹 글만 찾아본 답이면, 연금 금액이나 장애 정도 같은 낱말만으로 가리지 않는다.
// 새는 쪽이 더 나쁘다. AI의 말만 믿지 않고, 하나라도 의심스러우면 본인 것으로 본다.
import { detect, isHealth } from './privacy.js';

const LOOK = /^(web_(search|open|look|tap|scroll|back|type)|ask_user)$/, OUT = /로그\s?아웃|log\s?-?out|sign\s?-?out/i;
/** 홈페이지의 이름. 로그인 화면과 그 안의 화면은 앞부분만 다르다: nid.naver.com, pay.naver.com */
const site = (u) => { try { const h = new URL(u).hostname.split('.'); return h.slice(h.length > 2 && /^(co|or|go|ac|ne|re|pe|com|net|org)$/.test(h.at(-2)) ? -3 : -2).join('.'); } catch { return ''; } };
const SEARCH = /^https?:\/\/(?:m\.)?search\.naver\.com\//; // 찾은 결과에는 남의 이름과 마이페이지 링크가 섞여 있다
/** 휴대폰 홈페이지는 로그아웃을 메뉴 속에 숨겨 둔다. 이름이나 마이페이지, 잔액 칸이 보이는데 로그인 버튼이 없으면 로그인한 화면으로 본다 */
const IN = /^(?:로그인(?:\s?하기)?|(?:로그인\s?[/·|,]?\s?)?회원\s?가입(?:\s?하기)?|log\s?-?in|sign\s?-?(?:in|up))$/i;
const ME = /^(?!선생|부모|고객|하나|예수|어머|아버|할머|사장|원장|기사|교수|대표|작성자)[가-힣*○●]{2,5}\s?님(?![가-힣])|^(?:마이|(?:마이|my)\s?페이지|my\s?(?:page|info)|(?:내|회원)\s?정보(?:\s?(?:관리|수정|조회))?|(?:마지막|최근|최종)\s?(?:로그인|접속).{0,30}|로그인\s?(?:시간\s?)?연장.{0,10}|(?:내|나의|보유)\s?(?:계좌|통장|자산|포인트|쿠폰|주문|예약|진료|처방|보험|연금|카드|결제|구매|신청)(?!.*(?:알아보기|찾기|한눈에|만들기))(?:\s?[가-힣]{1,6}){0,2}|(?:입출금|거래|결제|구매|주문|이용|출금|입금|승인|납부|청구|진료|처방|수급|예약)\s?(?:내역|상세|기록|현황)(?:\s?조회)?|(?:입출금\s?)?통장|(?:전체\s?)?계좌\s?조회|(?:검사\s?)?결과\s?조회|조회\s?결과)$/i;
const MYURL = /[/.](?:my(?:page|info|account|pay)?|mbr|member|account|orders?(?:list|detail)?)(?:[/.?#]|$)/i;
/** 답이 하신 일을 말하거나("결제하셨어요") 이름을 부르면 본인 이야기다 */
const TOLD = /셨(?:어요|습니다|네요|대요|고|는데)|(?:회원|고객)님|(?:^|[^가-힣])(?!선생|부모|어머|아버|사장|원장|기사|교수|대표)[가-힣]{2,4}님(?:의|은|이|께)/;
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
  saw(s) {
    const l = [s.title, ...(s.items ?? []).flatMap((e) => [e.label, e.value])].map((t) => (t ?? '').trim());
    if (this.sites?.has(site(s.url)) || l.some((t) => OUT.test(t)) || !SEARCH.test(s.url ?? '') && !l.some((t) => IN.test(t)) && (MYURL.test(s.url ?? '') || l.some((t) => t.length < 40 && ME.test(t)))) this.mine = true;
  }
  /** 직접 하실 차례를 거친 홈페이지는 로그인이 남아 있을 수 있어, 다음에도 본인 것으로 본다 */
  handed(s) { this.mine = true; const h = site(s?.url); if (h && this.sites && !this.sites.has(h)) { this.sites.add(h); Promise.resolve(this.store?.set('web.own', [...this.sites])).catch(() => {}); } }
  /** r: AI가 끝내며 한 말. said: 부탁하신 말과 알아 둔 것, past: 앞에서 나눈 이야기 */
  open(r, said, past) {
    const words = [...said, ...this.words].filter(Boolean).join('\n');
    return r.private === false && this.web && !this.mine && !near(words) && !past.some((m) => this.told.has(m)) && !/\[가림:/.test(JSON.stringify([r.summary, r.details ?? ''])) && !TOLD.test([r.summary, ...[r.details ?? []].flat()].join('\n'));
  }
  /** 본인 이야기가 든 대화. 이어서 하신 부탁의 답에 섞일 수 있다 */
  keep(out, msgs) { if (!out.open && (out.private || near([out.summary, ...out.details].join('\n')))) for (const m of msgs) this.told.add(m); }
}
