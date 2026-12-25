// 이름 없이 만들어진 버튼에, 앱 속 이름표(예: btn_send)로 짐작한 이름을 붙인다. 짐작이라고 꼭 밝힌다.
const GUESS = [['send|submit', '보내기'], ['search|find', '검색'], ['back|navigate_up', '뒤로'], ['close|dismiss|cancel|(?:btn|iv|ic|img|image|button|icon)_x', '닫기'], ['menu|hamburger|drawer', '메뉴'], ['more|overflow|option', '더 보기'], ['setting|config', '설정'], ['share', '공유'], ['delete|trash|remove', '삭제'],
  ['pay|purchase|checkout', '결제'], ['cart|basket', '장바구니'], ['camera|photo', '카메라'], ['noti|alarm|bell', '알림'], ['refresh|reload', '새로 고침'], ['play', '재생'], ['pause', '멈춤'], ['prev', '이전'], ['next', '다음'], ['home', '홈'], ['call|phone|dial', '전화'],
  ['like|heart|favorite|bookmark|wish', '찜하기'], ['download', '다운로드'], ['edit|write|compose', '쓰기'], ['add|plus|attach', '추가'], ['profile|avatar', '프로필'], ['mic|voice', '말로 입력'], ['login|signin|log_in|sign_in', '로그인'], ['confirm|ok|done', '확인'],
  ['srch|magnifier', '검색'], ['exit', '닫기'], ['arrow_left|left_arrow|up', '뒤로'], ['gnb|category', '메뉴'], ['kebab|dots|ellipsis', '더 보기'], ['gear|preference', '설정'], ['shopping_bag|shop_bag', '장바구니'], ['gallery|album|picture', '사진'], ['bag', '장바구니'], ['arrow_right|right_arrow|forward', '다음'],
  ['scrap|zzim|jjim|favourite|star', '찜하기'], ['pencil', '쓰기'], ['minus|decrease', '빼기'], ['increase', '추가'], ['my_page|mypage|account', '내 정보'], ['chat|talk|message|msg', '채팅'], ['coupon', '쿠폰'], ['qr|qrcode|barcode|scan', 'QR 코드'], ['map', '지도'], ['location|gps|my_location', '현재 위치'],
  ['filter', '필터'], ['sort', '정렬'], ['calendar', '달력'], ['help|faq|question', '도움말'], ['logout|signout|log_out', '로그아웃'], ['volume|sound|mute|speaker', '소리'], ['full_screen|fullscreen', '전체 화면'], ['list', '목록'], ['order|buy', '주문'], ['copy', '복사'], ['print', '인쇄'], ['save', '저장'], ['top', '맨 위로']].map(([a, b]) => [new RegExp(`(^|_)(${a})s?(_|$)`), b]);
export function guess(id) { const s = (id ?? '').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase(); return GUESS.find(([r]) => r.test(s))?.[1] ?? null; }
export const MAYBE = '이름 없는 버튼, 아마 ';
/** 화면 결과의 빈 이름을 채운다 */
export function named(s) {
  for (const e of s?.items ?? []) if (e.tap && !e.label && e.role !== '입력칸') { const g = guess(e.hint); if (g) e.label = MAYBE + g; }
  return s;
}
/** 곁에 오시거나 가시는 분을 부르는 말 */
export const PEOPLE = '손님|애들|아이들|아기|아들|딸|남편|아내|집사람|엄마|아빠|어머니|아버지|어머님|아버님|며느리|사위|손주|손녀|손자|할머니|할아버지|이모|고모|삼촌|언니|누나|누님|오빠|형|형님|동생|조카|친구|친구들|이웃|이웃집|옆집|식구들?|가족들?|사람들?|활동지원사|활동지원사님|요양보호사|요양보호사님|간병인|간호사|간호사님|복지사|복지사님|사회복지사|사회복지사님|선생님|기사님|택배기사님|배달기사님|아저씨|아주머니|직원|직원분';
