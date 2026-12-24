// 자기 인공지능을 잇는 대화. 화면을 볼 필요가 없고, 언제든 '모르겠어요'라고 말할 수 있다.
import { Ai, AiError, PROVIDERS, providerOfKey } from './llm.js';
import { random, challenge } from './services.js';

/** 연결하다 나올 법한 질문과, 사람이 써 둔 대답 */
export const ANSWERS = {
  what_ai: ['큰 인공지능은 먼 곳의 큰 컴퓨터에서 일하는 똑똑한 비서예요. 챗지피티나 클로드 같은 것이죠.', '말로가 그 비서에게 일을 부탁하려면, 회원님 이름으로 한 번 이어 두어야 해요. 이어 주는 비밀 번호를 연결 열쇠라고 불러요.'],
  cost: ['앱에 든 작은 도우미는 평생 무료예요.', '큰 인공지능은 무료로도 쓸 수 있는데, 하루에 네다섯 가지 일 정도예요. 돈을 내면 일 하나에 보통 몇십 원쯤 들고, 미리 넣어 둔 만큼만 써요.'],
  safe: ['주민번호, 카드번호, 계좌번호는 이 기기 안에서 가린 뒤에 인공지능에게 보내요.', '비밀번호는 말로가 묻지도, 읽지도 않아요. 누가 연결 열쇠를 알려 달라고 하면 알려 주지 마세요.'],
  ask_family: ['네, 다른 분이 도와주셔도 돼요. 이 앱에서 인공지능 이어 줘라고 말하고, 로그인만 대신 해 달라고 하시면 돼요.', '비밀번호는 되도록 직접 넣으시는 것이 안전해요.'],
};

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

/** @param {{platform, say, ask, confirm}} c  @returns {Promise<Ai|null>} */
export async function connectAi(c) {
  const { platform, say, ask } = c;
  if (await platform.localClaude?.available()) {
    if (await ask('이 컴퓨터에 클로드가 깔려 있어요. 그 클로드로 바로 이을까요? 네, 아니요로 말씀해 주세요.', { want: { yes: true, no: false }, hint: '네, 아니요' })) {
      await say('되는지 확인해 볼게요. 잠깐만 기다려 주세요.');
      const ai = new Ai({ platform, provider: 'local', tier: 'normal' });
      try { await ai.verify(); await saveAi(platform, { provider: 'local', tier: 'normal' }); await say('됐어요. 이제 클로드에게 큰일을 시킬 수 있어요. 내일 부산 가는 기차 찾아 줘라고 말씀해 보세요.'); return ai; }
      catch (e) { platform.log?.(String(e.detail ?? e)); await say('클로드가 대답하지 않아요. 클로드에 로그인되어 있는지 확인해 주세요. 다른 방법으로 이어 볼게요.'); }
    }
  }
  await say('큰 인공지능을 이어 볼게요. 모르는 말이 나오면 언제든 모르겠어요라고 말씀하세요.');
  const way = await ask('연결 열쇠를 이미 복사해 두셨나요, 아니면 처음이신가요? 처음이에요, 또는 열쇠 있어요라고 말씀해 주세요.', {
    want: { login_way: 'login', no: 'login', have_key: 'key', yes: 'key', connect: 'login' }, hint: '처음이에요, 열쇠 있어요',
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
      await say(`${name}에서 받은 열쇠를 찾았어요. 되는지 확인해 볼게요.`);
      const ai = new Ai({ platform, provider, key, tier: 'normal' });
      try {
        await ai.verify();
        await saveAi(platform, { provider, tier: 'normal', key });
        await platform.clipboard.clear?.();
        await say(`됐어요. 이제 ${name}에게 일을 시킬 수 있어요. 복사해 두신 열쇠는 안전하게 지웠어요.`);
        return ai;
      } catch (e) {
        await say(e.code === 'net' ? e.spoken : '이 열쇠로는 들어갈 수 없다고 해요. 열쇠가 잘렸거나 지워진 것일 수 있어요.');
      }
    } else await say('복사된 글 가운데 연결 열쇠처럼 생긴 것이 없어요. 열쇠를 처음부터 끝까지 복사해 주세요.');
    const next = await ask('다시 복사하셨으면 네, 로그인으로 바꾸시려면 로그인이라고 말씀해 주세요.', { want: { yes: 'again', have_key: 'again', login_way: 'login', no: 'quit' }, hint: '네, 로그인' });
    if (next === 'login') return byLogin(c);
    if (next === 'quit') return null;
  }
}

async function byLogin(c) {
  const { platform, say, ask } = c;
  const tier = await ask('무료로 써 보실래요, 아니면 돈을 조금 내고 더 똑똑하게 쓰실래요? 무료, 또는 유료라고 말씀해 주세요.', { want: { free_way: 'free', paid_way: 'normal', yes: 'free', no: 'quit' }, hint: '무료, 유료' });
  if (tier === 'quit') { await say('네, 잇지 않을게요. 나중에 인공지능 이어 줘라고 하시면 돼요.'); return null; }
  await say('오픈라우터라는 곳에 로그인할 거예요. 여러 인공지능을 한 번에 이어 주는 곳이에요.');
  await say(platform.guide
    ? '영어 화면이 나오지만, 제가 우리말로 알려 드리고 눌러 드릴게요. 비밀번호만 직접 넣어 주세요.'
    : '영어 화면이 나와요. 컨티뉴 위드 구글이라는 단추를 찾아 누르시고, 구글 계정으로 로그인하세요. 마지막에 오소라이즈라는 단추가 나오면 누르시면 끝나요.');
  if (tier === 'normal') await say('한 달에 쓸 수 있는 돈은 5달러로 채워 둘게요. 요금은 오픈라우터에서 직접 넣으셔야 해요.');
  if (await ask('준비되셨으면 네라고 말씀해 주세요.', { want: { yes: 'go', login_way: 'go', no: 'quit' }, hint: '네, 아니요', strict: true }) === 'quit') return null;

  const verifier = random(48), state = random(16);
  let back;
  try {
    back = await platform.oauth(async (redirect) => {
      const q = new URLSearchParams({ callback_url: redirect, code_challenge: await challenge(verifier), code_challenge_method: 'S256', key_label: 'Mallo', state });
      if (tier === 'normal') q.set('limit', '5');
      return `https://openrouter.ai/auth?${q}`;
    }, 'openrouter');
  } catch { back = null; }
  if (!back?.code || (back.state && back.state !== state)) {
    await say('로그인이 끝나지 않았어요. 괜찮아요, 언제든 인공지능 이어 줘라고 말씀하시면 다시 해 드릴게요.');
    return null;
  }
  const r = await platform.http({ url: 'https://openrouter.ai/api/v1/auth/keys', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: back.code, code_verifier: verifier, code_challenge_method: 'S256' }) });
  let key = null; try { key = JSON.parse(r.text).key; } catch { /* 아래에서 처리 */ }
  if (!key) { await say('로그인은 됐는데 연결을 마치지 못했어요. 한 번만 다시 해 볼까요? 인공지능 이어 줘라고 말씀해 주세요.'); return null; }
  const ai = new Ai({ platform, provider: 'openrouter', key, tier });
  await saveAi(platform, { provider: 'openrouter', tier, key });
  // 열쇠를 받은 것과 진짜 대답하는 것은 다르다. 한 번 말을 걸어 보고 되면 됐다고 한다.
  await say('로그인이 됐어요. 인공지능이 대답하는지 확인해 볼게요.');
  const hi = () => ai.chat([{ role: 'user', content: '네 라고만 답해' }]);
  try {
    try { await hi(); } catch (e) {
      if (e.code !== 'nofree') throw e;
      if (await ask('대화를 배우는 데 쓰지 않는 무료 인공지능이 지금은 없어요. 말씀하신 내용이 인공지능을 가르치는 데 쓰여도 괜찮으세요? 네, 아니요로 말씀해 주세요.', { want: { yes: true, no: false }, hint: '네, 아니요' }) !== true) { await say('네, 그러면 무료로는 아직 쓸 수 없어요. 유료로 바꿔 줘라고 하시면 배우지 않는 인공지능을 쓸 수 있어요.'); return ai; }
      ai.allowLearning = true; await saveAi(platform, { provider: 'openrouter', tier, allowLearning: true });
      await hi();
    }
  } catch (e) {
    platform.log?.(String(e.detail ?? e));
    await say(e.code === 'nofree' ? '이어지기는 했는데, 오픈라우터 설정에서 무료 인공지능이 막혀 있어요. 일을 시키시면 그 설정을 여는 것부터 도와드릴게요.' : e.code === 'money' ? '이어지기는 했는데, 오픈라우터에 넣어 둔 요금이 없어요. 요금을 채우시거나, 무료로 바꿔 줘라고 말씀해 주세요.' : `이어지기는 했는데 아직 대답이 없어요. ${e.spoken ?? ''}`);
    return ai;
  }
  await say('다 됐어요. 이제 큰일도 시키실 수 있어요. 예를 들어, 내일 부산 가는 기차 찾아 줘라고 말씀해 보세요.');
  return ai;
}

export { AiError };

/** 로그인 화면을 우리말로 풀어 주는 안내표. 안드로이드에서 쓴다. */
export const GUIDE = [
  { id: 'google-pick', test: (s) => /choose an account|계정 선택|계정을 선택/i.test(s.all), say: (s) => { const n = s.items.filter((e) => /@/.test(e.label ?? '')).length; return `구글 계정을 고르는 화면이에요. 이 휴대폰에 계정이 ${n || 1}개 있어요. 톡백으로 쓰실 계정을 골라 두 번 두드려 주세요.`; } },
  { id: 'google-id', test: (s) => /이메일 또는 휴대전화|email or phone/i.test(s.all), say: () => '구글 로그인 화면이에요. 이메일 주소를 넣고 다음을 눌러 주세요.' },
  { id: 'password', test: (s) => s.items.some((e) => e.password) && !/continue with google/i.test(s.all), say: () => '비밀번호를 넣는 화면이에요. 비밀번호는 제가 듣지도 보지도 않아요. 직접 넣고 다음을 눌러 주세요.' },
  { id: 'authorize', test: (s) => !!s.find(/^authorize\b/i), say: () => '마지막 단계예요. 말로가 오픈라우터를 쓰도록 허락하는 화면이에요. 오소라이즈 단추를 제가 누를까요?', press: /^authorize\b/i },
  { id: 'or-login', test: (s) => !!s.find(/continue with google|google icon/i), say: () => '오픈라우터 가입 화면이에요. 구글 계정으로 계속할 수 있어요. 계속하면 오픈라우터의 이용 약관에 동의하게 돼요. 구글로 계속하기를 제가 누를까요?', press: /continue with google|google icon/i },
  { id: 'two-step', test: (s) => /2-step|2단계 인증|본인 확인/i.test(s.all), say: () => '구글이 본인인지 확인하고 있어요. 휴대폰에 뜬 확인 창에서 예를 누르거나, 받은 번호를 넣어 주세요.' },
  { id: 'kakao', test: (s) => /카카오계정|카카오톡으로 로그인/.test(s.all) && !!s.find(/카카오톡으로 로그인/), say: () => '카카오 로그인 화면이에요. 카카오톡으로 로그인을 제가 누를까요?', press: /카카오톡으로 로그인/ },
];
