// 자기 AI를 연결하는 대화. 화면을 볼 필요가 없고, 언제든 '모르겠어요'라고 말할 수 있다.
import { Ai, AiError, PROVIDERS, providerOfKey } from './llm.js';
import { random, challenge } from './services.js';

/** 연결하다 나올 법한 질문과, 사람이 써 둔 대답 */
export const ANSWERS = {
  what_ai: ['AI는 챗지피티나 클로드처럼 사람 말을 알아듣고 일을 대신 해 주는 프로그램이에요.', '말로에서 쓰시려면 AI 계정을 한 번 연결해 주셔야 해요. 로그인만 하시면 돼요. API 키는 AI 회사에서 받는 긴 비밀번호 같은 것인데, 로그인으로 연결하시면 필요 없어요.'],
  cost: ['말로 앱과 기본 기능은 무료예요.', 'AI도 무료로 쓰실 수 있는데, 하루에 네다섯 번 정도예요. 유료로 쓰시면 한 번에 보통 몇십 원쯤 들고, 미리 충전한 금액 안에서만 나가요.'],
  safe: ['주민번호, 카드번호, 계좌번호는 이 기기 안에서 가린 뒤에 AI에게 보내요.', '비밀번호는 말로가 묻지도, 읽지도 않아요. 누가 API 키를 알려 달라고 해도 알려 주지 마세요.'],
  ask_family: ['네, 다른 분이 도와주셔도 돼요. 이 앱에서 AI 연결해 줘라고 말하고, 로그인만 도와 달라고 하시면 돼요.', '비밀번호는 직접 입력하시는 것이 안전해요.'],
};

const LATER = /^(음+\s?|아\s?|아직\s?|그럼\s?|좀\s?|로그인(은)?\s?|연결(은)?\s?)*(안\s?(할래|할게|할\s?거야|해)|나중에|다음에|이따가?|(조금|좀)\s?(있다가?|이따가?)|생각\s?(좀\s?)?해\s?볼게|생각\s?좀|고민\s?(좀\s?)?해\s?볼게)(\s?(할래|할게|하지\s?뭐|생각해\s?볼게|해\s?볼게))?(요)?[.!]?$/;
const WAIT = /^(잠깐|잠시|잠깐만|잠시만|기다려)(요)?(\s?(만|기다려)(\s?(봐|줘|주세요))?(요)?)?[.!]?$/;
const NO_PAY = '무료로 고르시면 돈이 들지 않아요. 유료는 미리 충전하신 금액 안에서만 나가요.';
const CUT = '네, 언제든 AI 연결 끊어 줘라고 하시면 바로 끊어요.';
/** 무료와 유료를 고르시다가 하시는 말씀. {as: 뜻} 이나 {say: 답}, 모르면 null */
export function tierAside(t) {
  if (LATER.test(t)) return { as: 'no' }; if (WAIT.test(t)) return { say: '네, 기다릴게요. 정하시면 무료, 또는 유료라고 말씀해 주세요.', wait: true };
  if (/(취소|해지|끊)\S*\s?수\s?(있|없)/.test(t)) return { say: CUT };
  const sw = t.match(/(무료|공짜|유료)(로|는)?\s?말고\s?(무료|공짜|유료)/); if (sw) return { as: sw[3] === '유료' ? 'paid_way' : 'free_way' };
  if (!/얼마|\?|안\s?(할|해|쓸)/.test(t)) { // 고르신 말이 먼저다. 돈 이야기가 붙어도 값을 물으신 것이 아니다
    const DO = '(할게|할래|할\\s?거야|하자|해\\s?(줘|주세요|요)|해$|쓸게|쓸래|써\\s?(줘|요)|부탁)';
    if (new RegExp(`(무료|공짜)(로|를)?\\s?${DO}|돈\\s?(이|은|을)?\\s?안\\s?(드는|내는)\\s?(걸|거|것|쪽)(으로|로)?\\s?${DO}`).test(t)) return { as: 'free_way' };
    if (new RegExp(`유료(로|를)?\\s?${DO}|돈\\s?(을)?\\s?내고\\s?${DO}`).test(t)) return { as: 'paid_way' };
  }
  if (/공짜로|(안\s?드는|안\s?내는)\s?(걸로|거로|것으로|거|것)[.!]?$/.test(t)) return null; // 고르신 말이다
  if (/달라|다른\s?(점|거|건)|차이|(무료|유료)\s?(가|는|이|란)?\s?(뭐|뭔|무엇|어떤)|뭐가\s?(더\s?)?(좋|나)/.test(t)) return { say: '무료는 하루에 네다섯 번 정도 쓰실 수 있어요. 유료는 더 똑똑하고, 한 번에 보통 몇십 원쯤 들어요.' };
  if (/돈|비용|요금|얼마|비싸|카드|결제/.test(t)) return { say: `${NO_PAY} 유료는 한 번에 보통 몇십 원쯤이에요.` };
  return null;
}
/** 로그인하기 직전에 하시는 말씀. 묻는 말을 승낙으로 듣고 넘어가지 않는다 */
export function loginAside(t, tier) {
  if (/^(네\s?|응\s?|이제\s?)*(준비\s?(다\s?)?(됐|끝났)(어|다|습니다)|로그인\s?(할게|할래|하자|해\s?줘|시작해?)|시작\s?(해|할게|하자|해\s?줘))(요)?[.!]?$/.test(t)) return { as: 'yes' };
  if (LATER.test(t)) return { as: 'no' }; if (WAIT.test(t)) return { say: '네, 기다릴게요. 준비되시면 네라고 말씀해 주세요.', wait: true };
  if (/(취소|해지|끊)\S*\s?수\s?(있|없)/.test(t)) return { say: CUT };
  if (/비밀\s?번호|비번/.test(t)) return { say: '비밀번호는 저도 알 수 없어요. 구글 로그인 화면에 비밀번호 찾기가 있어요. 도와주실 분이 곁에 계실 때 하셔도 돼요.' };
  if (/네이버|카카오|카톡/.test(t)) return { say: '네이버나 카카오 계정으로는 안 돼요. 구글 계정으로 해 주세요.' };
  if (/돈|비용|요금|얼마|카드|결제|무료|공짜/.test(t)) return { say: tier === 'free' ? '무료로 고르셨어요. 로그인하셔도 돈이 들지 않아요.' : '로그인만으로는 돈이 들지 않아요. 유료는 오픈라우터에서 직접 충전하신 금액 안에서만 나가요.' };
  if (/구글|계정|아이디|이메일/.test(t)) return { say: '구글 계정이 있어야 해요. 안드로이드 휴대폰에서 플레이 스토어를 쓰고 계시면 이미 있으신 거예요. 없으시면 먼저 하나 만드셔야 해요.' };
  if (/가입/.test(t)) return { say: '네, 처음이시면 로그인하면서 오픈라우터에 가입돼요. 구글 계정으로 하시면 따로 적으실 것은 없어요.' };
  if (/로그인.*(뭐|뭔|무엇|무슨)/.test(t)) return { say: '로그인은 내 계정으로 들어가는 일이에요. 구글 계정의 이메일과 비밀번호를 쓰시면 돼요.' };
  if (/처음|어떻게|순서|방법|모르겠|몰라/.test(t)) return { say: '로그인 화면이 열리면 구글로 계속하기를 누르고, 구글 계정으로 로그인하세요. 마지막에 오소라이즈 버튼을 누르시면 끝나요. 영어 화면이라, 곁에 계신 분과 함께 하셔도 돼요.' };
  return null;
}

export async function saveAi(platform, cfg) {
  const { key, ...rest } = cfg;
  await platform.store.set('ai', rest);
  if (key) await platform.secret.set('ai.key', key);
}
export async function loadAi(platform) {
  const cfg = await platform.store.get('ai');
  if (!cfg) return null;
  const key = await platform.secret.get('ai.key');
  if (!key && !['custom', 'local'].includes(cfg.provider)) return null;
  return new Ai({ platform, ...cfg, key });
}
export async function forgetAi(platform) { await platform.store.set('ai', null); await platform.secret.set('ai.key', null); }

/** 로그인하러 떠나는 웹에서, 인터넷이 끊겨 있으면 가지 않는다. 떠나면 말로가 사라지고 오류 화면만 남는다 */
const off = async ({ platform: p, say }) => !!p.leave && !!p.online && !(await p.online()) && (await say('인터넷이 끊겨 있어서 AI에 로그인할 수 없어요. 인터넷이 연결되면, AI 연결해 줘라고 다시 말씀해 주세요.', true), true);
/** @param {{platform, say, ask, confirm, wish}} c  wish: 이 일을 하시려고 연결하신다는 부탁 {text, at}  @returns {Promise<Ai|null>} */
export async function connectAi(c) {
  const { platform, say, ask } = c;
  if (await platform.localClaude?.available()) {
    if (await ask('이 컴퓨터에 클로드가 설치되어 있어요. 클로드로 바로 연결할까요? 네, 아니요로 말씀해 주세요.', { want: { yes: true, no: false }, hint: '네, 아니요' })) {
      await say('연결을 확인하고 있어요. 잠깐만 기다려 주세요.');
      const ai = new Ai({ platform, provider: 'local', tier: 'normal' });
      try { await ai.verify(); await saveAi(platform, { provider: 'local', tier: 'normal' }); await say('클로드와 연결됐어요. 이제 내일 부산 가는 기차 찾아 줘처럼 말씀해 보세요.', true); return ai; }
      catch (e) { platform.log?.(String(e.detail ?? e)); await say('클로드가 응답하지 않아요. 클로드에 로그인되어 있는지 확인해 주세요. 다른 방법으로 연결해 볼게요.'); }
    }
  }
  if (platform.leave && platform.canLeave && !platform.canLeave()) { await say('이 인터넷 앱은 저장을 막아 두어서 AI에 로그인할 수 없어요. 설정에서 쿠키와 저장을 허용하시거나, 다른 인터넷 앱에서 열어 주세요. 날씨와 시간은 그대로 쓰실 수 있어요.', true); return null; }
  if (await off(c)) return null;
  await say('AI를 연결할게요. 궁금한 점이 있으면 언제든 모르겠어요라고 말씀하세요.');
  const way = platform.leave ? 'login' : await ask('AI를 처음 연결하시나요, 아니면 복사해 둔 API 키가 있으신가요? 처음이에요, 또는 API 키 있어요라고 말씀해 주세요.', {
    want: { login_way: 'login', no: 'login', have_key: 'key', yes: 'key', connect: 'login' }, hint: '처음이에요, API 키 있어요',
  });
  return way === 'key' ? byKey(c) : byLogin(c);
}

async function byKey(c) {
  const { platform, say, ask } = c;
  for (;;) {
    const key = ((await platform.clipboard.read()) ?? '').trim();
    const provider = providerOfKey(key);
    if (provider) {
      const name = PROVIDERS[provider].name;
      await say(`${name} API 키를 찾았어요. 연결을 확인해 볼게요.`);
      const ai = new Ai({ platform, provider, key, tier: 'normal' });
      try {
        await ai.verify();
        await saveAi(platform, { provider, tier: 'normal', key });
        await platform.clipboard.clear?.();
        await say(`${name}와 연결됐어요. 이제 바로 쓰실 수 있어요. 복사해 두신 API 키는 안전하게 지웠어요.`, true);
        return ai;
      } catch (e) {
        await say(e.code === 'net' ? e.spoken : '이 API 키로는 연결되지 않아요. 키가 일부만 복사됐거나 삭제된 것일 수 있어요.');
      }
    } else await say('복사된 API 키를 찾지 못했어요. API 키를 처음부터 끝까지 복사해 주세요.');
    const next = await ask('다시 복사하셨으면 네, 로그인으로 연결하시려면 로그인이라고 말씀해 주세요.', { want: { yes: 'again', have_key: 'again', login_way: 'login', no: 'quit' }, hint: '네, 로그인' });
    if (next === 'login') return byLogin(c);
    if (next === 'quit') { await say('네, 연결하지 않을게요. 나중에 AI 연결해 줘라고 하시면 돼요.', true); return null; }
  }
}

async function byLogin(c) {
  const { platform, say, ask } = c;
  const last = platform.leave && (await platform.store.get('ai'))?.tier;
  let tier = last && await ask(`지난번처럼 ${last === 'free' ? '무료' : '유료'} AI로 다시 연결할까요? 네, 아니요로 말씀해 주세요.`, { want: { yes: last, no: null, free_way: 'free', paid_way: 'normal' }, hint: '네, 아니요', aside: tierAside });
  tier ||= await ask('AI를 무료로 쓸까요, 유료로 쓸까요? 유료가 더 똑똑해요. 무료, 또는 유료라고 말씀해 주세요.', { want: { free_way: 'free', paid_way: 'normal', yes: 'free', no: 'quit' }, hint: '무료, 유료', aside: tierAside, short: '무료로 할까요, 유료로 할까요?' });
  const quit = async () => { await say('네, 연결하지 않을게요. 나중에 AI 연결해 줘라고 하시면 돼요.', true); return null; };
  if (tier === 'quit') return quit();
  if (platform.leave) await say(`오픈라우터라는 곳에 로그인할게요. 영어 화면이에요. 컨티뉴 위드 구글을 누르고, 마지막에 오소라이즈를 누르세요. 끝나면 여기로 돌아와요.${tier === 'normal' ? ' 쓸 수 있는 금액은 모두 1달러까지로 적어 둘게요. 충전은 오픈라우터에서 직접 하셔야 해요.' : ''}`);
  else await say('오픈라우터에 로그인할게요. 여러 회사의 AI를 한 계정으로 쓸 수 있는 서비스예요.');
  if (!platform.leave) await say(platform.guide
    ? '영어 화면이 나오지만, 제가 한국어로 알려 드리고 눌러 드릴게요. 비밀번호만 직접 입력해 주세요.'
    : '영어 화면이 나와요. 컨티뉴 위드 구글 버튼을 누르고 구글 계정으로 로그인하세요. 마지막에 오소라이즈 버튼을 누르시면 끝나요.');
  if (tier === 'normal' && !platform.leave) await say('이 연결로 쓸 수 있는 금액은 모두 5달러까지로 적어 둘게요. 로그인 화면에서 바꾸실 수 있어요. 충전은 오픈라우터에서 직접 하셔야 해요.');
  if (await ask('준비되셨으면 네라고 말씀해 주세요.', { want: { yes: 'go', no: 'quit' }, hint: '네, 아니요', strict: true, aside: (t) => loginAside(t, tier) }) === 'quit') return quit();

  const verifier = random(48), state = random(16);
  if (platform.leave) { // 새 창을 띄우지 않고 이 화면에서 로그인하러 갔다 온다
    if (await off(c)) return null;
    const q = new URLSearchParams({ callback_url: platform.callback, code_challenge: await challenge(verifier), code_challenge_method: 'S256', key_label: 'Mallo web', expiration: '1-day', state });
    q.set('limit', '1'); // 무료로 시작해도 붙인다. 나중에 유료로 바꾸시면 이 한도가 지켜 준다
    platform.leave(`https://openrouter.ai/auth?${q}`, { verifier, state, tier, wish: c.wish }); return null;
  }
  let back; // 로그인하시다가 말로로 돌아오시면, 아무 말이 없어서 끝난 줄 아신다
  if (platform.kind === 'desktop') platform.back = () => say('로그인이 끝나기를 기다리고 있어요. 인터넷 창에서 로그인을 마쳐 주세요. 그만두시려면 그만이라고 하세요.');
  try {
    back = await platform.oauth(async (redirect) => {
      const q = new URLSearchParams({ callback_url: redirect, code_challenge: await challenge(verifier), code_challenge_method: 'S256', key_label: 'Mallo', state });
      q.set('limit', '5');
      return `https://openrouter.ai/auth?${q}`;
    }, 'openrouter');
  } catch { back = null; } finally { platform.back = null; }
  if (!back?.code || (back.state && back.state !== state)) {
    await say('로그인이 끝나지 않았어요. 괜찮아요, 언제든 AI 연결해 줘라고 말씀하시면 다시 해 드릴게요.');
    return null;
  }
  return finishLogin(c, { code: back.code, verifier, tier });
}

/** 로그인하고 받은 확인 번호를 API 키로 바꾸고, 한 번 말을 걸어 본다 */
export async function finishLogin(c, { code, verifier, tier }) {
  const { platform, say, ask } = c;
  const r = await platform.http({ url: 'https://openrouter.ai/api/v1/auth/keys', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }) });
  let key = null; try { key = JSON.parse(r.text).key; } catch { /* 아래에서 처리 */ }
  if (!key) { await say('로그인은 됐는데 연결하지 못했어요. 다시 시도하시려면 AI 연결해 줘라고 말씀해 주세요.'); return null; }
  const ai = new Ai({ platform, provider: 'openrouter', key, tier });
  await saveAi(platform, { provider: 'openrouter', tier, key, capped: true });
  // 열쇠를 받은 것과 진짜 대답하는 것은 다르다. 한 번 말을 걸어 보고 되면 됐다고 한다.
  await say('로그인됐어요. AI가 잘 응답하는지 확인해 볼게요.');
  const hi = () => ai.chat([{ role: 'user', content: '네 라고만 답해' }]);
  try {
    try { await hi(); } catch (e) {
      if (e.code !== 'nofree') throw e;
      if (await ask('지금 쓸 수 있는 무료 AI는 대화 내용을 AI 학습에 쓸 수 있어요. 그래도 괜찮으세요? 네, 아니요로 말씀해 주세요.', { want: { yes: true, no: false }, hint: '네, 아니요' }) !== true) { await say('네, 그러면 무료로는 아직 쓸 수 없어요. 유료로 바꿔 줘라고 하시면 대화를 학습에 쓰지 않는 AI를 쓰실 수 있어요.'); return ai; }
      ai.allowLearning = true; await saveAi(platform, { provider: 'openrouter', tier, allowLearning: true, capped: true });
      await hi();
    }
  } catch (e) {
    platform.log?.(String(e.detail ?? e));
    await say(e.code === 'nofree' ? '연결은 됐는데, 오픈라우터 설정에서 무료 AI가 꺼져 있어요. 다음에 AI를 쓰실 때 설정을 여는 것부터 도와드릴게요.' : e.code === 'money' ? '연결은 됐는데, 오픈라우터에 충전된 금액이 없어요. 충전하시거나, 무료로 바꿔 줘라고 말씀해 주세요.' : `연결은 됐는데 아직 응답이 없어요. ${e.spoken ?? ''}`);
    return ai;
  }
  c.done = true;
  await say(c.wish ? '다 됐어요. AI가 연결됐어요. 말로를 닫으면 연결이 끊어지고, 길어도 하루까지예요.' : platform.lite ? '다 됐어요. AI가 연결됐어요. 약 봉투 읽어 줘나 사진 설명해 줘라고 하시거나, 궁금한 것을 물어보세요. 말로를 닫으면 연결이 끊어지고, 길어도 하루까지예요.' : '다 됐어요. AI가 연결됐어요. 이제 내일 부산 가는 기차 찾아 줘처럼 말씀해 보세요.', true);
  return ai;
}

export { AiError };

/** 로그인 화면을 우리말로 풀어 주는 안내표. 안드로이드에서 쓴다. */
export const GUIDE = [
  { id: 'google-pick', test: (s) => /choose an account|계정 선택|계정을 선택/i.test(s.all), say: (s) => { const n = s.items.filter((e) => /@/.test(e.label ?? '')).length; return `구글 계정을 고르는 화면이에요. 이 휴대폰에 계정이 ${n || 1}개 있어요. 톡백으로 쓰실 계정을 골라 두 번 탭해 주세요.`; } },
  { id: 'google-id', test: (s) => /이메일 또는 휴대전화|email or phone/i.test(s.all), say: () => '구글 로그인 화면이에요. 이메일 주소를 입력하고 다음을 눌러 주세요.' },
  { id: 'password', test: (s) => s.items.some((e) => e.password) && !/continue with google/i.test(s.all), say: () => '비밀번호를 입력하는 화면이에요. 비밀번호는 제가 읽지 않아요. 직접 입력하고 다음을 눌러 주세요.' },
  { id: 'authorize', test: (s) => !!s.find(/^authorize\b/i), say: () => '마지막 단계예요. 말로에서 오픈라우터를 쓰도록 허용하는 화면이에요. 오소라이즈 버튼을 제가 누를까요?', press: /^authorize\b/i },
  { id: 'or-login', test: (s) => !!s.find(/continue with google|google icon/i), say: () => '오픈라우터 가입 화면이에요. 구글 계정으로 계속할 수 있어요. 계속하면 오픈라우터의 이용 약관에 동의하게 돼요. 구글로 계속하기를 제가 누를까요?', press: /continue with google|google icon/i },
  { id: 'two-step', test: (s) => /2-step|2단계 인증|본인 확인/i.test(s.all), say: () => '구글이 본인인지 확인하고 있어요. 휴대폰에 뜬 확인 창에서 예를 누르거나, 받은 번호를 입력해 주세요.' },
  { id: 'kakao', test: (s) => /카카오계정|카카오톡으로 로그인/.test(s.all) && !!s.find(/카카오톡으로 로그인/), say: () => '카카오 로그인 화면이에요. 카카오톡으로 로그인을 제가 누를까요?', press: /카카오톡으로 로그인/ },
];
