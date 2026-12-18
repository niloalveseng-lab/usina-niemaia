import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, beforeAll } from "vitest";
import { alertas, contaCap, curvaPrevisto, custoTraco, diasUteis, financeiro, suprimentos, taxaCapReal } from "./gestao";
import type { Dados } from "./tipos";

describe("planejamento", () => {
  it("dias úteis seg–sáb e curva do previsto", () => {
    expect(diasUteis("2026-10").length).toBe(27); // out/26: 31 dias − 4 domingos
    const c = curvaPrevisto([], 2700, "2026-10");
    expect(c.at(-1)!.previsto).toBeCloseTo(2700, 6);
  });
});

const demo = new URL("../../public/demo/dados.json", import.meta.url);
describe.skipIf(!existsSync(demo))("gestão com os dados da UAQ.002", () => {
  // lido no beforeAll: o corpo do describe roda na coleta mesmo com skipIf, e no CI (sem a planilha) quebrava a suíte
  let d = {} as Dados;
  beforeAll(() => { d = JSON.parse(readFileSync(demo, "utf-8")) as Dados; });
  it("taxa média real de CAP = 4,66%", () => expect(taxaCapReal(d)!).toBeCloseTo(4.66, 2));
  it("conta de CAP da CSR: 647,91 t pelas NFs × 60,49 t pela conta corrente", () => {
    const csr = contaCap(d, 4.76).find((x) => x.cliente === "#02")!;
    expect(csr.fornecido_nf_t).toBeCloseTo(647.91, 2);
    expect(csr.fornecido_cc_t).toBeCloseTo(60.49, 2);
    expect(csr.saldo_nf_t).toBeLessThan(0);
  });
  it("custo do traço pelo preço de cadastro: CAP 0,051 × 5.710 = 291,21 R$/t", () => {
    const cap = custoTraco(d).linhas.find((l) => l.material === "CAP5070")!;
    expect(cap.rs_t_cadastro).toBeCloseTo(291.21, 2);
  });
  it("suprimentos: 6.444 t → CAP 328,64 t = 9 carretas de 37 t (sem saldo)", () => {
    const cap = suprimentos(d, 6444).find((x) => x.material === "CAP5070")!;
    expect(cap.necessidade).toBeCloseTo(328.644, 3);
    expect(cap.transporte).toMatch(/^9 carreta/);
  });
  it("financeiro: julho proporcional (14/31) e receita incompleta sem margem", () => {
    const f = financeiro(d);
    const jul = f.find((x) => x.mes === "2026-07")!;
    expect(jul.fator).toBeCloseTo(14 / 31, 6);
    expect(jul.equipamentos_rs).toBeCloseTo(161300 * 14 / 31, 2);
    const out = f.find((x) => x.mes === "2026-10")!;
    expect(out.t_sem_preco).toBeGreaterThan(0);
    expect(out.margem_rs).toBeNull();
    expect(f.reduce((a, x) => a + x.producao_t, 0)).toBeCloseTo(25483.47, 2);
  });
  it("alertas trazem estoque negativo e saldo de CAP do cliente", () => {
    const a = alertas(d, "2026-12-15");
    expect(a.some((x) => x.tipo === "estoque" && x.severidade === "erro")).toBe(true);
    expect(a.some((x) => x.tipo === "saldo_cap_cliente")).toBe(true);
    expect(a.some((x) => x.tipo === "tanque")).toBe(true);
  });
});
