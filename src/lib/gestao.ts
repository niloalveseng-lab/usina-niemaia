// Fase 4 – traço, conta de CAP, planejamento/suprimentos, financeiro e alertas (espelham as views do banco).
import { precoVigente } from "./calculos";
import { MATERIAIS_CONSUMO, type CodConsumo, custoEntrada, difBomba, posicaoEstoque, tanque } from "./estoque";
import type { Config, Dados, Planejamento, Saida } from "./tipos";

export const CONFIG_PADRAO: Config = {
  carreta_cap_t: 37, carreta_bpf_l: 15000, carrada_agregado_t: 16, peso_min_t: 5, peso_max_t: 40, dias_estoque_alerta: 5, saldo_min_tanque_l: null,
};
const cfg = (d: Dados): Config => ({ ...CONFIG_PADRAO, ...(d.config ?? {}) });
const aprovadas = (d: Dados) => d.saidas.filter((s) => s.status === "aprovado");
const diasNoMes = (mes: string) => new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0).getDate();

// ------------------------------------------------------------------ taxa de CAP
/** Taxa média real de CAP = Σ consumo CAP ÷ Σ usinado (dias com leitura de CAP); opcionalmente só um mês */
export function taxaCapReal(d: Dados, mes?: string): number | null {
  let cap = 0, us = 0;
  for (const i of d.insumos) {
    if (mes && !i.data.startsWith(mes)) continue;
    if (i.CAP5070 && i.usinado_t) { cap += i.CAP5070; us += i.usinado_t; }
  }
  return us ? (100 * cap) / us : null;
}

// ------------------------------------------------------------------ traço
export function custoTraco(d: Dados) {
  const receb = d.recebimentos ?? [];
  const linhas = (d.traco_componentes ?? []).map((c) => {
    const medio = posicaoEstoque(c.material, receb, d.insumos).custo_medio;
    const cad = d.precos_material?.find((p) => p.material === c.material)?.preco_un ?? null;
    const un = c.material === "FILLER" ? 1000 / 25 : 1; // filler: preço por saco de 25 kg → t
    return { ...c, custo_medio: medio, preco_cadastro: cad,
      rs_t_medio: medio !== null ? c.consumo_t_t * medio * un : null, rs_t_cadastro: cad !== null ? c.consumo_t_t * cad * un : null };
  });
  const bpfMedio = posicaoEstoque("BPF", receb, d.insumos).custo_medio;
  const bpfCad = d.precos_material?.find((p) => p.material === "BPF")?.preco_un ?? null;
  const diesel = tanque(d.entradas_combustivel ?? [], []).preco_medio;
  const extras = [
    { componente: "BPF (queima)", consumo: `${d.traco.bpf_l_t} l/t`, rs_t_medio: bpfMedio !== null ? d.traco.bpf_l_t * bpfMedio : null, rs_t_cadastro: bpfCad !== null ? d.traco.bpf_l_t * bpfCad : null },
    { componente: "Diesel (usina)", consumo: `${d.traco_extra?.diesel_l_t ?? 0} l/t`, rs_t_medio: diesel !== null ? (d.traco_extra?.diesel_l_t ?? 0) * diesel : null,
      rs_t_cadastro: (d.traco_extra?.diesel_l_t ?? 0) * (d.precos_material?.find((p) => p.material === "DIESEL")?.preco_un ?? 0) },
  ];
  const soma = (k: "rs_t_medio" | "rs_t_cadastro") => [...linhas, ...extras].reduce((a, x) => a + (x[k] ?? 0), 0);
  return { linhas, extras, total_medio: soma("rs_t_medio"), total_cadastro: soma("rs_t_cadastro") };
}

/** Consumo real t/t de cada agregado no período × traço */
export function realXTraco(d: Dados, mes?: string) {
  const ins = d.insumos.filter((i) => !mes || i.data.startsWith(mes));
  return (d.traco_componentes ?? []).map((c) => {
    let q = 0, us = 0;
    for (const i of ins) { const v = i[c.material as CodConsumo]; if (v && i.usinado_t) { q += v; us += i.usinado_t; } }
    const fator = c.material === "FILLER" ? 25 / 1000 : 1; // sacos → t
    const real = us ? (q * fator) / us : null;
    return { material: c.material, componente: c.componente, traco: c.consumo_t_t, real, desvio_pct: real !== null ? (100 * (real - c.consumo_t_t)) / c.consumo_t_t : null };
  });
}

// ------------------------------------------------------------------ conta de CAP do cliente
export function contaCap(d: Dados, taxaPct: number) {
  const nfs = (d.recebimentos ?? []).filter((r) => r.material === "CAP5070" && r.cliente_codigo);
  const clientes = [...new Set([...nfs.map((r) => r.cliente_codigo!), ...(d.conta_cap ?? []).map((c) => c.cliente_codigo)])];
  return clientes.map((c) => {
    const cbuq = aprovadas(d).filter((s) => s.cliente_codigo === c).reduce((a, s) => a + s.peso_t, 0);
    const consumido = (cbuq * taxaPct) / 100;
    const pelasNfs = nfs.filter((r) => r.cliente_codigo === c);
    const cc = (d.conta_cap ?? []).filter((x) => x.cliente_codigo === c);
    const fornNf = pelasNfs.reduce((a, r) => a + r.quantidade, 0);
    const fornCc = cc.reduce((a, r) => a + r.cap_t, 0);
    return { cliente: c, cbuq_t: cbuq, consumido_t: consumido, nfs: pelasNfs.length, fornecido_nf_t: fornNf, saldo_nf_t: fornNf - consumido,
      lancamentos_cc: cc.length, fornecido_cc_t: fornCc, saldo_cc_t: cc.length ? fornCc - consumido : null };
  }).sort((a, b) => b.cbuq_t - a.cbuq_t);
}

/** Fornecido por cliente (t) e contrato */
export function porClienteTotal(d: Dados) {
  const m = new Map<string, { t: number; cargas: number; primeira: string; ultima: string }>();
  for (const s of aprovadas(d)) {
    const k = s.cliente_codigo ?? "[sem cliente]";
    const x = m.get(k) ?? { t: 0, cargas: 0, primeira: s.data, ultima: s.data };
    x.t += s.peso_t; x.cargas++; if (s.data < x.primeira) x.primeira = s.data; if (s.data > x.ultima) x.ultima = s.data;
    m.set(k, x);
  }
  return m;
}

// ------------------------------------------------------------------ planejamento e suprimentos
export function previstoMes(plan: Planejamento[], mes: string) {
  return plan.filter((p) => p.mes === mes);
}

/** Dias de trabalho (seg–sáb) do mês */
export function diasUteis(mes: string): string[] {
  const n = diasNoMes(mes), out: string[] = [];
  for (let i = 1; i <= n; i++) {
    const dia = `${mes}-${String(i).padStart(2, "0")}`;
    if (new Date(`${dia}T12:00:00`).getDay() !== 0) out.push(dia);
  }
  return out;
}

/** Curva acumulada previsto (distribuído por igual nos dias seg–sáb) × produzido */
export function curvaPrevisto(saidas: Saida[], previsto_t: number, mes: string, cliente?: string) {
  const dias = diasUteis(mes);
  const porDia = previsto_t / (dias.length || 1);
  const prod = new Map<string, number>();
  for (const s of saidas) if (s.status === "aprovado" && s.data.startsWith(mes) && (!cliente || s.cliente_codigo === cliente)) prod.set(s.data, (prod.get(s.data) ?? 0) + s.peso_t);
  let ap = 0, aq = 0;
  const todos = Array.from({ length: diasNoMes(mes) }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
  return todos.map((dia) => {
    if (dias.includes(dia)) ap += porDia;
    aq += prod.get(dia) ?? 0;
    return { data: dia, dia: dia.slice(8), previsto: ap, produzido: aq, produzido_dia: prod.get(dia) ?? 0 };
  });
}

/** Necessidade de suprimentos para t a usinar, comparada ao estoque atual */
export function suprimentos(d: Dados, t: number) {
  const c = cfg(d);
  const receb = d.recebimentos ?? [];
  const saldo = (m: string) => Math.max(0, posicaoEstoque(m, receb, d.insumos).saldo);
  const itens: { material: string; nome: string; unidade: string; necessidade: number; saldo: number; comprar: number; transporte: string }[] = [];
  const add = (material: string, nome: string, unidade: string, necessidade: number, cap: number | null, rotulo: string) => {
    const s = saldo(material), comprar = Math.max(0, necessidade - s);
    itens.push({ material, nome, unidade, necessidade, saldo: s, comprar,
      transporte: cap ? `${Math.ceil(comprar / cap)} ${rotulo} (${cap.toLocaleString("pt-BR")} ${unidade})` : `capacidade [a preencher]` });
  };
  add("CAP5070", "CAP 50/70", "t", (t * d.traco.teor_cap_pct) / 100, c.carreta_cap_t, "carreta(s)");
  add("BPF", "BPF", "l", t * d.traco.bpf_l_t, c.carreta_bpf_l, "carreta(s)");
  for (const tc of (d.traco_componentes ?? []).filter((x) => x.material !== "CAP5070")) {
    if (tc.material === "FILLER") add("FILLER", tc.componente, "sc", (t * tc.consumo_t_t * 1000) / 25, null, "");
    else add(tc.material, tc.componente, "t", t * tc.consumo_t_t, c.carrada_agregado_t, "carrada(s)");
  }
  return itens;
}

// ------------------------------------------------------------------ financeiro
export interface FinMes {
  mes: string; producao_t: number; receita_rs: number; t_sem_preco: number;
  insumos_rs: number; deducao_cap_rs: number; diesel_rs: number; equipamentos_rs: number; fixos_rs: number;
  custo_total_rs: number; custo_rs_t: number | null; margem_rs: number | null; margem_pct: number | null; fator: number;
}

export function financeiro(d: Dados): FinMes[] {
  const sa = aprovadas(d);
  if (!sa.length) return [];
  const meses = [...new Set(sa.map((s) => s.data.slice(0, 7)))].sort();
  const inicio = sa.map((s) => s.data).sort()[0];
  const receb = d.recebimentos ?? [];
  const custoMedio = Object.fromEntries(MATERIAIS_CONSUMO.map((m) => [m, posicaoEstoque(m, receb, d.insumos).custo_medio ?? 0]));
  const clientesCap = new Set([...receb.filter((r) => r.material === "CAP5070" && r.cliente_codigo).map((r) => r.cliente_codigo!), ...(d.conta_cap ?? []).map((c) => c.cliente_codigo)]);
  const precoDiesel = tanque(d.entradas_combustivel ?? [], []).preco_medio ?? 0;
  const fixosMes = (d.custos_fixos ?? []).reduce((a, f) => a + f.valor_mensal, 0);
  const equipMes = d.custo_equipamentos_mensal ?? 0;
  return meses.map((mes) => {
    const doMes = sa.filter((s) => s.data.startsWith(mes));
    const producao_t = doMes.reduce((a, s) => a + s.peso_t, 0);
    let receita_rs = 0, t_sem_preco = 0;
    for (const s of doMes) { const p = precoVigente(d.precos, s.cliente_codigo, s.data); if (p === null) t_sem_preco += s.peso_t; else receita_rs += s.peso_t * p; }
    const insumos_rs = d.insumos.filter((i) => i.data.startsWith(mes))
      .reduce((a, i) => a + MATERIAIS_CONSUMO.reduce((b, m) => b + (i[m] ?? 0) * custoMedio[m], 0), 0);
    const taxa = (taxaCapReal(d, mes) ?? 0) / 100;
    const tCli = doMes.filter((s) => s.cliente_codigo && clientesCap.has(s.cliente_codigo)).reduce((a, s) => a + s.peso_t, 0);
    const deducao_cap_rs = tCli * taxa * custoMedio.CAP5070;
    const litros = (d.abastecimentos ?? []).filter((a) => a.data.startsWith(mes) && (!a.obra || a.obra.toUpperCase().includes("USINA"))).reduce((x, a) => x + a.litros, 0);
    const diesel_rs = litros * precoDiesel;
    const n = diasNoMes(mes);
    const dia1 = inicio.startsWith(mes) ? +inicio.slice(8, 10) : 1;
    const fator = Math.min(1, Math.max(0, (n - dia1 + 1) / n));
    const equipamentos_rs = equipMes * fator, fixos_rs = fixosMes * fator;
    const custo_total_rs = insumos_rs - deducao_cap_rs + diesel_rs + equipamentos_rs + fixos_rs;
    const completo = t_sem_preco < 0.005;
    return { mes, producao_t, receita_rs, t_sem_preco, insumos_rs, deducao_cap_rs, diesel_rs, equipamentos_rs, fixos_rs, custo_total_rs,
      custo_rs_t: producao_t ? custo_total_rs / producao_t : null,
      margem_rs: completo ? receita_rs - custo_total_rs : null,
      margem_pct: completo && receita_rs ? (100 * (receita_rs - custo_total_rs)) / receita_rs : null, fator };
  });
}

/** Receita por cliente no mês */
export function receitaClientes(d: Dados, mes: string) {
  const m = new Map<string, { cliente: string; t: number; rs: number; sem: number; preco: number | null }>();
  for (const s of aprovadas(d).filter((x) => x.data.startsWith(mes))) {
    const k = s.cliente_codigo ?? "[sem cliente]";
    const p = precoVigente(d.precos, s.cliente_codigo, s.data);
    const x = m.get(k) ?? { cliente: k, t: 0, rs: 0, sem: 0, preco: p };
    x.t += s.peso_t; if (p === null) x.sem += s.peso_t; else x.rs += s.peso_t * p;
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.t - a.t);
}

// ------------------------------------------------------------------ alertas
export type Severidade = "erro" | "alerta" | "info";
export interface Alerta { tipo: string; severidade: Severidade; data: string | null; texto: string; rota: string }

export function alertas(d: Dados, ref: string): Alerta[] {
  const c = cfg(d);
  const out: Alerta[] = [];
  const mes = ref.slice(0, 7);
  const tol = d.traco.tolerancia_pp, teor = d.traco.teor_cap_pct;
  // taxa de CAP do dia fora da tolerância (mês da data de referência)
  for (const i of d.insumos.filter((x) => x.data.startsWith(mes) && x.data <= ref)) {
    if (!i.CAP5070 || !i.usinado_t) continue;
    const t = (100 * i.CAP5070) / i.usinado_t;
    if (Math.abs(t - teor) > tol) out.push({ tipo: "taxa_cap", severidade: "alerta", data: i.data, rota: "/producao",
      texto: `Taxa de CAP ${t.toFixed(2).replace(".", ",")}% × traço ${String(teor).replace(".", ",")}% (desvio ${(t - teor).toFixed(2).replace(".", ",")} p.p.)` });
  }
  // estoque
  for (const m of MATERIAIS_CONSUMO) {
    const p = posicaoEstoque(m, d.recebimentos ?? [], d.insumos, ref);
    const nome = d.materiais?.find((x) => x.codigo === m)?.nome ?? m;
    if (p.saldo < -0.01) out.push({ tipo: "estoque", severidade: "erro", data: null, rota: "/estoque", texto: `${nome} com saldo negativo: falta NF ou inventário` });
    else if (p.dias_estoque !== null && p.dias_estoque < c.dias_estoque_alerta) out.push({ tipo: "estoque", severidade: "alerta", data: null, rota: "/estoque", texto: `${nome}: ${p.dias_estoque.toFixed(1).replace(".", ",")} dias de estoque` });
  }
  // tanque
  const tq = tanque(d.entradas_combustivel ?? [], d.abastecimentos ?? [], ref);
  const minTq = c.saldo_min_tanque_l ?? 1000;
  if (tq.saldo_l < minTq) out.push({ tipo: "tanque", severidade: "alerta", data: null, rota: "/combustivel", texto: `Tanque de diesel com ${Math.round(tq.saldo_l).toLocaleString("pt-BR")} l (mínimo ${c.saldo_min_tanque_l === null ? "provisório " : ""}${minTq.toLocaleString("pt-BR")} l)` });
  // bomba divergente
  const div = (d.abastecimentos ?? []).filter((a) => a.data.startsWith(mes) && (difBomba(a) ?? 0) !== 0).length;
  if (div) out.push({ tipo: "bomba", severidade: "alerta", data: null, rota: "/combustivel", texto: `${div} abastecimento(s) com bomba diferente dos litros no mês` });
  // cargas: peso fora da faixa, notas repetidas e saltos (mês)
  const sm = aprovadas(d).filter((s) => s.data.startsWith(mes) && s.data <= ref);
  for (const s of sm) if (s.peso_t < c.peso_min_t || s.peso_t > c.peso_max_t)
    out.push({ tipo: "peso", severidade: "alerta", data: s.data, rota: "/expedicao", texto: `Nota ${s.numero_nota} com ${String(s.peso_t).replace(".", ",")} t (faixa ${c.peso_min_t}–${c.peso_max_t} t)` });
  const vistas = new Map<string, number>();
  for (const s of d.saidas) vistas.set(s.numero_nota, (vistas.get(s.numero_nota) ?? 0) + 1);
  for (const [n, k] of vistas) if (k > 1) out.push({ tipo: "nota_repetida", severidade: "erro", data: null, rota: "/expedicao", texto: `Nota ${n} lançada ${k} vezes` });
  const porDia = new Map<string, number[]>();
  for (const s of sm) if (/^\d+$/.test(s.numero_nota)) porDia.set(s.data, [...(porDia.get(s.data) ?? []), +s.numero_nota]);
  for (const [dia, ns] of porDia) {
    ns.sort((a, b) => a - b);
    for (let i = 1; i < ns.length; i++) if (ns[i] - ns[i - 1] > 1)
      out.push({ tipo: "nota_sequencia", severidade: "alerta", data: dia, rota: "/expedicao", texto: `Salto de numeração: nota ${ns[i]} depois da ${ns[i - 1]}` });
  }
  // saldo de CAP de cliente negativo (pelas NFs, taxa real)
  const taxa = taxaCapReal(d) ?? teor;
  for (const x of contaCap(d, taxa)) if (x.saldo_nf_t < 0) {
    const nome = d.clientes.find((k) => k.codigo === x.cliente)?.nome ?? x.cliente;
    out.push({ tipo: "saldo_cap_cliente", severidade: "erro", data: null, rota: "/clientes", texto: `${nome}: saldo de CAP ${x.saldo_nf_t.toFixed(2).replace(".", ",")} t` });
  }
  // dia útil sem lançamento (mês, até a data de referência)
  const comSaida = new Set(sm.map((s) => s.data));
  const ini = d.saidas.map((s) => s.data).sort()[0] ?? ref;
  for (const dia of diasUteis(mes)) if (dia <= ref && dia >= ini && !comSaida.has(dia))
    out.push({ tipo: "dia_sem_lancamento", severidade: "info", data: dia, rota: "/expedicao", texto: "Dia útil sem saída de CBUQ lançada" });
  const ordem: Record<Severidade, number> = { erro: 0, alerta: 1, info: 2 };
  return out.sort((a, b) => ordem[a.severidade] - ordem[b.severidade] || (b.data ?? "").localeCompare(a.data ?? ""));
}

export { custoEntrada };
