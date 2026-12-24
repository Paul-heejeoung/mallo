// 설치 없이 쓰는 말로의 일꾼. 인터넷이 없어도 화면이 열리게 하고, 다른 앱이 공유로 보낸 글과 사진을 이 기기 안에서 받는다.
const NAME = 'mallo-VERSION', FILES = ['./', 'app.js', 'style.css', '../icon.svg', '../icon-180.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('mallo-') && n !== NAME && n !== 'mallo-shared' && n !== 'mallo-kept').map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.pathname.endsWith('/share')) return e.respondWith(keep(e.request));
  if (e.request.method !== 'GET') return;
  // 늘 새것을 먼저 받고, 인터넷이 없을 때만 받아 둔 것을 쓴다. 주소에 붙은 확인 번호는 담아 두지 않는다
  e.respondWith(fetch(e.request).then((r) => { if (r.ok && !u.search) { const c = r.clone(); caches.open(NAME).then((x) => x.put(e.request, c)); } return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
async function keep(q) {
  try {
    if (/^https?:/.test(q.headers.get('origin') ?? '') && q.headers.get('origin') !== location.origin) return Response.redirect('./', 303); // 다른 사이트가 몰래 보낸 것
    await caches.delete('mallo-shared');
    const f = await q.formData(), c = await caches.open('mallo-shared'), file = f.get('photo'), text = [f.get('title'), f.get('text'), f.get('url')].filter((x) => typeof x === 'string' && x.trim()).join('. ');
    if (text) await c.put('text', new Response(text)); if (file?.size) await c.put('file', new Response(file, { headers: { 'content-type': file.type } }));
  } catch { /* 받지 못하면 빈 채로 연다 */ }
  return Response.redirect('./?shared=1', 303);
}
