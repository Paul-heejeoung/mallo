// AI 없이도 되는 일. 평생 무료.
import { josa, clock } from './text.js';
import { checkTap } from './guard.js';

const CITY = { 서울: [37.57, 126.98], 부산: [35.18, 129.08], 대구: [35.87, 128.6], 인천: [37.46, 126.71], 광주: [35.16, 126.85], 대전: [36.35, 127.38], 울산: [35.54, 129.31], 세종: [36.48, 127.29], 수원: [37.26, 127.03], 성남: [37.42, 127.13], 고양: [37.66, 126.83], 용인: [37.24, 127.18], 부천: [37.5, 126.77], 안산: [37.32, 126.83], 안양: [37.39, 126.95], 평택: [36.99, 127.11], 의정부: [37.74, 127.03], 파주: [37.76, 126.78], 김포: [37.62, 126.72], 화성: [37.2, 126.83], 남양주: [37.64, 127.22], 춘천: [37.88, 127.73], 원주: [37.34, 127.92], 강릉: [37.75, 128.88], 속초: [38.21, 128.59], 청주: [36.64, 127.49], 충주: [36.99, 127.93], 천안: [36.82, 127.11], 아산: [36.79, 127.0], 전주: [35.82, 127.15], 익산: [35.95, 126.96], 군산: [35.97, 126.74], 목포: [34.81, 126.39], 여수: [34.76, 127.66], 순천: [34.95, 127.49], 포항: [36.02, 129.34], 경주: [35.86, 129.22], 구미: [36.12, 128.34], 안동: [36.57, 128.73], 창원: [35.23, 128.68], 김해: [35.23, 128.89], 진주: [35.18, 128.11], 거제: [34.88, 128.62], 양산: [35.34, 129.04], 제주: [33.5, 126.53], 서귀포: [33.25, 126.56] };
const SKY = (c) => (c === 0 ? '맑음' : c <= 2 ? '대체로 맑음' : c === 3 ? '흐림' : c <= 48 ? '안개' : c <= 57 ? '이슬비' : c <= 67 ? '비' : c <= 77 ? '눈' : c <= 82 ? '소나기' : c <= 86 ? '눈' : '천둥 번개');
const deg = (n) => { const r = Math.round(n); return r < 0 ? `영하 ${-r}도` : `${r}도`; };

export const cityIn = (t) => Object.keys(CITY).sort((a, b) => b.length - a.length).find((c) => t.includes(c)) ?? null;

/** 목록에 없는 시군은 날씨 회사의 지명 찾기에 이름만 물어본다 */
export async function findCity(platform, name) {
  const n = name.replace(/[.!?~]/g, '').replace(/\s?(이에요|예요|이요|요|이야|야|이여|여|입니다|에\s?살아(요)?)$/, '').trim(); if (!/^[가-힣]{2,6}$/.test(n)) return null;
  for (const q of [n, `${n}군`, `${n}시`]) {
    try {
      const j = JSON.parse((await platform.http({ url: `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=ko&countryCode=KR`, method: 'GET' })).text), r = j.results?.find((x) => x.country_code === 'KR' && x.name.startsWith(n));
      if (r) { CITY[n] = [Math.round(r.latitude * 100) / 100, Math.round(r.longitude * 100) / 100]; await platform.store?.set('places', { ...(await platform.store.get('places')), [n]: CITY[n] }); return n; }
    } catch (e) { platform.log?.(String(e)); return null; }
  }
  return null;
}
/** "양평 날씨 알려 줘"처럼 처음 듣는 곳 이름 */
export async function namedCity(platform, text) {
  Object.assign(CITY, (await platform.store?.get('places')) ?? {}); const c = cityIn(text); if (c) return c;
  const s = text.trim().replace(/^((오늘|내일|모레|글피|지금|(이번\s?주|다음\s?주)?\s?[일월화수목금토]요일|(이번\s?|다음\s?)?주말|이번\s?주|다음\s?주|(\d{1,2}\s?월\s?)?\d{1,2}\s?일)(에|의)?\s+)+/, ''), m = s.match(/^([가-힣]{2,4})(?:은|는|의)?\s+(?:오늘|내일|모레|지금)?\s?날씨/); return m && !/^(오늘|내일|모레|지금|이번|다음|주말|바깥|밖에|우리|여기|동네|날씨|아침|저녁|현재|요즘|전국|이곳|말로|서로|글피|사흘|나흘)|요일$/.test(m[1]) ? findCity(platform, m[1]) : null;
}

/** 며칠 뒤 날씨인지. 모르는 날이면 오늘 날씨로 답하지 않는다 */
function dayOf(text, base) {
  const first = base.getDay();
  if (/(앞으로|향후)\s?\d|\d\s?일\s?(치|간|동안)/.test(text) || /어제|그저께|그제|지난\s?(주|달|번)|다다음|보름|(한|두|세)\s?달|(\d|[이삼사]|두|세|네)\s?(주일?|달|개월)\s?(뒤|후)/.test(text)) return null;
  const n = text.match(/(\d{1,2}|하루|이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|일주일|한\s?주|열흘)\s?일?\s?(뒤|후)/) ?? text.match(/(?:^|\s)([일이삼사오육칠팔구십]{1,3})일\s?(뒤|후)/); if (n) return { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 이레: 7, 여드레: 8, 아흐레: 9, 일주일: 7, 열흘: 10, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9, 십: 10 }[n[1]] ?? (/^한/.test(n[1]) ? 7 : /\d/.test(n[1]) ? Number(n[1]) : null);
  const x = text.match(/(?:(\d{1,2})\s?월\s?)?(\d{1,2})\s?일(?!\s?(뒤|후|간|동안))/);
  if (x) { const far = !x[1] && /(다음|담)\s?달/.test(text), go = new Date(base.getFullYear(), x[1] ? x[1] - 1 : base.getMonth() + (far ? 1 : 0), +x[2]); if (go < base) x[1] ? go.setFullYear(go.getFullYear() + 1) : go.setMonth(go.getMonth() + 1); return go.getDate() === +x[2] ? Math.round((go - base) / 864e5) : null; }
  if (/글피/.test(text)) return 3; if (/모레/.test(text)) return 2; if (/내일/.test(text)) return 1;
  const w = text.match(/(이번\s?주|다음\s?주|담\s?주)?\s?([일월화수목금토])요일/) ?? (/주말/.test(text) ? [0, text.match(/다음\s?주|담\s?주/)?.[0], '토'] : null), at = (i) => (i + 6) % 7;
  if (w && w[0] === 0 && !w[1] && first === 0) return 0; // 오늘이 일요일이면 오늘이 주말이다
  if (w && /이번/.test(w[1] ?? '')) { const d = at('일월화수목금토'.indexOf(w[2])) - at(first); return d < 0 ? null : d; }
  if (w) { const to = '일월화수목금토'.indexOf(w[2]); return /다음|담/.test(w[1] ?? '') ? at(to) - at(first) + 7 : (to - first + 7) % 7; }
  return /다음\s?주|담\s?주|이번\s?주|일주일|다음\s?달|이번\s?달/.test(text) ? null : 0;
}
export async function weather(platform, city, text) {
  if (!CITY[city]) Object.assign(CITY, (await platform.store?.get('places')) ?? {});
  const [la, lo] = CITY[city] ?? CITY.서울;
  const r = await platform.http({ url: `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=Asia%2FSeoul&forecast_days=11`, method: 'GET' });
  const j = JSON.parse(r.text), D = j.daily;
  const base = D.time?.[0] ? new Date(`${D.time[0]}T00:00:00`) : new Date(), i = dayOf(text, base), on = new Date(base); on.setDate(on.getDate() + (i ?? 0));
  if (i == null || D.temperature_2m_max[i] == null) return { summary: '날씨는 열흘 뒤까지, 하루씩 알려 드릴 수 있어요. 토요일 날씨 알려 줘처럼 말씀해 주세요.' };
  const when = ['오늘', '내일', '모레'][i] ?? `${on.getMonth() + 1}월 ${on.getDate()}일 ${'일월화수목금토'[on.getDay()]}요일`;
  const rain = D.precipitation_probability_max[i], snow = [71, 73, 75, 77, 85, 86].includes(D.weather_code[i]);
  const tip = rain >= 50 ? (snow ? '눈이 올 수 있으니 미끄럼 조심하세요.' : '우산을 챙기세요.') : D.temperature_2m_min[i] <= -5 ? '많이 추우니 따뜻하게 입으세요.' : D.temperature_2m_max[i] >= 33 ? '많이 더우니 물을 자주 드세요.' : '';
  const now = i === 0 ? `지금 ${city} 기온은 ${deg(j.current.temperature_2m)}, ${SKY(j.current.weather_code)}이에요.`.replace('비이에요', '비예요').replace('소나기이에요', '소나기예요').replace('개이에요', '개예요') : `${when} ${city} 날씨는 ${josa(SKY(D.weather_code[i]), '이에요/예요')}.`;
  return { summary: `${now} ${tip}`.trim(), details: [`${when} 가장 낮은 기온은 ${deg(D.temperature_2m_min[i])}, 가장 높은 기온은 ${josa(deg(D.temperature_2m_max[i]), '이에요/예요')}. ${snow ? '눈' : '비'} 올 가능성은 ${rain}퍼센트예요.`] };
}

export async function news(platform) {
  const r = await platform.http({ url: 'https://www.yna.co.kr/rss/news.xml', method: 'GET' });
  const titles = [...r.text.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/g)].map((m) => decode(m[1]).trim())
    .filter((t) => t && !/^\[(부고|인사|그래픽|포토|표|게시판|동정)/.test(t)).slice(0, 8);
  if (!titles.length) throw new Error('news');
  return { summary: `연합뉴스 주요 뉴스 ${titles.length}가지예요. 첫 번째, ${titles[0]}.`, details: titles.slice(1), first: true };
}
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

export function time(now) { const d = new Date(now); return `지금은 ${josa(clock(d.getHours(), d.getMinutes()), '이에요/예요')}.`; }
export function date(now, text = '') {
  const off = /그저께|그제/.test(text) ? -2 : /어제/.test(text) ? -1 : /글피/.test(text) ? 3 : /모레/.test(text) ? 2 : /내일/.test(text) ? 1 : 0, d = new Date(now); d.setDate(d.getDate() + off);
  return `${{ '-2': '그저께는', '-1': '어제는', 0: '오늘은', 1: '내일은', 2: '모레는', 3: '글피는' }[off]} ${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일이${off < 0 ? '었어요' : '에요'}.`;
}

/** 어느 날의 일정인지. 모르는 때를 오늘로 답하지 않는다. 약속이 없는 줄 아시게 된다 */
export function span(text, now) {
  const d = new Date(now); d.setHours(0, 0, 0, 0); const at = (n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; }, w = (d.getDay() + 6) % 7, D = '월화수목금토일';
  const md = text.match(/(?:(\d{1,2})\s?월\s?)?(\d{1,2})\s?일(?!정)/), wd = text.match(/(이번\s?주|다음\s?주|담주)?\s?([월화수목금토일])요일/);
  const later = text.match(/(?:(하루|이틀|사흘|나흘|닷새|열흘|일주일|보름)|(\d{1,3}|[한두세네이삼사])\s?(일|주일|주))\s?(뒤|후|있다가)/);
  if (later) { const n = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 열흘: 10, 일주일: 7, 보름: 15 }[later[1]] ?? ({ 한: 1, 두: 2, 세: 3, 네: 4, 이: 2, 삼: 3, 사: 4 }[later[2]] ?? +later[2]) * (later[3] === '일' ? 1 : 7); const x = at(n); return [x, x, `${x.getMonth() + 1}월 ${x.getDate()}일`]; }
  if (/지난|작년|어제|그저께|그제|다다음|내년|몇\s?월|다음\s?달|하반기|상반기/.test(text)) return null;
  if (md) { const x = new Date(d.getFullYear(), md[1] ? md[1] - 1 : d.getMonth(), +md[2]); if (x.getDate() !== +md[2]) return null; if (x < d) md[1] ? x.setFullYear(x.getFullYear() + 1) : x.setMonth(x.getMonth() + 1); if (x.getDate() !== +md[2]) return null; return [x, x, `${x.getMonth() + 1}월 ${x.getDate()}일`]; }
  if (wd) { const t = D.indexOf(wd[2]), n = /다음|담/.test(wd[1] ?? '') ? 7 - w + t : /이번/.test(wd[1] ?? '') ? t - w : (t - w + 7) % 7; const x = at(n); return [x, x, `${x.getMonth() + 1}월 ${x.getDate()}일 ${wd[2]}요일`]; }
  if (/다음\s?주|담주/.test(text)) return [at(7 - w), at(13 - w), '다음 주', true];
  if (/이번\s?주|일주일|한\s?주/.test(text)) return /주말/.test(text) ? [at(5 - w), at(6 - w), '이번 주말', true] : [d, at(6), '이번 주', true];
  if (/주말/.test(text)) return [at(Math.max(0, 5 - w)), at(6 - w), '이번 주말', true];
  if (/이번\s?달|이달/.test(text)) return [d, new Date(d.getFullYear(), d.getMonth() + 1, 0), '이번 달', true];
  if (!/오늘|내일|모레|글피/.test(text) && /(\d|[일이삼사오유육칠팔구시십])\s?월(\s|$|에|달)|월말|월초|연말|연초|설날?(\s|$|에)|추석|명절|연휴|성탄|크리스마스|\s(뒤|후)(\s|$|에)/.test(text)) return null;
  const n = /글피/.test(text) ? 3 : /모레/.test(text) ? 2 : /내일/.test(text) ? 1 : 0; return [at(n), at(n), ['오늘', '내일', '모레', '글피'][n]];
}
export async function calendar(platform, text, now) {
  const r = span(text, now); if (!r) return { summary: '그때 일정은 제가 찾지 못해요. 오늘, 내일, 이번 주, 다음 주, 이번 달 일정이나, 1월 5일 일정처럼 말씀해 주세요.' };
  const [d, e, when, long] = r;
  const day = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const list = await platform.calendar.list(day(d), day(e));
  if (!list.length) return { summary: `${when} 일정은 없어요.` };
  const line = (x) => { const s = new Date(x.start); return `${long ? `${s.getMonth() + 1}월 ${s.getDate()}일 ` : ''}${x.allDay ? '하루 종일' : clock(s.getHours(), s.getMinutes())}, ${x.title}${x.place ? `. 장소는 ${x.place}` : ''}`; };
  return { summary: `${when} 일정은 ${list.length}개예요. 첫 번째, ${line(list[0])}.`, details: list.slice(1).map(line), private: true, first: true };
}

const PRIVATE_APPS = /카카오톡|메시지|문자|메일|gmail|은행|뱅크|토스|페이|병원|건강|messag|bank/i;
export async function readScreen(platform) {
  const s = await platform.phone.look();
  const lines = [];
  for (const e of s.items) { if (!e.label || e.password) continue; const t = e.role === '버튼' ? `${e.label} 버튼` : e.role === '입력칸' ? `${e.label} 입력칸${e.value ? `, ${e.value}` : ''}` : e.label; if (lines.at(-1) !== t) lines.push(t); }
  if (!lines.length) return { summary: s.noshot ? `${josa(s.title || '이 앱', '은/는')} 화면을 읽거나 찍지 못하게 막아 두었어요. 그래서 제가 읽어 드릴 수 없어요.` : '화면에서 읽을 글을 찾지 못했어요.' };
  if (s.seen) lines.push('이 화면은 이름표가 없는 곳이 있어서, 휴대폰 안에서 화면을 찍어 글자를 읽었어요. 몇 글자는 틀릴 수 있어요. 읽은 글자 이름으로 눌러 줘라고 하시면 그 자리를 눌러 드려요');
  const no = s.items.filter((e) => e.tap && !e.label && !e.password && e.role !== '입력칸').length; if (no) lines.push(`이름을 알 수 없는 버튼이 ${no}개 더 있어요`);
  const groups = []; for (const l of lines) { if (groups.length && groups.at(-1).length + l.length < 90) groups[groups.length - 1] += `. ${l}`; else groups.push(l); }
  return { summary: `${s.title ? `${josa(s.title, '이에요/예요')}. ` : ''}${groups[0]}`, details: groups.slice(1), private: PRIVATE_APPS.test(s.title ?? '') };
}

export async function press(platform, text, ui) {
  const s = await platform.phone.look();
  const want = text.replace(/(단추|버튼)?\s*(을|를)?\s*(눌러|누르).*$/, '').replace(/^(음|저기|말로야)\s/, '').trim();
  const norm = (x) => (x ?? '').replace(/\s/g, '').toLowerCase();
  const nth = want.match(/^(첫|두|세|네|다섯)\s?번째/);
  const taps = s.items.filter((e) => e.tap && !e.password);
  const e = nth ? taps[['첫', '두', '세', '네', '다섯'].indexOf(nth[1])] : taps.find((x) => norm(x.label) === norm(want)) ?? taps.filter((x) => norm(x.label).includes(norm(want)) && want).sort((a, b) => a.label.length - b.label.length)[0];
  if (!e) return { summary: `지금 화면에는 ${josa(want || '그런', '이라는/라는')} 버튼이 없어요.` };
  const v = checkTap(e, s.title);
  if (v === 'handoff') return { summary: `${josa(e.label, '은/는')} 돈이 나갈 수 있는 버튼이라 직접 눌러 주세요.` };
  if (v === 'confirm' && !(await ui.confirm(`'${e.label || '이름 없는'}' 버튼을 누를까요?`))) return { summary: '네, 누르지 않았어요.' };
  const r = await platform.phone.tap(e.id), did = `${josa(e.label || '버튼', '을/를')} 눌렀어요.`;
  // 눌러서 무엇이 바뀌었는지 말한다. 켜짐, 꺼짐처럼 눈으로만 알 수 있던 것이다
  if (!r?.items || r.self) return { summary: did };
  if (r.app !== s.app) return { summary: `${did} ${josa(r.title || '다른 앱', '이/가')} 열렸어요.`, private: true };
  const old = s.items.map((x) => x.value ?? x.label), fresh = r.items.map((x) => (x.password ? '' : x.value ?? x.label)).filter((t) => { const i = old.indexOf(t); if (i >= 0) old.splice(i, 1); return t && i < 0; });
  if (!fresh.length) return { summary: `${did} 화면에서 바뀐 글은 없어요.` };
  return fresh.length <= 3 ? { summary: `${did} 이제 화면에 ${josa(fresh.join(', '), '이라고/라고')} 나와요.`, private: true } : { summary: `${did} 화면이 바뀌었어요. 화면 읽어 줘라고 하시면 읽어 드려요.` };
}
export const appIn = (t) => t.replace(/^(음|저기|말로야|그|어)\s/, '').replace(/\s*(앱|어플)?\s*(을|를|으로|로)?\s*(좀\s*)?(열어|켜|실행|틀어|들어가|가)\s*.*$/, '').trim();
