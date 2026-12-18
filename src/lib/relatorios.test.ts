import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, beforeAll } from "vitest";
import { abasRelatorio, csv, nomeAba, xlsxBlob } from "./excel";
import { boletimCliente, cbuqPorObra, custoMensal, fmt, resumoDiario, resumoMensal, textoWhatsApp, type Relatorio } from "./relatorios";
import type { Dados, Saida } from "./tipos";

const s = (p: Partial<Saida>): Saida => ({ id: p.numero_nota ?? "x", data: "2026-12-16", numero_nota: "1", placa: "AAA1A11", hora_inicial: "07:00", hora_final: "07:10",
  peso_t: 18, cliente_codigo: "#02", destino: "SOUSA/PB", obra_destino: null, origem: "manual", status: "aprovado", ...p });
const base: Dados = {
  usinas: [{ codigo: 2, nome: "APARECIDA/PB (UAQ-02)", capacidade_th: 120, status: "ativa" }],
  clientes: [{ codigo: "#02", nome: "CSR - CONSTRUTORA", e_niemaia: false }, { codigo: "#04", nome: "NIEMAIA (PREF. SOUSA/PB)", e_niemaia: true }],
  precos: [{ cliente_codigo: "#02", inicio: "2026-12-01", fim: null, preco_t: 230 }],
  veiculos: [], traco: { nome: "Faixa C", teor_cap_pct: 5.1, bpf_l_t: 7.06, tolerancia_pp: 0.3 }, tanque: { entradas_l: 0, saidas_l: 0, saldo_l: 0 },
  saidas: [
    s({ numero_nota: "101", peso_t: 18.5 }), s({ numero_nota: "102", peso_t: 17.25, cliente_codigo: "#04", hora_inicial: "08:00", hora_final: "08:12" }),
    s({ numero_nota: "103", peso_t: 20, data: "2026-12-15" }), s({ numero_nota: "104", peso_t: 9, status: "rascunho" }),
  ],
  insumos: [{ data: "2026-12-16", usinado_t: 36, espurgo_t: 0, CAP5070: 1.8, BPF: 250 }],
};

describe("relatórios", () => {
  it("resumo diário: só aprovadas do dia, totais e texto do WhatsApp", () => {
    const r = resumoDiario(base, "2026-12-16", 2);
    const tab = r.tabelas[0];
    expect(tab.total).toEqual(["Total", 2, 35.75, 100]);
    expect(r.tabelas[1].linhas.map((l) => l[0])).toEqual(["101", "102"]);
    expect(r.destaques.find((x) => x.rotulo === "Taxa de CAP")!.valor).toBe("5,00% (traço 5,10%)");
    const txt = textoWhatsApp(r);
    expect(txt).toContain("*35,75 t*");
    expect(txt).toContain("CSR - CONSTRUTORA: 1 cargas · 18,50 t");
  });
  it("boletim: valor = t × preço vigente; sem preço fica pendente", () => {
    const b = boletimCliente(base, "#02", "2026-12-01", "2026-12-31", 2);
    expect(b.tabelas[0].total![5]).toBe(38.5);
    expect(b.tabelas[0].total![7]).toBe(8855); // 38,5 × 230
    const n = boletimCliente(base, "#04", "2026-12-01", "2026-12-31", 2);
    expect(n.destaques.at(-1)!.valor).toBe("[a preencher]");
  });
  it("CBUQ por obra: só clientes NIEMAIA, obra vazia vira [a definir]", () => {
    const o = cbuqPorObra(base, "2026-12-01", "2026-12-31", 2);
    expect(o.tabelas[0].linhas).toEqual([["dez/26", "[a definir]", "NIEMAIA (PREF. SOUSA/PB)", "SOUSA/PB", 1, 17.25]]);
  });
  it("formatação pt-BR", () => {
    expect(fmt(1234.5, "brl")).toBe("R$ 1.234,50");
    expect(fmt("2026-12-16", "data")).toBe("16/12/2026");
    expect(fmt(null, "num")).toBe("—");
  });
});

describe("exportação", () => {
  const r = resumoDiario(base, "2026-12-16", 2);
  it("abas: Resumo + uma por tabela, nomes válidos e únicos", () => {
    const abas = abasRelatorio(r) as unknown as { sheet: string; data: unknown[][] }[];
    expect(abas.map((a) => a.sheet)).toEqual(["Resumo", "Por cliente", "Cargas do dia", "Insumos e estoque"]);
    const u = new Set<string>();
    expect(nomeAba("a/b:c?".repeat(10), u).length).toBeLessThanOrEqual(31);
    expect(nomeAba("X", u)).toBe("X"); expect(nomeAba("X", u)).toBe("X 2");
    const cargas = abas[2].data[1] as { value: unknown; format?: string }[];
    expect(cargas[7]).toMatchObject({ value: 18.5, format: "#,##0.00" });
  });
  it("gera um .xlsx válido (zip PK)", async () => {
    const blob = await xlsxBlob(r);
    const b = new Uint8Array(await blob.arrayBuffer());
    expect(b.length).toBeGreaterThan(2000);
    expect([b[0], b[1]]).toEqual([0x50, 0x4b]);
  });
  it("CSV com ; e vírgula decimal", () => {
    const c = csv(r.tabelas[0]);
    expect(c.startsWith("﻿Cliente;Cargas;t;% do dia")).toBe(true);
    expect(c).toContain("CSR - CONSTRUTORA;1;18,5;");
  });
});

const demo = new URL("../../public/demo/dados.json", import.meta.url);
describe.skipIf(!existsSync(demo))("relatórios com os dados da UAQ.002", () => {
  // lido no beforeAll: o corpo do describe roda na coleta mesmo com skipIf, e no CI (sem a planilha) quebrava a suíte
  let d = {} as Dados;
  beforeAll(() => { d = JSON.parse(readFileSync(demo, "utf-8")) as Dados; });
  const tot = (r: Relatorio, i = 0) => r.tabelas[i].total!;
  it("resumo mensal de out/26 = 5.482,47 t", () => expect(tot(resumoMensal(d, "2026-10", 2))[2]).toBeCloseTo(5482.47, 2));
  it("custo mensal soma os meses do financeiro", () => {
    const c = custoMensal(d, 2);
    expect(tot(c)[1]).toBeCloseTo(25483.47, 2);
    expect(c.tabelas[0].linhas[0][7]).toBeCloseTo(679419.19, 0);
  });
  it("boletim CSR jul–set/26 tem valor (preço R$ 224,25/t)", () => {
    const b = boletimCliente(d, "#02", "2026-07-01", "2026-09-30", 2);
    expect(b.notas.some((n) => n.includes("sem preço"))).toBe(false);
    expect(tot(b)[7]).toBeCloseTo((tot(b)[5] as number) * 224.25, 0);
  });
  it("CBUQ das obras NIEMAIA = #04 + #06 (4.917,94 t)", () => expect(tot(cbuqPorObra(d, "2026-07-01", "2026-12-31", 2))[5]).toBeCloseTo(4870.28 + 47.66, 2));
});
