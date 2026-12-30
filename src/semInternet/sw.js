// Faz o site abrir sem internet. Guarda no aparelho os arquivos do próprio site, e só eles: os croquis ficam no
// banco do navegador, que não passa por aqui.
// A lista de arquivos e a marca da versão entram na publicação (vite.config.ts).
const ARQUIVOS = __ARQUIVOS__;
const MARCA = '__MARCA__';
const GAVETA = `itacroqui-${MARCA}`;
const PAGINA = './index.html';
/** O nome de cada arquivo muda com o conteúdo: basta o endereço ser o mesmo, seja qual for o cabeçalho do servidor. */
const PELO_ENDERECO = { ignoreVary: true };
/** Com sinal fraco, depois disto abre a cópia guardada. */
const PACIENCIA = 3500;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(GAVETA).then((g) => g.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'no-cache' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('itacroqui-') && n !== GAVETA).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// A página já aberta na versão nova pode trocar a cópia guardada na hora, sem esperar todas as abas fecharem.
self.addEventListener('message', (e) => {
  if (e.data === MARCA) self.skipWaiting();
});

/** Com internet abre sempre a versão publicada; sem ela, a guardada. */
async function abrirPagina(pedido) {
  const guardada = () => caches.open(GAVETA).then((g) => g.match(PAGINA, PELO_ENDERECO));
  const demora = new Promise((pronto) => setTimeout(pronto, PACIENCIA)).then(guardada);
  const daRede = fetch(pedido).then((r) => (r.ok ? r : guardada().then((g) => g ?? r)));
  return (await Promise.race([daRede, demora.then((g) => g ?? daRede)]).catch(guardada)) ?? Response.error();
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') e.respondWith(abrirPagina(request));
  else e.respondWith(caches.open(GAVETA).then(async (g) => (await g.match(request, PELO_ENDERECO)) ?? fetch(request)));
});
