import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, beforeAll } from "vitest";
import { chaveNF, curvaSaldo, custoEntrada, difBomba, posicaoEstoque, resumoEquipamentos, tanque } from "./estoque";
import type { Dados, InsumoDia, Recebimento } from "./tipos";

const nf = (p: Partial<Recebimento>): Recebimento => ({
  id: "x", data: "2026-12-01", nf: "1", fornecedor: "F", material: "CAP5070", quantidade: 30, preco_unitario: null,
  valor_produto: null, frete_total: 0, cliente_codigo: null, origem: "manual", ...p,
});

describe("fórmulas de estoque", () => {
  it("custo da entrada = (produto + frete) ÷ quantidade; material de cliente não tem custo", () => {
    expect(custoEntrada(nf({ quantidade: 30, preco_unitario: 4000, frete_total: 3000 }))).toBe(4100);
    expect(custoEntrada(nf({ quantidade: 20, valor_produto: 80000, frete_total: 0 }))).toBe(4000);
    expect(custoEntrada(nf({ cliente_codigo: "#02", valor_produto: 80000 }))).toBeNull();
    expect(custoEntrada(nf({}))).toBeNull();
  });

  it("custo médio ponderado, dias de estoque e ruptura", () => {
    const rec = [nf({ quantidade: 30, preco_unitario: 4000 }), nf({ nf: "2", quantidade: 10, preco_unitario: 5000, data: "2026-12-02" }),
      nf({ nf: "3", quantidade: 20, cliente_codigo: "#02", data: "2026-12-03" })];
    const ins: InsumoDia[] = [1, 2, 3, 4].map((d) => ({ data: `2026-12-0${d + 3}`, usinado_t: 200, espurgo_t: null, CAP5070: 10 }));
    const p = posicaoEstoque("CAP5070", rec, ins);
    expect(p.entradas).toBe(60);
    expect(p.saidas).toBe(40);
    expect(p.saldo).toBe(20);
    expect(p.custo_medio).toBe(4250); // (30×4000 + 10×5000) ÷ 40 – CAP do cliente fora
    expect(p.valor_estoque).toBe(85000);
    expect(p.dias_estoque).toBe(2);
    expect(p.ruptura).toBe("2026-12-09");
    expect(p.entradas_cliente).toBe(20);
    expect(curvaSaldo("CAP5070", rec, ins).at(-1)?.saldo).toBe(20);
  });

  it("chave de NF repetida e conferência da bomba", () => {
    expect(chaveNF(nf({ fornecedor: " betunel " }))).toBe(chaveNF(nf({ fornecedor: "BETUNEL" })));
    expect(difBomba({ bomba_ini: 1000, bomba_fim: 1200, litros: 200 })).toBe(0);
    expect(difBomba({ bomba_ini: 1000, bomba_fim: 1210, litros: 200 })).toBe(10);
    expect(difBomba({ bomba_ini: null, bomba_fim: 1210, litros: 200 })).toBeNull();
  });

  it("equipamento: l/h para horímetro e km/l para hodômetro", () => {
    const r = resumoEquipamentos(
      [{ codigo: "G", descricao: "Gerador", proprio: true, custo_mensal: 12000, medidor: "h" },
        { codigo: "C", descricao: "Caçamba", proprio: true, custo_mensal: null, medidor: "km" }],
      [{ data: "2026-08-01", equipamento: "G", inicial: 100, final: 110, litros: 300 },
        { data: "2026-08-02", equipamento: "G", inicial: 110, final: 110, litros: null },
        { data: "2026-08-01", equipamento: "C", inicial: 5000, final: 5300, litros: 100 }]);
    expect(r[0].uso).toBe(10);
    expect(r[0].consumo).toBe(30);
    expect(r[0].dias_parados).toBe(1);
    expect(r[0].disponibilidade).toBe(50);
    expect(r[1].consumo).toBe(3);
  });
});

const demo = new URL("../../public/demo/dados.json", import.meta.url);
describe.skipIf(!existsSync(demo))("estoque e tanque com os dados da planilha UAQ.002", () => {
  // lido no beforeAll: o corpo do describe roda na coleta mesmo com skipIf, e no CI (sem a planilha) quebrava a suíte
  let d = {} as Dados;
  beforeAll(() => { d = JSON.parse(readFileSync(demo, "utf-8")) as Dados; });
  const ref: Record<string, [number, number, number]> = { // entradas, consumos, saldo (relatório de importação)
    BPF: [141000, 133334.486, 7665.514], BRITA12: [7958.419, 8686.623, -728.204], BRITA19: [3175, 2743.745, 431.255],
    CAP5070: [1127.852, 1188.146, -60.294], PO_PEDRA: [14284.659, 13910.51, 374.149], FILLER: [0, 64, -64],
  };
  it.each(Object.entries(ref))("%s bate com o importador", (cod, [e, s, saldo]) => {
    const p = posicaoEstoque(cod, d.recebimentos!, d.insumos);
    expect(p.entradas).toBeCloseTo(e, 2);
    expect(p.saidas).toBeCloseTo(s, 2);
    expect(p.saldo).toBeCloseTo(saldo, 2);
  });
  it("tanque: 60.000 l − 59.767 l = 233 l", () => {
    const t = tanque(d.entradas_combustivel!, d.abastecimentos!);
    expect([t.entradas_l, t.saidas_l, t.saldo_l]).toEqual([60000, 59767, 233]);
  });
});
