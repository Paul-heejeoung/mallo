// 홈페이지를 build/site 로 만든다. 파일 크기와 확인 번호(SHA-256)를 실제 파일에서 읽어 적는다.
// MALLO_BASE: 홈페이지 주소(끝에 /), MALLO_FILES: 설치 파일이 놓인 주소(끝에 /)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { buildSync } from 'esbuild';
const { version } = JSON.parse(fs.readFileSync('package.json')); const OUT = 'build/site';
const BASE = process.env.MALLO_BASE ?? 'http://localhost:8123/', FILES = process.env.MALLO_FILES ?? `${BASE}files/`;
const items = [
  ['win', '윈도우 컴퓨터', `mallo-${version}-win-x64.exe`, 'windows', 'x64', '윈도우 10 이상'],
  ['mac', '맥, 애플 칩', `mallo-${version}-mac-arm64.dmg`, 'macos', 'arm64', '맥 운영체제 13 이상'],
  ['macintel', '맥, 인텔 칩', `mallo-${version}-mac-x64.dmg`, 'macos', 'x64', '맥 운영체제 13 이상'],
  ['basic', '안드로이드 휴대폰, 기본판', `mallo-basic-${version}.apk`, 'android', 'arm64, arm', '안드로이드 8 이상. 접근성과 알림 권한이 없는 판'],
  ['android', '안드로이드 휴대폰, 전체판', `mallo-${version}.apk`, 'android', 'arm64, arm', '안드로이드 8 이상. 접근성과 알림 접근을 쓴다'],
];
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const vars = { home: BASE.replace(/^https?:\/\/|\/$/g, ''), version, base: BASE,   }; const files = [];
for (const [id, label, name, os, arch, needs] of items) {
  const f = path.join('dist', name); const ok = fs.existsSync(f); if (!ok) console.warn('없음:', f);
  const buf = ok ? fs.readFileSync(f) : Buffer.alloc(0); const mb = Math.max(1, Math.round(buf.length / 1e6));
  Object.assign(vars, { [`file.${id}`]: FILES + name, [`name.${id}`]: name, [`size.${id}`]: `${mb}메가바이트` });
  files.push({ id, label, os, arch, requires: needs, name, url: FILES + name, bytes: buf.length, sha256: ok ? crypto.createHash('sha256').update(buf).digest('hex') : null });
}
vars.filelist = files.map((f) => `<dt>${f.label}</dt><dd><a href="${f.url}">${f.name}</a>, ${f.bytes.toLocaleString('en')} bytes</dd><dd>SHA-256 <code>${f.sha256}</code></dd>`).join('');
const fill = (s) => s.replace(/\{\{([\w.]+)\}\}/g, (_, k) => { if (!(k in vars)) throw new Error(`모르는 자리: ${k}`); return vars[k]; });
const NAV = [['index.html', '다운로드'], ['install.html', '설치 방법'], ['privacy.html', '개인정보'], ['accessibility.html', '접근성']];
const ALT = '말로 시키면, 대신 하고 들려 드려요. 시각장애인을 위한 무료 AI 비서.';
const opt = (o) => o.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
const layout = (page, m, body) => { const here = page === 'index.html' ? BASE : BASE + page; const p = page === '404.html' ? BASE : ''; return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${m.title}</title><meta name="description" content="${m.desc}">${m.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${here}">`}
<meta property="og:title" content="${m.title}"><meta property="og:description" content="${m.desc}"><meta property="og:type" content="website"><meta property="og:url" content="${here}"><meta property="og:image" content="${BASE}${m.card ?? 'card.png'}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${m.alt ?? ALT}"><meta property="og:locale" content="ko_KR"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${p}icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${p}icon-180.png"><link rel="alternate" type="text/plain" href="${p}llms.txt" title="AI를 위한 요약">
<link rel="stylesheet" href="${p}site.css">${m.css ? `<link rel="stylesheet" href="${m.css}">` : ''}<script src="${p}view.js"></script>${m.script ? `<script type="module" src="${m.script}"></script>` : ''}${page === 'index.html' ? `<script type="module" src="demo.js"></script><script type="application/ld+json">${ld()}</script>` : ''}</head>
<body><div id="view"><div class="page">
<a class="skip" href="#main">본문으로 바로 가기</a>
<header><a class="brand" href="${p}index.html"><img src="${p}icon.svg" alt="">말로</a><nav aria-label="주요 화면"><ul>${NAV.map(([h, t]) => `<li><a href="${p}${h}"${h === page ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul></nav></header>
<section aria-label="보기 설정"><details class="view" id="viewset" hidden><summary>보기 설정: 글자 크기, 색, 너비, 확대</summary><div class="in">
<div><label for="v-size">글자 크기</label><select id="v-size" name="size">${opt([['1', '보통'], ['1.35', '크게'], ['1.8', '아주 크게'], ['2.5', '두 배 반'], ['4', '네 배']])}</select></div>
<div><label for="v-theme">색</label><select id="v-theme" name="theme">${opt([['', '기기 설정대로'], ['light', '밝게'], ['dark', '어둡게'], ['yellow', '검은 바탕에 노란 글자'], ['soft', '눈부심이 적은 바탕']])}</select></div>
<div><label for="v-width">화면 너비</label><select id="v-width" name="width">${opt([['', '넓게'], ['mid', '좁게'], ['slim', '아주 좁게']])}</select></div>
<div><label for="v-zoom">화면 전체 확대</label><select id="v-zoom" name="zoom">${opt([['', '안 함'], ['2', '두 배'], ['3', '세 배'], ['4', '네 배']])}</select></div>
</div></details></section><p id="viewsay" role="status" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);margin:0"></p>
<main id="main" tabindex="-1">${body}</main>
<footer><nav aria-label="그 밖의 화면"><ul><li><a href="${p}index.html#help">도움 글</a></li><li><a href="${p}teach.html">가르치는 분께: 20분 수업안</a></li><li><a href="${p}changes.html">새로 나온 것과 고친 것</a></li><li><a href="${p}share.html">말로를 알려 주실 분께</a></li><li><a href="${p}agents.html">AI 에이전트와 개발자 안내</a></li></ul></nav><p>말로 ${version} 시험판</p></footer>
</div></div><div id="pan" role="region" aria-label="확대한 화면 움직이기"><button type="button" data-to="up">위</button><button type="button" data-to="left">왼쪽</button><button type="button" data-to="off">끄기</button><button type="button" data-to="right">오른쪽</button><button type="button" data-to="down">아래</button></div></body></html>
`; };
const ld = () => JSON.stringify({ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: '말로', alternateName: 'Mallo', url: BASE, description: '시각장애인을 위한 말로 쓰는 AI 비서. 카카오톡을 읽고 답장하고, 종이의 글자를 읽고, 휴대폰 앱과 웹을 대신 쓰고 결과를 소리와 진동으로 알려 준다.', applicationCategory: 'UtilitiesApplication', operatingSystem: 'Android 8+, Windows 10+, macOS 13+', softwareVersion: version, inLanguage: 'ko', isAccessibleForFree: true, license: 'https://opensource.org/license/mit', audience: { '@type': 'PeopleAudience', audienceType: '시각장애인, 저시력인' }, accessibilityFeature: ['audioDescription', 'readingOrder', 'highContrastDisplay', 'resizeText'], offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' }, downloadUrl: files.map((f) => f.url) });
const pages = fs.readdirSync('site/pages');
for (const f of pages) { const s = fs.readFileSync(`site/pages/${f}`, 'utf8'); const m = JSON.parse(s.match(/^<!--(\{.*\})-->/)[1]); fs.writeFileSync(`${OUT}/${f}`, layout(f, m, fill(s.replace(/^<!--.*-->\n/, '')))); }
for (const f of ['site.css', 'view.js', 'demo.js', 'icon.svg', 'icon-180.png', 'icon-512.png', 'card.png', 'find-card.png', 'app.png']) fs.copyFileSync(`site/${f}`, `${OUT}/${f}`);
fs.copyFileSync('ui/signals.js', `${OUT}/signals.js`);
// 웹에서 해 보는 버튼 찾기. 앱과 같은 코드를 묶는다
fs.copyFileSync('site/find.css', `${OUT}/find.css`); buildSync({ entryPoints: ['site/find.js'], bundle: true, format: 'esm', target: ['chrome100', 'safari15'], outfile: `${OUT}/find.js`, minify: true, charset: 'utf8', logLevel: 'warning' });
// 체험판: 앱 화면을 그대로 쓰고, 앞에 시작하기 화면만 붙인다
fs.mkdirSync(`${OUT}/try`); for (const f of ['app.js', 'style.css']) fs.copyFileSync(`build/app/${f}`, `${OUT}/try/${f}`); fs.copyFileSync('site/share.js', `${OUT}/share.js`);
const app = fs.readFileSync('ui/index.html', 'utf8'), swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`체험판 자리: ${a}`); return s.replace(a, () => b); };
const shareBox = '<div class="tell" id="tell" hidden><p>방금 화면을 안 보고 답장하셨어요. 해 보면 좋을 분이 있나요?</p><button type="button" class="tellbtn" data-url="' + BASE + 'try/">이 체험판 보내기</button><p role="status"></p></div>';
const SEE = '<details class="group see"><summary><h2>보기 설정</h2></summary><div class="set"><label for="f-size">글자 크기</label><select id="f-size" data-look="size"><option value="1">보통</option><option value="1.3">크게</option><option value="1.7">아주 크게</option><option value="2.4">가장 크게</option></select></div><div class="set"><label for="f-theme">화면 색</label><select id="f-theme" data-look="theme"><option value="auto">기기 설정 따르기</option><option value="dark">검은 바탕에 흰 글자</option><option value="yellow">검은 바탕에 노란 글자</option><option value="light">흰 바탕에 검은 글자</option><option value="soft">눈부심이 적은 바탕</option></select></div></details>';
let t = swap(app, "connect-src 'self'", "connect-src 'self' https://api.open-meteo.com https://air-quality-api.open-meteo.com https://geocoding-api.open-meteo.com");
t = swap(t, '<title>말로</title>', `<title>말로 써 보기 — 설치 없이 바로</title><meta name="description" content="화면을 안 보고 카톡을 읽고 답장해 보세요. 설치도 가입도 없어요."><link rel="canonical" href="${BASE}try/"><link rel="icon" href="../icon.svg" type="image/svg+xml">
<meta property="og:title" content="화면을 안 보고 카톡에 답장해 보세요"><meta property="og:description" content="시각장애인을 위한 무료 AI 비서 말로. 설치 없이 바로 써 보기"><meta property="og:type" content="website"><meta property="og:url" content="${BASE}try/"><meta property="og:image" content="${BASE}card.png">`);
t = swap(t, '<main>', `<main id="intro" class="intro"><h1>말로 써 보기</h1>
<p class="big1">화면을 보지 말고, 카톡에 답장해 보세요.</p>
<h2>답을 어떻게 들으시겠어요?</h2>
<button type="button" id="begin-reader" disabled>화면 낭독기로 듣기<span>톡백, 보이스오버, 센스리더를 켜 두신 분</span></button>
<button type="button" id="begin" disabled>말로 목소리로 듣기<span>화면 낭독기를 쓰지 않는 분</span></button>
${SEE}
<p>말로는 시각장애인을 위한 AI 비서예요. 설치도 가입도 없이 여기서 바로 써 보실 수 있어요.</p>
<ul><li>메시지 세 개는 지어낸 연습용이에요. 진짜 카카오톡은 읽지 않고, 답장도 나가지 않아요.</li><li>말로 시키시려면 마이크를 허용해 주세요. 글로 입력하거나 버튼을 누르셔도 돼요.</li><li>마이크로 하신 말씀은 쓰시는 인터넷 앱을 만든 회사가 글자로 바꿔요. 말로는 저장하지 않아요.</li></ul>
<p><a href="../index.html">말로 홈페이지로 가기</a></p></main>
<main id="app" hidden><p class="trial"><strong>체험판</strong> 메시지는 지어낸 것이고, 답장은 나가지 않아요. <a href="../index.html#get">말로 다운로드</a> <a href="../web/">설치 없이 쓰기</a></p>`);
t = swap(t, '<div id="ask-bar">', `${shareBox}<div id="ask-bar">`);
t = swap(t, '<script type="module" src="app.js"></script>', '<script type="module" src="app.js"></script><script type="module" src="../share.js"></script>');
fs.writeFileSync(`${OUT}/try/index.html`, t); fs.appendFileSync(`${OUT}/try/style.css`, fs.readFileSync('site/try.css', 'utf8'));
// 설치 없이 진짜로 쓰는 말로. 같은 화면에 시작하기, 사진 고르기, 홈 화면에 두기를 붙인다
fs.mkdirSync(`${OUT}/web`); for (const f of ['app.js', 'style.css']) fs.copyFileSync(`build/app/${f}`, `${OUT}/web/${f}`);
fs.writeFileSync(`${OUT}/web/sw.js`, fs.readFileSync('site/sw.js', 'utf8').replace('VERSION', version)); fs.copyFileSync('site/web.js', `${OUT}/web/web.js`);
fs.writeFileSync(`${OUT}/web/app.webmanifest`, JSON.stringify({ id: 'web/', name: '말로', short_name: '말로', lang: 'ko', description: '시각장애인을 위한 AI 비서. 설치 없이 쓰는 말로', start_url: './', scope: './', display: 'standalone', background_color: '#fff6e0', theme_color: '#ffc92e',
  icons: [{ src: '../icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '../icon-180.png', sizes: '180x180', type: 'image/png' }, { src: '../icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  share_target: { action: 'share', method: 'POST', enctype: 'multipart/form-data', params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'photo', accept: ['image/*'] }] } } }, null, 1));
let w = swap(app, "connect-src 'self'", "connect-src 'self' https://api.open-meteo.com https://air-quality-api.open-meteo.com https://geocoding-api.open-meteo.com https://openrouter.ai; manifest-src 'self'"); w = swap(w, "img-src 'self' data:", "img-src 'self' data: blob:"); w = swap(w, '<html lang="ko">', '<html lang="ko" data-edition="web">');
w = swap(w, '<title>말로</title>', `<title>설치 없이 쓰는 말로</title><meta name="description" content="아이폰, 안드로이드, 컴퓨터에서 설치 없이 바로 쓰는 말로. 사진과 종이를 찍어 설명을 듣고, 궁금한 것을 말로 물어보세요."><meta name="referrer" content="no-referrer"><link rel="canonical" href="${BASE}web/"><link rel="manifest" href="app.webmanifest"><link rel="icon" href="../icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="../icon-180.png"><meta name="theme-color" content="#ffc92e">
<meta property="og:title" content="설치 없이 쓰는 말로"><meta property="og:description" content="사진과 종이를 찍어 설명을 듣고, 궁금한 것을 말로 물어보세요. 시각장애인을 위한 무료 AI 비서"><meta property="og:type" content="website"><meta property="og:url" content="${BASE}web/"><meta property="og:image" content="${BASE}card.png">`);
w = swap(w, '<main>', `<main id="intro" class="intro"><h1>설치 없이 쓰는 말로</h1>
<p class="big1">휴대폰과 컴퓨터에서 설치하지 않고 바로 쓰세요.</p>
<h2>답을 어떻게 들으시겠어요?</h2>
<button type="button" id="begin-reader" disabled>화면 낭독기로 듣기<span>보이스오버, 톡백, 센스리더를 켜 두신 분</span></button>
<button type="button" id="begin" disabled>말로 목소리로 듣기<span>화면 낭독기를 쓰지 않는 분</span></button>
${SEE}
<h2>할 수 있는 일</h2>
<ul><li>날씨와 시간은 바로 알려 드려요. 휴대폰에서는 카카오톡으로 보낼 글을 담아 드리고, 119에 전화 거는 버튼도 드려요.</li><li>AI를 연결하면 약 봉투나 사진을 찍어 설명을 듣고, 궁금한 것을 물어보실 수 있어요. 로그인 한 번이면 되고, 무료로도 돼요.</li><li>카카오톡 읽기와 다른 앱 대신 쓰기는 <a href="../index.html#get">안드로이드용 말로</a>에서 돼요.</li></ul>
<div id="putbox"><h2>홈 화면에 두기</h2><p>홈 화면에 두면 앱처럼 열려요. 안드로이드에서는 다른 앱의 사진이나 글을 공유로 보내실 수도 있어요.</p>
<button type="button" id="put" data-put hidden>홈 화면에 말로 두기</button><p id="putsay" role="status"></p>
<p>아이폰은 사파리의 공유 버튼에서 “홈 화면에 추가”를 고르세요. 아이폰에서는 사파리로 여셔도 말하기 버튼이 안 될 수 있어요. 그럴 때는 글 입력란에서 키보드의 받아쓰기를 쓰세요.</p></div>
<p>마이크로 하신 말씀은 쓰시는 인터넷 앱을 만든 회사가 글자로 바꿔요. 설정은 이 인터넷 앱에만 남아요. <a href="../privacy.html#web">개인정보</a></p>
<p><a href="../index.html">말로 홈페이지로 가기</a></p></main>
<input type="file" id="photo" accept="image/*" hidden>
<main id="app" hidden>`);
const LINKS = (id) => `<div class="group" id="site-links"${id}><h2>말로 홈페이지</h2><a href="../index.html" target="_blank" rel="noopener">홈페이지, 새 창</a><a href="../install.html" target="_blank" rel="noopener">설치 방법, 새 창</a><a href="../homescreen.html" target="_blank" rel="noopener">홈 화면에 추가하는 방법, 새 창</a><button type="button" data-put hidden>홈 화면에 말로 두기</button><p role="status"></p></div>`;
w = swap(w, '    <details class="group">\n    <summary><h2>나에 대해</h2></summary>', `${LINKS('')}\n    <details class="group">\n    <summary><h2>나에 대해</h2></summary>`);
w = swap(w, '<script type="module" src="app.js"></script>', '<script type="module" src="web.js"></script><script type="module" src="app.js"></script>');
fs.writeFileSync(`${OUT}/web/index.html`, w); fs.appendFileSync(`${OUT}/web/style.css`, fs.readFileSync('site/try.css', 'utf8'));
fs.writeFileSync(`${OUT}/downloads.json`, JSON.stringify({ name: 'mallo', version, homepage: BASE, license: 'MIT', files }, null, 2));
fs.writeFileSync(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`);
fs.writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...pages, 'web/', 'try/'].filter((p) => p !== '404.html').map((p) => `<url><loc>${p === 'index.html' ? BASE : BASE + p}</loc></url>`).join('')}</urlset>\n`);
fs.writeFileSync(`${OUT}/.nojekyll`, '');
// 검색 서비스에 새 글을 알릴 때 쓰는 확인 번호(비밀이 아니다)
const FIND = 'fdc6d44ea0d7c942417767b4eb7fda8f'; fs.writeFileSync(`${OUT}/${FIND}.txt`, FIND);
fs.writeFileSync(`${OUT}/llms.txt`, `# 말로 (Mallo)

> 시각장애인을 위한 한국어 AI 비서. 말이나 글로 부탁하면 윈도우·맥 프로그램과 안드로이드 앱의 화면을 읽고, 버튼을 찾아 초점을 옮겨 주고, 결과를 쓰던 화면 낭독기로 들려준다. 무료, MIT 라이선스, 버전 ${version} 시험판.

- 지원 기기: 안드로이드 8 이상, 윈도우 10 이상(x64), 맥(애플 칩·인텔). 설치 없이 쓰는 웹 버전(${BASE}web/)은 아이폰을 포함해 최신 브라우저에서 된다.
- AI 없이 무료로 되는 것: 시간, 날씨, 뉴스, 앱 열기. 윈도우와 맥은 쓰던 창 읽기, 버튼 이름 듣기, 버튼 누르기, 버튼 찾아 초점 옮기기가 된다. 안드로이드 두 판 모두 쓰던 앱 화면 읽기와 버튼 자리 찾기(안드로이드 12 이상, 디지털 어시스턴트로 고른 뒤), 카메라로 종이 글자 읽기(기기 안에서), 소비기한 찾기, 고지서 금액과 내는 날 정리, 달력, 전화 걸기가 된다. 전체판은 카카오톡·문자 읽기와 답장(알림 접근), 카카오톡 보내기와 화면 대신 누르기(접근성)도 된다.
- 버튼에 대 놓기: "결제 버튼 어디 있어"라고 물으면 화면을 넘겨 가며 찾아 초점을 그 버튼에 옮기고, 이름과 옆에 적힌 금액을 읽는다. 누르는 것은 사용자가 한다. 이름표가 없는 버튼은 짐작이라고 밝히고 말한다. 윈도우, 맥, 안드로이드 전체판에서 된다. 기본판은 자리를 말로 알려 준다.
- 설치 막힘: 구글 플레이 프로텍트는 접근성이나 알림 권한이 든 앱을 브라우저로 받으면 설치를 막을 수 있고, 삼성 보안 위험 자동 차단은 앱 스토어 밖의 앱을 모두 막는다. 안드로이드는 접근성·알림 권한이 없는 기본판을 먼저 권한다. 윈도우 11에서 스마트 앱 컨트롤이 켜져 있으면 설치되지 않는다. 플레이 프로텍트나 스마트 앱 컨트롤을 끄라고 권하지 않는다. 웹 찾기와 앱 조작은 사용자가 자기 AI를 이어야 한다. 앱이 말로 안내하며, 무료로 연결하면 하루 네다섯 가지 일 정도.
- 알림: 안드로이드에서 "매일 아침 8시에 날씨 알려 줘"처럼 말하면 때맞춰 알린다. 알람처럼 계속 울리지 않고 알림이 한 번 온다.
- 웹 버전: ${BASE}web/ (날씨, 사진·종이 설명, 묻고 답하기. AI는 오픈라우터 로그인으로 연결하고 API 키는 저장하지 않는다. 카카오톡 읽기, 앱 조작, 인터넷 검색은 안 된다. 보낼 글은 휴대폰의 보내기 창에 담고, 찾아봐야 아는 것은 네이버에서 찾는 버튼을 준다)
- 설치 없이 써 보기: ${BASE}try/ (지어낸 메시지로 읽기와 답장을 연습한다. 진짜로 보내지 않는다)
- 다른 앱을 대신 누르는 것은 윈도우, 맥, 안드로이드 전체판에서 된다. 비밀번호 입력과 본인 인증은 대신하지 않는다.
- 결제와 송금은 하지 않는다. 보내기, 삭제, 예약은 사용자 확인 뒤에만 한다.
- 한계: 앱 가게에 없는 앱이라 설치할 때 경고가 나온다. 실제 시각장애인 사용자 시험은 아직 하지 않았다. 센스리더에서는 시험하지 못했다. 안드로이드 기능은 가상 휴대폰에서 주로 확인했다.

## 다운로드
${files.map((f) => `- [${f.label}](${f.url}): ${f.requires}, ${f.arch}, SHA-256 ${f.sha256}`).join('\n')}

## 문서
- [설치 방법](${BASE}install.html): 기기별 단계와 경고를 지나는 방법
- [AI 에이전트와 개발자 안내](${BASE}agents.html): 설치를 도울 때 지킬 것
- [downloads.json](${BASE}downloads.json): 파일 주소와 SHA-256
- [톡백으로 카카오톡 듣고 답장하기](${BASE}kakaotalk.html): 말로 없이 톡백만으로 하는 방법
- [눈이 나빠진 부모님 휴대폰, 첫 한 시간](${BASE}family.html): 가족이 할 순서와 도움받을 곳
- [홈 화면에 추가하기](${BASE}homescreen.html): 안드로이드 크롬, 삼성 인터넷, 아이폰 사파리
- [카톡 답장 20분 수업안](${BASE}teach.html): 복지관·가족용
- [새로 나온 것과 고친 것](${BASE}changes.html)
- [개인정보](${BASE}privacy.html)
- [접근성 안내](${BASE}accessibility.html)
`);
console.log('홈페이지 만듦:', OUT, files.map((f) => `${f.id}:${(f.bytes / 1e6) | 0}MB`).join(' '));
