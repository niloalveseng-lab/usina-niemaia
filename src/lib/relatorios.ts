// Fase 5 – relatórios: resumo diário (WhatsApp), resumo mensal (padrão da aba RESUMO MENSAL),
// boletim por cliente (faturamento), CBUQ por obra NIEMAIA e custo mensal da usina.
// Cada relatório vira um modelo de tabelas que alimenta a folha A4 (PDF pela impressão) e o Excel.
import { daUsina, porCliente, porDia, precoVigente, resumoDia, taxaCap, tempoCarga } from "./calculos";
import { MATERIAIS_CONSUMO, posicaoEstoque } from "./estoque";
import { arred, brl, dataBR, mesBR, num } from "./format";
import { alertas, financeiro, taxaCapReal } from "./gestao";
import type { Dados, Saida } from "./tipos";

export type TipoCol = "texto" | "int" | "num" | "num3" | "brl" | "pct" | "data";
export interface Coluna { rotulo: string; tipo: TipoCol; largura?: number }
export type Celula = string | number | null;
export interface Tabela { titulo: string; colunas: Coluna[]; linhas: Celula[][]; total?: Celula[] }
export interface Destaque { rotulo: string; valor: string }
export interface Relatorio {
  id: string; titulo: string; subtitulo: string; arquivo: string;
  destaques: Destaque[]; tabelas: Tabela[]; notas: string[];
}

export const PENDENTE = "[a preencher]";
const UNIDADE: Record<string, string> = { CAP5070: "t", BPF: "l", BRITA19: "t", BRITA12: "t", PO_PEDRA: "t", FILLER: "sc" };
const nomeCli = (d: Dados) => { const m = new Map(d.clientes.map((c) => [c.codigo, c.nome])); return (c: string | null) => (c ? m.get(c) ?? c : "[sem cliente]"); };
const nomeMat = (d: Dados, m: string) => d.materiais?.find((x) => x.codigo === m)?.nome ?? m;
const nomeUsina = (d: Dados, u: number | "todas") => (u === "todas" ? "Todas as usinas" : d.usinas.find((x) => x.codigo === u)?.nome ?? `Usina ${u}`);
const aprovadas = (d: Dados, u: number | "todas") => d.saidas.filter((s) => s.status === "aprovado").filter(daUsina(u));
const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ultimoDia = (mes: string) => `${mes}-${String(new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0).getDate()).padStart(2, "0")}`;

/** Valor formatado para tela/PDF (o Excel recebe o número cru) */
export function fmt(v: Celula, tipo: TipoCol): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string") return tipo === "data" && /^\d{4}-\d{2}-\d{2}/.test(v) ? dataBR(v) : v;
  switch (tipo) {
    case "int": return num(v, 0);
    case "num3": return num(v, 3);
    case "brl": return brl(v);
    case "pct": return `${num(v, 2)}%`;
    default: return num(v, 2);
  }
}

// ------------------------------------------------------------------ 1. resumo diário
export function resumoDiario(d: Dados, data: string, usina: number | "todas"): Relatorio {
  const sa = aprovadas(d, usina);
  const r = resumoDia(sa, data);
  const nome = nomeCli(d);
  const mes = data.slice(0, 7);
  const acumMes = porDia(sa, mes).filter((x) => x.data <= data).at(-1)?.acumulado_t ?? 0;
  const ins = d.insumos.find((i) => i.data === data);
  const tc = ins ? taxaCap(ins, d.traco.teor_cap_pct) : null;
  const bpf = ins?.BPF && ins.usinado_t ? ins.BPF / ins.usinado_t : null;
  const doDia = sa.filter((s) => s.data === data).sort((a, b) => (a.hora_inicial ?? "").localeCompare(b.hora_inicial ?? "") || a.numero_nota.localeCompare(b.numero_nota));
  const cli = porCliente(sa, (s) => s.data === data);
  const est = (["CAP5070", "BPF"] as const).map((m) => ({ m, p: posicaoEstoque(m, d.recebimentos ?? [], d.insumos, data) }));
  const al = alertas(d, data).filter((a) => a.severidade !== "info" && (a.data === null || a.data === data));
  return {
    id: "diario", titulo: `Resumo diário · ${dataBR(data)}`, subtitulo: nomeUsina(d, usina), arquivo: `resumo-diario-${data}`,
    destaques: [
      { rotulo: "Produção do dia", valor: `${num(r.producao_t)} t` },
      { rotulo: "Cargas", valor: num(r.cargas, 0) },
      { rotulo: "t/carga", valor: r.peso_medio_t === null ? "—" : `${num(r.peso_medio_t)} t` },
      { rotulo: "Ritmo estimado", valor: r.th_estimado === null ? "—" : `${num(r.th_estimado, 1)} t/h` },
      { rotulo: "Taxa de CAP", valor: tc ? `${num(tc.taxa)}% (traço ${num(d.traco.teor_cap_pct)}%)` : "—" },
      { rotulo: `Acumulado ${mesBR(mes)}`, valor: `${num(acumMes)} t` },
    ],
    tabelas: [
      { titulo: "Por cliente", colunas: [{ rotulo: "Cliente", tipo: "texto", largura: 34 }, { rotulo: "Cargas", tipo: "int" }, { rotulo: "t", tipo: "num" }, { rotulo: "% do dia", tipo: "pct" }],
        linhas: cli.map((c) => [nome(c.codigo === "?" ? null : c.codigo), c.cargas, c.producao_t, r.producao_t ? arred((100 * c.producao_t) / r.producao_t) : null]),
        total: ["Total", r.cargas, r.producao_t, r.cargas ? 100 : null] },
      { titulo: "Cargas do dia", colunas: [{ rotulo: "Nota", tipo: "texto" }, { rotulo: "Placa", tipo: "texto" }, { rotulo: "Início", tipo: "texto" }, { rotulo: "Fim", tipo: "texto" },
          { rotulo: "Min", tipo: "int" }, { rotulo: "Cliente", tipo: "texto", largura: 30 }, { rotulo: "Destino", tipo: "texto", largura: 18 }, { rotulo: "Peso (t)", tipo: "num" }],
        linhas: doDia.map((s) => [s.numero_nota, s.placa, s.hora_inicial, s.hora_final, tempoCarga(s), nome(s.cliente_codigo), s.destino, s.peso_t]),
        total: ["Total", null, null, null, null, null, null, r.producao_t] },
      { titulo: "Insumos e estoque", colunas: [{ rotulo: "Item", tipo: "texto", largura: 28 }, { rotulo: "Valor", tipo: "num" }, { rotulo: "Unidade", tipo: "texto" }],
        linhas: [
          ["Usinado (controle de insumos)", ins?.usinado_t ?? null, "t"],
          ["CAP 50/70 consumido", ins?.CAP5070 ?? null, "t"],
          ["BPF por tonelada", bpf === null ? null : arred(bpf), "l/t"],
          ...est.map(({ m, p }) => [`Saldo ${nomeMat(d, m)}`, arred(p.saldo), UNIDADE[m]] as Celula[]),
          ...est.map(({ m, p }) => [`Dias de estoque ${nomeMat(d, m)}`, p.saldo < 0 ? null : p.dias_estoque === null ? null : arred(p.dias_estoque, 1), "dias"] as Celula[]),
        ] },
    ],
    notas: al.length ? al.slice(0, 8).map((a) => `Alerta: ${a.texto}`) : ["Sem alertas para o dia."],
  };
}

/** Texto curto para colar no WhatsApp (negrito com *) */
export function textoWhatsApp(rel: Relatorio): string {
  const cli = rel.tabelas[0];
  const linhas = [
    `*USINA NIEMAIA · ${rel.subtitulo}*`, `*${rel.titulo}*`, "",
    ...rel.destaques.map((x) => `• ${x.rotulo}: *${x.valor}*`), "", "*Por cliente*",
    ...cli.linhas.map((l) => `• ${l[0]}: ${fmt(l[1], "int")} cargas · ${fmt(l[2], "num")} t`),
    "", ...rel.notas.map((n) => `⚠ ${n.replace(/^Alerta: /, "")}`),
  ];
  return linhas.join("\n").replace(/⚠ Sem alertas para o dia\./, "Sem alertas para o dia.").trim();
}

// ------------------------------------------------------------------ 2. resumo mensal
export function resumoMensal(d: Dados, mes: string, usina: number | "todas"): Relatorio {
  const sa = aprovadas(d, usina);
  const nome = nomeCli(d);
  const dias = porDia(sa, mes);
  const prod = dias.at(-1)?.acumulado_t ?? 0;
  const cargas = soma(dias.map((x) => x.cargas));
  const ins = d.insumos.filter((i) => i.data.startsWith(mes));
  const usinado = soma(ins.map((i) => i.usinado_t ?? 0));
  const taxa = taxaCapReal(d, mes);
  const fin = financeiro({ ...d, saidas: d.saidas.filter(daUsina(usina)) }).find((f) => f.mes === mes);
  const fim = ultimoDia(mes);
  const cli = porCliente(sa, (s) => s.data.startsWith(mes));
  const insDia = new Map(ins.map((i) => [i.data, i]));
  const consumo = MATERIAIS_CONSUMO.map((m) => {
    const q = soma(ins.map((i) => i[m] ?? 0));
    const p = posicaoEstoque(m, d.recebimentos ?? [], d.insumos, fim);
    return [nomeMat(d, m), arred(q, 2), UNIDADE[m], usinado && q ? arred(q / usinado, m === "BPF" ? 2 : 4) : null, arred(p.saldo), p.custo_medio === null ? null : arred(p.custo_medio)] as Celula[];
  });
  return {
    id: "mensal", titulo: `Resumo mensal · ${mesBR(mes)}`, subtitulo: nomeUsina(d, usina), arquivo: `resumo-mensal-${mes}`,
    destaques: [
      { rotulo: "Produção expedida", valor: `${num(prod)} t` },
      { rotulo: "Cargas", valor: num(cargas, 0) },
      { rotulo: "Dias com produção", valor: num(dias.length, 0) },
      { rotulo: "Taxa de CAP real", valor: taxa === null ? "—" : `${num(taxa)}%` },
      { rotulo: "Custo por tonelada", valor: fin?.custo_rs_t == null ? "—" : `${brl(fin.custo_rs_t)}/t` },
      { rotulo: "Margem", valor: fin?.margem_rs == null ? PENDENTE : brl(fin.margem_rs) },
    ],
    tabelas: [
      { titulo: "Cargas e toneladas por cliente", colunas: [{ rotulo: "Cliente", tipo: "texto", largura: 34 }, { rotulo: "Cargas", tipo: "int" }, { rotulo: "t", tipo: "num" }, { rotulo: "%", tipo: "pct" }],
        linhas: cli.map((c) => [nome(c.codigo === "?" ? null : c.codigo), c.cargas, c.producao_t, prod ? arred((100 * c.producao_t) / prod) : null]),
        total: ["Total", cargas, prod, prod ? 100 : null] },
      { titulo: "Produção por dia", colunas: [{ rotulo: "Data", tipo: "data" }, { rotulo: "Cargas", tipo: "int" }, { rotulo: "Expedido (t)", tipo: "num" }, { rotulo: "Acumulado (t)", tipo: "num" },
          { rotulo: "Usinado (t)", tipo: "num" }, { rotulo: "CAP (t)", tipo: "num" }, { rotulo: "Taxa CAP", tipo: "pct" }],
        linhas: dias.map((x) => { const i = insDia.get(x.data); const t = i ? taxaCap(i, d.traco.teor_cap_pct) : null;
          return [x.data, x.cargas, x.producao_t, x.acumulado_t, i?.usinado_t ?? null, i?.CAP5070 ?? null, t?.taxa ?? null]; }),
        total: ["Total", cargas, prod, null, arred(usinado), arred(soma(ins.map((i) => i.CAP5070 ?? 0))), taxa === null ? null : arred(taxa)] },
      { titulo: `Consumo de insumos e estoque em ${dataBR(fim)}`, colunas: [{ rotulo: "Material", tipo: "texto", largura: 28 }, { rotulo: "Consumo", tipo: "num" }, { rotulo: "Un.", tipo: "texto" },
          { rotulo: "Por t usinada", tipo: "num3" }, { rotulo: "Saldo", tipo: "num" }, { rotulo: "Custo médio (R$/un)", tipo: "brl" }],
        linhas: consumo },
      ...(fin ? [{ titulo: "Receita e custo", colunas: [{ rotulo: "Item", tipo: "texto", largura: 34 } as Coluna, { rotulo: "R$", tipo: "brl" } as Coluna, { rotulo: "R$/t", tipo: "brl" } as Coluna],
        linhas: ([
          ["Receita", fin.receita_rs], ["Insumos (consumo × custo médio)", fin.insumos_rs], ["(−) CAP fornecido por cliente", -fin.deducao_cap_rs],
          ["Diesel da usina", fin.diesel_rs], ["Equipamentos", fin.equipamentos_rs], ["Equipe, alimentação e alojamento", fin.fixos_rs],
          ["Custo total", fin.custo_total_rs], ["Margem", fin.margem_rs],
        ] as [string, number | null][]).map(([k, v]) => [k, v === null ? null : arred(v), v === null || !fin.producao_t ? null : arred(v / fin.producao_t)]) }] : []),
    ],
    notas: [
      ...(fin && fin.t_sem_preco > 0.005 ? [`${num(fin.t_sem_preco)} t sem preço cadastrado: receita parcial e margem ${PENDENTE}.`] : []),
      ...(fin && fin.fator < 1 ? [`Custos fixos e de equipamentos proporcionais a ${num(fin.fator * 100, 1)}% do mês (início da operação).`] : []),
      "Saldo negativo de estoque indica NF ou inventário inicial faltando.",
    ],
  };
}

// ------------------------------------------------------------------ 3. boletim por cliente
export function boletimCliente(d: Dados, cliente: string, inicio: string, fim: string, usina: number | "todas"): Relatorio {
  const sa = aprovadas(d, usina).filter((s) => s.cliente_codigo === cliente && s.data >= inicio && s.data <= fim)
    .sort((a, b) => a.data.localeCompare(b.data) || a.numero_nota.localeCompare(b.numero_nota));
  const linhas = sa.map((s) => { const p = precoVigente(d.precos, s.cliente_codigo, s.data); return { s, p, v: p === null ? null : arred(s.peso_t * p) }; });
  const t = arred(soma(sa.map((s) => s.peso_t)));
  const semPreco = arred(soma(linhas.filter((l) => l.p === null).map((l) => l.s.peso_t)));
  const valor = arred(soma(linhas.map((l) => l.v ?? 0)));
  const precos = [...new Set(linhas.map((l) => l.p))];
  return {
    id: "boletim", titulo: `Boletim de fornecimento · ${nomeCli(d)(cliente)}`, subtitulo: `${nomeUsina(d, usina)} · ${dataBR(inicio)} a ${dataBR(fim)}`,
    arquivo: `boletim-${cliente.replace("#", "")}-${inicio}-a-${fim}`,
    destaques: [
      { rotulo: "Cargas", valor: num(sa.length, 0) },
      { rotulo: "Toneladas", valor: `${num(t)} t` },
      { rotulo: "Preço", valor: precos.length === 1 ? (precos[0] === null ? PENDENTE : `${brl(precos[0])}/t`) : "por vigência" },
      { rotulo: "Valor a faturar", valor: semPreco > 0 ? (valor ? `${brl(valor)} (parcial)` : PENDENTE) : brl(valor) },
    ],
    tabelas: [{
      titulo: "Notas de saída", colunas: [{ rotulo: "Data", tipo: "data" }, { rotulo: "Nota", tipo: "texto" }, { rotulo: "Placa", tipo: "texto" }, { rotulo: "Motorista", tipo: "texto", largura: 22 },
        { rotulo: "Destino", tipo: "texto", largura: 18 }, { rotulo: "Peso (t)", tipo: "num" }, { rotulo: "R$/t", tipo: "brl" }, { rotulo: "Valor (R$)", tipo: "brl" }],
      linhas: linhas.map(({ s, p, v }) => [s.data, s.numero_nota, s.placa, s.motorista ?? null, s.destino, s.peso_t, p, v]),
      total: ["Total", `${sa.length} cargas`, null, null, null, t, null, semPreco > 0 && !valor ? null : valor],
    }],
    notas: [
      ...(semPreco > 0 ? [`${num(semPreco)} t sem preço vigente cadastrado (${PENDENTE}). Cadastre o preço em Clientes para fechar o valor.`] : []),
      "Peso conforme ticket de balança lançado na ficha de saída. Conferir antes de emitir a fatura.",
    ],
  };
}

// ------------------------------------------------------------------ 4. CBUQ por obra NIEMAIA (espelha vw_cbuq_por_obra)
export function cbuqPorObra(d: Dados, inicio: string, fim: string, usina: number | "todas"): Relatorio {
  const niemaia = new Set(d.clientes.filter((c) => c.e_niemaia).map((c) => c.codigo));
  const sa = aprovadas(d, usina).filter((s) => s.cliente_codigo && niemaia.has(s.cliente_codigo) && s.data >= inicio && s.data <= fim);
  const chave = (s: Saida) => `${s.data.slice(0, 7)}|${s.obra_destino ?? "[a definir]"}|${s.cliente_codigo}|${s.destino ?? ""}`;
  const m = new Map<string, { mes: string; obra: string; cliente: string; destino: string; cargas: number; t: number }>();
  for (const s of sa) {
    const k = chave(s);
    const x = m.get(k) ?? { mes: s.data.slice(0, 7), obra: s.obra_destino ?? "[a definir]", cliente: s.cliente_codigo!, destino: s.destino ?? "", cargas: 0, t: 0 };
    x.cargas += 1; x.t += s.peso_t; m.set(k, x);
  }
  const rows = [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes) || a.obra.localeCompare(b.obra) || b.t - a.t);
  const t = arred(soma(sa.map((s) => s.peso_t)));
  const semObra = arred(soma(sa.filter((s) => !s.obra_destino).map((s) => s.peso_t)));
  return {
    id: "obra", titulo: "CBUQ expedido para obras NIEMAIA", subtitulo: `${nomeUsina(d, usina)} · ${dataBR(inicio)} a ${dataBR(fim)}`, arquivo: `cbuq-por-obra-${inicio}-a-${fim}`,
    destaques: [{ rotulo: "Cargas", valor: num(sa.length, 0) }, { rotulo: "CBUQ expedido", valor: `${num(t)} t` }, { rotulo: "Sem obra definida", valor: `${num(semObra)} t` }],
    tabelas: [{
      titulo: "Por mês, obra e destino", colunas: [{ rotulo: "Mês", tipo: "texto" }, { rotulo: "Obra", tipo: "texto", largura: 16 }, { rotulo: "Cliente", tipo: "texto", largura: 28 },
        { rotulo: "Destino", tipo: "texto", largura: 18 }, { rotulo: "Cargas", tipo: "int" }, { rotulo: "CBUQ (t)", tipo: "num" }],
      linhas: rows.map((r) => [mesBR(r.mes), r.obra, nomeCli(d)(r.cliente), r.destino, r.cargas, arred(r.t)]),
      total: ["Total", null, null, null, sa.length, t],
    }],
    notas: semObra > 0
      ? [`A planilha não informa a obra (RUAS, ALÇA, POLO) das saídas NIEMAIA: ${num(semObra)} t ficam como [a definir]. Ao lançar a ficha, preencha a obra de destino.`]
      : [],
  };
}

// ------------------------------------------------------------------ 5. custo mensal (espelha vw_custo_usina_mensal)
export function custoMensal(d: Dados, usina: number | "todas"): Relatorio {
  const fin = financeiro({ ...d, saidas: d.saidas.filter(daUsina(usina)) });
  const t = soma(fin.map((f) => f.producao_t)), c = soma(fin.map((f) => f.custo_total_rs));
  return {
    id: "custo", titulo: "Custo mensal da usina", subtitulo: nomeUsina(d, usina), arquivo: "custo-mensal-usina",
    destaques: [{ rotulo: "Produção", valor: `${num(t)} t` }, { rotulo: "Custo total", valor: brl(c) }, { rotulo: "Custo médio", valor: t ? `${brl(c / t)}/t` : "—" }],
    tabelas: [{
      titulo: "Custo por mês", colunas: [{ rotulo: "Mês", tipo: "texto" }, { rotulo: "Produção (t)", tipo: "num" }, { rotulo: "Insumos", tipo: "brl" }, { rotulo: "(−) CAP cliente", tipo: "brl" },
        { rotulo: "Diesel", tipo: "brl" }, { rotulo: "Equipamentos", tipo: "brl" }, { rotulo: "Fixos", tipo: "brl" }, { rotulo: "Custo total", tipo: "brl" }, { rotulo: "R$/t", tipo: "brl" },
        { rotulo: "Receita", tipo: "brl" }, { rotulo: "Margem", tipo: "brl" }],
      linhas: fin.map((f) => [mesBR(f.mes), arred(f.producao_t), arred(f.insumos_rs), arred(-f.deducao_cap_rs), arred(f.diesel_rs), arred(f.equipamentos_rs), arred(f.fixos_rs),
        arred(f.custo_total_rs), f.custo_rs_t === null ? null : arred(f.custo_rs_t), f.t_sem_preco > 0.005 ? null : arred(f.receita_rs), f.margem_rs === null ? null : arred(f.margem_rs)]),
      total: ["Total", arred(t), arred(soma(fin.map((f) => f.insumos_rs))), arred(-soma(fin.map((f) => f.deducao_cap_rs))), arred(soma(fin.map((f) => f.diesel_rs))),
        arred(soma(fin.map((f) => f.equipamentos_rs))), arred(soma(fin.map((f) => f.fixos_rs))), arred(c), t ? arred(c / t) : null, null, null],
    }],
    notas: ["Receita e margem ficam em branco nos meses com toneladas sem preço cadastrado.", "Custos de equipamentos e fixos do 1º mês proporcionais aos dias de operação."],
  };
}
