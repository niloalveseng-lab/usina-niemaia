/* Service worker do USINA NIEMAIA – gerado no build (pwa/sw.template.js + lista de arquivos).
 * Tela (HTML): rede primeiro, com a última versão guardada para abrir sem sinal.
 * Arquivos com hash (/assets/): cache primeiro.
 * Dados do Supabase (GET /rest/v1/): rede primeiro; sem sinal mostra a última leitura guardada.
 * Login, funções e storage do Supabase nunca passam pelo cache. Lançamentos sem sinal ficam na fila do app (localStorage). */
const VERSAO = "__VERSAO__";
const APP = `usina-app-${VERSAO}`;
const DADOS = "usina-dados";
const BASE = new URL(self.registration.scope).pathname;
const PRECACHE = __PRECACHE__.map((f) => BASE + f);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("usina-app-") && k !== APP).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "limpar-dados") e.waitUntil(caches.delete(DADOS));
});

async function redePrimeiro(req, cache, fallback) {
  try {
    const r = await fetch(req);
    if (r.ok) (await caches.open(cache)).put(req, r.clone());
    return r;
  } catch (err) {
    const c = (await caches.match(req, { ignoreVary: true })) ?? (fallback ? await caches.match(fallback, { ignoreVary: true }) : undefined);
    if (c) return c;
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === "navigate") return e.respondWith(redePrimeiro(req, APP, BASE + "index.html"));
    if (url.pathname.startsWith(BASE + "assets/"))
      return e.respondWith(caches.match(req, { ignoreVary: true }).then((c) => c ?? fetch(req).then((r) => { if (r.ok) caches.open(APP).then((k) => k.put(req, r.clone())); return r; })));
    return e.respondWith(redePrimeiro(req, APP));
  }
  if (url.pathname.includes("/rest/v1/")) return e.respondWith(redePrimeiro(req, DADOS));
  // demais origens (auth, functions, storage, fontes externas): direto na rede
});
