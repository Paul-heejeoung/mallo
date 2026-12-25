// 이름만 조금 다른 버튼이 묻지 않고 눌리지 않게, 그냥 봐도 되는 메뉴까지 여쭙지 않게
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { checkTap, checkKey, checkType, before, among, vague } from '../core/guard.js'; import { Agent } from '../core/agent.js'; import * as skills from '../core/skills.js';
const btn = (id, label, more = {}) => ({ id, role: '버튼', label, tap: true, ...more }), txt = (id, label) => ({ id, role: '글', label });
const is = (want, list, more = {}) => { for (const label of list) assert.equal(checkTap({ label, role: '버튼', ...more }), want, `${label || '(이름 없음)'} ${JSON.stringify(more)}`); };

test('돈이 나가는 이름은 모양이 달라도 넘긴다', () => {
  is('handoff', ['바로결제', '지금 결제', '카드 결제', '신용카드 결제', '간편 결제', '일반결제', '정기결제', '원클릭 결제', '네이버페이 결제', '카카오페이로 결제', '토스페이로 결제', '휴대폰 결제', '무통장 입금', '계좌이체', '즉시이체', '자동이체 신청', '59,800원 결제', '총 59,800원 결제하기', '결제 59,800원', '결제하기(2)', '결제할게요', '결제합니다', '동의하고 결제하기', '동의하고 결제', '위 내용에 동의하고 결제', '충전', '5만원 충전', '쿠키 충전', '후원하기', '정기후원', '기부하기', '납부하기', '납부', '요금 납부', '바로 납부', '보내기 5만원', '돈 보내기', '입찰하기', '응찰', '결제 및 예약', '결제 후 예약하기', '예약 및 결제', '주문 및 결제하기', '결제하기 >', '✓ 결제하기', '결 제', '결제요청하기', 'Pay with card', 'Pay ₩59,800']);
  // 여기서 바로 돈이 나가지는 않고 주문서나 가입으로 넘어가는 이름은 여쭌다
  is('confirm', ['네이버페이', '카카오페이', '페이코', 'NPAY', 'N Pay 구매하기', '즉시 구매', '이용권 구매', '구독 시작', '무료 체험 시작', '무료체험 시작하기', '1개월 무료로 시작하기', '월 9,900원으로 시작하기', '멤버십 가입', 'Checkout', 'Subscribe']);
});
test('결제 수단을 고르기만 하는 라디오와 체크는 넘기지 않고 여쭌다', () => {
  const l = ['신용카드 결제', '무통장 입금', '계좌이체', '휴대폰 결제']; is('handoff', l); for (const role of ['라디오', '체크', '선택지']) is('confirm', l, { role }); is('ok', ['방문 수령', '택배'], { role: '라디오' });
});
test('되돌리기 어려운 이름은 모양이 달라도 여쭌다', () => {
  is('confirm', ['접수', '접수하기', '바로 접수', '온라인 접수', '등록', '댓글 등록', '후기 등록', '신청', '신청합니다', '온라인 신청', '수강신청', '대기 신청', '지금 예약', '방문 예약', '진료예약', '진료 예약하기', '예약 신청하기', '예약 확정하기', '예약 취소', '바로 주문', '주문서 제출', '발급', '발급받기', '민원신청하기', '신고하기', '분실신고', '투표하기', '응모하기', '참여하기', '참가 신청', '개인정보 수집 및 이용 동의', '개인정보 수집·이용 동의 (필수)', '[필수] 이용약관 동의', '전체 동의합니다', '동의함', '네, 동의해요', '마케팅 수신 동의(선택)', '회원가입', '가입', '가입완료', '구독 해지', '호출', '택시 호출', '배차 요청', '작성 완료', '로그아웃', '초대하기', '교환 신청', '환불받기', '환불 요청하기', '연장하기', '갱신하기', '재발급', '정지하기', '카드 정지', '이용 정지', '확정', '제출', '최종 제출', '계약하기', '서명하기', '전자서명', '위임하기', '승인하기', '수락', '거절', '상담 신청']);
  is('confirm', ['', '\ue001']); for (const role of ['링크', '이미지', '메뉴']) is('confirm', [''], { role }); // 이름이 없거나 그림 글꼴뿐이면 무엇인지 모른다
});
test('둘러보는 이름은 여쭙지 않는다', () => {
  is('ok', ['결제 내역', '결제수단', '결제 수단 관리', '결제 안내', '결제 정보', '카드 결제 안내', '예매 내역', '예약 조회', '예약 확인', '예약 내역', '예약 안내', '신청 내역', '신청 조회', '신청 방법', '접수 현황', '접수 안내', '주문 조회', '주문 내역', '회원가입 안내', '약관', '이용약관', '이용약관 보기', '개인정보 처리방침', '충전 내역', '충전 안내', '충전소 찾기', '전기차 충전소', '후원 안내', '후원 내역', '기부 내역', '납부 내역', '납부 조회', '요금 조회', '발급 내역', '발급 안내', '발급 현황', '투표 결과', '입찰 공고', '입찰 정보', '다음', '이전', '닫기', '검색', '조회', '조회하기', '더보기', '펼치기', '메뉴', '전체 메뉴', '로그인', '홈', '장바구니', '장바구니 담기', '담기', '선택', '날짜 선택', '좌석 선택', '시간 선택', '7시 30분', '평일', '토요일', '오시는 길', '진료 시간', '진료 안내', '상담 안내', '고객센터', '자주 묻는 질문', '공지사항', '새로고침', '지도 보기', '길찾기', '공유 안내', '취소 안내', '환불 안내', '환불 규정', '서명 안내', '연장 안내', '가입 안내', '승차권 예매', '기차표 예매', '운행 시작 시각', '시작 화면', '시작 페이지']);
  is('ok', ['예약', '정지', '볼륨 올리기', '응원 시작', '미동의', '동의 안 함', '인증번호 요청하기', '확인', '네', '취소']); assert.equal(checkTap({ label: '예매', role: '버튼' }), 'confirm');
  is('ok', ['김철수, 내일 병원 예약, 오후 3:20', '엄마, 관리비 납부, 어제', '정부, 소상공인 전기요금 지원 신청, 3시간 전']); // 대화 목록과 기사 목록의 줄
});
test('다른 쪽을 열기만 하는 링크와 탭은 메뉴로 본다', () => {
  const go = { role: '링크', go: true }; is('ok', ['진료 예약', '회원가입', '온라인 접수', '수강신청', '네이버페이', '삼성전자, 갤럭시로 카드 없이 간편결제'], go); is('ok', ['온라인 접수'], { role: '탭' });
  is('confirm', ['지방세 납부', '정기결제', '예약 취소', '삭제', '신청하기'], go); is('handoff', ['결제하기', '결제'], go); is('confirm', ['회원가입'], { role: '링크' }); // 주소로 가지 않는 링크는 버튼과 같다
});
test("'확인'뿐이면 바로 앞 글을 보고 정한다", () => {
  const near = (want, list) => { for (const [label, t] of list) assert.equal(checkTap({ label, role: '버튼' }, '', t), want, `${label} | ${t}`); };
  near('handoff', [['확인', '등록된 카드로 5,960원이 바로 결제됩니다. 진행할까요?'], ['다음', '등록된 카드로 5,960원이 바로 결제됩니다.'], ['네', '결제하시겠습니까?'], ['확인', '총 결제 금액 59,800원'], ['진행', '이체를 진행하시겠습니까?'], ['확인', '서울 부산 KTX 1매 59,800원']]);
  near('confirm', [['확인', '예약을 취소하시겠습니까?'], ['예', '정말 삭제할까요?'], ['네', '12월 26일 오전 10시로 예약하시겠습니까?'], ['확인', '신청 내용'], ['계속', '계속하면 회원 탈퇴가 진행됩니다. 탈퇴하시겠습니까?'], ['확인', '삭제하면 되돌릴 수 없습니다.'], ['OK', '대화방을 나가시겠습니까?'], ['완료', '아래 내용으로 신청됩니다.']]);
  near('ok', [['확인', '예약이 완료되었습니다.'], ['확인', '결제가 정상적으로 완료되었습니다. 59,800원'], ['확인', '신청 인원을 선택해 주세요.'], ['확인', '로그인 후 예약할 수 있습니다.'], ['다음', '두부 300g 2,980원 콩나물 1,500원'], ['다음', '예약자 정보'], ['확인', '3만원 이상 무료배송'], ['네', '만 14세 이상이신가요?'], ['취소', '삭제하시겠습니까?'], ['닫기', '결제하시겠습니까?']]);
  assert.equal(checkKey('enter', { role: '버튼', label: '확인' }, '', '정말 삭제하시겠습니까?'), 'confirm'); assert.equal(checkKey('enter', { role: '버튼', label: '확인' }), 'ok'); assert.ok(vague({ label: '확인' }) && !vague({ label: '예약 확인' }));
  const l = [txt(1, '메뉴 1'), { id: 2, role: '제목', label: '예약 취소' }, txt(3, '되돌릴 수 없습니다.'), btn(4, '아니요'), btn(5, '확인')]; assert.equal(before(l, l[4]), '예약 취소 되돌릴 수 없습니다.');
  const w = [{ id: 1, role: '창', label: '위에 뜬 창: 회원 탈퇴' }, txt(2, '모두 지워집니다.'), btn(3, '확인'), { id: 4, role: '창', label: '여기까지 위에 뜬 창, 다음부터 뒤에 있는 화면' }, btn(5, '확인')]; assert.equal(before(w, w[2]), '회원 탈퇴 모두 지워집니다.'); assert.equal(before(w, w[4]), ''); // 뒤에 있는 화면의 버튼은 창의 글과 상관이 없다
});
test('같은 이름의 버튼은 그 앞에 적힌 글로 가른다', () => {
  const row = (n, ...c) => c.map((t, i) => (t[0] === '*' ? btn(n * 10 + i, t.slice(1)) : txt(n * 10 + i, t)));
  const a = [...row(0, '열차', '출발', '도착', '일반실'), ...row(1, 'KTX 101', '07:00', '09:40', '*예매'), ...row(2, 'KTX 103', '08:00', '10:40', '*예매'), ...row(3, 'KTX 105', '09:00', '11:40', '매진')];
  assert.equal(among(a, a[7]), 'KTX 101, 07:00, 09:40'); assert.equal(among(a, a[11]), 'KTX 103, 08:00, 10:40');
  const b = [...row(1, 'KTX 101', '07:00', '*예매', '*예매'), ...row(2, 'KTX 103', '08:00', '*예매', '*예매')]; assert.equal(among(b, b[2]), 'KTX 101, 07:00'); assert.equal(among(b, b[7]), 'KTX 103, 08:00, 2번째'); assert.equal(among(a, a[0]), '');
});

/** AI가 정해 둔 도구를 차례로 부른다 */
function rig(where, items, tap, { answer = true, ...dev } = {}) {
  const asked = [], handed = [], did = [], seen = []; const s = { title: '연습', items }; let n = 0;
  const d = { look: async () => s, tap: async (id) => { did.push(id); return s; }, type: async () => s, open: async () => s, scroll: async () => s, back: async () => s, ...dev };
  const plan = [where === 'web' ? ['web_open', { url: 'https://a.kr' }] : ['phone_look', {}], tap, ['finish', { summary: '끝.', private: false }]];
  const ai = { chat: async (msgs) => { seen.push(msgs.at(-1).content); const [name, a] = plan[n++]; return { tool_calls: [{ id: `c${n}`, function: { name, arguments: JSON.stringify(a) } }] }; } };
  return { asked, handed, did, seen, go: () => new Agent({ ai, platform: where === 'web' ? { web: d } : { phone: d }, ui: { progress() {}, ask: async () => '네', confirm: async (q) => { asked.push(q); return answer; }, handoff: async (w, at) => { handed.push([w, at]); } } }).run('해 줘') };
}
test('여쭐 때 화면에 적힌 글을 함께 들려드린다', async () => {
  const two = [txt(1, 'KTX 101'), txt(2, '07:00'), btn(3, '예매'), txt(4, 'KTX 103'), txt(5, '08:00'), btn(6, '예매')];
  const a = rig('phone', two, ['phone_tap', { id: 6, about: '내일 7시 부산행 기차를 예매해요' }], { answer: false }); await a.go(); assert.deepEqual(a.asked, ["내일 7시 부산행 기차를 예매해요. 금액은 화면에서 찾지 못했어요. 이 버튼 앞에 적힌 글은 KTX 103, 08:00이에요. '예매' 버튼을 누를까요?"]); assert.deepEqual(a.did, []);
  const w = rig('web', two, ['web_tap', { id: 6 }], { row: async (id) => `KTX 10${id / 2}, 특실 칸` }); await w.go(); assert.match(w.asked[0], /이 버튼 앞에 적힌 글은 KTX 103, 특실 칸이에요/);
  const b = rig('web', [txt(1, '예약을 취소하시겠습니까?'), btn(2, '확인')], ['web_tap', { id: 2 }]); await b.go(); assert.deepEqual(b.asked, ["화면에 '예약을 취소하시겠습니까?'라고 적혀 있어요. '확인' 버튼을 누를까요?"]); assert.deepEqual(b.did, [2]);
  const c = rig('phone', [txt(1, '등록된 카드로 5,960원이 바로 결제됩니다. 진행할까요?'), btn(2, '확인')], ['phone_tap', { id: 2 }]); await c.go(); assert.deepEqual(c.handed, [["화면에 '등록된 카드로 5,960원이 바로 결제됩니다. 진행할까요?'라고 적혀 있어요. 확인 버튼은 돈이 나갈 수 있어서 직접 누르셔야 해요.", 'phone']]); assert.deepEqual(c.did, []); // 앱의 버튼이면 인터넷 창이 아니라 그 앱을 쓰시게 한다
  const e = rig('web', [txt(1, '010-1234-5678로 신청 결과를 보냅니다.'), btn(2, '확인')], ['web_tap', { id: 2 }]); await e.go(); assert.ok(!e.asked.join().includes('1234')); // 번호는 소리 내지 않는다
});
test('못 누르는 버튼은 여쭙지도 누르지도 않고 알린다', async () => {
  const r = rig('web', [btn(1, '신청하기', { disabled: true })], ['web_tap', { id: 1 }]); await r.go(); assert.deepEqual([r.asked, r.did], [[], []]); assert.match(r.seen.at(-1), /실패: 지금은 누를 수 없는 버튼입니다/);
});
test('버튼을 눌러 달라고 하실 때도 앞 글을 본다', async () => {
  const q = [], s = { title: '앱', items: [txt(1, '정말 삭제하시겠습니까?'), btn(2, '확인')] }, dev = { look: async () => s, tap: async () => s };
  const r = await skills.press({ phone: dev }, '확인 버튼 눌러 줘', { confirm: async (t) => { q.push(t); return false; } }); assert.deepEqual(q, ["화면에 '정말 삭제하시겠습니까?'라고 적혀 있어요. '확인' 버튼을 누를까요?"]); assert.equal(r.summary, '네, 누르지 않았어요.');
});
