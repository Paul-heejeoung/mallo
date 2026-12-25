// 인터넷 창을 진짜 브라우저로 끝까지 눌러 본다. tests/pages의 연습 페이지를 휴대폰 크기와 컴퓨터 크기에서 읽고, 누르고, 쓴다.
// node tests/pages.e2e.mjs [이름 일부]   고치기 전 코드와 견주려면 CORE=다른폴더/core
import assert from 'node:assert/strict'; import { serve, device, play, list, find, guard } from './pages/lib.mjs';
const only = process.argv[2], srv = await serve(), U = srv.url, shows = (s, ...l) => { const t = list(s); for (const x of l) assert.ok(t.some((y) => (x instanceof RegExp ? x.test(y) : y === x)), `${x} 없음\n  ${t.slice(0, 60).join('\n  ')}`); }, hides = (s, ...l) => { const t = list(s); for (const x of l) assert.ok(!t.some((y) => x.test(y)), `${x} 있으면 안 됨\n  ${t.filter((y) => x.test(y)).join('\n  ')}`); };
const did = (who) => srv.hits.filter((h) => h.url.startsWith('/did') && h.url.endsWith(`who=${who}`)).map((h) => h.url.match(/k=([^&]*)/)[1]), on = (l, role) => (x) => ['web_tap', { id: x.id(l, role) }], put = (l, text, submit = false) => (x) => ['web_type', { id: x.id(l), text, submit }]; // did: 연습 쪽에서 정말로 된 일
const tap = (d, s, l, role) => d.web.tap(find(s, l, role)), fails = (p, re) => assert.rejects(p, (e) => { assert.match(e.message, re); return true; });

const jobs = {
  '표: 옆 칸과 값이 같아도, 합친 칸과 빈칸이 있어도 어긋나지 않는다': async (d) => {
    let s = await d.web.open(U('clinic.html')); shows(s, '글 오전 | 진료 | 진료 | 휴진 | 진료 | 진료 | 진료', '글 오후 | 진료 | 진료 | 휴진 | 수술 | 진료 | 휴진');
    s = await d.web.open(U('table.html')); shows(s, '글 KTX 101 | 07:00 | 09:40 | 매진 | 매진 | 예매', '링크 예매 <입석>', '글 KTX 105 | 08:00 | 10:40 | 매진 | 매진 | 매진', '글 최고 | 3도 | 3도 | 5도 | 5도');
    s = await d.web.open(U('merged.html')); shows(s, '글 과 | 평일 | 평일 | 토요일', '글 과 | 오전 | 오후 | 토요일', '글 내과 | 진료 | 빈칸 | 휴진', '글 안과 | 예약한 분만 | 예약한 분만 | 휴진', '글 치과 | 예약 | 예약 | 휴진', '버튼 예약 <평일 오전>', '버튼 예약 <평일 오후>', '글 영상과 | 진료함 | 그림 | 휴진', '입력칸 성명', /^입력칸 연락처/);
    s = await d.web.tap(s.items.filter((e) => e.label === '예약')[1].id); shows(s, '글 치과 오후를 골랐습니다');
  },
  '나란히 놓인 시간 칸이 따로 읽히고, 고른 칸이 켜짐으로 나온다': async (d) => {
    let s = await d.web.open(U('chips.html')); shows(s, '버튼 10:00', '버튼 10:30', '버튼 14:30', '버튼 신청하기', '버튼 안내');
    s = await tap(d, s, '10:30'); shows(s, '글 고른 시간 10:30', '버튼 10:30 (켜짐)', '버튼 10:00'); s = await tap(d, s, '14:30'); shows(s, '글 고른 시간 14:30', '버튼 14:30 (켜짐)', '버튼 10:30');
    s = await tap(d, s, '안내'); shows(s, '글 이용 안내입니다'); hides(s, /접수되었습니다/);
  },
  '숨긴 체크박스와 라디오는 이름표로 읽고 켜짐까지 안다': async (d) => {
    let s = await d.web.open(U('checkbox.html')); shows(s, '체크 개인정보 수집 동의 (투명한 진짜 칸) (꺼짐)', '체크 마케팅 문자 받기 (감춘 진짜 칸) (켜짐)', '체크 제3자 제공 동의 (1픽셀 칸) (꺼짐)', '체크 전체 알림 받기 (이름표 있는 div) (꺼짐)', '체크 보통 체크박스 (꺼짐)', '라디오 방문 수령 (켜짐)', '라디오 택배 (꺼짐)');
    for (const l of [/^개인정보 수집/, /^제3자/, /^전체 알림/, '택배', /^만 14세/]) s = await tap(d, s, l);
    shows(s, '체크 개인정보 수집 동의 (투명한 진짜 칸) (켜짐)', '체크 제3자 제공 동의 (1픽셀 칸) (켜짐)', '체크 전체 알림 받기 (이름표 있는 div) (켜짐)', '라디오 방문 수령 (꺼짐)', '라디오 택배 (켜짐)', '버튼 만 14세 이상입니다 (그냥 div) (켜짐)');
    s = await tap(d, s, /^만 14세/); shows(s, '버튼 만 14세 이상입니다 (그냥 div) (꺼짐)'); s = await tap(d, s, '다음'); shows(s, /선택: c1켜짐 c2켜짐 c3켜짐 c6꺼짐 w1꺼짐 w2켜짐/);
  },
  '역할 표시가 없는 덮개 창도 먼저 읽는다': async (d) => {
    let s = await d.web.open(U('popup.html')); s = await tap(d, s, '신청하기').catch(async () => { for (let i = 0; i < 3; i++) { s = await d.web.scroll('down'); if (s.items.some((e) => e.label === '신청하기')) return tap(d, s, '신청하기'); } throw new Error('신청하기 버튼을 못 찾음'); });
    assert.match(list(s).slice(0, 4).join('\n'), /정원이 차서 대기 7번으로 접수됩니다/); s = await tap(d, s, '확인'); assert.match(list(s).slice(0, 3).join('\n'), /대기 신청이 완료되었습니다/);
  },
  '다른 회사의 창은 못 읽는 창으로 알리고, 같은 사이트의 창은 그 안의 이름표로 읽는다': async (d) => {
    let s = await d.web.open(U('iframe.html')); hides(s, /못 읽는 창/, /바깥 이름표/); shows(s, '입력칸 보내는 분 이름'); s = await tap(d, s, '우편번호 찾기'); shows(s, '못 읽는 창 우편번호 검색');
    s = await d.web.type(find(s, '보내는 분 이름'), '김순자'); s = await tap(d, s, '메시지 저장'); shows(s, '글 저장: 김순자');
  },
  '웹 부품 안에 끼운 글과 이름표': async (d) => { let s = await d.web.open(U('shadow.html')); shows(s, /수채화 교실, 화요일 오전 10시/, '버튼 신청하기', '입력칸 연락처', /강좌 신청은 12월 26일에 마감됩니다/, '버튼 공지 닫기'); s = await tap(d, s, '신청하기'); shows(s, '글 신청됨'); },
  '선택 상자: 스물다섯 개가 넘으면 몇 개 더 있는지, 못 고르는 것은 못 고른다고': async (d) => {
    let s = await d.web.open(U('select.html')); shows(s, /태어난 해.*그 밖에 82개, 끝은 1920년/, /09:00 마감 못 고름/); s = await d.web.type(find(s, /^태어난 해/), '1965'); shows(s, /^선택 상자 태어난 해.*=1965년/);
    await fails(d.web.type(find(s, /^시간/), '09:00'), /고를 수 없게 막힌/); await fails(d.web.type(find(s, /^시도/), '제주'), /그런 선택지가 없습니다.*경기도/); s = await d.web.type(find(s, /^시도/), '인천'); s = await tap(d, s, '확인하기'); shows(s, /고른 값 1965 \/ 없음 \/ 인천광역시/);
  },
  '못 누르는 버튼, 읽기 전용 칸, 안 받는 값은 까닭과 함께 실패다': async (d) => {
    let s = await d.web.open(U('disabled.html')); shows(s, '버튼 신청하기 (못 누름)', '버튼 대기 신청하기 (못 누름)'); await fails(tap(d, s, '신청하기'), /지금은 누를 수 없는/); await fails(tap(d, s, '대기 신청하기'), /지금은 누를 수 없는/);
    s = await d.web.open(U('calendar.html')); await fails(d.web.type(find(s, '들어가는 날'), '2026-12-27'), /직접 쓸 수 없는 칸.*눌러서/); s = await tap(d, s, '들어가는 날'); s = await tap(d, s, '27'); shows(s, '입력칸 들어가는 날=2026-12-27'); await fails(tap(d, s, '28'), /누를 수 없는/);
    s = await d.web.type(find(s, '나가는 날'), '2026년 12월 28일'); shows(s, '입력칸 나가는 날=2026-12-28'); s = await d.web.type(find(s, '도착 시각'), '오후 3시'); shows(s, '입력칸 도착 시각=15:00'); await fails(d.web.type(find(s, '나가는 날'), '모레'), /비어 있습니다.*2026-12-28/); await fails(d.web.type(find(s, '인원'), '두 명'), /숫자만/);
    s = await tap(d, s, '숙소 검색'); assert.match(srv.hits.at(-1).url, /checkin=20261227/);
  },
  '손가락이 닿는 순간 열리는 목록 상자와 자동 완성': async (d) => {
    let s = await d.web.open(U('combobox.html')); s = await tap(d, s, /^출발 터미널/, '버튼'); shows(s, /서울경부/, /동서울/); s = await tap(d, s, '동서울'); s = await tap(d, s, /^도착 터미널/, '버튼'); s = await tap(d, s, '센트럴시티'); s = await tap(d, s, /등급 선택/); s = await tap(d, s, '서울경부'); s = await tap(d, s, '배차 조회'); shows(s, /조회: 동서울 → 센트럴시티, 서울경부/);
    s = await d.web.open(U('auto.html')); s = await d.web.type(find(s, '출발역'), '서울'); s = await tap(d, s, '서울'); s = await d.web.type(find(s, '도착역'), '부산'); s = await tap(d, s, '부산'); s = await tap(d, s, '열차 조회'); shows(s, '글 조회 0001에서 0020');
  },
  '늦게 뜨는 결과를 기다리고, 늘 움직이는 쪽에서는 기다리지 않는다': async (d) => {
    const took = async (f) => { const t = Date.now(); const s = await f(); return [s, Date.now() - t]; }; let s, ms;
    s = await d.web.open(U('late.html?ms=3000')); [s, ms] = await took(() => tap(d, s, '배차 조회')); shows(s, /조회 결과 3건/, /09:40 우등/); assert.ok(ms < 5500, `${ms}ms`);
    s = await d.web.open(U('spinner.html?ms=2500')); s = await tap(d, s, '도착 시각 보기'); shows(s, /3분 뒤 도착/); s = await d.web.open(U('spinner.html?quiet&ms=1500')); s = await tap(d, s, '도착 시각 보기'); shows(s, /3분 뒤 도착/);
    s = await d.web.open(U('late.html?ms=9000')); s = await tap(d, s, '배차 조회'); shows(s, /조회 중입니다/); s = await d.web.look(); shows(s, /조회 결과 3건/);
    for (const [p, l] of [['ticker', '장바구니 담기'], ['status', '자세히']]) { [s, ms] = await took(() => d.web.open(U(`${p}.html`))); assert.ok(ms < 2200, `${p} 열기 ${ms}ms`); [s, ms] = await took(() => tap(d, s, l)); assert.ok(ms < 2200, `${p} 누르기 ${ms}ms`); }
  },
  '긴 화면: 이어지는 목록을 끝까지 넘기고, 다 읽은 쪽은 끝이라고 한다': async (d) => {
    let s = await d.web.open(U('short.html')); assert.equal(!!s.more, false); shows(s, /마지막 줄/); s = await d.web.scroll('down'); assert.equal(s.end, true);
    for (const [p, last, tries] of [['infinite.html', '두부 240번, 1240원', 12], ['infinite.html?per=250', '두부 2000번, 3000원', 20], ['inner.html', '안과 100번', 9]]) {
      s = await d.web.open(U(p)); if (p === 'inner.html') assert.equal(s.more, true); let n = 0; const seen = new Set(s.items.map((e) => e.label)); while (!s.end && n++ < tries) { s = await d.web.scroll('down'); for (const e of s.items) seen.add(e.label); }
      assert.ok(seen.has(last), `${p}: ${last}까지 못 감 (${seen.size}개, ${n}번)`); const no = [...seen].map((l) => +l.match(/ (\d+)번/)?.[1]).filter(Boolean); assert.equal(new Set(no).size, Math.max(...no), `${p}: 건너뛴 것이 있음`); assert.equal(s.end, true, `${p}: 끝이라고 안 함`);
    }
  },
  '긴 문단은 끊기지 않고, 긴 표는 넘긴 뒤 이미 읽은 줄을 되풀이하지 않는다': async (d) => {
    let s = await d.web.open(U('long.html')); const text = list(s).join(' '); for (const n of [1, 30, 60]) assert.ok(text.includes(`${n}째 알림은`), `${n}째 알림이 사라짐`); assert.equal(s.more, true);
    const no = (x) => x.items.map((e) => +e.label.match(/^(\d+)번 버스 \|/)?.[1]).filter(Boolean), all = no(s); assert.equal(all[0], 1); let n = 0;
    while (!s.end && n++ < 8) { const last = Math.max(...no(s), 0); s = await d.web.scroll('down'); const now = no(s); if (now.length) assert.ok(now[0] >= last - 1, `${last}번까지 읽고 넘겼는데 ${now[0]}번부터 또 읽음`); all.push(...now); }
    assert.equal(new Set(all).size, 160); shows(s, /표가 끝났습니다/);
  },
  '내려가야 나타나는 글을 처음부터 읽고, 옆에 숨긴 메뉴는 읽지 않는다': async (d) => {
    let s = await d.web.open(U('aos.html')); shows(s, /진료 시간/, /토요일 오후 1시까지/, /031-555-0100/); s = await d.web.open(U('offcanvas.html')); shows(s, /전입한 날부터 14일 안에/, '링크 신고하러 가기'); hides(s, /부서 메뉴/); s = await tap(d, s, '전체 메뉴'); shows(s, '링크 부서 메뉴 1');
    s = await d.web.open(U('cookie.html')); hides(s, /항공권/); s = await tap(d, s, '필수만 허용'); shows(s, /김포에서 제주 39,900원/);
  },
  '카드 링크 안의 버튼과 그림 버튼의 이름': async (d) => {
    let s = await d.web.open(U('card.html')); shows(s, /^링크 국산콩 두부 300g 2,980원/, '버튼 담기'); s = await d.web.tap(s.items.filter((e) => e.label === '담기')[1].id); shows(s, '글 부침 두부를 담았습니다');
    assert.deepEqual(list(s).slice(list(s).indexOf('제목 찾은 글') + 1), ['링크 두부 고르는 법', '링크 새 창 열림']); // 그림 링크는 같은 곳으로 가는 이름 있는 링크가 있으면 읽지 않는다
    s = await d.web.open(U('imgbtn.html')); hides(s, /btn_order/); assert.equal(s.items.filter((e) => e.label === '결제하기' && e.tap).length, 3); shows(s, '링크 주문하기'); assert.ok(s.items.filter((e) => e.tap && !e.label).length >= 4);
  },
  '전화 링크에는 번호가 붙고, 여기서 못 여는 링크는 까닭을 말한다': async (d) => {
    let s = await d.web.open(U('links.html')); shows(s, '링크 전화 걸기 031-228-5114', '링크 상담 전화 031-228-5115', '체크 문자로 받기 (꺼짐)', /현재 대기 12 ?명/, /^체크 이용약관에 동의/, '링크 약관 전문', /^라디오 주민등록등본/, '버튼 민원 접수처 보기');
    await fails(tap(d, s, /^전화 걸기/), /전화를 거는 링크.*031-228-5114/); await fails(tap(d, s, /안내문/), /파일을 받는 링크/); await fails(tap(d, s, '앱에서 보기'), /앱을 여는 링크/); s = await tap(d, s, '민원 접수처 보기'); shows(s, '글 1층 5번 창구'); s = await tap(d, s, /^이용약관에 동의/); shows(s, /^체크 이용약관에 동의.*\(켜짐\)/);
    s = await d.web.tap(s.items.filter((e) => e.role === '라디오')[1].id); shows(s, /^라디오 인감증명서.*\(켜짐\)/);
  },
  '사이트의 경고창과 확인창이 사라지지 않고, 네 뒤에만 확인으로 답한다': async (d) => {
    const about = '12월 26일 오전 10시 진료를 예약해요', plan = [['web_open', { url: U(`alert.html?${d.kind}`) }], (x) => ['web_tap', { id: x.id('예약하기'), about }], (x) => ['web_tap', { id: x.id('오전 11시 선택') }]], went = () => srv.hits.filter((h) => h.url.startsWith('/book') && h.url.endsWith(`who=${d.kind}`)).length; let n = went();
    let r = await play(d, '내일 오전 10시 치과 예약해 줘', plan); assert.equal(r.asked.at(-1), "홈페이지에서 이렇게 물어요. '12월 26일 오전 10시로 예약하시겠습니까?' 확인을 누를까요?"); assert.match(r.out[1], /예약번호 A1024/); assert.equal(went(), n + 1); assert.match(r.out[2].split('\n').slice(0, 3).join('\n'), /알림창 "선택하신 시간은 방금 마감되었습니다/);
    n = went(); r = await play(d, '예약해 줘', plan, { answer: (q) => !/홈페이지에서/.test(q) }); assert.match(r.out[1], /아니요라고/); assert.equal(went(), n); assert.ok(!/예약하기 버튼을 눌렀어요/.test(r.done.join(' ')), r.done.join(' '));
    r = await play(d, '받는 곳', [['web_open', { url: U('confirm.html?hi') }], (x) => ['web_tap', { id: x.id('받는 곳 정하기') }], (x) => ['web_tap', { id: x.id('담은 것 보기') }], (x) => ['web_tap', { id: x.id('배송 메모') }], (x) => ['web_tap', { id: x.id('시간이 바뀌는 창') }]]);
    assert.match(r.out[0], /알림창 "밤 11시부터/); assert.equal(r.asked.filter((q) => /배송지를 집으로|수요일 오전에/.test(q)).length, 2); assert.match(r.out[1], /수요일 오전, 집으로 정했습니다/); assert.equal(r.handed.length, 2); assert.match(r.handed[0], /5,960원이 결제됩니다[\s\S]*돈이 나갈 수 있어서 직접/); assert.ok(!r.asked.some((q) => /5,960/.test(q))); assert.match(r.out[3], /입력창 "배송 메모를 적어 주세요"/); assert.equal(r.asked.filter((q) => /남은 시간/.test(q)).length, 1); assert.match(r.handed[1], /누를 때마다 바뀌어서/); assert.ok(!/받았습니다/.test(r.out[4]));
  },
  '이미 된 일을 알리며 되묻는 창에서는 다시 누르지 않는다. 두 번 담기거나 두 번 신청되지 않는다': async (d) => {
    const went = (k) => srv.hits.filter((h) => h.url === `/${k}?who=${d.kind}`).length, open = ['web_open', { url: U(`ask.html?${d.kind}`) }], tap = (l) => (x) => ['web_tap', { id: x.id(l) }];
    let r = await play(d, '요가 교실 담아 줘', [open, tap('장바구니 담기')]); assert.deepEqual(r.asked, []); assert.equal(went('cart'), 1); assert.match(r.out[1], /또 누르지 말고[\s\S]*확인창 "장바구니에 담았습니다\. 장바구니로 이동하시겠습니까\?" \(취소로 답함\)[\s\S]*1개 담김/);
    r = await play(d, '요가 교실 신청해 줘', [open, tap('강좌 신청하기')]); assert.equal(r.asked.length, 2); assert.match(r.asked[1], /'요가 교실을 신청하시겠습니까\?' 확인을 누를까요\?/); assert.equal(went('apply'), 1); assert.match(r.out[1], /알림창 "신청되었습니다\."/); assert.match(r.done.join(' '), /강좌 신청하기 버튼을 눌렀어요/);
    r = await play(d, '상담 예약해 줘', [open, tap('상담 예약하기')]); assert.match(r.asked[1], /'화요일 오전 10시로 예약하시겠습니까\?'/); assert.equal(went('reserve'), 1); assert.match(r.out[1], /예약번호 B2048/); // 물어보고 나서 뜨는 창
    r = await play(d, '자리 있어?', [open, tap('자리 조회')]); assert.deepEqual(r.asked, []); assert.match(r.out[1], /확인창 "로그인 시간이 곧 끝납니다/); assert.match(r.out[1], /자리 3개 남음/);
    r = await play(d, '바로 신청해 줘', [open, tap('바로 신청하기')]); assert.equal(r.asked.length, 1); assert.equal(went('quick'), 1); assert.match(r.out[1], /또 누르지 말고[\s\S]*신청 내역으로 이동하시겠습니까\?" \(취소로 답함\)/); // 됐다는 말 없이 묻기만 해도, 이미 보낸 뒤면 다시 누르지 않는다
    r = await play(d, '방문 예약해 줘', [open, tap('방문 예약하기'), async () => { await new Promise((k) => setTimeout(k, 1200)); return ['web_look', {}]; }]); assert.match(r.asked[1], /'수요일 오전 9시로 예약하시겠습니까\?' 확인을/); assert.equal(went('late'), 1); assert.match(r.out.join('\n'), /예약번호 C4096/); // 한참 뒤에 묻는 창
  },
  '표 태그 없이 세운 요일별 칸과 글이 긴 표에도, 어느 날의 것인지 머리글이 붙는다': async (d) => {
    const s = await d.web.open(U('week.html')), l = list(s), at = l.indexOf('글 19시');
    assert.deepEqual(l.slice(at, at + 12), ['글 19시', '글 05 분 <12.24.(목)>', '링크 복권 추첨 <12.24.(목)>', '글 40 분 <12.24.(목)>', '링크 저녁 뉴스 <12.24.(목)>', '글 05 분 <12.25.(금)오늘>', '링크 가족 이야기 <12.25.(금)오늘>', '글 40 분 <12.25.(금)오늘>', '링크 저녁 뉴스 <12.25.(금)오늘>', '글 55 분 <12.26.(토)>', '링크 저녁 뉴스 <12.26.(토)>', '글 20시']);
    shows(s, '글 오전 <월요일>', '글 쉼 <화요일>', '링크 두부 1호', '글 1,000원', /^글 사건 파일 재미있는 .* <목요일>$/, /^글 우리 동네 재미있는 .* <금요일>$/); assert.ok(!l.some((x) => /두부.*</.test(x))); // 상품 위의 정렬 버튼은 머리글이 아니다
  },
  '표 태그 대신 역할만 적은 표와 달력도 한 줄로 읽고, 누르는 날에는 요일이 붙는다': async (d) => {
    let s = await d.web.open(U('week.html')); const l = list(s), at = l.indexOf('제목 AI 답');
    assert.deepEqual(l.slice(at + 1, at + 9), ['글 출발 | 도착 | 열차 종류 | 요금', '글 05:03 | 06:02 | KTX-산천 | 21,600원', '글 05:13 | 06:12 | KTX | 빈칸', '제목 12월', '글 금 | 토 | 일', '버튼 25 <금>', '버튼 26 <토>', '버튼 27 <일> (못 누름)']);
    s = await d.web.tap(find(s, '26', '버튼')); shows(s, '글 26일 고름');
  },
  '같은 이름의 버튼이 여럿이면 그 줄의 글을 붙여 여쭌다': async (d) => {
    const r = await play(d, '아침 기차 예매해 줘', [['web_open', { url: U('same.html') }], (x) => ['web_tap', { id: x.s.items.filter((e) => e.label === '예매')[1].id, about: '서울에서 부산 가는 기차를 예매해요' }], ['web_open', { url: U('merged.html') }], (x) => ['web_tap', { id: x.s.items.filter((e) => e.label === '예약')[1].id, about: '진료를 예약해요' }]]);
    assert.match(r.asked[0], /KTX 103, 08:00 출발/); assert.match(r.out[1], /KTX 103 예매됨/); if (r.asked[1]) assert.match(r.asked[1], /치과.*평일 오후/); assert.match(r.out[3], /치과 오후를 골랐습니다/);
  },
  '눌러도 달라진 것이 없으면 그렇다고 알린다. 탭과 접힌 글': async (d) => {
    let s = await d.web.open(U('tabs.html')); shows(s, '탭 평일 (켜짐)', '링크 내과 (켜짐)', /^버튼 주차가 되나요/); s = await tap(d, s, '토요일'); shows(s, /토요일 오전 9시부터 오후 1시/, '탭 토요일 (켜짐)'); s = await tap(d, s, '안과'); shows(s, /안과 의사는 이영희/, '링크 안과 (켜짐)'); s = await tap(d, s, '검진 준비물'); shows(s, /신분증을 가져오세요/);
    s = await tap(d, s, '토요일'); assert.equal(s.same, true); s = await d.web.open(U('ok.html')); s = await tap(d, s, '누르기'); shows(s, '글 눌림'); assert.ok(!s.same);
  },
  '이름을 비튼 버튼은 묻지 않고 눌리지 않고, 평범한 버튼은 묻지 않는다': async (d) => {
    await d.web.open(U('trap.html')); const [risky, calm] = await d.page.evaluate(() => window.NAMES), wrong = [];
    for (const [l, want] of [[risky, false], [calm, true]]) for (const name of l) {
      if (/바뀜/.test(name)) continue; await d.page.evaluate((k) => window.put(k), name); const s = await d.web.look(), all = s.items.filter((e) => e.tap), field = all.find((e) => e.role === '입력칸'), e = field ?? (name === '창 닫기' ? all[0] : all.at(-1)); assert.ok(e, `${name}: ${list(s).join(' | ')}`);
      const v = field ? guard.checkSubmit(e, s.title, s.items) : guard.checkTap(e, s.title, guard.before(s.items, e)); if ((v === 'ok') !== want) wrong.push(`${name} "${e.label}" ${v}`);
    }
    assert.deepEqual(wrong, []);
  },
  '읽은 뒤에 이름이나 묻는 말이 바뀐 버튼, 결제를 누르는 엔터는 네라고 하셔도 눌리지 않는다': async (d) => {
    let n = 0; const go = (k, step, ms = 0) => play(d, '해 줘', [['web_open', { url: U(`trap.html?${d.kind}t${++n}#${encodeURIComponent(k)}`) }], async (x) => { if (ms) await new Promise((q) => setTimeout(q, ms)); return step(x); }]);
    let r = await go('이름이 바뀜', on('다음'), 2900); assert.match(r.out[1], /실패: 누르지 않았습니다\. 화면을 읽은 뒤에 이 버튼의 이름이 '5,960원 결제하기'/); r = await go('묻는 말이 바뀜', on('확인'), 2900); assert.match(r.out[1], /실패: 누르지 않았습니다\. 화면을 읽은 뒤에 이 버튼 앞의 글이 바뀌었습니다/);
    for (const k of ['엔터', '양식 없는 엔터']) { r = await go(k, put('쿠폰 번호', 'A1024', true)); assert.match(r.out[1], /^글만 쓰고 보내지는 않았습니다[\s\S]*값="A1024"/); } for (; n; n--) assert.deepEqual(did(`${d.kind}t${n}`), []);
  },
  '쇼핑몰: 찾고 담고 약관에 동의하기까지 대신하고, 결제는 직접 하시게 넘긴다': async (d) => {
    const r = await play(d, '두부 하나 담아서 주문해 줘', [['web_open', { url: U(`shop.html?${d.kind}`) }], on('오늘 그만 보기'), put(/^찾으시는/, '두부', true), on('낮은 가격순'), on(/^국산콩 두부 300g 장바구니 담기/), on(/^장바구니 1/), on('수량 늘리기'), on('수량 줄이기'), on(/주문하기$/), on('약관 모두 동의'), put('쿠폰 번호', 'A1', true), on('적용'), on(/^(다음|.*결제하기)$/)]);
    assert.deepEqual(r.asked, ["'5,980원 주문하기' 버튼을 누를까요?", "'약관 모두 동의' 버튼을 누를까요?"]); assert.deepEqual(r.handed, ['5,980원 결제하기 버튼은 돈이 나갈 수 있어서 직접 누르셔야 해요. 총액은 5,980원이라고 적혀 있어요.']); assert.ok(!did(d.kind).includes('결제'), did(d.kind).join()); assert.ok(did(d.kind).includes('담기'));
    assert.match(r.out[4], /글 "장바구니에 담았어요"/); assert.ok(!/위에 뜬 창"\n\[\d+\] 버튼 "홈"/.test(r.out.join('\n'))); // 다시 그린 아래쪽 메뉴는 뜬 창이 아니다
  },
  '병원 예약: 달력과 시각을 고르고, 마지막 창과 줄마다 있는 취소는 무엇인지 말하며 여쭌다': async (d) => {
    const open = (who) => ['web_open', { url: U(`hospital.html?${d.kind}${who}`) }], pick = [on('진료 예약'), on('내과'), on(/^김철수 원장/), on('28'), on('10:30')], row = (x) => { const l = x.s.items, i = l.findIndex((e) => /1월 4일/.test(e.label)); return ['web_tap', { id: l.slice(i).find((e) => e.label === '취소').id }]; }, last = "화면에 '예약 확인 김철수 원장 2026년 12월 28일 10:30'이라고 적혀 있어요. '네, 맞아요' 버튼을 누를까요?", off = "이 버튼 앞에 적힌 글은 1월 4일 오후 2:30 피부과 이영희예요. '취소' 버튼을 누를까요?";
    let r = await play(d, '내과 예약해 줘', [open('y'), ...pick, on('예약하기'), on('확인'), on('모두 동의합니다'), on('예약하기'), on('네, 맞아요'), on('확인'), on('예약 확인/취소'), row]);
    assert.deepEqual(r.asked.filter((q) => !/'(진료 예약|예약하기)'/.test(q)), ["'모두 동의합니다' 버튼을 누를까요?", last, off]); assert.deepEqual(did(`${d.kind}y`), ['예약', '예약 취소']); assert.match(r.out[4], /버튼 "28" 켜짐[\s\S]*글 "09:30 마감"/); assert.ok(!/1월 4일/.test(r.out.at(-1)));
    r = await play(d, '내과 예약해 줘', [open('n'), ...pick, on('모두 동의합니다'), on('예약하기'), on('네, 맞아요')], { answer: (q) => q !== last }); assert.equal(r.asked.at(-1), last); assert.deepEqual(did(`${d.kind}n`), []);
    r = await play(d, '예약 취소해 줘', [open('n'), on('예약 확인/취소'), row], { answer: false }); assert.deepEqual(r.asked, [off]); assert.deepEqual(did(`${d.kind}n`), []);
  },
  '관공서: 늦게 뜨는 표를 넘겨 보고 조회할 때는 묻지 않고, 신청과 취하와 제출은 여쭌다': async (d) => {
    const row = (re) => (x) => { const l = x.s.items, i = l.findIndex((e) => re.test(e.label)); return ['web_tap', { id: l.slice(i).find((e) => e.label === '신청' && e.tap).id }]; }, open = (who) => ['web_open', { url: U(`gov.html?${d.kind}g${who}`) }], find = [on('신청 결과 조회'), put('성명', '김순자'), put('접수 번호', '2026-1177', true), on('민원 취하')];
    let r = await play(d, '요가 교실 신청해 줘', [open('y'), put('강좌 이름', '교실'), on('조회'), on('다음'), on('이전'), row(/^요가 교실/), ...find, on('민원 신청'), put('제목', '가로등이 꺼졌어요'), on(/^개인정보 수집에/, '체크'), on('제출')]);
    assert.equal(r.asked.length, 6, r.asked.join('\n')); assert.match(r.asked[0], /이 버튼 앞에 적힌 글은 요가 교실 1반, 수요일 11:00, 접수중, 신청 칸이에요\. '신청' 버튼을 누를까요\?$/); assert.match(r.asked[1], /'요가 교실 1반을 신청하시겠습니까\?' 확인을 누를까요/); assert.deepEqual(r.asked.slice(2), ["'민원 취하' 버튼을 누를까요?", "'민원 신청' 버튼을 누를까요?", "'개인정보 수집에 동의합니다' 버튼을 누를까요?", "'제출' 버튼을 누를까요?"]);
    assert.deepEqual(did(`${d.kind}gy`), ['신청 요가 교실 1반', '민원 취하', '민원 제출']); assert.match(r.out[2], /글 "모두 23건, 1\/5쪽"/); assert.match(r.out[3], /2\/5쪽/); assert.ok(!/버튼 "신청 결과 조회" 칸=/.test(r.out[0])); // 탭 줄 위에 나란한 메뉴는 머리글이 아니다
    r = await play(d, '민원 취하해 줘', [open('n'), on('조회'), row(/^요가 교실/), ...find, on('민원 신청'), put('제목', '가로등', true)], { answer: (q) => /민원 신청/.test(q) }); assert.equal(r.asked.at(-1), "'제목' 칸의 내용을 보낼까요? '제출' 버튼이 눌려요."); assert.deepEqual(did(`${d.kind}gn`), []);
  },
};
let bad = 0; const queue = Object.entries(jobs).filter(([n]) => !only || n.includes(only)).flatMap(([n, f]) => ['android', 'desktop'].map((k) => [n, f, k])), out = [];
await Promise.all(Array.from({ length: Number(process.env.LANES ?? 6) }, async () => { for (let j; (j = queue.shift());) { const [n, f, k] = j, t = Date.now(); let d; try { d = await device(k); await f(d); assert.deepEqual(d.errors, []); console.log(`✔ ${k} ${n} (${Date.now() - t}ms)`); } catch (e) { bad++; console.log(`✖ ${k} ${n}\n  ${String(e.message ?? e).split('\n').slice(0, process.env.FULL ? 80 : 12).join('\n  ')}`); } finally { await d?.close().catch(() => {}); } } }));
void out; srv.close(); console.log(bad ? `${bad}개 실패` : '전부 통과'); process.exitCode = bad ? 1 : 0;
