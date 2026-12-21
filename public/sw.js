/*
 * Service worker do Casal na Estrada (PWA leve).
 *
 * - Navegação (HTML): rede primeiro; sem internet cai no cache da página.
 * - Assets com hash (/_astro/), imagens, fontes e mídia: cache primeiro,
 *   revalidação em silêncio (atualiza sem estragar a visita).
 * - /admin, /midia-protegida e domínios externos: intocados — nunca
 *   guardamos painel nem conteúdo protegido em cache.
 */
const CACHE = 'casal-na-estrada-v1';
const RAIZ = new URL('.', self.location).href;

const foraDoEscopo = (url) =>
  url.origin !== self.location.origin ||
  url.pathname.startsWith('/admin') ||
  url.pathname.includes('/midia-protegida');

const cacheavel = (url) =>
  url.pathname.startsWith('/_astro/') ||
  url.pathname.startsWith('/media/') ||
  /\.(?:css|js|png|jpg|jpeg|webp|avif|svg|woff2?|ico|mp3|mp4)$/i.test(url.pathname);

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const chaves = await caches.keys();
      await Promise.all(chaves.filter((c) => c !== CACHE).map((c) => caches.delete(c)));
      await self.clients.claim();
    })()
  );
});

// ------------------------------------------------------- avisos push
self.addEventListener('push', (evento) => {
  let dados = { titulo: 'Casal na Estrada', corpo: '', url: RAIZ };
  try {
    dados = { ...dados, ...evento.data.json() };
  } catch {
    /* payload texto puro: usa o título padrão. */
  }
  evento.waitUntil(
    self.registration.showNotification(dados.titulo, {
      body: dados.corpo,
      icon: `${RAIZ}media/icone-192.png`,
      badge: `${RAIZ}media/icone-192.png`,
      tag: 'casal-aviso',
      data: { url: dados.url },
    })
  );
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = evento.notification.data?.url || RAIZ;
  evento.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      for (const janela of janelas) {
        if ('focus' in janela) return janela.navigate(destino);
      }
      return clients.openWindow(destino);
    })
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (foraDoEscopo(url)) return;

  // Navegação: rede primeiro, cache como queda.
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      (async () => {
        try {
          const rede = await fetch(pedido);
          const cache = await caches.open(CACHE);
          cache.put(pedido, rede.clone());
          return rede;
        } catch {
          const salvo = await caches.match(pedido);
          if (salvo) return salvo;
          const raiz = await caches.match(RAIZ);
          if (raiz) return raiz;
          return new Response('Sem conexão. Tente de novo.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })()
    );
    return;
  }

  if (!cacheavel(url)) return;

  evento.respondWith(
    (async () => {
      const salvo = await caches.match(pedido);
      if (salvo) {
        // Revalida em silêncio: visita instantânea, conteúdo atualizando.
        fetch(pedido)
          .then((r) => {
            if (r && r.ok) caches.open(CACHE).then((c) => c.put(pedido, r.clone()));
          })
          .catch(() => {});
        return salvo;
      }
      try {
        const rede = await fetch(pedido);
        if (rede && rede.ok) {
          const cache = await caches.open(CACHE);
          cache.put(pedido, rede.clone());
        }
        return rede;
      } catch {
        return new Response('', { status: 504 });
      }
    })()
  );
});
