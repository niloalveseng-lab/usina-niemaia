/* Service worker do USINA NIEMAIA – gerado no build (pwa/sw.template.js + lista de arquivos).
 * Tela (HTML): rede primeiro, com a última versão guardada para abrir sem sinal.
 * Arquivos com hash (/assets/): cache primeiro.
 * Dados do Supabase (GET /rest/v1/): rede primeiro; sem sinal (ou sinal tão fraco que não responde em 8 s)
 * mostra a última leitura guardada e a resposta da rede atualiza o cache quando chegar.
 * Login, funções e storage do Supabase nunca passam pelo cache. Lançamentos sem sinal ficam na fila do app (localStorage). */
const VERSAO = "__VERSAO__";
const APP = `usina-app-${VERSAO}`;
const DADOS = "usina-dados";
const BASE = new URL(self.registration.scope).pathname;
const PRECACHE = __PRECACHE__.map((f) => BASE + f);

// Arquivo por arquivo: com addAll, um único arquivo que falhasse no sinal fraco cancelava a instalação inteira.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(APP)
    .then((c) => Promise.allSettled(PRECACHE.map((u) => fetch(u, { cache: "no-cache" }).then((r) => { if (ehValida(u, r)) return c.put(u, r); }))))
    .then(() => self.skipWaiting()));
});

/** Servidor com fallback de SPA devolve o index.html (200) para arquivo que não existe mais: isso não pode virar cache de .js/.css */
function ehValida(url, r) {
  if (!r || !r.ok) return false;
  const tipo = r.headers.get("content-type") ?? "";
  const caminho = new URL(url, self.location.href).pathname;
  if (/\.(js|mjs)$/.test(caminho)) return /javascript/.test(tipo);
  if (/\.css$/.test(caminho)) return /css/.test(tipo);
  return true;
}

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("usina-app-") && k !== APP).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "limpar-dados") e.waitUntil(caches.delete(DADOS));
});

/** Rede primeiro. Se a rede falhar, ou demorar mais que `espera` ms e houver cópia guardada, entrega a cópia. */
async function redePrimeiro(req, cache, fallback, espera = 0) {
  const guardada = () => caches.match(req, { ignoreVary: true })
    .then((c) => c ?? (fallback ? caches.match(fallback, { ignoreVary: true }) : undefined));
  const rede = fetch(req).then((r) => {
    if (ehValida(req.url, r)) { const copia = r.clone(); caches.open(cache).then((k) => k.put(req, copia)); }
    return r;
  });
  if (espera > 0) {
    const lenta = new Promise((ok) => setTimeout(ok, espera)).then(guardada);
    const primeira = await Promise.race([rede.catch(() => undefined), lenta.then((c) => c ?? rede.catch(() => undefined))]);
    if (primeira) return primeira;
  }
  try { return await rede; }
  catch (err) { const c = await guardada(); if (c) return c; throw err; }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === "navigate") return e.respondWith(redePrimeiro(req, APP, BASE + "index.html", 4000));
    if (url.pathname.startsWith(BASE + "assets/"))
      return e.respondWith(caches.match(req, { ignoreVary: true }).then((c) => c ?? fetch(req).then((r) => { if (ehValida(req.url, r)) { const copia = r.clone(); caches.open(APP).then((k) => k.put(req, copia)); } return r; })));
    return e.respondWith(redePrimeiro(req, APP));
  }
  if (url.pathname.includes("/rest/v1/")) return e.respondWith(redePrimeiro(req, DADOS, undefined, 8000));
  // demais origens (auth, functions, storage, fontes externas): direto na rede
});
