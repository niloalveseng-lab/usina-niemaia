// Regras de cálculo da seção 6 (as mesmas das views do banco) – usadas no modo demonstração e na conferência.
import { arred } from "./format";
import type { InsumoDia, Preco, Saida } from "./tipos";

export const minutos = (h: string | null | undefined): number | null => {
  if (!h || !/^\d{1,2}:\d{2}$/.test(h)) return null;
  const [hh, mm] = h.split(":").map(Number);
  return hh * 60 + mm;
};

/** Tempo de carga = hora final − hora inicial (min) */
export function tempoCarga(s: Pick<Saida, "hora_inicial" | "hora_final">): number | null {
  const a = minutos(s.hora_inicial), b = minutos(s.hora_final);
  return a === null || b === null || b <= a ? null : b - a;
}

export interface ResumoDia {
  data: string; cargas: number; producao_t: number; peso_medio_t: number | null;
  tempo_medio_min: number | null; janela_h: number | null; cargas_hora: number | null; th_estimado: number | null;
}

/** Produção do dia = Σ peso das saídas aprovadas; t/h estimado pela janela entre 1ª e última carga */
export function resumoDia(saidas: Saida[], data: string): ResumoDia {
  const s = saidas.filter((x) => x.data === data && x.status === "aprovado");
  const prod = arred(s.reduce((a, x) => a + x.peso_t, 0));
  const tempos = s.map(tempoCarga).filter((x): x is number => x !== null);
  const ini = s.map((x) => minutos(x.hora_inicial)).filter((x): x is number => x !== null);
  const fim = s.map((x) => minutos(x.hora_final)).filter((x): x is number => x !== null);
  const janela = ini.length && fim.length ? (Math.max(...fim) - Math.min(...ini)) / 60 : null;
  return {
    data, cargas: s.length, producao_t: prod,
    peso_medio_t: s.length ? arred(prod / s.length) : null,
    tempo_medio_min: tempos.length ? arred(tempos.reduce((a, b) => a + b, 0) / tempos.length, 1) : null,
    janela_h: janela ? arred(janela) : null,
    cargas_hora: janela ? arred(s.length / janela) : null,
    th_estimado: janela ? arred(prod / janela) : null,
  };
}

export function porDia(saidas: Saida[], mes: string) {
  const m = new Map<string, { cargas: number; t: number }>();
  for (const s of saidas) {
    if (s.status !== "aprovado" || !s.data.startsWith(mes)) continue;
    const d = m.get(s.data) ?? { cargas: 0, t: 0 };
    d.cargas += 1; d.t += s.peso_t;
    m.set(s.data, d);
  }
  let acum = 0;
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([data, v]) => {
    acum += v.t;
    return { data, dia: data.slice(8, 10), cargas: v.cargas, producao_t: arred(v.t), acumulado_t: arred(acum) };
  });
}

export function porMes(saidas: Saida[]) {
  const m = new Map<string, { cargas: number; t: number }>();
  for (const s of saidas) {
    if (s.status !== "aprovado") continue;
    const k = s.data.slice(0, 7);
    const d = m.get(k) ?? { cargas: 0, t: 0 };
    d.cargas += 1; d.t += s.peso_t;
    m.set(k, d);
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, v]) => ({ mes, cargas: v.cargas, producao_t: arred(v.t), t_carga: arred(v.t / v.cargas) }));
}

export function porCliente(saidas: Saida[], filtro: (s: Saida) => boolean = () => true) {
  const m = new Map<string, { cargas: number; t: number }>();
  for (const s of saidas) {
    if (s.status !== "aprovado" || !filtro(s)) continue;
    const k = s.cliente_codigo ?? "?";
    const d = m.get(k) ?? { cargas: 0, t: 0 };
    d.cargas += 1; d.t += s.peso_t;
    m.set(k, d);
  }
  return [...m.entries()].map(([codigo, v]) => ({ codigo, cargas: v.cargas, producao_t: arred(v.t) }))
    .sort((a, b) => b.producao_t - a.producao_t);
}

/** Taxa de CAP real = consumo CAP ÷ usinado (%); desvio = real − traço (p.p.) */
export function taxaCap(i: InsumoDia, teor: number) {
  if (!i.usinado_t || !i.CAP5070) return null;
  const taxa = (100 * i.CAP5070) / i.usinado_t;
  return { taxa: arred(taxa), desvio: arred(taxa - teor) };
}

/** Receita = Σ t × preço vigente na data (null quando não há preço cadastrado) */
export function precoVigente(precos: Preco[], cliente: string | null, data: string): number | null {
  const p = precos.filter((x) => x.cliente_codigo === cliente && x.inicio <= data && (!x.fim || x.fim >= data))
    .sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
  return p ? p.preco_t : null;
}

export function receita(saidas: Saida[], precos: Preco[], mes: string) {
  let rs = 0, semPreco = 0;
  for (const s of saidas) {
    if (s.status !== "aprovado" || !s.data.startsWith(mes)) continue;
    const p = precoVigente(precos, s.cliente_codigo, s.data);
    if (p === null) semPreco += s.peso_t; else rs += s.peso_t * p;
  }
  return { receita_rs: arred(rs), t_sem_preco: arred(semPreco) };
}

/** Filtro de usina do seletor do topo ("todas" ou código) */
export const daUsina = (usina: number | "todas") => (s: { usina_codigo?: number }) =>
  usina === "todas" || (s.usina_codigo ?? 2) === usina;
