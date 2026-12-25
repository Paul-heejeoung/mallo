// 새 버전이 나왔는지 알아보고, 받는 곳을 열어 준다. 몰래 설치하지 않는다.
export const LIST = 'https://paul-heejeoung.github.io/mallo/downloads.json';
const FROM = 'https://github.com/Paul-heejeoung/mallo/releases/download/';

const parts = (v) => (/^\d+(\.\d+){1,3}$/.test(v ?? '') ? v.split('.').map(Number) : null);
export function newer(a, b) {
  const x = parts(a), y = parts(b); if (!x || !y) return false;
  for (let i = 0; i < 4; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
/** 이 기기에 맞는 파일 */
export const mine = (p) => (p.kind === 'android' ? (p.full ? 'android' : 'basic') : p.os === 'win32' ? 'win' : p.os === 'darwin' ? (p.arch === 'arm64' ? 'mac' : 'macintel') : null);

/** @returns {Promise<{version, url, mb}|null>} 새 버전이 없으면 null. 알아보지 못하면 던진다. */
export async function check(platform) {
  const r = await platform.http({ url: LIST, method: 'GET', timeout: 8000 });
  if (r.status !== 200) throw new Error('network: 새 버전 목록');
  const j = JSON.parse(r.text); if (!newer(j.version, platform.version)) return null;
  const f = j.files?.find((x) => x.id === mine(platform));
  // 목록이 바뀌치기돼도 우리 파일이 있는 곳 말고는 열지 않는다
  if (!f || typeof f.url !== 'string' || !f.url.startsWith(FROM) || !/^v[\d.]+\/mallo-[\w.-]+\.(apk|exe|dmg)$/.test(f.url.slice(FROM.length))) return null;
  return { version: j.version, url: f.url, mb: Math.max(1, Math.round(f.bytes / 1e6)) };
}

const OURS = '(말로\\s?(를|을)?\\s?|앱\\s?(을)?\\s?|이\\s?앱\\s?(을)?\\s?)?(좀\\s)?';
/** 'now' 받기, 'off' 알림 끄기, 'on' 켜기, 'which' 지금 판. 다른 앱을 업데이트해 달라는 말은 아니다 */
/** 인터넷이 정말 열리는지. 홈페이지의 작은 파일 하나를 받아 본다 */
export async function reach(platform) { try { const r = await platform.http({ url: LIST, method: 'GET', timeout: 6000 }); return r.status >= 200 && r.status < 500; } catch { return false; } }
export function wants(t) {
  t = t.trim().replace(/[.?!~]+$/, '');
  if (/^(새\s?(판|버전)|업데이트)\s?(을|를|은|는)?\s?(확인|알림|알려\s?주지|찾지)\s?(하지|은|을)?\s?(마|말아\s?줘|마세요|꺼\s?줘|꺼)$/.test(t)) return 'off';
  if (/^(말로\s?)?(새\s?버전|업데이트)\s?(는|은|를|을|이제)?\s?(그만|안)\s?(알려|말해)\s?(줘|줘도\s?돼|주세요)?$/.test(t)) return 'off';
  if (/^(새\s?(판|버전)|업데이트)\s?(확인|알림)\s?(을)?\s?(켜\s?줘|켜)$/.test(t)) return 'on';
  if (/^(말로\s?)?(새\s?버전|업데이트|업뎃)\s?(는|은|를|을)?\s?(좀\s?)?(하지\s?마|안\s?할래|안\s?해|나중에|다음에|취소|그만|싫어|됐어)/.test(t)) return 'later';
  if (/^(지금\s?)?(말로\s?)?(이거\s?)?(몇\s?(버전|판)|버전\s?(이\s?)?(뭐|몇|알려|확인).*)(이야|이에요|야|예요)?$/.test(t)) return 'which';
  if (new RegExp(`^${OURS}(업데이트|업뎃|업그레이드)(?![된한하되]\\s?(\\S*\\s)?[가-힣]*(뉴스|소식|내용))\\s?(를|을|가|이)?\\s?(좀\\s)?(해|하자|할래|할게|있어|있나|있니|나왔어|나왔나|확인|되어|됐|돼|받|시켜|부탁)?.{0,8}$`).test(t)) return 'now';
  if (new RegExp(`^${OURS}(새|최신|새로운)\\s?(판|버전)\\s?(이|은|으로|을|를)?\\s?(있|나왔|나온|받|바꿔|깔아|설치|확인|이야|인가|맞|해).{0,10}$`).test(t)) return 'now';
  return null;
}

/** 받은 다음 무엇을 누르면 되는지 */
export function how(platform) {
  const id = mine(platform);
  if (id === 'mac' || id === 'macintel') return '인터넷 창이 열리고 다운로드가 시작돼요. 다 받으면 파일을 열고, 말로를 끈 다음, 말로 아이콘을 응용 프로그램 폴더로 옮겨 주세요. 설정은 그대로 남아요.';
  if (id === 'win') return '인터넷 창이 열리고 다운로드가 시작돼요. 다 받으면 말로를 끄고, 받은 파일을 열어 설치해 주세요. 설정은 그대로 남아요.';
  return '인터넷 창이 열리고 다운로드가 시작돼요. 다운로드가 끝났다는 알림을 두 번 탭해 열고, 업데이트나 설치를 눌러 주세요. 말로를 지우지 마세요. 그대로 덮어 설치하면 설정이 남아요.';
}
