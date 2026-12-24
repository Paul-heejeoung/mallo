// 위험한 버튼 막기. AI의 판단과 상관없이 기기 안에서 정한다.
// 'handoff' 사용자가 직접, 'confirm' 물어보고, 'ok' 그냥 누름.

const LOOK = /(내역|조회|목록|안내|보기|검색|방법|문의|이력|현황|수단|정보|설정|도움말|약관|결과)\s*$/;
const PAY = /(결제\s?(하기|진행|요청|완료|확인)|^\s*결제\s*$|원\s?결제|밀어서\s?결제|송금|이체|충전\s?하기|출금|입금\s?하기|매수|매도|pay\s?now|^\s*pay\b|place\s+(your\s+)?order|buy\s?now|purchase|checkout\s+now)/i;
const ACT = /((예매|예약|구매|주문|신청|해지|탈퇴|등록|제출|발권|가입|취소|변경|게시|공유|동의|차단|철회|초기화|양도|반품|환불|발송|전송|삭제|지우기)\s?(하기|합니다|할게요|확정|완료|요청|신청|취소|하고\s.*)\s*$)|(^\s*(예매|구매|주문|신청|보내기|전송|발송|삭제|지우기|탈퇴|해지|제출|게시|확정|발권|동의|모두\s?동의|전체\s?동의|전화\s?걸기|통화)\s*$)|(보내기|바로\s?구매|바로\s?예매|통화하기|전화하기)\s*$|\b(send|delete|remove|submit|post|publish|agree|accept|confirm|book|reserve|order|unsubscribe|subscribe|call)\b/i;
const DANGER_HOME = /(가스|오븐|인덕션|전기레인지|보일러|현관|도어락|문\s?열기|잠금\s?해제)/;

/** @param {{label?:string, role?:string, password?:boolean}} el */
export function checkTap(el, appName = '') {
  const label = (el.label ?? '').replace(/\s+/g, ' ').trim();
  if (el.password) return 'ok';
  if (LOOK.test(label) && !/동의/.test(label)) return 'ok';
  if (PAY.test(label)) return 'handoff';
  if (ACT.test(label)) return 'confirm';
  if (/인증|승인|허용/.test(label) && !/인증번호|안내/.test(label)) return 'confirm'; // 본인 인증은 하나하나 여쭙는다
  if (!label && /button|단추|버튼|image/i.test(el.role ?? '')) return 'confirm';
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
