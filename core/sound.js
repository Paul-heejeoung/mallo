// 말로 목소리와 빠르기를 바꿔 달라는 말인지 알아본다. 화면 낭독기를 쓰시는 분의 목소리와 빠르기는 화면 낭독기가 정한다.
export const MIN = 0.6, MAX = 3;
const SPEED = /^(말로\s?)?(네\s|너의\s)?((말|말하는|말하기|음성|목소리|읽는|읽기|읽어\s?주는|대답|대답하는)\s?)?(의\s?)?(속도|빠르기|스피드)(가|를|을|는|도)?(?=\s|$|[.?!]|바|조|빠|느|올|높|낮|줄)/;
const VOICE = /^(말로\s?)?((네|너의|다른|새|남자|여자)\s?)*(목소리|음성)(을|를|가|로|으로)?\s?(좀\s?)?(다른\s?(것|걸|거|목소리)(으로|로)?\s?)?(바꿔|바꾸|바꿀|골라|고르|고를|선택|변경|목록|리스트|종류|들려|마음에\s?안)/;
/** 'faster' | 'slower' | 'rate' | 'voice' | null */
export function wants(text) {
  const t = text.trim();
  if (VOICE.test(t) || /^(말로\s?)?(다른|남자|여자)\s?(목소리|음성)(로|으로)/.test(t)) return 'voice';
  if (!SPEED.test(t)) return null;
  const rest = t.replace(SPEED, '');
  if (/너무\s?(빠르|빨라|빨리)|느리게|천천히|늦|낮|줄|내려/.test(rest)) return 'slower';
  if (/너무\s?(느려|느리)|빠르게|빨리|올려|높/.test(rest)) return 'faster';
  return /^\s*[.?!]?$|바꿔|바꾸|바꿀|조절|조정|변경|설정|고르|골라|선택/.test(rest) ? 'rate' : null;
}
/** 목소리를 하나씩 들려 드리는 중의 대답 */
export function reply(text) {
  const t = text.replace(/[\s.,!?~]/g, '');
  if (/원래|처음|취소|그대로/.test(t)) return 'back';
  if (/이전|앞에|아까/.test(t)) return 'prev';
  if (/다음|다른|아니|싫|별로|넘겨|말고/.test(t)) return 'next';
  if (/^(네|예|응|어|좋아|좋아요|좋네요|괜찮아요|괜찮아|그래|그래요|맞아요)$|이목소리|이걸로|이거로|이거|할게|선택/.test(t)) return 'keep';
  return null;
}
