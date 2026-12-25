// 비, 눈, 미세먼지. "비 와?"에는 비가 오는지부터, 미세먼지에는 날씨가 아니라 미세먼지로 답한다
import test from 'node:test'; import assert from 'node:assert/strict'; import { fake, boot, until } from './fake.mjs';
import * as skills from '../core/skills.js';
const AT = new Date(2026, 11, 25, 14).getTime(), H = (f) => [...Array(72)].map((_, i) => f(Math.floor(i / 24), i % 24)), day = (n, h = 0) => { const d = new Date(2026, 11, 25 + n, h); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(h).padStart(2, '0')}:00`; };
/** 흉내 낸 날씨. now: 지금 하늘, codes와 rain: 날마다, left: 오늘 남은 시간의 가능성, dust: [미세먼지, 초미세먼지] */
const mk = async ({ now = 0, codes = [0, 0, 0], rain = [0, 0, 0], left, dust = [20, 10], later = [20, 10], dead = false, ai = false } = {}) => {
  const urls = [], full = (l, x) => l.concat(Array(11 - l.length).fill(x));
  const http = async ({ url }) => { urls.push(url); const j = (o) => ({ status: 200, text: JSON.stringify(o) });
    if (/air-quality/.test(url)) { if (dead) throw new Error('network'); return j({ current: { time: day(0, 14), pm10: dust[0], pm2_5: dust[1] }, hourly: { time: H((d, h) => day(d, h)), pm10: H((d) => (d ? later[0] : dust[0])), pm2_5: H((d) => (d ? later[1] : dust[1])) } }); }
    if (/geocoding/.test(url)) return j({ results: /%EC%96%91%ED%8F%89/.test(url) ? [{ country_code: 'KR', name: '양평군', latitude: 37.49, longitude: 127.49 }] : [] });
    return j({ current: { time: day(0, 14), temperature_2m: 3, weather_code: now }, ...(left == null ? {} : { hourly: { precipitation_probability: H((d, h) => (d === 0 && h < 14 ? 100 : left)) } }), daily: { time: [...Array(11)].map((_, i) => day(i).slice(0, 10)), temperature_2m_max: Array(11).fill(5), temperature_2m_min: Array(11).fill(-1), precipitation_probability_max: full(rain, 0), weather_code: full(codes, 0) } }); };
  const p = fake({ kind: 'android', full: false, http }), m = await boot(p, { now: () => AT }); m.autoListen = false; await p.store.set('city', '서울'); return { p, m, urls };
};
const say = async (m, t) => { let end = false; m.hear(t).finally(() => { end = true; }).catch(() => {}); await until(() => end || m.pending); };
const one = async (t, o) => { const x = await mk(o); await say(x.m, t); if (x.m.pending) await x.m.stop(); return { ...x, all: x.p.spoken.join(' ') }; };

test('비와 눈을 물으시면 오는지부터 답한다. 짧게 물으셔도 된다', async () => {
  for (const t of ['비 와?', '비 와', '지금 비 와', '밖에 비 와?', '비가 와?', '비 그쳤어?', '지금 밖에 비 오고 있어?', '오늘 비 와?', '비 온대?']) { const { all, m } = await one(t); assert.match(all, /^지금 서울에는 비가 오지 않아요\. 오늘 비 올 가능성은 0퍼센트예요\./, t); assert.equal(m.pending ?? null, null, t); }
  assert.match((await one('눈 와?')).all, /^지금 서울에는 눈이 오지 않아요\. 오늘 눈 올 가능성은 0퍼센트예요\./);
  assert.match((await one('비 와?', { now: 61 })).all, /^지금 서울에는 비가 와요\. 우산을 챙기세요\./);
  assert.match((await one('비 와?', { now: 73, codes: [73], rain: [90] })).all, /^지금 서울에는 비가 아니라 눈이 와요\. 미끄럼 조심하세요\./);
  assert.match((await one('내일 비 와?', { codes: [0, 63], rain: [0, 80] })).all, /^내일 서울에는 비가 올 것 같아요\. 비 올 가능성은 80퍼센트예요\. 우산을 챙기세요\./);
  assert.match((await one('내일 눈 와?', { codes: [0, 63], rain: [0, 80] })).all, /^내일 서울에는 눈이 아니라 비가 올 것 같아요/);
  assert.match((await one('내일 비 와?', { rain: [0, 10] })).all, /^내일 서울에는 비가 오지 않을 것 같아요\. 비 올 가능성은 10퍼센트예요\./);
  assert.match((await one('부산 비 와?')).all, /^지금 부산에는/); assert.match((await one('우산 챙겨야 돼?')).all, /^우산은 없어도 될 것 같아요/);
});
test('아침에 그친 비로 우산을 챙기시라고 하지 않는다. 남은 시간의 가능성으로 말한다', async () => {
  const { all } = await one('비 와?', { rain: [100], codes: [63], left: 10 }); assert.match(all, /오늘 비 올 가능성은 10퍼센트예요/); assert.doesNotMatch(all, /우산/);
  assert.match((await one('비 와?', { rain: [100], codes: [63], left: 70 })).all, /가능성은 70퍼센트예요\. 우산을 챙기세요/);
});
test('미세먼지를 물으시면 날씨가 아니라 미세먼지로 답하고, 예상이라고 말한다', async () => {
  for (const t of ['미세먼지 어때', '오늘 미세먼지 알려 줘', '미세먼지 심해?', '공기 어때?', '초미세먼지 수치 알려 줘', '황사 와?', '지금 밖에 공기 괜찮아?', '오늘 공기 안 좋아?', '공기 안 좋나']) { const { all, urls } = await one(t); assert.match(all, /^지금 서울 미세먼지는, 예상으로는 좋음이에요\./, t); assert.doesNotMatch(all, /기온|맑음/, t); assert.ok(!urls.some((u) => /api\.open-meteo\.com\/v1\/forecast/.test(u)), t); }
  assert.match((await one('미세먼지 어때', { dust: [60, 38] })).all, /예상으로는 나쁨이에요\. 나가실 때 마스크를 쓰세요/);
  assert.match((await one('미세먼지 어때', { dust: [60, 35] })).all, /나쁨이에요/, '경계 가까이면 나쁜 쪽으로 말한다'); assert.match((await one('미세먼지 어때', { dust: [160, 80] })).all, /매우 나쁨이에요/);
  assert.match((await one('내일 미세먼지 어때', { later: [90, 40] })).all, /^내일 서울 미세먼지는, 예상으로는 나쁨이에요/); assert.match((await one('다음 주 미세먼지 어때')).all, /모레까지 알려 드릴 수 있어요/);
  assert.match((await one('마스크 써야 해?', { dust: [60, 38] })).all, /^네, 마스크를 쓰시는 게 좋아요/); assert.match((await one('마스크 써야 돼?')).all, /^미세먼지로는 마스크를 안 쓰셔도 될 것 같아요/);
  assert.match((await one('양평 미세먼지 어때')).all, /^지금 양평 미세먼지는/); assert.match((await one('날씨랑 미세먼지 알려 줘')).all, /기온은 3도.*미세먼지는, 예상으로는 좋음/);
});
test('미세먼지를 알아보지 못했으면 날씨로 답하지 않고 못 했다고 말한다', async () => { const { all } = await one('미세먼지 어때', { dead: true }); assert.match(all, /^미세먼지는 알아보지 못했어요/); assert.doesNotMatch(all, /맑음|기온|좋음/); });
test('“낼”은 내일이다', async () => { const { p, m } = await mk({ rain: [0, 80], codes: [0, 63] }); await say(m, '낼 비 와?'); assert.match(p.spoken[0], /^내일 서울에는 비가 올 것 같아요/); p.clear(); await say(m, '낼 날씨 어때'); assert.match(p.spoken[0], /^내일 서울 날씨는/); });
test('이어서 “내일은?”이라고 하시면 물으시던 것으로 답한다', async () => {
  const { p, m } = await mk({ later: [90, 40], rain: [0, 80], codes: [0, 63] }); await say(m, '미세먼지 어때'); p.clear(); await say(m, '내일은?'); assert.match(p.spoken[0], /^내일 서울 미세먼지는, 예상으로는 나쁨/);
  await say(m, '비 와?'); p.clear(); await say(m, '내일은?'); assert.match(p.spoken[0], /^내일 서울에는 비가 올 것 같아요/); await say(m, '날씨 알려 줘'); p.clear(); await say(m, '내일은?'); assert.match(p.spoken[0], /^내일 서울 날씨는 비예요/);
});
test('비슷한 다른 말은 가로채지 않는다', () => {
  for (const t of ['공기 청정기 켜 줘', '거실 공기 어때', '마스크 사 줘', '눈이 아파', '눈 와서 못 가', '비 오는 날 듣기 좋은 노래 틀어 줘', '비밀번호 알려 줘', '비 와서 늦는다고 문자 보내 줘', '미세먼지 때문에 목이 아파', '미세먼지 앱 깔아 줘', '창문 열어 줘', '환기 시스템 켜 줘', '차 창문 열어도 돼?', '눈에 뭐가 들어갔어', '공기 넣는 법 알려 줘', '비타민 와?']) assert.equal(skills.asks(t), false, t);
});
test('창문을 열어도 되는지에는 미세먼지로 답한다. 미세먼지 이야기라고 밝힌다', async () => {
  for (const t of ['창문 열어도 돼?', '환기해도 돼?', '지금 환기시켜도 될까?', '오늘 창문 열어도 괜찮아?']) { const { all } = await one(t); assert.match(all, /^미세먼지로는 창문을 여셔도 될 것 같아요\. 지금 서울 미세먼지는, 예상으로는 좋음이에요\./, t); }
  const bad = (await one('창문 열어도 돼?', { dust: [170, 90] })).all; assert.match(bad, /^창문은 닫아 두시는 게 좋아요\. 지금 서울 미세먼지는, 예상으로는 매우 나쁨이에요\./); assert.doesNotMatch(bad, /마스크/);
});
