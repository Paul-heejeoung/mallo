import { tone, awake, VIBES } from './signals.js';
import { makeWeb } from '../core/web-page.js';
import { named } from '../core/names.js';
import { cover } from './cover.js';

// 안드로이드 껍데기(Java)와 이야기한다. call(이름, 인자들) → 약속
export function android() {
  const A = window.MalloAndroid, wait = new Map(); let n = 0, routeFn = null;
  window.__malloReply = (id, ok, json) => { const w = wait.get(id); if (!w) return; wait.delete(id); const v = json == null ? null : JSON.parse(json); ok ? w[0](v) : w[1](new Error(v)); };
  window.__malloRoute = (json) => routeFn?.(JSON.parse(json));
  const call = (name, ...a) => new Promise((r, j) => { const id = ++n; wait.set(id, [r, j]); A.call(id, name, JSON.stringify(a)); });
  let opening = false;
  const full = A.full(); // 기본판에는 다른 앱의 화면과 알림을 보는 기능이 없다
  const phone = Object.fromEntries(['ready', 'openSettings', 'apps', 'look', 'tap', 'type', 'scroll', 'back', 'finish'].map((k) => [k, async (...a) => named(await call(`phone.${k}`, ...a))]));
  // 이름표가 거의 없는 화면이면, 찍어서 휴대폰 안에서 글자를 읽어 보탠다
  phone.finish = async () => { if (await call('phone.finish')) for (let i = 0; i < 20 && !(await call('reader.hold')); i++) await new Promise((r) => setTimeout(r, 100)); };
  const poor = (s) => { const taps = s.items.filter((e) => e.tap), named = taps.filter((e) => e.label && !/^이름 없는/.test(e.label)); return !s.self && !s.seen && !s.items.some((e) => e.password) && (s.items.filter((e) => e.label).length < 4 || named.length === 0 || taps.length - named.length > named.length); };
  for (const k of ['look', 'tap', 'type', 'scroll', 'back']) { const f = phone[k]; phone[k] = async (...a) => { const s = await f(...a); if (!s?.items || !poor(s)) return s; try { return named(await call('phone.see')); } catch (e) { return /막아/.test(e.message) ? { ...s, noshot: true } : s; } }; }
  phone.see = async () => named(await call('phone.see'));
  phone.picture = () => call('phone.picture');
  phone.point = async (x, y) => named(await call('phone.point', x, y));
  phone.open = async (name) => { const r = await call('phone.open', name); if (!r) throw new Error(`${name} 앱이 설치되어 있지 않습니다.`); return phone.look(); };
  phone.photo = (whole) => call('phone.photo', !!whole);
  phone.aim = (id, label, stay) => call('phone.aim', id, label ?? '', !!stay); phone.mark = (id) => call('phone.mark', id); phone.focused = () => call('phone.focused'); phone.leave = () => call('phone.leave');
  // 화면이 바뀔 때까지 잠깐 기다렸다가 읽는다
  phone.share = async (pkg, text) => { if (!(await call('phone.share', pkg, text))) return null; let s; for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 400)); s = await phone.look(); if (s.app === pkg && s.items.some((e) => e.tap)) return s; } return { ...s, self: true }; };
  // 측면 버튼으로 불려 다른 앱 위에 떠 있을 때(Peek.java). 부르신 때의 화면을 읽기만 하고 누르지는 못한다
  const peek = { up: () => A.up(), ...Object.fromEntries(['ready', 'openSettings', 'allow', 'front', 'hide', 'picture', 'focused'].map((k) => [k, () => call(`peek.${k}`)])), see: async () => named(await call('peek.see')), photo: (whole) => call('peek.photo', !!whole) };
  peek.look = async () => { // 이름표나 자리가 없는 화면이면 그림에서 글자와 자리를 읽어 보탠다
    const s = named(await call('peek.look')); if (s.blocked || s.off || s.none || !poor(s) && s.items.some((e) => e.x != null)) return s;
    try { return await peek.see(); } catch (e) { return /막아/.test(e.message) ? { ...s, noshot: true } : s; }
  };
  window.__malloAway = () => { const m = window.mallo; if (!m) return; if (m.hearing) m.press(); else m.listenSeq = (m.listenSeq ?? 0) + 1; m.speaker.stop(); }; // 판을 닫으셨다. 듣던 것과 읽던 것을 멈추고, 저절로 이어 듣지 않는다
  let readerFn = null; window.__malloReader = (on) => readerFn?.(on);
  const reader = A.reader ? { on: async () => A.reader(), onChange: (f) => { readerFn = f; }, hush: () => call('reader.hush'), quiet: (ms) => call('reader.quiet', ms), hold: () => call('reader.hold'), land: (id) => call('reader.land', id) } : null;
  return {
    kind: 'android', reader, cover, panel: (o) => call('panel', o), guide: full, full, version: A.version?.(), fontScale: A.fontScale?.(), mic: A.mic ? async () => A.mic() : null,
    signal: (name) => { tone(name); call('vibrate', VIBES[name] ?? [0, 30]); },
    tts: { speak: (t, o) => call('tts.speak', t, o?.rate ?? 1, o?.volume ?? 1, o?.voice ?? ''), voices: () => call('tts.voices'), stop: () => call('tts.stop') },
    stt: { listen: () => call('stt.listen', awake()), stop: () => call('stt.stop') },
    store: { get: async (k) => { const v = await call('store.get', k); return v == null ? undefined : JSON.parse(v); }, set: (k, v) => call('store.set', k, v == null ? null : JSON.stringify(v)) },
    secret: { get: (k) => call('secret.get', k), set: (k, v) => call('secret.set', k, v) },
    http: (r) => call('http', r),
    audioRoute: () => call('audioRoute'), onRoute: (f) => { routeFn = f; },
    clipboard: { read: () => call('clip.read'), clear: () => call('clip.clear') },
    async oauth(build) { const port = await call('oauth.prepare'); const url = await build(`http://localhost:${port}/callback`); opening = true; try { return await call('oauth.wait', url); } finally { opening = false; } },
    oauthOpen: () => opening, oauthCancel: () => call('oauth.cancel'),
    openApp: async (name) => call('phone.open', name), apps: () => call('phone.apps'),
    notice: { allowed: () => call('notice.allowed'), allow: () => call('notice.allow'), show: (kind) => call('notice', kind) },
    alarms: { list: () => call('alarm.list'), add: (a) => call('alarm.add', a), drop: (ids) => call('alarm.drop', ids), grant: () => call('alarm.grant'), loud: (on) => call('alarm.loud', on), rang: () => call('alarm.rang') },
    battery: () => call('battery'), setVolume: (d) => call('volume', d),
    openUrl: (u) => call('openUrl', u), front: () => call('reader.hold'), // 말로가 지금 앞에 있는지
    // 휴대폰이 이미 가진 화면: 전화, 문자, 연락처 고르기, 시계 앱의 알람, 방의 밝기. 걸고 보내는 것은 본인이 누르신다
    outside: { dial: (num) => call('out.dial', num), sos: (num, say) => call('out.sos', num, say ?? null), sms: (num, text) => call('out.sms', num, text ?? null), pick: () => call('out.pick'), light: () => call('out.light'), clock: (o) => call('out.clock', o), nextAlarm: () => call('out.next'), showAlarms: () => call('out.alarms') },
    // 따로 허락받지 않고 휴대폰이 바로 하는 일: 다른 앱의 소리, 손전등, 진동과 벨소리, 꼭 맞는 설정 화면, 통화 기록
    direct: { media: (k) => call('do.media', k, awake()), torch: (on) => call('do.torch', on), ring: () => call('do.ring'), mode: (to) => call('do.mode', to), louder: (what, d) => call('do.louder', what, d), setting: (page, app) => call('do.setting', page, app ?? null), calls: () => call('do.calls'), app: (n) => call('do.app', n) },
    eyes: { open: () => call('see.open'), frame: (t) => call('see.frame', t), snap: () => call('see.snap'), light: (on) => call('see.light', on), close: () => call('see.close'), test: (f) => call('see.test', f) },
    share: (pkg, text) => call('share', pkg, text),
    peek,
    ...(full ? { phone, messages: { ready: () => call('msg.ready'), openSettings: () => call('msg.openSettings'), list: async () => (await call('msg.list')).filter((t) => !t.veiled), veiled: async () => (await call('msg.list')).filter((t) => t.veiled), open: (id) => call('msg.open', id), reply: (id, t) => call('msg.reply', id, t) } } : {}),
    calendar: { list: (a, b) => call('calendar.list', a, b), add: (e) => call('calendar.add', e) },
    web: makeWeb({ load: (u) => call('web.load', u), run: (js, act) => call('web.run', js, !!act), said: () => call('web.said'), answer: (l) => call('web.answer', l), loading: () => call('web.loading'), back: () => call('web.back'), show: () => call('web.show'), hide: () => call('web.hide') }),
    log: (t) => call('log', t), ready: () => { window.mallo.on((e) => { if (e.type === 'state') call('state', e.state); }); return call('ready'); },
  };
}
