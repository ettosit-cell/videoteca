// Fa aprire l'app subito e anche senza rete. I video non passano di qui: li tiene app.js nella memoria del telefono.
const NOME = 'videoteca-11';   // a ogni rilascio si alza, insieme ai ?v= di index.html: chi ha l'app aperta la rivede aggiornata
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  const vecchi = (await caches.keys()).filter(k => k !== NOME);
  await Promise.all(vecchi.map(k => caches.delete(k)));
  await self.clients.claim();
  if (vecchi.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/videoteca/')) return;
  const chiave = e.request.mode === 'navigate' ? '/videoteca/' : e.request.url, fisso = u.search.startsWith('?v=');
  e.respondWith((async () => {
    const c = await caches.open(NOME), vecchia = await c.match(chiave);
    const nuova = async () => {
      const r = await fetch(e.request);
      if (r.ok) {
        await c.put(chiave, r.clone());
        // di un file con numero di versione si tiene solo l'ultima
        if (fisso) for (const k of await c.keys()) { const w = new URL(k.url); if (w.pathname === u.pathname && w.search !== u.search) await c.delete(k); }
      }
      return r;
    };
    if (!vecchia) return nuova();
    if (!fisso) e.waitUntil(nuova().catch(() => {}));   // pagina e immagini si rileggono dietro le quinte: la volta dopo sono aggiornate
    return vecchia;
  })());
});
