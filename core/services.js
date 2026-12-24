// 카카오, 노션 같은 다른 서비스를 로그인 한 번으로 잇는다. (MCP 원격 연결 + 동적 등록 + PKCE)
export const CATALOG = [
  { id: 'kakao', name: '카카오', url: 'https://playmcp.kakao.com/mcp', about: '카카오톡 나에게 보내기와 톡캘린더를 쓸 수 있어요. 카카오 도구함이라는 곳에 담아 둔 기능을 말로가 대신 써요.' },
  { id: 'notion', name: '노션', url: 'https://mcp.notion.com/mcp', about: '노션에 적어 둔 메모와 문서를 찾아 읽고 쓸 수 있어요.' },
];
const VERSION = '2025-06-18';

export class Services {
  constructor(platform) { this.platform = platform; this.live = new Map(); }
  async load() {
    this.saved = JSON.parse((await this.platform.secret.get('services')) ?? '{}');
    for (const id of Object.keys(this.saved)) this.#start(id).catch(() => { /* 다음에 쓸 때 다시 잇는다 */ });
  }
  async #save() { await this.platform.secret.set('services', JSON.stringify(this.saved)); }
  names() { return Object.keys(this.saved ?? {}).map((id) => this.saved[id].name); }
  tools() { return [...this.live.values()].flatMap((s) => s.tools); }

  async connect(entry) {
    const meta = await this.#discover(entry.url);
    let client = null, redirect = null;
    const verifier = random(48), state = random(16);
    const back = await this.platform.oauth(async (redirectUri) => {
      redirect = redirectUri;
      client = await this.#json(meta.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Mallo', redirect_uris: [redirectUri], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }) });
      const u = new URL(meta.authorization_endpoint);
      const q = { response_type: 'code', client_id: client.client_id, redirect_uri: redirectUri, state, code_challenge: await challenge(verifier), code_challenge_method: 'S256', resource: meta.resource };
      const scope = (client.scope ?? meta.scopes?.join(' ')) || ''; if (scope) q.scope = scope;
      for (const [k, v] of Object.entries(q)) if (v) u.searchParams.set(k, v);
      return u.toString();
    }, entry.id);
    if (!back?.code) throw new Error('cancelled');
    if (back.state !== state) throw new Error('state');
    const tok = await this.#token(meta, client, { grant_type: 'authorization_code', code: back.code, redirect_uri: redirect, code_verifier: verifier, resource: meta.resource });
    this.saved[entry.id] = { name: entry.name, url: entry.url, meta, client: { client_id: client.client_id, client_secret: client.client_secret }, tok };
    await this.#save();
    await this.#start(entry.id);
    return this.live.get(entry.id).tools.length;
  }
  async disconnect(id) { delete this.saved[id]; this.live.delete(id); await this.#save(); }

  async #discover(url) {
    const u = new URL(url);
    let pr = {};
    for (const p of [`${u.origin}/.well-known/oauth-protected-resource${u.pathname}`, `${u.origin}/.well-known/oauth-protected-resource`]) { try { pr = await this.#json(p); if (pr.resource || pr.authorization_servers) break; } catch { /* 다음 주소 */ } }
    const as = new URL(pr.authorization_servers?.[0] ?? u.origin);
    const path = as.pathname.replace(/\/$/, '');
    for (const p of [`${as.origin}/.well-known/oauth-authorization-server${path}`, `${as.origin}${path}/.well-known/oauth-authorization-server`, `${as.origin}${path}/.well-known/openid-configuration`]) {
      try { const m = await this.#json(p); if (m.authorization_endpoint && m.registration_endpoint) return { resource: pr.resource ?? url, scopes: pr.scopes_supported, authorization_endpoint: m.authorization_endpoint, token_endpoint: m.token_endpoint, registration_endpoint: m.registration_endpoint }; } catch { /* 다음 주소 */ }
    }
    throw new Error('discover');
  }
  async #json(url, o = {}) {
    if (!/^https:|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('안전하지 않은 주소');
    const r = await this.platform.http({ url, method: 'GET', ...o, headers: { accept: 'application/json', ...o.headers } });
    if (r.status >= 400) throw new Error(`HTTP ${r.status} ${r.text.slice(0, 200)}`);
    return JSON.parse(r.text);
  }
  async #token(meta, client, form) {
    const f = new URLSearchParams({ client_id: client.client_id, ...form });
    if (client.client_secret) f.set('client_secret', client.client_secret);
    const t = await this.#json(meta.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: f.toString() });
    return { access: t.access_token, refresh: t.refresh_token ?? form.refresh_token, until: Date.now() + (t.expires_in ?? 3600) * 1000 - 60000 };
  }
  async #start(id) {
    const s = this.saved[id];
    const live = { session: null, n: 1, tools: [] };
    await this.#rpc(id, live, 'initialize', { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: 'Mallo', version: '0.1.0' } });
    await this.#rpc(id, live, 'notifications/initialized', undefined, true);
    let cursor;
    do {
      const r = await this.#rpc(id, live, 'tools/list', cursor ? { cursor } : {});
      live.tools.push(...(r.tools ?? []).map((t) => ({ ...t, service: s.name, sid: id, id: `svc_${id}_${t.name}`.replace(/[^\w-]/g, '_').slice(0, 64) })));
      cursor = r.nextCursor;
    } while (cursor && live.tools.length < 80);
    this.live.set(id, live);
  }
  async #rpc(id, live, method, params, notify = false, force = false) {
    const s = this.saved[id];
    if (s.tok.refresh && (force || Date.now() > s.tok.until)) { s.tok = await this.#token(s.meta, s.client, { grant_type: 'refresh_token', refresh_token: s.tok.refresh, resource: s.meta.resource }); await this.#save(); }
    const n = live.n++;
    const r = await this.platform.http({
      url: s.url, method: 'POST', timeout: 60000,
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${s.tok.access}`, 'mcp-protocol-version': VERSION, ...(live.session ? { 'mcp-session-id': live.session } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', method, ...(params ? { params } : {}), ...(notify ? {} : { id: n }) }),
    });
    if (r.status === 401 && s.tok.refresh && !force) return this.#rpc(id, live, method, params, notify, true);
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    live.session = r.headers?.['mcp-session-id'] ?? live.session;
    if (notify) return null;
    const msg = parse(r.text, n);
    if (msg?.error) throw new Error(msg.error.message);
    return msg?.result ?? {};
  }
  async call(tool, args) {
    const live = this.live.get(tool.sid);
    const r = await this.#rpc(tool.sid, live, 'tools/call', { name: tool.name, arguments: args });
    const text = (r.content ?? []).map((c) => c.text ?? c.resource?.text ?? '').filter(Boolean).join('\n') || JSON.stringify(r.structuredContent ?? {});
    return r.isError ? `실패: ${text}` : text;
  }
}
function parse(text, id) {
  if (text.trimStart().startsWith('{')) return JSON.parse(text);
  for (const ev of text.split(/\r?\n\r?\n/)) {
    const data = ev.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
    if (!data) continue;
    const j = JSON.parse(data); if (j.id === id) return j;
  }
  return null;
}
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
export const challenge = async (v) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
