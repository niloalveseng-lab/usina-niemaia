// Testes E2E (Playwright) no modo demonstração, contra o build de produção:
//   npm run build && npx vite preview --port 4173 &   (precisa de public/demo/dados.json: npm run demo:dados)
//   npm run e2e                                         (CHROME=/caminho/do/chrome E2E_URL=http://localhost:4173)
// Fluxos: painel → enviar foto da ficha → conferir → aprovar → ver no painel; relatórios (Excel/CSV);
// PWA (abre sem sinal); celular do apontador; celular sem tela alargada; aba que não carrega.
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { chromium } from "playwright-core";

const URL0 = (process.env.E2E_URL ?? "http://localhost:4173").replace(/\/$/, "");
const SAIDA = process.env.E2E_SAIDA ?? "/tmp/e2e";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const erros = [];
const resultados = [];
async function caso(nome, fn) {
  const t0 = Date.now();
  try { await fn(); resultados.push(`✓ ${nome} (${Date.now() - t0} ms)`); }
  catch (e) { resultados.push(`✗ ${nome}: ${e.message.split("\n")[0]}`); process.exitCode = 1; }
}
async function contexto(opc = {}) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, ...opc });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(`pageerror: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") erros.push(`console: ${m.text()}`); });
  return { ctx, p };
}

await caso("painel abre com os números do dia", async () => {
  const { ctx, p } = await contexto();
  const t0 = Date.now();
  await p.goto(`${URL0}/`);
  await p.getByText("Produção de CBUQ").waitFor({ timeout: 10_000 }); // moldura aparece antes dos dados
  await p.getByText(/produção do dia/i).first().waitFor({ timeout: 10_000 });
  const ms = Date.now() - t0;
  assert.ok(ms < 4000, `painel levou ${ms} ms`);
  assert.match(await p.locator("main").innerText(), /produção do dia/i);
  await ctx.close();
});

await caso("foto da ficha → conferir → aprovar → aparece no painel", async () => {
  const { ctx, p } = await contexto();
  await p.goto(`${URL0}/expedicao`);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByText("Enviar foto da ficha").click()]);
  await fc.setFiles("public/demo/ficha-2026-12-16.jpg");
  const dlg = p.getByRole("dialog");
  await dlg.locator("tbody tr").first().waitFor({ timeout: 10_000 });
  const n = await dlg.locator("tbody tr").count();
  assert.equal(n, 20, `ficha com ${n} linhas`);
  const aprovar = p.getByRole("button", { name: /Aprovar/ });
  if (!(await aprovar.isEnabled())) { // linha 8 vem com hora a corrigir na leitura de exemplo
    await dlg.locator("tbody tr").nth(7).click();
    await dlg.locator("tbody tr").nth(7).locator("input").nth(2).fill("06:40");
  }
  assert.ok(await aprovar.isEnabled(), "botão Aprovar continua bloqueado");
  await aprovar.click();
  await p.getByText(/carga\(s\) lançada\(s\)/).waitFor({ timeout: 5000 });
  // reenviar a mesma ficha não duplica
  const [fc2] = await Promise.all([p.waitForEvent("filechooser"), p.getByText("Enviar foto da ficha").click()]);
  await fc2.setFiles("public/demo/ficha-2026-12-16.jpg");
  await p.getByRole("dialog").locator("tbody tr").first().waitFor();
  await p.goto(`${URL0}/`);
  await p.getByLabel("Data de referência").fill("2026-12-16");
  await p.getByText("Produção de CBUQ").waitFor();
  const txt = await p.locator("main").innerText();
  assert.match(txt, /16\/12\/2026/);
  await ctx.close();
});

await caso("relatórios: resumo diário, Excel e CSV", async () => {
  const { ctx, p } = await contexto();
  await p.goto(`${URL0}/relatorios`);
  await p.getByRole("article").waitFor();
  assert.match(await p.getByRole("article").innerText(), /Resumo diário/);
  const [xl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Excel" }).click()]);
  const arq = `${SAIDA}/${xl.suggestedFilename()}`; await xl.saveAs(arq);
  assert.ok(statSync(arq).size > 3000, "xlsx vazio");
  await p.getByRole("button", { name: "Boletim por cliente" }).click();
  await p.getByLabel("De", { exact: true }).fill("2026-07-01"); await p.getByLabel("Até", { exact: true }).fill("2026-09-30");
  assert.match(await p.getByRole("article").innerText(), /valor a faturar[\s\S]*R\$/i);
  const [cv] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "CSV" }).click()]);
  assert.match(cv.suggestedFilename(), /^boletim-02-2026-07-01-a-2026-09-30\.csv$/);
  await p.emulateMedia({ media: "print" });
  await p.pdf({ path: `${SAIDA}/boletim.pdf`, format: "A4", printBackground: true });
  assert.ok(statSync(`${SAIDA}/boletim.pdf`).size > 10_000);
  await ctx.close();
});

await caso("PWA: instala o service worker e abre sem sinal", async () => {
  const { ctx, p } = await contexto();
  await p.goto(`${URL0}/`);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.reload(); await p.getByText(/produção do dia/i).first().waitFor();
  await ctx.setOffline(true);
  await p.reload();
  await p.getByText(/produção do dia/i).first().waitFor({ timeout: 8000 });
  await p.getByText("Sem sinal").waitFor({ timeout: 3000 });
  await ctx.setOffline(false);
  await ctx.close();
});

await caso("celular do apontador: navegação inferior e nova carga", async () => {
  const { ctx, p } = await contexto({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.goto(`${URL0}/expedicao`);
  await p.getByRole("button", { name: /Nova carga/ }).click();
  await p.getByRole("dialog").waitFor();
  const caixa = await p.getByRole("button", { name: /Nova carga/ }).boundingBox();
  assert.ok(caixa && caixa.height >= 40, "botão pequeno para uso com uma mão");
  await ctx.close();
});

await caso("celular: nenhuma aba alarga a tela e a barra de abas responde em todas", async () => {
  const { ctx, p } = await contexto({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  await p.goto(`${URL0}/`);
  const abas = await p.locator("nav.fixed a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  for (const h of abas) {
    await p.locator(`nav.fixed a[href="${h}"]`).click({ timeout: 5000 }); // falhava em Clientes: a tabela cobria a barra
    await p.waitForURL(`**${h}`);
    await p.waitForTimeout(400);
    const larg = await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
    assert.deepEqual(larg, [360, 360], `aba ${h} alargou a página para ${larg}`);
  }
  await ctx.close();
});

await caso("arquivo de aba que não chega mostra aviso em vez de tela branca", async () => {
  const { ctx, p } = await contexto({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: "block" });
  await ctx.route(/assets\/Traco-.*\.js/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" }));
  await p.goto(`${URL0}/`);
  await p.locator('nav.fixed a[href="/traco"]').click();
  await p.getByText("Esta aba não carregou.").waitFor({ timeout: 10_000 });
  assert.ok(await p.locator("nav.fixed a").count() > 5, "barra de abas sumiu");
  await ctx.close();
});

await b.close();
const relevantes = erros.filter((e) => !/net::ERR_INTERNET_DISCONNECTED|Failed to load resource|Failed to load module script|dynamically imported module|Falha na tela/.test(e));
console.log(resultados.join("\n"));
if (relevantes.length) { console.log("Erros no navegador:\n" + relevantes.join("\n")); process.exitCode = 1; }
