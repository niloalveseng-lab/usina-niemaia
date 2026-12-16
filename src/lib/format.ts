const nf = (casas: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const cache = new Map<number, Intl.NumberFormat>();

/** 1234.5 -> "1.234,50" */
export function num(v: number | null | undefined, casas = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  if (!cache.has(casas)) cache.set(casas, nf(casas));
  return cache.get(casas)!.format(v);
}
export const brl = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `R$ ${num(v, 2)}`);
/** "2026-12-16" -> "16/12/2026" */
export function dataBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}
export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const mesBR = (ym: string) => `${MESES[Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;
export const arred = (v: number, casas = 2) => Math.round((v + Number.EPSILON) * 10 ** casas) / 10 ** casas;
