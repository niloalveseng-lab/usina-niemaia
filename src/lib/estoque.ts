// Fase 3 – cálculos de estoque, recebimentos, combustível e equipamentos (espelham as views do banco).
import type { Abastecimento, Dados, EntradaComb, Equipamento, Horimetro, InsumoDia, Recebimento } from "./tipos";

/** Materiais cujo consumo diário vem da aba de insumos (chave = código do material) */
export const MATERIAIS_CONSUMO = ["CAP5070", "BPF", "BRITA19", "BRITA12", "PO_PEDRA", "FILLER"] as const;
export type CodConsumo = (typeof MATERIAIS_CONSUMO)[number];

/** Dias mínimos de estoque para alerta (premissa: estoque mínimo por material está [a preencher]) */
export const DIAS_MINIMOS_PADRAO = 7;

/** Custo da entrada para a NIEMAIA (R$/un). Material de cliente = sem custo (null). */
export function custoEntrada(r: Pick<Recebimento, "cliente_codigo" | "quantidade" | "valor_produto" | "preco_unitario" | "frete_total">): number | null {
  if (r.cliente_codigo || r.quantidade <= 0) return null;
  const produto = r.valor_produto || (r.preco_unitario !== null ? r.quantidade * r.preco_unitario : null);
  if (produto === null || produto === 0) return null;
  return (produto + (r.frete_total ?? 0)) / r.quantidade;
}

export interface PosicaoEstoque {
  codigo: string;
  entradas: number;
  saidas: number;
  saldo: number;
  custo_medio: number | null; // média ponderada das entradas com custo (R$/un)
  valor_estoque: number | null; // saldo positivo × custo médio
  consumo_medio_7d: number | null; // média dos últimos 7 dias com consumo
  dias_estoque: number | null;
  ruptura: string | null; // data prevista (ISO) em que o saldo zera
  entradas_cliente: number; // quantidade recebida de clientes (sem custo)
}

const somaDia = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00`);
  x.setDate(x.getDate() + n);
  return x.toISOString().slice(0, 10);
};

export function posicaoEstoque(codigo: string, receb: Recebimento[], insumos: InsumoDia[], ate?: string): PosicaoEstoque {
  const rs = receb.filter((r) => r.material === codigo && (!ate || r.data <= ate));
  const cs = insumos.filter((i) => (!ate || i.data <= ate) && (i[codigo as CodConsumo] ?? 0) > 0)
    .map((i) => ({ data: i.data, q: i[codigo as CodConsumo] as number }))
    .sort((a, b) => a.data.localeCompare(b.data));
  const entradas = rs.reduce((a, r) => a + r.quantidade, 0);
  const saidas = cs.reduce((a, c) => a + c.q, 0);
  const saldo = entradas - saidas;
  let qc = 0, vc = 0;
  for (const r of rs) {
    const c = custoEntrada(r);
    if (c !== null) { qc += r.quantidade; vc += c * r.quantidade; }
  }
  const custo_medio = qc > 0 ? vc / qc : null;
  const ult = cs.slice(-7);
  const consumo_medio_7d = ult.length ? ult.reduce((a, c) => a + c.q, 0) / ult.length : null;
  const dias_estoque = consumo_medio_7d ? Math.max(saldo, 0) / consumo_medio_7d : null;
  const ref = ate ?? [...rs.map((r) => r.data), ...cs.map((c) => c.data)].sort().at(-1) ?? null;
  return {
    codigo, entradas, saidas, saldo, custo_medio,
    valor_estoque: custo_medio !== null ? Math.max(saldo, 0) * custo_medio : null,
    consumo_medio_7d, dias_estoque,
    ruptura: dias_estoque !== null && ref ? somaDia(ref, Math.floor(dias_estoque)) : null,
    entradas_cliente: rs.filter((r) => r.cliente_codigo).reduce((a, r) => a + r.quantidade, 0),
  };
}

/** Curva diária de saldo (entradas − consumos acumulados) */
export function curvaSaldo(codigo: string, receb: Recebimento[], insumos: InsumoDia[]) {
  const mov = new Map<string, { e: number; s: number }>();
  for (const r of receb) if (r.material === codigo) {
    const m = mov.get(r.data) ?? { e: 0, s: 0 }; m.e += r.quantidade; mov.set(r.data, m);
  }
  for (const i of insumos) {
    const q = i[codigo as CodConsumo] ?? 0;
    if (q > 0) { const m = mov.get(i.data) ?? { e: 0, s: 0 }; m.s += q; mov.set(i.data, m); }
  }
  let saldo = 0;
  return [...mov.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([data, m]) => {
    saldo += m.e - m.s;
    return { data, entradas: m.e, saidas: m.s, saldo };
  });
}

/** Entradas por fornecedor (quantidade e valor) */
export function porFornecedor(receb: Recebimento[]) {
  const m = new Map<string, { fornecedor: string; nfs: Set<string>; valor: number; frete: number }>();
  for (const r of receb) {
    const x = m.get(r.fornecedor) ?? { fornecedor: r.fornecedor, nfs: new Set(), valor: 0, frete: 0 };
    x.nfs.add(r.nf);
    if (!r.cliente_codigo) { x.valor += r.valor_produto || 0; x.frete += r.frete_total || 0; }
    m.set(r.fornecedor, x);
  }
  return [...m.values()].map((x) => ({ ...x, nfs: x.nfs.size })).sort((a, b) => b.valor - a.valor);
}

/** Chave natural da NF (mesma regra do banco): fornecedor + nf + material + data + quantidade */
export const chaveNF = (r: Pick<Recebimento, "fornecedor" | "nf" | "material" | "data" | "quantidade">) =>
  `${r.fornecedor.trim().toUpperCase()}|${r.nf}|${r.material}|${r.data}|${r.quantidade.toFixed(4)}`;

// ------------------------------------------------------------------ combustível
export function tanque(entradas: EntradaComb[], abast: Abastecimento[], ate?: string) {
  const e = entradas.filter((x) => !ate || x.data <= ate);
  const a = abast.filter((x) => !ate || x.data <= ate);
  const entradas_l = e.reduce((s, x) => s + x.litros, 0);
  const saidas_l = a.reduce((s, x) => s + x.litros, 0);
  const comPreco = e.filter((x) => x.preco_l !== null);
  const litrosPreco = comPreco.reduce((s, x) => s + x.litros, 0);
  const preco_medio = litrosPreco ? comPreco.reduce((s, x) => s + x.litros * (x.preco_l as number), 0) / litrosPreco : null;
  return { entradas_l, saidas_l, saldo_l: entradas_l - saidas_l, preco_medio };
}

/** Curva do tanque por dia */
export function curvaTanque(entradas: EntradaComb[], abast: Abastecimento[]) {
  const m = new Map<string, { e: number; s: number }>();
  for (const x of entradas) { const v = m.get(x.data) ?? { e: 0, s: 0 }; v.e += x.litros; m.set(x.data, v); }
  for (const x of abast) { const v = m.get(x.data) ?? { e: 0, s: 0 }; v.s += x.litros; m.set(x.data, v); }
  let saldo = 0;
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([data, v]) => ((saldo += v.e - v.s), { data, entradas: v.e, saidas: v.s, saldo }));
}

/** Conferência da bomba: (final − inicial) deve bater com os litros lançados (tolerância 0,5 l) */
export function difBomba(a: Pick<Abastecimento, "bomba_ini" | "bomba_fim" | "litros">): number | null {
  if (a.bomba_ini === null || a.bomba_fim === null) return null;
  const d = a.bomba_fim - a.bomba_ini - a.litros;
  return Math.abs(d) > 0.5 ? d : 0;
}

export function porEquipamentoAbast(abast: Abastecimento[]) {
  const m = new Map<string, { equipamento: string; litros: number; n: number }>();
  for (const a of abast) {
    const x = m.get(a.equipamento) ?? { equipamento: a.equipamento, litros: 0, n: 0 };
    x.litros += a.litros; x.n++;
    m.set(a.equipamento, x);
  }
  return [...m.values()].sort((a, b) => b.litros - a.litros);
}

export function porObraAbast(abast: Abastecimento[]) {
  const m = new Map<string, number>();
  for (const a of abast) m.set(a.obra ?? "[sem obra]", (m.get(a.obra ?? "[sem obra]") ?? 0) + a.litros);
  return [...m.entries()].map(([obra, litros]) => ({ obra, litros })).sort((a, b) => b.litros - a.litros);
}

// ------------------------------------------------------------------ equipamentos
export interface ResumoEquip {
  codigo: string;
  descricao: string;
  medidor: "h" | "km";
  leituras: number;
  uso: number; // horas ou km
  litros: number;
  consumo: number | null; // l/h ou km/l
  dias_parados: number; // dias com leitura e uso 0 (ou marcados como parado)
  disponibilidade: number | null; // % dias com uso / dias com leitura
  custo_mensal: number | null;
  primeira: string | null;
  ultima: string | null;
}

export function resumoEquipamentos(equip: Equipamento[], horim: Horimetro[], mes?: string): ResumoEquip[] {
  return equip.map((e) => {
    const hs = horim.filter((h) => h.equipamento === e.codigo && (!mes || h.data.startsWith(mes)));
    let uso = 0, litros = 0, parados = 0, comUso = 0;
    for (const h of hs) {
      const u = h.inicial !== null && h.final !== null ? h.final - h.inicial : 0;
      uso += u; litros += h.litros ?? 0;
      if (h.parado || u <= 0) parados++; else comUso++;
    }
    const datas = hs.map((h) => h.data).sort();
    return {
      codigo: e.codigo, descricao: e.descricao, medidor: e.medidor, leituras: hs.length, uso, litros,
      consumo: e.medidor === "h" ? (uso > 0 ? litros / uso : null) : (litros > 0 ? uso / litros : null),
      dias_parados: parados, disponibilidade: hs.length ? (100 * comUso) / hs.length : null,
      custo_mensal: e.custo_mensal, primeira: datas[0] ?? null, ultima: datas.at(-1) ?? null,
    };
  });
}

/** Série diária de uso de um equipamento */
export function serieEquip(codigo: string, horim: Horimetro[]) {
  return horim.filter((h) => h.equipamento === codigo).sort((a, b) => a.data.localeCompare(b.data)).map((h) => ({
    data: h.data,
    uso: h.inicial !== null && h.final !== null ? h.final - h.inicial : 0,
    litros: h.litros ?? 0,
  }));
}

/** Alertas de estoque (dias abaixo do mínimo, saldo negativo) */
export function alertasEstoque(d: Dados, diasMin = DIAS_MINIMOS_PADRAO) {
  const out: { codigo: string; tipo: "negativo" | "baixo"; texto: string }[] = [];
  for (const c of MATERIAIS_CONSUMO) {
    const p = posicaoEstoque(c, d.recebimentos ?? [], d.insumos);
    if (p.saldo < -0.01) out.push({ codigo: c, tipo: "negativo", texto: "saldo negativo: falta NF de entrada ou estoque inicial" });
    else if (p.dias_estoque !== null && p.dias_estoque < diasMin) out.push({ codigo: c, tipo: "baixo", texto: `${p.dias_estoque.toFixed(1)} dias de estoque (mínimo ${diasMin})` });
  }
  return out;
}
