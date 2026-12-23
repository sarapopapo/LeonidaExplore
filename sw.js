// Leonida Explorer: funciona sem internet depois da primeira abertura.
// Mapa, fotos e ícones: guardados e reaproveitados. Página, código e dados: busca a versão nova e, sem internet, usa a guardada.
const V = 'le-v15';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V + '-m' && k !== V + '-a').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /version\.json$/.test(u.pathname)) return;
  if (/\/(tiles|shots)\/|pins\.webp$|splash[^/]*\.webp$|icon\.png$|\/lib\//.test(u.pathname)) {
    e.respondWith(caches.open(V + '-m').then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; }))));
    return;
  }
  e.respondWith(caches.open(V + '-a').then(c => fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; }).catch(() => c.match(e.request, { ignoreSearch: true }))));
});
