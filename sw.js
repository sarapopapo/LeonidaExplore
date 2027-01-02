// Leonida Explorer: abre sem internet depois da primeira vez.
// Mapa, fotos, ícones e biblioteca: guardados e reaproveitados. Página, código e dados: busca a versão nova; sem internet, usa a guardada.
const V = 'le2-v50';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.startsWith(V)).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('version.json')) return;
  if (/\/(tiles|shots|lib)\/|\.(webp|png)$/.test(u.pathname)) {
    e.respondWith(caches.open(V + '-m').then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; }))));
    return;
  }
  e.respondWith(caches.open(V + '-a').then(c => fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; }).catch(() => c.match(e.request, { ignoreSearch: true }))));
});
