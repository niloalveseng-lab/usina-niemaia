import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { porCliente, porMes, precoVigente, receita, resumoDia, taxaCap, tempoCarga } from "./calculos";
import { num, dataBR } from "./format";
import type { Dados, LinhaLida, Saida } from "./tipos";
import { casarCliente, placaParecida, validarFicha } from "./validacao";

function fichaCsv(): LinhaLida[] {
  const txt = readFileSync(new URL("../../data/ficha_2026-12-16.csv", import.meta.url), "utf-8").trim().split("\n");
  const cab = txt[0].split(";");
  return txt.slice(1).map((l) => {
    const c = Object.fromEntries(l.split(";").map((v, i) => [cab[i], v]));
    return { n: +c.n, numero_nota: c.numero_nota, placa: c.placa_sugerida, hora_inicial: c.hora_inicial, hora_final: c.hora_final,
      peso_t: +c.peso_t, cliente_lido: c.cliente_lido, cliente_codigo: casarCliente(c.cliente_lido), destino: c.destino_lido,
      confianca: c.confianca as LinhaLida["confianca"], observacao: c.observacao_leitura };
  });
}
const comoSaida = (l: LinhaLida): Saida => ({ id: l.numero_nota, data: "2026-12-16", numero_nota: l.numero_nota, placa: l.placa,
  hora_inicial: l.hora_inicial, hora_final: l.hora_final, peso_t: l.peso_t, cliente_codigo: l.cliente_codigo, destino: l.destino,
  obra_destino: null, origem: "foto", status: "aprovado" });

describe("ficha 16/12/2026", () => {
  const f = fichaCsv();
  it("20 cargas, notas 1409–1428", () => {
    expect(f).toHaveLength(20);
    expect(f.map((x) => x.numero_nota)).toEqual(Array.from({ length: 20 }, (_, i) => String(1409 + i)));
  });
  it("totais por cliente", () => {
    const r = porCliente(f.map(comoSaida));
    expect(r.find((x) => x.codigo === "#02")).toMatchObject({ cargas: 12, producao_t: 220.23 });
    expect(r.find((x) => x.codigo === "#04")).toMatchObject({ cargas: 8, producao_t: 145.82 });
  });
  it("resumo do dia: produção, tempo de carga e t/h pela janela", () => {
    const r = resumoDia(f.map(comoSaida), "2026-12-16");
    expect(r.producao_t).toBe(366.05);
    expect(r.peso_medio_t).toBe(18.3);
    expect(r.janela_h).toBe(3.95); // 05:18 → 09:15
    expect(r.th_estimado).toBe(92.67);
  });
  it("validações: placas sem cadastro, carga de 3 min e nota já lançada", () => {
    const av = validarFicha(f, { pesoMin: 5, pesoMax: 40, veiculos: [{ placa: "MYW-7176", motorista: null, empresa: null }],
      notasExistentes: new Map([["1409", "16/12/2026"]]) });
    expect(av.some((a) => a.linha === 8 && a.texto.includes("3 min"))).toBe(true);
    expect(av.some((a) => a.texto.includes("já lançada"))).toBe(true);
    expect(av.some((a) => a.campo === "peso_t")).toBe(false);
  });
});

describe("fórmulas", () => {
  it("tempo de carga", () => expect(tempoCarga({ hora_inicial: "05:18", hora_final: "05:30" })).toBe(12));
  it("taxa de CAP", () => expect(taxaCap({ data: "x", usinado_t: 109.31, espurgo_t: null, CAP5070: 5.017 }, 5.1))
    .toEqual({ taxa: 4.59, desvio: -0.51 }));
  it("preço vigente e receita sem #REF!", () => {
    const precos = [{ cliente_codigo: "#02", inicio: "2026-07-01", fim: "2026-09-30", preco_t: 224.25 }];
    expect(precoVigente(precos, "#02", "2026-10-01")).toBeNull();
    const s: Saida[] = [{ ...comoSaida(fichaCsv()[0]), data: "2026-09-10", cliente_codigo: "#02" }];
    expect(receita(s, precos, "2026-09")).toEqual({ receita_rs: 4148.63, t_sem_preco: 0 });
  });
  it("sugestão de placa", () => expect(placaParecida("NQP-6677", ["NQP-6E77", "KFV-5B93"])).toBe("NQP-6E77"));
  it("formato brasileiro", () => { expect(num(25483.47)).toBe("25.483,47"); expect(dataBR("2026-12-16")).toBe("16/12/2026"); });
});

const DEMO = new URL("../../public/demo/dados.json", import.meta.url);
describe.skipIf(!existsSync(DEMO))("histórico importado (seção 2.2)", () => {
  it("1.333 cargas / 25.483,47 t e meses", () => {
    const d: Dados = JSON.parse(readFileSync(DEMO, "utf-8"));
    const m = porMes(d.saidas);
    expect(m.reduce((a, x) => a + x.cargas, 0)).toBe(1333);
    expect(Math.round(m.reduce((a, x) => a + x.producao_t, 0) * 100) / 100).toBe(25483.47);
    expect(m.find((x) => x.mes === "2026-11")).toMatchObject({ cargas: 224, producao_t: 4719.16, t_carga: 21.07 });
  });
});
