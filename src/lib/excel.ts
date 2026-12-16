// Exportação Excel (.xlsx) e CSV dos relatórios. Números saem como número (com formato), datas como data,
// cabeçalho congelado e com filtro – para o Felipe filtrar direto no Excel.
import writeExcelFile, { type Row, type Sheet } from "write-excel-file/universal-single-thread";
import { fmt, type Celula, type Relatorio, type Tabela, type TipoCol } from "./relatorios";

const FORMATO: Partial<Record<TipoCol, string>> = {
  int: "#,##0", num: "#,##0.00", num3: "#,##0.000", brl: '"R$" #,##0.00', pct: '0.00"%"', data: "dd/mm/yyyy",
};
const LARANJA = "#F95414";

function celula(v: Celula, tipo: TipoCol, negrito = false) {
  if (v === null || v === undefined || v === "") return null;
  const base = negrito ? { fontWeight: "bold" as const } : {};
  if (tipo === "data" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v))
    return { ...base, value: new Date(`${v.slice(0, 10)}T12:00:00Z`), format: FORMATO.data, type: Date };
  if (typeof v === "number") return { ...base, value: v, format: FORMATO[tipo] ?? FORMATO.num, type: Number };
  return { ...base, value: String(v), type: String };
}

/** Nome de aba: até 31 caracteres, sem : \ / ? * [ ] */
export const nomeAba = (s: string, usados: Set<string>) => {
  let n = s.replace(/[:\\/?*[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Dados";
  let i = 2;
  while (usados.has(n)) n = `${n.slice(0, 28)} ${i++}`;
  usados.add(n);
  return n;
};

function abaTabela(t: Tabela, usados: Set<string>): Sheet<never> {
  const cab: Row = t.colunas.map((c) => ({ value: c.rotulo, fontWeight: "bold" as const, backgroundColor: "#1C1F23", textColor: "#FFFFFF" }));
  const dados: Row[] = t.linhas.map((l) => l.map((v, i) => celula(v, t.colunas[i].tipo)));
  const total: Row[] = t.total ? [t.total.map((v, i) => celula(v, t.colunas[i].tipo, true))] : [];
  return {
    sheet: nomeAba(t.titulo, usados),
    data: [cab, ...dados, ...total],
    columns: t.colunas.map((c) => ({ width: c.largura ?? Math.max(12, c.rotulo.length + 2) })),
    stickyRowsCount: 1,
    ...(dados.length ? { autoFilter: { from: { row: 1, column: 1 }, to: { row: 1 + dados.length, column: t.colunas.length } } } : {}),
  } as unknown as Sheet<never>;
}

/** Monta as abas: "Resumo" (título, destaques, notas) + uma aba por tabela */
export function abasRelatorio(rel: Relatorio): Sheet<never>[] {
  const usados = new Set<string>(["Resumo"]);
  const resumo: Row[] = [
    [{ value: "USINA NIEMAIA – NIEMAIA Construções Ltda", fontWeight: "bold", textColor: LARANJA }],
    [{ value: rel.titulo, fontWeight: "bold", fontSize: 14 }],
    [{ value: rel.subtitulo }],
    [],
    ...rel.destaques.map((x) => [{ value: x.rotulo, fontWeight: "bold" as const }, { value: x.valor }] as Row),
    [],
    ...rel.notas.map((n) => [{ value: n }] as Row),
  ];
  return [
    { sheet: "Resumo", data: resumo, columns: [{ width: 32 }, { width: 40 }] } as unknown as Sheet<never>,
    ...rel.tabelas.map((t) => abaTabela(t, usados)),
  ];
}

export async function xlsxBlob(rel: Relatorio): Promise<Blob> {
  return writeExcelFile(abasRelatorio(rel) as never, { fontFamily: "Calibri", fontSize: 11 } as never).toBlob();
}

/** CSV no padrão brasileiro (separador ;, decimal com vírgula, BOM para o Excel abrir com acentos) */
export function csv(t: Tabela): string {
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const val = (v: Celula, tipo: TipoCol) => {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return String(v).replace(".", ",");
    return tipo === "data" ? fmt(v, "data") : v;
  };
  const linhas = [t.colunas.map((c) => c.rotulo), ...t.linhas.map((l) => l.map((v, i) => val(v, t.colunas[i].tipo))),
    ...(t.total ? [t.total.map((v, i) => val(v, t.colunas[i].tipo))] : [])];
  return "﻿" + linhas.map((l) => l.map((x) => esc(String(x))).join(";")).join("\r\n");
}

export function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
