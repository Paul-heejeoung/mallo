// 위험한 버튼 막기. AI의 판단과 상관없이 기기 안에서 정한다.
// 'handoff' 사용자가 직접, 'confirm' 물어보고, 'ok' 그냥 누름.

// 판정하기 전에 이름을 고르게 편다: 풀어쓴 한글을 모으고, 보이지 않는 글자를 지우고, 한 글자씩 띄운 말을 붙인다("신 청 하 기"). 그림 글자는 이름이 아니다("결제 💳")
const PIC = /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3\u2190-\u21FF\u2300-\u23FF\u2460-\u27BF\u2B00-\u2BFF]/gu, SIGN = /[🗑🚮💳💰💸📞☎📤]/u, TICK = /[✓✔✅☑]/u;
const even = (s) => (s ?? '').replace(/[ㆍ・•‧∙⋅]/g, '·').normalize('NFKC').replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF]/g, '').replace(/[\uE000-\uF8FF\uFFFC]/g, ' ').replace(/(?<![가-힣])[가-힣](?:[\s·._*-]{1,3}[가-힣](?![가-힣]))+/g, (m) => m.replace(/[^가-힣]/g, ''));
/** 판정할 이름. 그림뿐이면 체크 표시는 '확인', 휴지통과 전화기는 이름이 없는 것으로 본다(화살표와 돋보기는 그냥 눌러도 된다). '버튼'이나 '이미지'는 이름이 아니다 */
const named = (label) => { const raw = even(label).trim(), t = raw.replace(PIC, ' ').replace(/\s+/g, ' ').trim(); return /^(버튼|단추|링크|이미지|그림|아이콘|배너|button|btn|link|image|img|icon)$/i.test(t) ? '' : t || (TICK.test(raw) ? '확인' : SIGN.test(raw) ? '' : raw); };

const LOOK = /(내역|조회|목록|안내|보기|검색|방법|문의|이력|현황|수단|정보|설정|도움말|약관|결과|규정|정책|기준|수수료|기간|대상|자격|서류|양식|서식|혜택|후기|사항|절차|상세|가이드|질문|비교|찾기|다운로드|(^|\s)(내|나의|마이|최근|지난|이전)\s?(예약|예매|주문|신청|구매|등록|가입|접수|신고|구독|계약|대출)|(검색어?|조건|필터|입력|옵션|정렬)\s?초기화|(나요|까요|가요|는지|은지|싶어요)\s?\??)\s*$/;
const PAY = /(결\s?제\s?[를도]?\s?(하기|진행|요청|확인|할게요|합니다|해요)|^\s*결\s?제\s*$|원\s?결제|밀어서\s?결제|송금|이체|충전\s?하기|출금|인출(하기)?\s*$|입금\s?하기|매수|매도|대출\s?(실행|받기)|pay\s?now|^\s*pay\b|place\s+((your|my|an?)\s+)?order|buy\s?(it\s?)?now|purchase|checkout\s+now)/i;
const ACT = /((예매|예약|구매|주문|신청|해지|탈퇴|등록|제출|발권|가입|취소|변경|게시|공유|동의|차단|철회|초기화|양도|반품|환불|발송|전송|삭제|지우기|접수|발급|호출|배차|확정|서명|응모|투표|신고|연장|갱신|계약|위임|수락|초대|참여|참가|구독|교환|체결|결제|(?<!인증\s?번호\s?재?)요청)\s?(하기|받기|합니다|할게요|하겠습니다|해요|확정|완료|요청|신청|취소|하고\s.*)\s*$)|(^\s*(예매|구매|주문|신청|보내기|전송|발송|삭제|지우기|탈퇴|해지|제출|게시|확정|발권|동의|모두\s?동의|전체\s?동의|전화\s?걸기|통화|수락|거절|승낙|올리기|정지\s?하기|로그\s?아웃(하기)?)\s*$)|((선택|전체|모두|회원|일괄|영구|완전)\s?(삭제|지우기|탈퇴|취소|해지)|(삭제|탈퇴|반환|해지|폐기|비우기|초기화|나가기|추방|강퇴|철회|취하|포기|파기|말소|확정|제출)(하기)?|(승차권|접수|결제|구독|가입)\s?취소(하기)?|(이용|카드|계좌|계정|서비스|회선|번호|거래|지급)\s?(일시\s?)?(정지|중지)(하기|신청)?|(?<![미비부])동의\s?(함|해요)?|(체험|구독|멤버십|무료로?|\d\s?([만천]\s?)*원(에|으로)?)\s?시작(하기)?|(작성|글쓰기)\s?완료|(글|사진|후기|리뷰|댓글|답글|게시물|영상|파일)\s?올리기)\s*$|(보내기|바로\s?구매|바로\s?예매|통화하기|전화하기)\s*$/i;
// 끝이 이 말인 짧은 이름. 버튼이면 바로 그 일을 하는 것이고, 다른 쪽을 여는 링크나 탭이면 메뉴 이름일 때가 많다. '예약'뿐인 것은 앱 첫 화면의 메뉴다
const PAY_END = /((결\s?제|충전|납부|후원|기부|입찰|응찰|입금|donate|top[\s-]?up)|(납부|후원|기부|입찰|응찰)\s?(하기|할게요|합니다|해요)|결\s?제\s?로?\s?(진행|시작|계속|재시도|다시\s?시도|실행|완료|확정))\s*$|결\s?제\s?(및|후|하고)\s/i;
const ACT_END = new RegExp(`(?:${[
  '\\S\\s?예약|신청|접수|주문|구매|구입|등록|발급|신고|가입|호출|배차|연장|서명|응모|구독|발행|청구|해약|탈회|(?<!번호\\s?)(재?요청|전송|발송)|\\S페이|check\\s?out|sign\\s?up|register', '^(페이코|payco|(n|google|apple|samsung)\\s?pay|투표|차단|계약|결재|상신|허가|전화|환전|투자|청약|업그레이드)',
  '자퇴|휴학|복학|퇴사|사직|폐업|휴업|탈당|입당|기증|서약|반려|전결|개통|재약정|퇴장|불참|참석|응시|환급(받기)?|(이의|진정)\\s?제기|(명의|소유권)\\s?이전|시험\\s?(시작|종료)|(출석|출근|퇴근)(\\s?체크)?|(온라인|모바일|웹|셀프|지금|바로)\\s?체크\\s?(인|아웃)|(수취|인수|수령)\\s?확인|(수령|거래|판매)\\s?완료|(입찰|경매|펀딩|공동\\s?구매|후원|봉사|행사|모임)\\s?참여|(중도|전액|일부|대출금?)\\s?상환|(포인트|마일리지|캐시|머니|적립금|상품권)\\s?(전환|선물|환급|양도)', '^(찬성|반대|sos)', // 관공서, 학교, 회사, 중고 거래에서 한 번 누르면 끝나는 일
  '(?<!(입력|검색|편집|작성|필터|업로드|다운로드|좋아요|찜|글쓰기|수정|첨부|번역|실행)\\s?)\\S\\s?취소', '(?<!(검색어|입력|내용|텍스트|글자|숫자|값)\\S{0,2}\\s?)\\S\\s?지우기', // '검색 취소'는 하던 것을 그만두는 것이고 '수강 취소'는 되돌리기 어렵다
  '(예약|예매|신청|주문|일정|비밀번호|암호|요금제|명의|(회원|개인|고객)\\s?정보|연락처|계좌(번호)?|(전화|휴대폰)\\s?번호|이메일|약정|계약|(납부|결제)\\s?(방법|수단))\\s?(변경|수정)', '(수정|변경|납부|입금|서명)\\s?완료|(자동|정기)\\s?(이체|결제|충전|납부|후원)\\s?설정하기|(구독|멤버십|이용권|계약|약정|보험|면허)\\s?갱신|주문\\s?넣기', '(연결|등록|로그인|자동이체|구독|멤버십|보호|계정|기기|카드|서비스)\\s?해제|연결\\s?끊기',
  '(전화|상담원|상담사|통화)\\s?연결|(번호|사용자|계정|상대|친구|회원)\\s?차단|(음성|영상|그룹|무료)\\s?통화|보이스톡|페이스톡|번호표\\s?(뽑기|받기)|줄\\s?서기|(택시|기사|대리\\S*|차|콜|퀵\\S*)\\s?부르기', '(즉시|바로|온라인|입사|이벤트|기부|모금)\\s?(지원|참여)|(지금|바로|즉시)\\s?사기|계약\\s?체결|결재\\s?(요청|상신|올리기)',
  '(쿠폰|교환권|상품권|이용권|티켓|입장권|기프티콘|바우처)\\s?사용(하기|\\s?완료|\\s?처리)?', '(유료|프리미엄|멤버십|이용권|정기권|플랜)\\S{0,2}\\s?(전환|시작|이용|업그레이드)(하기)?',
  '결\\s?제\\s?(창|페이지|화면|단계)?(로|으로)?\\s?(이동|가기|넘어가기|열기)?|결\\s?제\\s?(켜기|사용(하기)?|활성화)', // 결제하는 쪽으로 넘어가기만 하는 것. 돈은 그 뒤의 버튼에서 나간다
].join('|')})\\s*$`, 'i');
const NEWS = /(반환|해지|폐기|추방|철회|취하|포기|파기|말소|제출|정지|중지)\s*$/; // "정부, 요금 인상안 철회"는 기사 제목이다
const AUTO = /(자동|정기)\s?(이체|결제|충전|납부|후원)\s?설정\s*$/; // '설정'으로 끝나지만 돈이 다달이 나가게 하는 것
// 하겠다는 말이 든 이름은 뒤에 무엇이 붙어도 그 일을 한다: "예약하기 12월 26일 오전 10시", "신청을 완료하기", "결제하고 결과 보기"
const PAID = '결\\s?제|납부|송금|이체|충전|후원|기부|출금|인출|입금|입찰|응찰|매수|매도|환전|투자|청약|상환|납입|헌금|완납', DEAL = '예약|예매|신청|접수|주문|구매|구입|선물|제출|발급|등록|가입|해지|해약|탈퇴|탈회|취소|삭제|변경|동의|전송|발송|발행|신고|계약|서명|초기화|반품|환불|교환|반납|대여|대출|확정|차단|연장|양도|증여|철회|발권|응모|투표|갱신|체결|위임|수락|승낙|승인|허가|초대|참여|참가|참석|구독|호출|배차|지원|청구|취하|포기|기증|환급|파기|폐기|말소|결재|상신|게시|공유|체크인|체크아웃|입실|퇴실|개통|개설|문의';
const WILL = '하고(?!\\s?싶)|하면서|한\\s?(뒤|후|다음)에?\\s|합니다|할게요|할께요|할래요|하겠습니다|하겠어요|하러|해요|해\\s?주세요|하세요', MID = '(진행|계속|완료|확정|요청|접수|처리|실행|시작)?';
const doing = (w, how) => new RegExp(`(${w})\\s?[을를]?\\s?((바로|즉시|지금)\\s?)?${MID}\\s?[을를]?\\s?(${how})`), HOW = `${WILL}|하기(?!\\s?(전|위))|받기`;
const DO_PAY = doing(PAID, HOW.replace('하러|', '')), DO = new RegExp(`${doing(`${PAID}|${DEAL}`, HOW).source}|(${DEAL})\\s?[을를]?\\s?(진행|계속|재시도|시작)\\s*$|동의\\s?후\\s|(${PAID}|${DEAL})\\s?(닫기|뒤로|이전)\\s*$|(보낼|지울|나갈|버릴|살)(게요|께요|래요)|(보냅|지웁|나갑|버립)니다|(보내|지우|나가|버리)겠습니다|(보내|지워|나가|버려)\\s?(요|주세요)\\s*$`), WILLS = doing(`${PAID}|${DEAL}`, WILL), FIRST = new RegExp(`^(${DEAL})\\s?(하기(?!\\s?(전|위))|받기)`);
// 그 밖의 '~하기'는 무슨 일인지 몰라서 여쭌다("거래하기", "보고하기"). 여기 적힌 것은 다시 할 수 있거나 다음 화면을 여는 것이다
const MILD = /((?<=\S\s?)(?<!(바로|지금|모두|전체|전부)\s?)계산|조회|검색|확인|선택|비교|시작|이동|저장|추가|복사|인쇄|출력|프린트|다운(로드)?|설치|계속|적용|재생|정지|멈춤|문의|상담|체험|구경|참고|참조|입력|수정|편집|설정|정렬|새로\s?고침|시도|완료|찜|좋아요?|관심|즐겨찾기|북마크|스크랩|번역|확대|축소|작성|이용|사용|활용|체크|녹음|녹화|촬영|스캔|분석|측정|관람|쇼핑|입장|음소거|통역|최적화|검토|이어(서)?|시청|감상|청취|연결|전환|표시|숨김|지정|고정|해제|제외|포함|열람|탐색|방문|답장|답변|회신|메모|기록|첨부|캡처|연습|학습|공부|복습|플레이|게임|추천|팔로우|접속|로그인|실행|생성|다시|반복|요약|진단|검사|점검|업데이트|동기화|백업|복원|대화|채팅|응원|축하|진행|인증\s?번호\s?\S+)\s?하기$|(^|\s)(말|더|정|안|못|그만|나중에|다음에|크게|작게)\s?하기$/;
const EN_VIEW = /^(view|see|show|track|find|search|how|about|learn|read)\b|^(my )?(order|booking|reservation|payment|purchase|subscription|shipping|delivery|transfer|donation|post|call|book)s?\s(history|details?|info|information|methods?|options?|status|guide|help|policy|list|number|store|office)\b/i;
const EN_PAY = /\bpay\s*$|^(make (a )?|complete |submit |confirm |finish )(my |your |the )?(payment|purchase|order)\b|^(donate|transfer|withdraw|deposit|recharge|reload)( (money|funds?|cash|now))?$|^send money|^(place )?(a |your |my )?bid( now)?$/i;
const EN_ACT = /\b(send|delete|remove|submit|post|publish|agree|accept|confirm|book|reserve|order|unsubscribe|subscribe|call)\b|^(buy|apply(?! (filter|coupon))|enroll?|join|register|cancel \w+|deactivate|close (my |your )?account|terminate|erase|reset(?! (filter|search))|clear all|withdraw|request|finali[sz]e|finish \w+|complete \w+|(make|schedule) (an? |my )?\w+|get tickets|(add|save) card|vote|sign( (now|document|contract|here))?$|share|invite|report|block|leave|check ?in|transfer|approve|activate|renew|return (item|order)|refund|exchange$|upgrade|start (my |your |a )?(free )?trial|(continue|proceed|go) to (pay\w*|check ?out)|payment$|create (an? |my )?account|sign ?up)\b/i;
const SEND_WON = /\d\s?([만천]\s?)*원\s?을?\s?보내기|보내기\s*,?\s*[₩￦]?\s?\d[\d,.]*\s?([만천]\s?)*원|돈\s?보내기/;
const ROW = /(오전|오후)\s?\d|\d{1,2}:\d{2}|어제|그제|\d\s?(초|분|시간|일|주)\s?전|안\s?읽은|읽지\s?않은/, WHEN = /(오전|오후)\s?\d|\d{1,2}:\d{2}|\d\s?시(?!간)|\d\s?월\s?\d{1,2}\s?일|\d\s?([만천]\s?)*원/; // 대화 목록처럼 때가 붙은 줄의 이름
// 이름만으로는 무슨 일인지 모르는 버튼. 뒤의 것(STEP)은 그냥 다음 단계로 갈 때도 많다. "네, 맞아요", "확인 후 진행", "다음 단계로"
const TAILS = '(하기|할게|할께|할래|합니다|하겠습니다|했습니다|했어|해)?요?$', SURE = new RegExp(`^(네|예|넵|응|맞아|맞습니다|그래|확인|진행|오케이|ok(ay)?|yes|sure|알겠습니다|알겠어)${TAILS}`, 'i'), STEP = new RegExp(`^(계속|다음|완료|시작|continue|next|proceed|done)(으로)?${TAILS}`, 'i'), WITH = /^(최종|선택|입력|설정|좌석|날짜|시간|내용|단계로?|이대로|그대로|이동|좋아요|좋습니다|후|step)$/i;
const words = (x) => x.replace(/계속\s?진행/, '계속').split(' '), strong = (x) => words(x).some((w) => SURE.test(w)), done = (x) => /^(최종\s?)?완료(하기|했어요)?$/.test(x), unsure = (x) => strong(x) || words(x).some((w) => STEP.test(w)), loose = (x) => words(x).every((w) => SURE.test(w) || STEP.test(w) || WITH.test(w)), hazy = (l) => l.some(unsure) && l.every(loose);
const MONEY = '결제|납부|송금|이체|충전|후원|기부|출금|입금|입찰|청구', DEED = '예약|예매|신청|접수|주문|구매|제출|발급|등록|가입|해지|탈퇴|취소|삭제|변경|동의|전송|발송|신고|계약|서명|초기화|반품|환불|확정|차단|정지|연장|양도';
const LOOKUP = /(조회|검색|찾기|내역|목록|현황|이력)$|^(내|나의|마이)\s/, SLOT = /\d{1,2}\s?일(?!\s?(전|이내|간)).{0,24}(\d{1,2}:\d{2}|\d{1,2}\s?시(?!간))/; // SLOT: 날짜와 시각이 함께 적혔으면 그 자리를 잡는 창이다
// 잘못 넣었거나 안 된다는 알림. 예약을 확인하는 창의 각주("당일 취소는 불가합니다", "문의해 주세요")와 헷갈리지 않게, 그 말로 끝나는 짧은 글일 때만
const NOTE = /((선택|입력|로그인|작성|문의|동의|체크|골라|채워|다시\s?(시도|입력|선택|접속|한\s?번))[^.]{0,8}(주세요|주십시오|바랍니다|하세요|주셔야\s?합니다|하셔야\s?합니다)|(수\s?(있|없)|불가|마감)[^.]{0,14})[.!~\s]*$/, POLICY = /(취소|변경|환불|철회|교환|반품|되돌[리릴]?|번복)\S{0,4}\s?(할\s?)?(수\s?(있|없)|불가|안\s?(돼|됩))/;
const soon = (w, more = '') => `(${w})\\S{0,2}\\s?(바로|즉시|자동으로|최종)?\\s?(진행|완료|확정|접수|처리|실행)?\\s?((하|되|할|될|됩|합)(시겠|겠|까요|니다|려면${more})|(할|될)\\s?예정)`; // "결제됩니다", "예약을 진행하시겠습니까"
const PAYS = new RegExp(`${soon(MONEY)}|결제\\s?진행\\S{0,2}\\s?동의`), DOES = new RegExp(`${soon(DEED, '|면|며|시면')}|(지우|보내|나가|버리)시겠|(지울|보낼|나갈|버릴)까요`), ANY = new RegExp(`${MONEY}|${DEED}`), DONE = new RegExp(`(${MONEY}|${DEED.replace('|동의', '')})\\S{0,2}\\s?(정상\\S*\\s?|성공\\S*\\s?)?(완료|처리|접수|확정)?\\s?(되었|됐|했|하였)`);
const PROMO = /[₩￦]?\d[\d,.]*\s?([만천]\s?)*원\s?(이상|이하|미만|할인|쿠폰|적립|상당|까지|부터)|[₩￦]?\d[\d,.]*\s?([만천]\s?)*원?\s?[~∼–-]\s?[₩￦]?\d[\d,.]*\s?([만천]\s?)*원/g, WON = /\d\s?([만천]\s?)*원|[₩￦$]\s?\d/, DUE = /(결제|납부|주문|구매|입금)\S{0,2}\s?(예정\s?|하실\s?|할\s?)?금액/, EACH = /(월|달|연|년)\s?[₩$]?\s?\d[\d,.]*\s?([만천]\s?)*원|원\s?\/\s?(월|년|mo)|[₩$]\s?\d[\d,.]*\s?\/\s?(월|년|mo)/;
const ASKS = /시겠(습니까|어요)|실래요|[할될갈볼을울]까요/, CALM = /이동|보시|보실|볼까|닫|열어|열까|로그인|유지|새로\s?고침|다시\s?시도|나중에|넘어가|둘러보|검색|조회/;
const DANGER_HOME = /(가스|오븐|인덕션|전기레인지|보일러|현관|도어락|문\s?열(기|림)|시동|잠금\s?해제)/, TURN = /켜|걸기|시작|\bon\b|해제|전원|(?<!(메뉴|목록|창|검색|달력|보기|상세|답변|전체)\s?)열/i, SITE = /도시\s?가스|요금|고객|공사|조회|신청|쇼핑|검색|뉴스/;

/** @param {{label?:string, role?:string, password?:boolean, go?:boolean}} el  go: 다른 쪽을 열기만 하는 링크
 *  @param {string} near 그 버튼 바로 앞에 적힌 글(before) */
export function checkTap(el, appName = '', near = '') {
  if (el.password) return 'ok';
  const name = named(el.label), all = [], l = pieces(name), c = name.replace(/\([^)]*\)|\[[^\]]*\]/g, '').split(/,(?!\d{3})|\n/).map((x) => x.trim()), end = c.at(-1);
  const menu = el.go || el.role === '탭', line = c.length > 2 && ROW.test(name) && (ROW.test(end) || end.split(' ').length > 2) || menu && name.length > 16; // 긴 링크는 기사 제목이나 상품 이름이다. 줄 끝이 '강좌 신청'처럼 짧은 할 일이면 줄이 아니라 버튼이다
  for (const x of l) all.push(judge(x, el, appName, menu, line, x.length > 30));
  if (/\d\s?(원|명|매|장|개)\s?(예약|예매|구매|주문)(하기)?\s*($|,)/.test(name)) all.push('confirm');
  if (SEND_WON.test(name)) all.push('handoff');
  if (near && hazy(l)) all.push(around(l.some(strong) ? 'sure' : l.some(done) ? 'done' : 'step', near));
  else if (near && l.some((x) => hazy([x])) && around('step', near) === 'handoff') all.push('handoff'); // "다음 (신청하기)"도 결제하시겠어요라고 묻는 창에서는 결제다
  if (!menu && l.includes('예약') && WHEN.test(`${c.length > 1 ? name : ''} ${near}`)) all.push('confirm'); // 첫 화면의 '예약'은 메뉴지만, 시각이나 값 옆의 '예약'은 그 자리를 잡는다
  if (/^(취소|해제|중단|중지|종료)$/.test(name) && near && !ASKS.test(near) && (/(^| )줄$/.test(near) || WHEN.test(near) || /예약|예매|신청|접수|주문|구매|결제|수강|구독|승차권|발권|배송|이체|납부|등록|가입|보험|계약/.test(`${near} ${appName}`))) all.push('confirm'); // 예약이 적힌 줄에 홀로 있는 '취소'는 창을 닫는 것이 아니라 그 예약을 취소한다
  return all.includes('handoff') ? (/^(라디오|체크|선택지)$/.test(el.role) ? 'confirm' : 'handoff') : all.includes('confirm') ? 'confirm' : 'ok'; // '계좌이체' 라디오는 고르기만 하는 것이다. 돈은 그 뒤의 버튼에서 나간다
}
/** 때가 되어 저절로 뜨는 창: "로그인 시간이 1분 남았습니다. 연장하시겠습니까?" */
export const idle = (t) => IDLE.test(t) && /연장|유지|계속|로그\s?아웃|만료/.test(t);
/** 무엇을 하는 것인지 이름에 없는 버튼. '취소'가 무엇을 취소하는지는 앞에 적힌 글에 있다 */
export const bald = (el) => /^(취소|삭제|변경|해지|철회|취하|포기|반품|환불)(하기)?$/.test(named(el.label));
/** 이름만으로는 무슨 일인지 모르는 버튼인가 */
export const vague = (el) => hazy(pieces(named(el.label)));
/** 그 버튼 앞에 적힌 글. '확인'이 무엇을 확인하는지가 여기에 있다. 가까운 글 셋에, 제목과 뜬 창의 첫 글과 묻는 말을 더한다. 값과 날짜만 읽으면 예약 확인 창인 줄 모른다 */
export function before(items, el, max = 3) {
  const at = items?.indexOf(el) ?? -1, out = [], WIN = /^(창|알림창|확인창|입력창)$/, pair = (x) => x !== el && x.tap && /^(네|예|확인|저장|적용|완료|등록|다음|계속|보내기|전송|선택|검색|ok)(\s|$)|^(?!다시|재).*(하기|등록|신청|저장|할게요|합니다)$/i.test(x.label ?? '');
  if (at < 0) return ''; let w = at - 1; while (w >= 0 && at - w < 60 && !WIN.test(items[w].role)) w--; const t = WIN.test(items[w]?.role) ? items[w].label.match(/^위에 뜬 창(?:: (.+))?/) : null, form = !t || items.slice(w + 1, at).some((x) => /^(입력칸|선택 상자)$/.test(x.role)); let n = 0, first = '';
  // '확인' 옆의 '취소'는 창을 닫는 것이다. 창이 아닌데 '취소'가 여럿이거나 내역을 보는 쪽이면 그 줄의 것을 취소한다
  const rows = !t && el.label === '취소' && items.filter((x) => x.tap && x.label === '취소').length > 1; if (el.label === '취소' && !rows && (t || !items.slice(Math.max(0, at - 40), at).some((x) => x.role === '제목' && LOOKUP.test(x.label ?? ''))) && items.slice(Math.max(0, at - 2), at + 3).some(pair) || el.label === '취소' && items.slice(Math.max(0, at - 5), at + 5).some((x) => x.tap && /^전체(\s?\(?\d|$)/.test(x.label ?? ''))) return ''; // '전체' 곁의 '취소'는 취소한 것만 보는 것이다
  for (let i = at - 1; i > w && (t || at - i < 40); i--) {
    const { role, label = '' } = items[i], head = role === '제목'; if (!head && !/^(글|이미지 글자)$/.test(role) && !(role === '체크' && PAYS.test(label))) continue;
    if (form && vague(el) && (NOTE.test(label) && !POLICY.test(label) && !ASKS.test(label) || head && LOOKUP.test(label))) { if (head && !t) break; continue; } // 칸을 채우라는 안내와 조회하는 쪽의 제목은 이 버튼이 하는 일이 아니다
    if (n < max && (t || head || at - i < 14) || head || (t || at - i < 14) && (ASKS.test(label) || PAYS.test(label))) out.unshift(label); else first = label; n++; if (head && !t) break;
  }
  if (items[w]?.soft && !out.some((x) => ASKS.test(x) || PAYS.test(x))) for (let i = at + 1; i < items.length && out.length < 6; i++) { const { role, label = '' } = items[i]; if (role === '글' && DUE.test(label)) out.push(WON.test(label) ? label : `${label} ${items[i + 1]?.label ?? ''}`); else if (role === '제목' && ANY.test(label) && !LOOKUP.test(label)) out.push(label); } // 화면 아래에 붙은 줄의 '다음'은 뒤에 있는 화면(주문서)의 버튼이다
  if (first && t) out.unshift(first); if (t?.[1]) out.unshift(t[1]); return `${out.join(' ').replace(/\s+/g, ' ').slice(-400)}${rows ? ' 줄' : ''}`.trim();
}
/** 소리 내어 읽을 만큼만. 길면 묻는 말과 끝을 남긴다 */
export const gist = (t, max = 120) => { if (t.length <= max) return t; const q = t.match(/[^.?!]{0,60}(시겠(습니까|어요)|까요|됩니다|합니다)[.?!]?/)?.[0].trim() ?? '', end = t.slice(q ? q.length + 1 - max : -max).replace(/^\S*\s/, ''); return !q || end.includes(q) ? t.slice(-max).replace(/^\S*\s/, '') : `${q} ${end}`; };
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
function around(kind, near) {
  const t = even(near).replace(/\s+/g, ' '), won = WON.test(t.replace(PROMO, ''));
  if (PAYS.test(t)) return 'handoff'; if (DOES.test(t)) return 'confirm';
  if (DONE.test(t) && !(DUE.test(t) && !new RegExp(DONE.source.replace(DEED.replace('|동의', ''), '주문')).test(t))) return 'ok'; // "쿠폰이 등록되었습니다. 결제 금액 59,800원"은 아직 내지 않은 것이다
  if (kind === 'step') return won && (DUE.test(t) || EACH.test(t)) ? 'confirm' : 'ok'; // '다음'과 '계속'은 값 목록 아래에도 있다. 누르면 된다는 말이 있거나 낼 돈이 적혀 있을 때만 막는다
  if (won) return kind === 'sure' ? 'handoff' : 'confirm';
  if (POLICY.test(t)) return 'confirm'; if (NOTE.test(t) && t.length <= 70 && !WHEN.test(t)) return 'ok'; // "신청 후에는 취소할 수 없습니다"는 그 일을 하기 직전의 말이다
  return ANY.test(t) || SLOT.test(t) || ASKS.test(t) && !CALM.test(t) ? 'confirm' : 'ok'; // 하겠느냐고 묻는데 무슨 일인지 모르면, 그 말을 그대로 여쭌다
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
/** "예매하기, 59,800원"처럼 이름에 값이나 개수가 붙어도 알아보게, 쉼표로 나누고 끝에 붙은 것을 뗀다. 괄호 속의 말도 따로 본다: "[결제]", "다음(결제하기)" */
function pieces(label) {
  const inner = [], rest = (label ?? '').replace(/[([{「『【〈《"“‘]([^)\]}」』】〉》"”’]*)[)\]}」』】〉》"”’]/g, (_, x) => { inner.push(x); return ' '; });
  const l = rest.split(/,(?!\d{3})|[\n|]/).flatMap((x) => (LOOK.test(x) && !WILLS.test(x) && !FIRST.test(x.trim()) ? [x] : x.split(/[·/]|\s및\s|&/))).map((x) => { // "주문/배송 조회"는 주문하는 것이 아니라 조회하는 것이다
    let t = x.replace(/\s+/g, ' ').trim(), was;
    do { was = t; t = t.replace(/\s*([₩￦]?\s?\d[\d,.]*\s?(만\s?)?(\d[\d,]*\s?)?(원|개|건|명|매|장|편)?|버튼|단추|탭)\s*$/, '').replace(/\s(new|hot|n|d-(\d+|day)|클릭|click)$/i, '').replace(/^[>›»•*+]+\s*|\s*[>›»!~.…*]+$/g, '').replace(/^([₩￦]?\d[\d,.]*\s?(원|개|건|명|매|장)?의?|총)\s+/, '').trim(); } while (t !== was);
    return t || x.trim();
  }).filter(Boolean);
  l.push(...inner.flatMap((x) => (x.trim() ? pieces(x) : []))); return l.length ? l : [''];
}
function judge(label, el, appName, menu, line, long) {
  const free = !menu && !line && !long, will = free && WILLS.test(label); // "결제하고 결과 보기"는 보기만 하는 것이 아니다
  if (menu && /(완료|확정)\s*$/.test(label) || !will && EN_VIEW.test(label)) return 'ok'; // 주문 목록의 '결제완료' 같은 갈래 이름
  if (!will && LOOK.test(label) && !/동의/.test(label)) return !menu && AUTO.test(label) ? 'confirm' : 'ok';
  if (/(이체|송금|충전|납부|결제|출금)\S{0,2}\s?(해제|해지|취소|중지|철회)(하기)?$/.test(label)) return 'confirm'; // 돈을 그만 나가게 하는 것
  if (PAY.test(label) || EN_PAY.test(label) || free && DO_PAY.test(label)) return 'handoff';
  if (PAY_END.test(label) && !line && !(menu && long)) return menu ? 'confirm' : 'handoff';
  if (ACT.test(label) && !(menu && line && NEWS.test(label)) || (menu ? /^(delete|remove|unsubscribe|confirm|submit|send|agree|accept|cancel \w+)( \w+)?$/i : EN_ACT).test(label) || !menu && FIRST.test(label) || free && (ACT_END.test(label) || ACT_END.test(label.replace(/\s?하기$/, '')) || DO.test(label))) return 'confirm';
  if (/인증|승인|허용/.test(label) && !/인증번호|안내|필수\S{0,2}\s?만|허용\s?(안|하지)/.test(label)) return 'confirm'; // 본인 인증은 하나하나 여쭙는다. 쿠키를 '필수만 허용'하는 것은 덜 내주는 쪽이다
  if (!label && /button|단추|버튼|image|이미지|그림|링크|link|메뉴/i.test(el.role ?? '')) return 'confirm';
  if (free && /[가-힣]\s?하기$/.test(label) && !MILD.test(label)) return 'confirm';
  if (DANGER_HOME.test(`${label} ${SITE.test(appName) ? '' : appName}`) && TURN.test(label)) return 'confirm';
  return 'ok';
}

export function checkType(el, text) {
  if (el.password || /비밀\s?번호|password|cvc|cvv|pin\b/i.test(el.label ?? '')) return 'handoff';
  if (/카드\s?번호|card number|유효\s?기간|주민(등록)?\s?번호/i.test(el.label ?? '')) return 'handoff';
  if (/\[가림:/.test(text)) return 'confirm';
  return 'ok';
}

/** 칸에서 엔터를 치는 것. enter: 그때 눌리는 버튼의 이름, by: 양식 없이 만든 쪽에서 그 칸 옆에 있는 버튼(인터넷 쪽에서만 안다). 쿠폰 번호 칸의 엔터가 '결제하기'를 누르는 쪽이 있다
 *  @param {object[]} items  그 화면의 항목. 돈이 나가는 버튼이 있으면 'handoff': 엔터가 무엇을 누를지 몰라서, 쓰기만 한다 */
export function checkSubmit(el, title = '', items = []) {
  const by = el.enter ?? el.by, v = by ? checkTap({ label: by, role: '버튼' }, title) : 'ok'; if (v !== 'ok') return v;
  if (/검색|search|찾기|찾으|query/i.test(`${el.label ?? ''} ${el.type ?? ''}`) || /(검색|조회|찾기|search|보기)(하기)?$/i.test(even(by).trim())) return 'ok';
  return items.some((x) => x.role === '버튼' && !x.disabled && checkTap(x, title) === 'handoff') ? 'handoff' : 'confirm';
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
