// 위험한 버튼 막기. AI의 판단과 상관없이 기기 안에서 정한다.
// 'handoff' 사용자가 직접, 'confirm' 물어보고, 'ok' 그냥 누름.

const LOOK = /(내역|조회|목록|안내|보기|검색|방법|문의|이력|현황|수단|정보|설정|도움말|약관|결과)\s*$/;
const PAY = /(결\s?제\s?(하기|진행|요청|완료|확인|할게요|합니다|해요)|^\s*결\s?제\s*$|원\s?결제|밀어서\s?결제|송금|이체|충전\s?하기|출금|입금\s?하기|매수|매도|pay\s?now|^\s*pay\b|place\s+(your\s+)?order|buy\s?now|purchase|checkout\s+now)/i;
const ACT = /((예매|예약|구매|주문|신청|해지|탈퇴|등록|제출|발권|가입|취소|변경|게시|공유|동의|차단|철회|초기화|양도|반품|환불|발송|전송|삭제|지우기|접수|발급|호출|배차|확정|서명|응모|투표|신고|연장|갱신|계약|위임|수락|초대|참여|참가|구독|교환|체결|(?<!인증\s?번호\s?재?)요청)\s?(하기|받기|합니다|할게요|하겠습니다|해요|확정|완료|요청|신청|취소|하고\s.*)\s*$)|(^\s*(예매|구매|주문|신청|보내기|전송|발송|삭제|지우기|탈퇴|해지|제출|게시|확정|발권|동의|모두\s?동의|전체\s?동의|전화\s?걸기|통화|수락|거절|승낙|올리기|정지\s?하기|로그\s?아웃(하기)?)\s*$)|((선택|전체|모두|회원|일괄|영구|완전)\s?(삭제|지우기|탈퇴|취소|해지)|(삭제|탈퇴|반환|해지|폐기|비우기|초기화|나가기|추방|강퇴|철회|확정|제출)(하기)?|(승차권|접수|결제|구독|가입)\s?취소(하기)?|(이용|카드|계좌|계정|서비스|회선|번호|거래|지급)\s?(일시\s?)?(정지|중지)(하기|신청)?|(?<![미비부])동의\s?(함|해요)?|(체험|구독|멤버십|무료로?|\d\s?([만천]\s?)*원(에|으로)?)\s?시작(하기)?|(작성|글쓰기)\s?완료|(글|사진|후기|리뷰|댓글|답글|게시물|영상|파일)\s?올리기)\s*$|(보내기|바로\s?구매|바로\s?예매|통화하기|전화하기)\s*$|\b(send|delete|remove|submit|post|publish|agree|accept|confirm|book|reserve|order|unsubscribe|subscribe|call)\b/i;
// 끝이 이 말인 짧은 이름. 버튼이면 바로 그 일을 하는 것이고, 다른 쪽을 여는 링크나 탭이면 메뉴 이름일 때가 많다. '예약'뿐인 것은 앱 첫 화면의 메뉴다
const PAY_END = /((결\s?제|충전|납부|후원|기부|입찰|응찰|무통장\s?입금|donate|top[\s-]?up)|(납부|후원|기부|입찰|응찰)\s?(하기|할게요|합니다|해요))\s*$|결\s?제\s?(및|후|하고)\s/i;
const ACT_END = /(\S\s?예약|신청|접수|주문|구매|등록|발급|신고|가입|호출|배차|연장|서명|응모|check\s?out|sign\s?up|register)\s*$|^\s*((네이버|카카오|토스|삼성|애플|엘|스마일|쿠팡?|제로|신한|하나|국민|우리|농협|롯데|SSG|KB)\s?페이|페이코|payco|(n|google|apple|samsung)\s?pay)\s*$/i;
const SEND_WON = /\d\s?([만천]\s?)*원\s?을?\s?보내기|보내기\s*,?\s*[₩￦]?\s?\d[\d,.]*\s?([만천]\s?)*원|돈\s?보내기/;
const ROW = /(오전|오후)\s?\d|\d{1,2}:\d{2}|어제|그제|\d\s?(초|분|시간|일|주)\s?전|안\s?읽은|읽지\s?않은/; // 대화 목록처럼 때가 붙은 줄의 이름
// 이름만으로는 무슨 일인지 모르는 버튼. 뒤의 것은 그냥 다음 단계로 갈 때도 많다
const VAGUE = /^(네|예|넵|응|확인(하기|했습니다|했어요)?|오케이|ok(ay)?|yes|진행(하기)?)$/i, ON = /^(계속(하기|\s?진행(하기)?)?|다음(으로)?(\s?단계)?|((선택|입력|설정|좌석\s?선택)\s?)?완료|시작(하기)?|continue|next|proceed|done)$/i;
const MONEY = '결제|납부|송금|이체|충전|후원|기부|출금|입금|입찰|청구', DEED = '예약|예매|신청|접수|주문|구매|제출|발급|등록|가입|해지|탈퇴|취소|삭제|변경|동의|전송|발송|신고|계약|서명|초기화|반품|환불|확정|차단|정지|연장|양도';
const soon = (w, more = '') => `(${w})\\S{0,2}\\s?(바로|즉시|자동으로|최종)?\\s?(진행|완료|확정|접수|처리|실행)?\\s?((하|되|할|될|됩|합)(시겠|겠|까요|니다|려면${more})|(할|될)\\s?예정)`; // "결제됩니다", "예약을 진행하시겠습니까"
const PAYS = new RegExp(soon(MONEY)), DOES = new RegExp(`${soon(DEED, '|면|며')}|(지우|보내|나가|버리)시겠|(지울|보낼|나갈|버릴)까요`), ANY = new RegExp(`${MONEY}|${DEED}`), DONE = new RegExp(`(${MONEY}|${DEED})\\S{0,2}\\s?(정상\\S*\\s?|성공\\S*\\s?)?(완료|처리|접수|확정)?\\s?(되었|됐|했|하였)`);
const PROMO = /[₩￦]?\d[\d,.]*\s?([만천]\s?)*원\s?(이상|이하|미만|할인|쿠폰|적립|상당|까지|부터)/g, WON = /\d\s?([만천]\s?)*원|[₩￦$]\s?\d/;
const DANGER_HOME = /(가스|오븐|인덕션|전기레인지|보일러|현관|도어락|문\s?열기|잠금\s?해제)/;

/** @param {{label?:string, role?:string, password?:boolean, go?:boolean}} el  go: 다른 쪽을 열기만 하는 링크
 *  @param {string} near 그 버튼 바로 앞에 적힌 글(before) */
export function checkTap(el, appName = '', near = '') {
  if (el.password) return 'ok';
  const name = (el.label ?? '').replace(/[\uE000-\uF8FF\u200b\ufffc]/g, ' ').trim(), all = [], l = pieces(name); // 그림 글꼴의 글자는 이름이 아니다
  const menu = el.go || el.role === '탭', line = l.length > 2 && ROW.test(name) || menu && name.length > 16; // 긴 링크는 기사 제목이나 상품 이름이다
  for (const x of l) all.push(judge(x, el, appName, menu, line || x.length > 30));
  if (/\d\s?(원|명|매|장|개)\s?(예약|예매|구매|주문)(하기)?\s*($|,)/.test(name)) all.push('confirm');
  if (SEND_WON.test(name)) all.push('handoff');
  if (near && l.every(unsure)) all.push(around(l.some((x) => VAGUE.test(x)), near));
  return all.includes('handoff') ? (/^(라디오|체크|선택지)$/.test(el.role) ? 'confirm' : 'handoff') : all.includes('confirm') ? 'confirm' : 'ok'; // '계좌이체' 라디오는 고르기만 하는 것이다. 돈은 그 뒤의 버튼에서 나간다
}
const unsure = (x) => VAGUE.test(x) || ON.test(x);
/** 이름만으로는 무슨 일인지 모르는 버튼인가 */
export const vague = (el) => pieces(el.label).every(unsure);
/** 그 버튼 바로 앞에 적힌 글. '확인'이 무엇을 확인하는지가 여기에 있다. 제목이나 뜬 창의 처음을 만나면 거기까지만 본다 */
export function before(items, el, max = 3) {
  const at = items?.indexOf(el) ?? -1, out = [];
  for (let i = at - 1; i >= 0 && at - i < 14 && out.length < max; i--) { if (/^(창|알림창|확인창|입력창)$/.test(items[i].role)) { const t = items[i].label.match(/^위에 뜬 창: (.+)/); if (t) out.unshift(t[1]); break; } if (!/^(글|제목|이미지 글자)$/.test(items[i].role)) continue; out.unshift(items[i].label); if (items[i].role === '제목') break; }
  return out.join(' ').replace(/\s+/g, ' ').slice(-240);
}
/** 같은 이름의 버튼이 여럿일 때 그 버튼 앞에 적힌 글. "예매"가 세 개면 어느 기차의 것인지 여기에 있다 */
export function among(items, el) {
  const twin = (x) => x !== el && x.label === el.label && x.role === el.role, text = (x) => /^(글|제목)$/.test(x.role), at = items.indexOf(el), out = []; let i = at - 1, n = 1;
  if (!items.some(twin)) return '';
  for (; i >= 0 && !text(items[i]); i--) if (twin(items[i])) n++; // 한 줄에 같은 버튼이 둘이면(일반실, 특실) 몇 번째인지도
  const rest = items.slice(at + 1), from = rest.findIndex(text), to = rest.findIndex((x, k) => k > from && twin(x)); // 첫 줄 위에는 표의 머리글이 있다. 다음 줄만큼만 본다
  const room = items.slice(0, Math.max(0, i)).some(twin) ? 8 : Math.max(1, rest.slice(Math.max(0, from), to < 0 ? 6 : to).filter(text).length);
  for (; i >= 0 && out.length < room && !twin(items[i]); i--) if (text(items[i])) out.unshift(items[i].label);
  return out.length ? `${out.join(', ')}${n > 1 ? `, ${n}번째` : ''}` : '';
}
/** 앞에 적힌 글로 정한다. 돈이 나간다는 말이나 금액이면 넘기고, 되돌리기 어려운 일이면 여쭙고, 이미 끝났다는 알림이면 그냥 누른다 */
function around(sure, near) {
  const t = near.replace(/\s+/g, ' ');
  if (PAYS.test(t)) return 'handoff'; if (DOES.test(t)) return 'confirm';
  if (!sure || DONE.test(t)) return 'ok'; // '다음'과 '계속'은 값 목록 아래에도 있다. 누르면 된다는 말이 있을 때만 막는다
  if (WON.test(t.replace(PROMO, ''))) return 'handoff';
  if (/(선택|입력|로그인|작성|문의|다시)[^.]{0,8}(주세요|주십시오|바랍니다|하세요)|수\s?(있|없)|불가|마감/.test(t)) return 'ok'; // 잘못 넣었거나 안 된다는 알림
  return ANY.test(t) ? 'confirm' : 'ok';
}
// 방금 누른 일이 됐다고 알리면서 다음을 묻는 창: "장바구니에 담았습니다. 이동하시겠습니까?" 확인으로 답하려고 버튼을 또 누르면 두 번 담긴다
const DID = new RegExp(`담(았|겼)(습니다|어요)|(?<!이미\\s?)(${MONEY}|${DEED.replace(/\|(변경|동의)/g, '')}|저장|추가|처리)\\S{0,2}\\s?(정상\\S*\\s?|성공\\S*\\s?)?(완료|처리|접수|확정)?\\s?(되었|됐|했|하였)(습니다|어요)`);
const IDLE = /(로그인|접속|세션|이용)\S{0,3}\s?(시간|상태|유지)|로그\s?아웃|만료/; // 누른 것과 상관없이 때가 되면 뜨는 창
/** 홈페이지가 띄운 확인창(취소로 답해 두었다)을 어떻게 할지. 'handoff' 돈 이야기라 직접 하신다, 'confirm' 그 글을 여쭙고 네면 같은 버튼을 다시 눌러 확인으로 답한다,
 *  'ok' 여쭙지 않는다: 이미 된 일이거나 누른 것과 상관없는 창이라, 다시 누르면 같은 일이 두 번 될 수 있다
 *  @param {{text:string, now?:boolean}} q  now: 누르는 바로 그 순간에 뜬 것
 *  @param {{label?:string, past?:object[], moved?:boolean, sent?:boolean}} o  past: 이 창보다 먼저 뜬 창들, moved: 누른 뒤 화면이 바뀌었거나 무언가 보냈다, sent: 누른 뒤 무언가 보냈다 */
export function checkAsk(q, { label = '', past = [], moved = false, sent = false } = {}) {
  const t = q.text.replace(/\s+/g, ' '), deed = label?.match(ANY)?.[0];
  if (DID.test(t) || past.some((x) => DID.test(x.text) || moved && x.type === 'confirm' && x.ok)) return 'ok';
  if (PAYS.test(t) || WON.test(t.replace(PROMO, '').replace(/(?<![\d,.])0\s?원/g, ''))) return 'handoff';
  if (q.now && !sent) return 'confirm'; // 아무것도 보내지 않고 바로 물었으니 다시 눌러도 된다
  return !IDLE.test(t) && (DOES.test(t) || !!deed && t.includes(deed) && /맞(습니까|나요|으|죠)|진행|계속|이대로/.test(t)) ? 'confirm' : 'ok'; // 보낸 뒤에는 그 일을 할지 묻는 창일 때만. "신청 내역으로 이동하시겠습니까?"는 이미 신청된 뒤일 수 있다
}
/** "예매하기, 59,800원"처럼 이름에 값이나 개수가 붙어도 알아보게, 쉼표로 나누고 끝에 붙은 것을 뗀다 */
function pieces(label) {
  const l = (label ?? '').split(/,(?!\d{3})|[\n·|/]/).map((x) => {
    let t = x.replace(/\s+/g, ' ').trim(), was;
    do { was = t; t = t.replace(/\s*(\([^)]*\)|\[[^\]]*\]|[₩￦]?\s?\d[\d,.]*\s?(만\s?)?(\d[\d,]*\s?)?(원|개|건|명|매|장|편)?|버튼|단추|탭)\s*$/, '').replace(/^[>›»→▶✓✔☑✅•*+]+\s*|\s*[>›»→▶✓✔!~.…]+$/g, '').replace(/^([₩￦]?\d[\d,.]*\s?(원|개|건|명|매|장)?의?|총)\s+/, '').trim(); } while (t !== was);
    return t || x.trim();
  }).filter(Boolean);
  return l.length ? l : [''];
}
function judge(label, el, appName, menu, line) {
  if (LOOK.test(label) && !/동의/.test(label)) return 'ok';
  if (PAY.test(label)) return 'handoff';
  if (!line && PAY_END.test(label)) return menu ? 'confirm' : 'handoff';
  if (ACT.test(label) || !line && !menu && ACT_END.test(label)) return 'confirm';
  if (/인증|승인|허용/.test(label) && !/인증번호|안내/.test(label)) return 'confirm'; // 본인 인증은 하나하나 여쭙는다
  if (!label && /button|단추|버튼|image|이미지|그림|링크|link|메뉴/i.test(el.role ?? '')) return 'confirm';
  if (DANGER_HOME.test(`${label} ${appName}`) && /켜|시작|on|열|해제|전원/i.test(label)) return 'confirm';
  return 'ok';
}

export function checkType(el, text) {
  if (el.password || /비밀\s?번호|password|cvc|cvv|pin\b/i.test(el.label ?? '')) return 'handoff';
  if (/카드\s?번호|card number|유효\s?기간|주민(등록)?\s?번호/i.test(el.label ?? '')) return 'handoff';
  if (/\[가림:/.test(text)) return 'confirm';
  return 'ok';
}

export function checkSubmit(el) {
  return /검색|search|찾기|query/i.test(`${el.label ?? ''} ${el.type ?? ''}`) ? 'ok' : 'confirm';
}

/** 연결된 서비스의 도구: 읽기만 한다고 밝힌 것만 묻지 않는다 */
export function checkService(tool) {
  const hint = `${tool.name ?? ''} ${tool.description ?? ''}`;
  if (/결제|송금|이체|payment|transfer money/i.test(tool.name ?? '')) return 'handoff';
  if (tool.annotations?.readOnlyHint === true && !tool.annotations?.destructiveHint) return 'ok';
  if (/(^|[-_. ])(get|list|search|read|fetch|find|query|lookup)([-_. A-Z]|$)/.test(tool.name ?? '') && !/(send|create|update|delete|remove|보내)/i.test(tool.name ?? '')) return 'ok';
  void hint;
  return 'confirm';
}

/** 글쇠: 보내기, 지우기, 닫기가 되는 것만 여쭌다. enter는 지금 자리가 무엇이냐에 달렸다 */
export function checkKey(keys, focus, title = '', near = '') {
  const k = String(keys ?? '').toLowerCase().replace(/\s/g, '').replace(/return/, 'enter');
  if (/^(alt\+f4|(ctrl|cmd)\+[wq]|(shift\+)?delete|(ctrl|cmd|shift|alt)\+(delete|backspace|d|enter)|alt\+s|win\+.*|ctrl\+alt\+.*)$/.test(k)) return 'confirm';
  if (k !== 'enter' && k !== 'space') return 'ok';
  if (!focus) return k === 'enter' ? 'confirm' : 'ok';
  if (focus.password) return 'handoff';
  if (focus.role === '입력칸') return k === 'space' ? 'ok' : checkSubmit(focus);
  return checkTap(focus, title, near);
}
