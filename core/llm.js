// 큰 인공지능과 이야기하는 통로. 여러 회사가 같은 대화 형식을 지원해 하나로 처리한다.
export const PROVIDERS = {
  openrouter: { name: '오픈라우터', base: 'https://openrouter.ai/api/v1', free: 'openrouter/free', normal: 'anthropic/claude-haiku-5.5', smart: 'anthropic/claude-sonnet-5.6' },
  anthropic: { name: '클로드', base: 'https://api.anthropic.com/v1', normal: 'claude-haiku-5-5', smart: 'claude-sonnet-5-6' },
  openai: { name: '챗지피티', base: 'https://api.openai.com/v1', normal: 'gpt-6.1-terra', smart: 'gpt-6.2-sol' },
  google: { name: '제미나이', base: 'https://generativelanguage.googleapis.com/v1beta/openai', normal: 'gemini-helium', smart: 'gemini-4-carbon' },
  local: { name: '이 컴퓨터의 클로드', base: '', normal: 'haiku', smart: 'sonnet' },
  custom: { name: '직접 이은 인공지능', base: '', normal: '' },
};

export function providerOfKey(key) {
  const k = (key ?? '').trim();
  if (/\s/.test(k)) return null;
  if (/^sk-or-[\w-]{20,}$/.test(k)) return 'openrouter';
  if (/^sk-ant-[\w-]{20,}$/.test(k)) return 'anthropic';
  if (/^sk-[\w-]{20,}$/.test(k)) return 'openai';
  if (/^(AIza[\w-]{30,}|AQ\.[\w-]{20,})$/.test(k)) return 'google';
  return null;
}

export class AiError extends Error {
  constructor(code, detail) { super(code); this.code = code; this.detail = detail; }
  /** 사용자에게 들려줄 말 */
  get spoken() {
    return {
      key: '연결 열쇠가 맞지 않는다고 해요. 인공지능 다시 잇기라고 말씀해 주시면 새로 이어 드릴게요.',
      money: '큰 인공지능의 요금이 바닥났어요. 무료로 바꿔 줘라고 하시거나, 요금을 채우신 뒤 다시 말씀해 주세요.',
      limit: '지금은 쓸 수 있는 횟수를 다 썼어요. 잠시 뒤에 다시 말씀해 주세요. 무료로 쓰고 계시면 내일 아침 아홉 시에 다시 채워져요.',
      nofree: '대화를 저장하지 않는 무료 인공지능이 지금은 없어요.',
      net: '인터넷이 끊긴 것 같아요. 연결을 확인하고 다시 말씀해 주세요.',
      crowd: '무료 인공지능을 쓰는 사람이 지금 많아요. 횟수가 끝난 것은 아니니 조금 뒤에 다시 말씀해 주세요.',
      busy: '큰 인공지능이 잠시 바빠요. 조금 뒤에 다시 말씀해 주세요.',
    }[this.code] ?? '큰 인공지능에 문제가 생겼어요. 잠시 뒤에 다시 말씀해 주세요.';
  }
}

export class Ai {
  /** @param {{platform, provider:string, key?:string, tier?:'free'|'normal'|'smart', base?:string, model?:string, allowLearning?:boolean}} o */
  constructor(o) { Object.assign(this, { tier: 'normal' }, o); this.p = PROVIDERS[o.provider]; }
  get model() { return this.modelOverride ?? (this.provider === 'custom' ? this.customModel : this.p[this.tier] ?? this.p.normal); }
  get base() { return this.customBase ?? this.p.base; }

  #headers() {
    const h = { 'content-type': 'application/json' };
    if (this.key) h.authorization = `Bearer ${this.key}`;
    if (this.provider === 'anthropic') { h['x-api-key'] = this.key; h['anthropic-version'] = '2023-06-01'; }
    if (this.provider === 'openrouter') h['X-Title'] = 'Mallo';
    return h;
  }
  async #call(method, path, body) {
    let r;
    try { r = await this.platform.http({ url: this.base + path, method, headers: this.#headers(), body: body && JSON.stringify(body), timeout: 90000 }); }
    catch (e) { throw new AiError('net', String(e)); }
    let j = null; try { j = JSON.parse(r.text); } catch { /* 본문이 없을 수 있다 */ }
    const err = j?.error?.message ?? (Array.isArray(j) ? j[0]?.error?.message : '') ?? '';
    const status = r.status >= 400 ? r.status : j?.error?.code >= 400 ? j.error.code : 200;
    if (status === 400 && /api key/i.test(err)) throw new AiError('key', err);
    if (status === 401 || status === 403) throw new AiError('key', err);
    if (status === 402 || /insufficient_quota|credit balance/i.test(err)) throw new AiError('money', err);
    if (status === 404 && /data policy|No endpoints/i.test(err)) throw new AiError('nofree', err);
    if (status === 429) throw new AiError(await this.#left() ? 'crowd' : 'limit', err);
    if (status >= 500) throw new AiError('busy', err);
    if (status >= 400) throw new AiError('other', `${status} ${err}`);
    return j;
  }
  /** 오픈라우터가 429로 답할 때, 하루 횟수를 다 쓴 것인지 잠깐 붐비는 것인지 */
  async #left() {
    if (this.provider !== 'openrouter') return false;
    try { const r = await this.platform.http({ url: `${this.base}/key`, method: 'GET', headers: this.#headers(), timeout: 8000 }); const f = JSON.parse(r.text)?.data?.free_model_daily_requests; return f ? f.remaining > 0 : false; } catch { return false; }
  }
  /** 열쇠가 진짜 되는지 */
  async verify() {
    if (this.provider === 'local') { await this.chat([{ role: 'system', content: '짧게 답한다.' }, { role: 'user', content: '네 라고만 답해' }]); return true; }
    await this.#call('GET', this.provider === 'openrouter' ? '/key' : '/models'); return true; }

  /** deny: 사진처럼 민감한 것은, 배우는 데 써도 된다고 하셨더라도 배우지 않는 곳으로만 보낸다 */
  async chat(messages, tools, { deny = false } = {}) {
    if (this.provider === 'local') {
      try { return await this.platform.localClaude.chat({ messages, tools, model: this.model }); }
      catch (e) { const t = String(e.message ?? e); throw new AiError(/log ?in|auth|credential/i.test(t) ? 'key' : /limit/i.test(t) ? 'limit' : /stopped/.test(t) ? 'other' : 'busy', t); }
    }
    const body = { model: this.model, messages, [this.provider === 'openai' ? 'max_completion_tokens' : 'max_tokens']: 4000 };
    if (tools?.length) { body.tools = tools; body.tool_choice = 'auto'; }
    if (this.provider === 'openrouter' && (deny || !this.allowLearning)) body.provider = { data_collection: 'deny' };
    for (let i = 0; ; i++) {
      try {
        const j = await this.#call('POST', '/chat/completions', body);
        const m = j?.choices?.[0]?.message;
        if (!m) throw new AiError('busy', 'empty');
        return m;
      } catch (e) {
        if (i < 3 && e.code === 'crowd') { await new Promise((r) => setTimeout(r, this.crowdMs ?? 4000 * (i + 1))); continue; } // 1분에 부를 수 있는 횟수도 있어 조금 쉬었다 다시 한다
        if (i < 2 && ['busy', 'net'].includes(e.code)) { await new Promise((r) => setTimeout(r, 1200 * (i + 1))); continue; }
        throw e;
      }
    }
  }
}
