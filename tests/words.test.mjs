// 고가혁 점검에서 나온 말들: 잘못 알아들으면 메시지가 나가거나 헛걸음하는 것
import test from 'node:test'; import assert from 'node:assert/strict';
import { parse, told } from '../core/messages.js'; import fs from 'node:fs'; import { ODD, plain } from '../core/words.js'; import { understand } from '../core/helper.js'; import { fake, boot, until } from './fake.mjs';

const ask = async (word) => { const p = fake(); const m = await boot(p); let r = 'none'; const h = m.confirm('엄마에게 카카오톡으로, 지금 간다, 이렇게 보낼까요?').then((x) => { r = x; }, () => { r = 'stop'; }); await until(() => m.pending); m.hear(word); await new Promise((x) => setTimeout(x, 60)); const said = p.spoken.join(' '); if (r === 'none') await m.stop(); await h; return { r: said.includes('헷갈려요') ? 'again' : r, said }; };
test('사양이나 머뭇거림으로는 보내지 않는다', async () => { for (const w of ['괜찮아요', '괜찮아', '어...', '어', '음', '글쎄요']) assert.equal((await ask(w)).r, 'again', w); });
test('풀어서 한 승낙을 알아듣는다', async () => { for (const w of ['네', '응', '보내', '보내 줘', '네 보내 줘', '응 보내', '그래 보내 줘요', '맞아요 보내 주세요']) assert.equal((await ask(w)).r, true, w); });
test('풀어서 한 거절을 알아듣는다', async () => { for (const w of ['아니요', '아냐', '보내지 말아 줘', '보내지 마', '네 아니 보내지 마', '안 보낼래', '됐어요', '안 할래']) assert.equal((await ask(w)).r, false, w); });
test('흔한 카톡 말', () => {
  for (const w of ['카톡 보내 줘', '카톡 보낼래', '카카오톡 보내고 싶어', '문자 좀 보내 줘']) { const r = parse(w); assert.equal(r?.do, 'send', w); assert.equal(r.who, null, w); }
  for (const w of ['딸한테 뭐 왔어?', '엄마한테 연락 왔어', '딸한테서 온 거 있어?']) { const r = parse(w); assert.equal(r?.do, 'read', w); assert.match(r.who, /딸|엄마/, w); }
  assert.equal(told('지금 간다고 해'), '지금 간다'); assert.equal(told('늦는다고 보내 줘'), '늦는다'); assert.equal(told('밥 먹고 해'), '밥 먹고 해'); assert.equal(told('이따 전화할게'), '이따 전화할게');
});
const run = async (w, o = {}) => { const p = fake(o); const m = await boot(p); p.spoken.length = 0; const h = m.hear(w); await new Promise((x) => setTimeout(x, 80)); if (m.pending) await m.stop(); await h; return { said: p.spoken.join(' '), p, m }; };
test('급한 말에는 AI를 권하지 않는다', async () => { for (const w of ['119 불러 줘', '살려 줘', '구급차 좀 불러 줘']) { const { said } = await run(w); assert.match(said, /1 1 9/, w); assert.doesNotMatch(said, /AI|버튼이 없/, w); } });
test('전화 부탁에는 못 한다고 바로 말한다', async () => { const { said } = await run('아들한테 전화해 줘'); assert.match(said, /전화를 걸지 못해요/); });
test('글자와 색을 말로 바꾼다', async () => {
  for (const [w, k, v] of [['글씨가 안 보여', 'size', 1.3], ['글자 크게', 'size', 1.3], ['글자 좀 더 크게 해 줘', 'size', 1.3], ['화면 어둡게 해 줘', 'theme', 'dark'], ['노란 글씨로 해 줘', 'theme', 'yellow'], ['검은 바탕으로 바꿔', 'theme', 'dark'], ['눈부셔', 'theme', 'dark']]) { const { m } = await run(w); assert.equal((await m.platform.store.get('look'))?.[k], v, w); }
});
test('잇기 싫다고 하면 연결하지 않는다', async () => { const p = fake(); const m = await boot(p); const h = m.hear('AI 연결해 줘'); for (const w of ['처음이에요', '안 할래']) { await until(() => m.pending?.want && (w !== '안 할래' || m.pending.want.free_way)); m.hear(w); await new Promise((x) => setTimeout(x, 60)); } await h; assert.match(p.spoken.join(' '), /연결하지 않을게요/); assert.doesNotMatch(p.spoken.join(' '), /로그인할게요/); });
test('평범한 말을 화면이나 전화로 듣지 않는다', async () => {
  for (const w of ['흰색 약이 뭐야', '검은색 패딩 찾아 줘', '노란 옷 검색해 줘', '하얀 색 셔츠 주문해 줘', '텔레비전 화면 어둡게', '글자 크게 쓴 책 찾아 줘', '소방서 전화번호 알려 줘', '경찰에 신고하는 방법 알려 줘', '112에 전화하면 돈 들어?', '글 읽어 줘', '엄마한테 전화했다고 카톡 보내 줘']) { const { said, m } = await run(w); assert.equal(await m.platform.store.get('look'), undefined, w); assert.doesNotMatch(said, /전화를 걸지/, w); }
});
test('글자를 키운 뒤 더 크게는 글자, 그 밖에는 목소리', async () => {
  const p = fake(); const m = await boot(p); await m.hear('글자 크게'); await m.hear('더 크게'); assert.equal((await p.store.get('look')).size, 1.7); const { m: b } = await run('목소리 크게'); assert.equal(await b.platform.store.get('look'), undefined);
  assert.match((await run('경찰 불러 줘')).said, /1 1 2/);
});

test('어색하게 풀어 쓴 말이 앱과 홈페이지에 없다', () => {
  for (const f of ['core/app.js', 'core/outside.js', 'core/shared.js', 'core/connect.js', 'core/agent.js', 'core/llm.js', 'core/skills.js', 'core/services.js', 'core/photo.js', 'core/eyes.js', 'core/update.js', 'core/urgent.js', 'core/basic.js', 'core/lite.js', 'ui/index.html', 'ui/main.js', 'ui/platform-web.js', 'ui/ear.js', 'tools/site.mjs', ...fs.readdirSync('site/pages').map((x) => `site/pages/${x}`)])
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) { const t = l.replace(/^\s*\/?\*.*|\/\*.*?\*\/|\/\/ .*/g, '').replace(/\/[^/\n]*단추[^/\n]*\//g, ''); if (/[가-힣]/.test(t) && ODD.test(t)) assert.fail(`${f}: ${t.match(ODD)[0]} → ${t.trim().slice(0, 140)}`); }
});
test('관공서의 누리집은 홈페이지로, 토씨까지 맞춰 읽는다', () => {
  for (const [a, b] of [['수원시 누리집에서 신청하세요.', '수원시 홈페이지에서 신청하세요.'], ['누리집은 공사 중이에요.', '홈페이지는 공사 중이에요.'], ['누리집이 열려요', '홈페이지가 열려요'], ['공식 누리집이에요.', '공식 홈페이지예요.'], ['누리집을 보세요', '홈페이지를 보세요'], ['누리집으로 가면', '홈페이지로 가면'], ['누리집이나 전화로', '홈페이지나 전화로'], ['앱과 누리집, 전화', '앱과 홈페이지, 전화'], ['대표누리집입니다', '대표홈페이지입니다'], ['누리집이용안내', '홈페이지이용안내']]) assert.equal(plain(a), b);
});
test('예전 말과 새 말을 모두 알아듣는다', () => { for (const [t, i] of [['인공지능 이어 줘', 'connect'], ['AI 연결해 줘', 'connect'], ['에이아이 연결해 줘', 'connect'], ['AI 끊어 줘', 'disconnect'], ['열쇠 있어요', 'have_key'], ['API 키 있어요', 'have_key'], ['에이피아이 키 있어요', 'have_key']]) { const r = understand(t); assert.equal(r.intent, i, t); assert.ok(r.score > 0.5, `${t} ${r.score}`); } });
