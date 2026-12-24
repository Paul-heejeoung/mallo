import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http';
import { fake, boot, until } from './fake.mjs';
import { Mallo } from '../core/app.js'; import { Agent } from '../core/agent.js';

test('시간은 AI 없이 답한다', async () => { const p = fake(); const m = await boot(p, { now: () => new Date(2026, 11, 24, 15, 30).getTime() }); await m.hear('지금 몇 시야'); assert.match(p.all(), /오후 3시 30분이에요/); });
test('개인정보: 묻고, 같이 있으면 가리고, 나중에 혼자일 때 읽는다', async () => {
  const p = fake(); const m = await boot(p);
  const done = m.speaker.present({ summary: '연금 53만 원이 입금됐어요.' }); await until(() => m.pending);
  assert.ok(!/53/.test(JSON.stringify(p.events) + p.all()), '확인 전에 새면 안 된다'); assert.ok(p.signals.includes('private'));
  await m.hear('지하철이야'); await done;
  assert.match(p.all(), /가린 금액/); assert.ok(!/53/.test(JSON.stringify(p.events) + p.all()));
  p.clear(); const again = m.hear('가린 것 읽어 줘'); await until(() => m.pending); assert.ok(!/53/.test(p.all())); await m.hear('혼자야'); await again; assert.match(p.all(), /53만 원/);
});
test('이어폰이 빠지면 읽던 것을 바로 멈춘다', async () => {
  let release, stopped = 0; const p = fake(); p.route = { headphones: true, name: '버즈' };
  const m = await boot(p); await m.gate.confirm('earphones', p.route);
  p.tts.speak = (t) => { p.spoken.push(t); return /53/.test(t) ? new Promise((r) => { release = r; }) : Promise.resolve(); }; p.tts.stop = () => { stopped++; release?.(); };
  const d = m.speaker.present({ summary: '연금 53만 원이 입금됐어요.' }); await until(() => release); const before = stopped;
  p.fireRoute({ headphones: false, name: '' }); await d; await until(() => /이어폰이 빠져서/.test(p.all())); assert.ok(stopped > before);
});
test('개인적인 내용이라고 표시된 것은 번호가 없어도 묻는다', async () => { const p = fake(); const m = await boot(p); const d = m.speaker.present({ summary: '딸이 오늘 늦는대요.', private: true }); await until(() => m.pending); assert.ok(!/딸/.test(p.all())); await m.hear('옆에 사람 있어'); await d; assert.ok(!/딸/.test(p.all())); assert.match(p.all(), /보관했어요/); });
test('안내 말에 번호가 섞여도 가린다', async () => { const p = fake(); const m = await boot(p); await m.speaker.say('010-1234-5678로 할까요?'); assert.ok(!/5678|5 6 7 8/.test(p.all())); });
test('처음 켜면 빠르기를 묻고 인사한다. 그만하면 멈춘다', async () => { const p = fake(); const m = new Mallo(p); const s = m.start(); await until(() => m.pending); assert.match(p.all(), /저는 말로예요/); await m.hear('천천히'); await until(() => m.pending); assert.equal(m.speaker.rate, 0.75); await m.hear('그만'); await s; assert.equal(m.pending, null); });
test('API 키를 복사해 두면 찾아서 연결한다. 키는 소리로도 화면에도 안 나온다', async () => {
  const key = 'sk-' + 'ant-' + 'a1b2c3d4'.repeat(5); const p = fake({ http: async (r) => { assert.equal(r.headers['x-api-key'], key); return { status: 200, text: '{"data":[]}', headers: {} }; } }); p.clip = key;
  const m = await boot(p); const d = m.hear('AI 연결해 줘'); await until(() => m.pending);
  await m.hear('API 키가 뭐예요'); assert.match(p.all(), /긴 비밀번호 같은 것/); assert.ok(m.pending, '되물은 뒤 원래 질문으로');
  await m.hear('열쇠 있어요'); await d; assert.ok(m.ai); assert.ok(!(p.all() + JSON.stringify(p.events)).includes('a1b2c3')); assert.equal(p.clip, '');
});
test('로그인으로 연결: 열쇠 복사 없이', async () => {
  let url; const p = fake({ oauth: async (f) => { url = new URL(await f('http://localhost:5555/callback')); return { code: 'C', state: url.searchParams.get('state') }; }, http: async (r) => { assert.match(r.url, /auth\/keys$/); assert.ok(JSON.parse(r.body).code_verifier.length > 40); return { status: 200, text: JSON.stringify({ key: 'sk-' + 'or-v1-' + 'x'.repeat(24) }), headers: {} }; } });
  const m = await boot(p); const d = m.hear('클로드 연결하고 싶어'); await until(() => m.pending); await m.hear('처음이에요'); await until(() => m.pending); await m.hear('무료'); await until(() => m.pending?.hint === '네, 아니요'); await m.hear('네'); await d;
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256'); assert.equal(m.ai.model, 'openrouter/free');
});
test('요금이 바닥나면 쉬운 말로 알린다', async () => { const p = fake({ http: async () => ({ status: 402, text: '{"error":{"message":"Insufficient credits"}}', headers: {} }) }); await p.store.set('ai', { provider: 'openrouter', tier: 'normal' }); await p.secret.set('ai.key', 'k'); const m = await boot(p); await m.hear('세종대왕 이야기 찾아 줘'); assert.match(p.all(), /충전한 금액을 다 썼어요/); });

// ── 일꾼 ──
let made = 0; // 무작위 번호를 쓰면 4111 같은 숫자가 우연히 섞여, 새지 않았는데 샌 것으로 보인다
const call = (name, args, id = `c-${(made++).toString(36)}`) => ({ content: null, tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });
function rig(steps, items, ui = {}) {
  const seen = [], did = []; const snap = () => ({ title: '코레일톡', items });
  const phone = { look: async () => snap(), tap: async (id) => { did.push(['tap', id]); return snap(); }, type: async (id, t) => { did.push(['type', id, t]); return snap(); }, open: async () => snap(), apps: async () => [], back: async () => snap(), scroll: async () => snap() };
  const ag = new Agent({ platform: { kind: 'android', phone }, ai: { chat: async (msgs) => { seen.push(structuredClone(msgs)); return steps.shift(); } }, ui: { progress() {}, ask: async () => '네', confirm: async () => true, handoff: async () => {}, ...ui } });
  return { ag, seen, did };
}
const items = [{ id: 1, role: '버튼', label: '조회', tap: true }, { id: 2, role: '버튼', label: '결제하기', tap: true }, { id: 3, role: '버튼', label: '전송', tap: true }, { id: 4, role: '입력칸', label: '비밀번호', password: true, value: 'secret77' }, { id: 5, role: '글', label: '홍길동 010-1234-5678 카드 4111-1111-1111-1111' }, { id: 6, role: '입력칸', label: '연락처' }];
test('AI에게 가는 글에 번호와 비밀번호가 없다', async () => { const { ag, seen } = rig([call('phone_look', {}), call('finish', { summary: '[가림:전화번호1]이에요', private: true })], items); const r = await ag.run('카드 4111-1111-1111-1111 확인해 줘'); const sent = JSON.stringify(seen); assert.ok(!/4111|5678|secret77/.test(sent)); assert.match(r.summary, /010-1234-5678/); });
test('결제는 AI가 눌러도 막고 넘긴다', async () => { let h = 0; const { ag, did } = rig([call('phone_look', {}), call('phone_tap', { id: 2 }), call('finish', { summary: '끝', private: false })], items, { handoff: async () => { h++; } }); await ag.run('x'); assert.equal(h, 1); assert.deepEqual(did, []); });
test('보내기는 물어보고, 싫다면 누르지 않는다', async () => { let q; const { ag, did } = rig([call('phone_look', {}), call('phone_tap', { id: 3 }), call('phone_tap', { id: 1 }), call('finish', { summary: '끝', private: false })], items, { confirm: async (t) => { q = t; return false; } }); await ag.run('x'); assert.equal(q, "'전송' 버튼을 누를까요?"); assert.deepEqual(did, [['tap', 1]]); });
test('가린 번호를 칸에 넣을 때도 묻고, 기기에서 원래 값으로 넣는다', async () => { let q; const { ag, did } = rig([call('phone_look', {}), call('phone_type', { id: 6, text: '[가림:전화번호1]' }), call('phone_type', { id: 4, text: 'x' }), call('finish', { summary: '끝', private: false })], items, { confirm: async (t) => { q = t; return true; } }); await ag.run('x'); assert.match(q, /전화번호를 '연락처' 칸에/); assert.deepEqual(did, [['type', 6, '010-1234-5678']]); });

// ── 다른 서비스 연결: 실제 HTTP로 ──
test('다른 서비스: 등록, 로그인, 도구 목록, 읽기와 쓰기 확인', async () => {
  let base; const got = [];
  const srv = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c; const j = (o, c = 200, h = {}) => { s.writeHead(c, { 'content-type': 'application/json', ...h }); s.end(JSON.stringify(o)); };
    if (q.url === '/.well-known/oauth-protected-resource/mcp') return j({ resource: `${base}/mcp`, authorization_servers: [`${base}/as`] });
    if (q.url === '/.well-known/oauth-authorization-server/as') return j({ authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, registration_endpoint: `${base}/register` });
    if (q.url === '/register') return j({ client_id: 'cid' }, 201);
    if (q.url === '/token') { got.push(new URLSearchParams(b).get('grant_type')); return j({ access_token: got.length === 1 ? 'old' : 'new', refresh_token: 'r', expires_in: 3600 }); }
    if (q.headers.authorization === 'Bearer old' && got.length === 1 && JSON.parse(b).method === 'tools/call') { s.writeHead(401); return s.end(); }
    const m = JSON.parse(b); if (!m.id) { s.writeHead(202); return s.end(); }
    const res = { initialize: { protocolVersion: '2025-06-18' }, 'tools/list': { tools: [{ name: 'list-events', description: '일정 보기', inputSchema: { type: 'object', properties: {} } }, { name: 'send-memo', inputSchema: { type: 'object', properties: { text: { type: 'string' } } } }] }, 'tools/call': { content: [{ type: 'text', text: '일정: 010-9999-8888 병원' }] } }[m.method];
    s.writeHead(200, { 'content-type': 'text/event-stream', 'mcp-session-id': 'S1' }); s.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: m.id, result: res })}\n\n`);
  }); await new Promise((r) => srv.listen(0, r)); base = `http://localhost:${srv.address().port}`;
  try {
    const p = fake({ http: async (r) => { const x = await fetch(r.url, { method: r.method, headers: r.headers, body: r.body }); return { status: x.status, text: await x.text(), headers: Object.fromEntries(x.headers) }; }, oauth: async (f) => { const u = new URL(await f('http://localhost:1/callback')); assert.equal(u.searchParams.get('resource'), `${base}/mcp`); return { code: 'c', state: u.searchParams.get('state') }; } });
    const m = await boot(p); assert.equal(await m.services.connect({ id: 'kakao', name: '카카오', url: `${base}/mcp` }), 2);
    const asked = []; const seen = []; const steps = [call('svc_kakao_list-events', {}), call('svc_kakao_send-memo', { text: '안녕' }), call('finish', { summary: '끝', private: false })];
    const ag = new Agent({ platform: { kind: 'desktop' }, services: m.services, ai: { chat: async (x, t) => { seen.push(JSON.stringify(x)); assert.ok(t.some((y) => y.function.name === 'svc_kakao_list-events')); return steps.shift(); } }, ui: { progress() {}, confirm: async (q) => { asked.push(q); return true; } } });
    await ag.run('일정'); assert.equal(asked.length, 1); assert.match(asked[0], /카카오에서/); assert.ok(!seen.join().includes('9999')); assert.deepEqual(got, ['authorization_code', 'refresh_token']);
  } finally { srv.close(); }
});
test('못 알아들은 소리는 네가 아니다', async () => { const p = fake(); const m = await boot(p); for (const t of ['', '。', '安妮', '다.', '과면 좋아']) { let r = 'none'; const a = m.confirm('지울까요?').then((v) => { r = v; }); await until(() => m.pending); await m.hear(t); assert.equal(r, 'none', t); await m.hear('아니요'); await a; assert.equal(r, false); } });
test('자유 대답은 명령으로 듣지 않는다', async () => { const p = fake(); const m = await boot(p); for (const t of ['수원이요', '세 시요', '엄마한테 보내는 거', '두 번째']) { const a = m.ask('무엇인가요?'); await until(() => m.pending); await m.hear(t); assert.equal(await a, t); } });

test('글자로 시키면 열려 있던 듣기를 닫고, 뒤늦은 무응답을 말하지 않는다', async () => {
  let end, stopped = 0; const p = fake(); p.stt = { available: true, listen: () => new Promise((r) => { end = r; }), stop() { stopped++; } };
  const m = await boot(p); m.autoListen = false; const l = m.listen(); await until(() => end); await m.hear('지금 몇 시야'); end({ error: 'silence' }); await l;
  assert.ok(stopped >= 1); assert.match(p.all(), /지금은/); assert.doesNotMatch(p.all(), /못 들었어요/);
});

test('"눌러 줘"는 버튼 이름이 다른 뜻처럼 들려도 버튼 누르기다', async () => {
  for (const t of ['소리 및 진동 눌러 줘', '배터리 눌러 줘', '네트워크 및 인터넷 눌러 주세요']) { const got = []; const p = fake({ phone: { ready: async () => true, enabled: async () => true, read: async () => { got.push('read'); return { app: '설정', items: [] }; }, screen: async () => { got.push('read'); return { app: '설정', items: [] }; } } }); const m = await boot(p); await m.hear(t); assert.doesNotMatch(p.all(), /진동을 하나씩|AI/, t); }
});

test('일이 오래 걸리면 아직 하고 있다고 말해 준다', async () => {
  const p = fake(); const m = await boot(p); m.tickMs = 10; m.quietMs = 20; let done;
  m.ai = { chat: () => new Promise((r) => { done = () => r({ content: '찾았어요.' }); }) }; const h = m.hear('수원시청 전화번호를 자세히 찾아 줘'); await until(() => /아직 하고 있어요/.test(p.all())); done(); await h; assert.match(p.all(), /찾았어요/);
});

test('말 길이: 짧게는 결론만, 자세히는 끝까지, 다시 켜도 그대로다', async () => {
  const p = fake(); let m = await boot(p); const r = { summary: '세 곳을 찾았어요.', details: ['첫 집은 열었어요.', '둘째 집은 닫았어요.'] };
  await m.speaker.present(r); assert.match(p.all(), /자세한 내용이 2개/); p.clear();
  await m.hear('짧게 말해 줘'); assert.match(p.all(), /결론만 짧게/); p.clear(); await m.speaker.present(r); assert.equal(p.all(), '세 곳을 찾았어요.'); p.clear();
  await m.hear('다음'); assert.match(p.all(), /첫 집/); p.clear();
  await m.hear('앞으로 자세히 말해 줘'); p.clear(); await m.speaker.present(r); assert.match(p.all(), /둘째 집/); assert.doesNotMatch(p.all(), /다음이라고/);
  m = new Mallo(p); await m.start(); assert.equal(m.speaker.length, 'long');
  p.clear(); await m.hear('원래대로 말해 줘'); assert.equal(m.speaker.length, 'normal');
});
test('앱 열기: 처음 듣는 앱 이름도 AI 없이 연다', async () => {
  const p = fake(); const opened = []; p.openApp = async (n) => { opened.push(n); return n; }; const m = await boot(p);
  for (const t of ['계산기 열어 줘', '크롬 켜 줘', '메모장 열어 줘']) { p.clear(); await m.hear(t); assert.match(p.all(), /열었어요/, t); }
  assert.deepEqual(opened, ['계산기', '크롬', '메모장']);
});

// ── 무료로 연결 ──
const or = (chat) => { let n = 0; const seen = []; const p = fake({ openUrl: async (u) => { seen.push(u); }, oauth: async (f) => { const u = new URL(await f('http://localhost:5555/callback')); return { code: 'C', state: u.searchParams.get('state') }; }, http: async (r) => {
  if (/auth\/keys$/.test(r.url)) return { status: 200, text: JSON.stringify({ key: 'sk-' + 'or-v1-' + 'x'.repeat(24) }), headers: {} };
  if (/\/key$/.test(r.url)) return { status: 200, text: JSON.stringify({ data: { free_model_daily_requests: { limit: 50, remaining: p.left ?? 0 } } }), headers: {} };
  const [status, body] = chat(JSON.parse(r.body), n++); return { status, text: JSON.stringify(body), headers: {} }; } }); p.seen = seen; return p; };
const OK = [200, { choices: [{ message: { role: 'assistant', content: '네' } }] }], NO = [404, { error: { code: 404, message: 'No endpoints available matching your guardrail restrictions and data policy.' } }], MANY = [429, { error: { code: 429, message: 'Rate limit exceeded' } }];
const login = async (p) => { const m = await boot(p); m.autoListen = false; const d = m.hear('AI 연결해 줘'); await until(() => m.pending); await m.hear('처음이에요'); await until(() => m.pending); await m.hear('무료'); await until(() => m.pending?.hint === '네, 아니요'); await m.hear('네'); return { m, d }; };
test('무료로 연결: 진짜 대답이 와야 됐다고 한다', async () => { const p = or(() => OK); const { d } = await login(p); await d; assert.match(p.all(), /다 됐어요/); });
test('무료로 연결: 배우는 데 쓰는 것을 먼저 여쭙고, 그래도 막히면 되풀이하지 않고 설정을 열어 준다', async () => {
  const p = or(() => NO); const { m, d } = await login(p); await until(() => /AI 학습에 쓸 수 있어요/.test(p.all())); await until(() => m.pending); await m.hear('네'); await d; assert.match(p.all(), /설정에서 무료 AI가 꺼져/); assert.doesNotMatch(p.all(), /다 됐어요/);
  p.clear(); const h = m.hear('세종대왕 이야기 찾아 줘'); await until(() => m.pending); assert.match(p.all(), /그 설정 화면을 열어 드릴까요/); await m.hear('네'); await h; assert.deepEqual(p.seen, ['https://openrouter.ai/settings/privacy']);
});
test('무료가 잠깐 붐빌 때는 기다렸다 다시 하고, 하루 횟수가 끝났으면 그렇게 말한다', async () => {
  const p = or((b, n) => (n < 2 ? MANY : OK)); await p.store.set('ai', { provider: 'openrouter', tier: 'free' }); await p.secret.set('ai.key', 'k'); p.left = 30; let m = await boot(p); m.ai.crowdMs = 1; await m.hear('세종대왕 이야기 찾아 줘'); assert.doesNotMatch(p.all(), /많아요|다 썼/);
  const q = or(() => MANY); await q.store.set('ai', { provider: 'openrouter', tier: 'free' }); await q.secret.set('ai.key', 'k'); m = await boot(q); await m.hear('세종대왕 이야기 찾아 줘'); assert.match(q.all(), /오늘|내일/); console.log(q.all().slice(-120));
});
test('대답을 듣다가 바로 다른 부탁을 하면, 하던 말을 접고 새 부탁을 한다', async () => {
  const p = fake(); let cut; p.tts.stop = () => { cut?.(); cut = null; }; const speak = p.tts.speak; const m = await boot(p); p.tts.speak = async (t, o) => { await speak(t, o); await new Promise((r) => { cut = r; }); };
  const a = m.hear('지금 몇 시야'); await until(() => /시/.test(p.all())); p.clear(); const b = m.hear('오늘 며칠이야'); await until(() => /월/.test(p.all())); assert.doesNotMatch(p.all(), /하던 일이/); p.tts.stop(); await a; await b;
});
