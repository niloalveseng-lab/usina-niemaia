import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, FileText, Plus, Trash2, X } from "lucide-react";
import { chaveNF, custoEntrada, posicaoEstoque } from "../lib/estoque";
import { brl, num } from "../lib/format";
import type { Dados, NFLida, Recebimento } from "../lib/tipos";
import { Aviso, Campo } from "./ui";

type Item = NFLida["itens"][number];

/** Conferência da NF: documento à esquerda, campos editáveis à direita, impacto no custo médio antes de aprovar */
export default function ConferenciaNF({ dados, nf, onFechar, onAprovar, gravando }: {
  dados: Dados; nf: NFLida | null; onFechar(): void; onAprovar(r: Recebimento[]): Promise<void>; gravando: boolean;
}) {
  const vazio: Item = { descricao: "", material: null, quantidade: 0, unidade: "t", preco_unitario: null, valor: null };
  const [cab, setCab] = useState({
    nf: nf?.nf ?? "", data: nf?.data ?? new Date().toISOString().slice(0, 10), fornecedor: nf?.fornecedor ?? "", cnpj: nf?.cnpj ?? "",
    transportador: nf?.transportador ?? "", placa: nf?.placa ?? "", frete: nf?.frete_total ?? 0,
    cliente: casarTomador(nf?.tomador ?? "", dados), centro_custo: "",
  });
  const [itens, setItens] = useState<Item[]>(nf?.itens?.length ? nf.itens : [vazio]);
  const mats = dados.materiais ?? [];
  const receb = dados.recebimentos ?? [];

  const qtdTotal = itens.reduce((a, i) => a + (i.quantidade || 0), 0);
  const linhas: Recebimento[] = itens.map((i, k) => {
    const valor = i.valor ?? (i.preco_unitario !== null ? i.quantidade * i.preco_unitario : null);
    return {
      id: `novo-${Date.now()}-${k}`, data: cab.data, nf: cab.nf.trim(), fornecedor: cab.fornecedor.trim().toUpperCase(), cnpj: cab.cnpj || null,
      material: i.material ?? "", quantidade: i.quantidade, preco_unitario: i.preco_unitario, valor_produto: cab.cliente ? 0 : valor,
      frete_total: cab.cliente ? 0 : qtdTotal ? (cab.frete * i.quantidade) / qtdTotal : 0, // frete rateado pela quantidade
      transportador: cab.transportador || null, placa: cab.placa || null, tomador: cab.cliente ? dados.clientes.find((c) => c.codigo === cab.cliente)?.nome ?? null : "NIEMAIA",
      cliente_codigo: cab.cliente || null, centro_custo: cab.centro_custo || null,
      observacao: cab.cliente && valor ? `Material do cliente (NF ${brl(valor)}) – sem custo para a NIEMAIA` : null,
      origem: nf?.imagem ? (nf.mime === "application/pdf" ? "pdf" : "foto") : "manual",
    };
  });

  const erros = useMemo(() => {
    const e: string[] = [];
    if (!/^\d+$/.test(cab.nf.trim())) e.push("Número da NF: só dígitos");
    if (!cab.fornecedor.trim()) e.push("Informe o fornecedor");
    if (!cab.data) e.push("Informe a data");
    linhas.forEach((l, k) => {
      if (!l.material) e.push(`Item ${k + 1}: escolha o material`);
      if (!(l.quantidade > 0)) e.push(`Item ${k + 1}: quantidade deve ser maior que zero`);
    });
    const chaves = new Set(receb.map(chaveNF));
    linhas.forEach((l, k) => { if (l.material && chaves.has(chaveNF(l))) e.push(`Item ${k + 1}: NF ${l.nf} já lançada (mesmo fornecedor, material, data e quantidade)`); });
    return e;
  }, [cab, linhas, receb]);

  const avisos = useMemo(() => {
    const a: string[] = [];
    itens.forEach((i, k) => {
      if (i.valor !== null && i.preco_unitario !== null && Math.abs(i.valor - i.quantidade * i.preco_unitario) > 1)
        a.push(`Item ${k + 1}: valor ${brl(i.valor)} ≠ quantidade × preço ${brl(i.quantidade * i.preco_unitario)}`);
      if (!cab.cliente && i.valor === null && i.preco_unitario === null) a.push(`Item ${k + 1}: sem preço – entra no físico, mas não no custo médio`);
    });
    if (receb.some((r) => r.nf === cab.nf.trim() && r.fornecedor === cab.fornecedor.trim().toUpperCase())) a.push(`NF ${cab.nf} deste fornecedor já tem itens lançados – confira se não é repetição`);
    if (nf?.aviso) a.unshift(nf.aviso);
    return a;
  }, [itens, cab, receb, nf]);

  // impacto no custo médio (critério de aceite: NF de CAP entra no estoque com custo atualizado)
  const impacto = linhas.filter((l) => l.material && l.quantidade > 0).map((l) => {
    const antes = posicaoEstoque(l.material, receb, dados.insumos);
    const depois = posicaoEstoque(l.material, [...receb, ...linhas.filter((x) => x.material === l.material)], dados.insumos);
    return { material: l.material, custo: custoEntrada(l), antes, depois };
  }).filter((x, i, arr) => arr.findIndex((y) => y.material === x.material) === i);

  const set = (k: number, p: Partial<Item>) => setItens((xs) => xs.map((x, i) => (i === k ? { ...x, ...p } : x)));
  const unid = (c: string | null) => mats.find((m) => m.codigo === c)?.unidade ?? "t";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-asfalto-950" role="dialog" aria-modal="true" aria-label="Conferir NF">
      <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
        <h2 className="text-lg font-bold text-white">{nf?.imagem ? "Conferir NF lida" : "Lançar NF"}</h2>
        <button className="btn-sec" onClick={onFechar}><X size={18} /> Fechar</button>
      </div>
      <div className={`grid min-h-0 flex-1 ${nf?.imagem ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" : ""}`}>
        {nf?.imagem && (
          <div className="hidden min-h-0 border-r border-white/5 bg-black lg:block">
            {nf.mime === "application/pdf"
              ? <object data={nf.imagem} type="application/pdf" className="h-full w-full"><a href={nf.imagem} className="text-laranja">Abrir PDF</a></object>
              : <img src={nf.imagem} alt="NF enviada" className="h-full w-full object-contain" />}
          </div>
        )}
        <div className="min-h-0 space-y-4 overflow-y-auto p-4">
          {nf?.imagem && <a href={nf.imagem} target="_blank" rel="noreferrer" className="btn-sec lg:hidden"><FileText size={16} /> Ver documento</a>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo rotulo="Nº NF"><input className="campo" inputMode="numeric" value={cab.nf} onChange={(e) => setCab({ ...cab, nf: e.target.value })} /></Campo>
            <Campo rotulo="Data de entrada"><input type="date" className="campo" value={cab.data} onChange={(e) => setCab({ ...cab, data: e.target.value })} /></Campo>
            <Campo rotulo="CNPJ do fornecedor"><input className="campo" value={cab.cnpj} onChange={(e) => setCab({ ...cab, cnpj: e.target.value })} /></Campo>
            <Campo rotulo="Fornecedor" className="sm:col-span-2"><input className="campo" list="fornecedores" value={cab.fornecedor} onChange={(e) => setCab({ ...cab, fornecedor: e.target.value })} /></Campo>
            <Campo rotulo="Material de quem?">
              <select className="campo" value={cab.cliente} onChange={(e) => setCab({ ...cab, cliente: e.target.value })}>
                <option value="">NIEMAIA (compra – entra no custo)</option>
                {dados.clientes.filter((c) => !c.e_niemaia).map((c) => <option key={c.codigo} value={c.codigo}>Cliente {c.codigo} {c.nome} (sem custo)</option>)}
              </select>
            </Campo>
            <Campo rotulo="Transportador"><input className="campo" value={cab.transportador} onChange={(e) => setCab({ ...cab, transportador: e.target.value })} /></Campo>
            <Campo rotulo="Placa"><input className="campo" value={cab.placa} onChange={(e) => setCab({ ...cab, placa: e.target.value.toUpperCase() })} /></Campo>
            <Campo rotulo="Frete total (R$)"><input type="number" step="0.01" className="campo" value={cab.frete || ""} disabled={!!cab.cliente} onChange={(e) => setCab({ ...cab, frete: +e.target.value || 0 })} /></Campo>
          </div>
          <datalist id="fornecedores">{[...new Set(receb.map((r) => r.fornecedor))].map((f) => <option key={f} value={f} />)}</datalist>

          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-asfalto-950/60 text-left text-[11px] uppercase tracking-wider text-asfalto-400">
                <tr><th className="px-2 py-2">Item lido</th><th className="px-2">Material</th><th className="px-2">Qtd</th><th className="px-2">Preço un. (R$)</th><th className="px-2">Valor (R$)</th><th /></tr>
              </thead>
              <tbody>
                {itens.map((i, k) => (
                  <tr key={k} className="border-t border-white/5">
                    <td className="px-2 py-1.5 text-xs text-asfalto-400">{i.descricao || "—"}</td>
                    <td className="px-2"><select className={`campo !py-1.5 ${!i.material ? "!border-sinal/60" : ""}`} value={i.material ?? ""} onChange={(e) => set(k, { material: e.target.value || null, unidade: unid(e.target.value) })}>
                      <option value="">escolher…</option>{mats.map((m) => <option key={m.codigo} value={m.codigo}>{m.nome}</option>)}
                    </select></td>
                    <td className="px-2"><div className="flex items-center gap-1"><input type="number" step="0.001" className="campo !w-24 !py-1.5" value={i.quantidade || ""} onChange={(e) => set(k, { quantidade: +e.target.value || 0 })} /><span className="text-xs text-asfalto-400">{unid(i.material)}</span></div></td>
                    <td className="px-2"><input type="number" step="0.01" className="campo !w-28 !py-1.5" value={i.preco_unitario ?? ""} onChange={(e) => set(k, { preco_unitario: e.target.value === "" ? null : +e.target.value })} /></td>
                    <td className="px-2"><input type="number" step="0.01" className="campo !w-32 !py-1.5" value={i.valor ?? ""} placeholder={i.preco_unitario !== null ? num(i.quantidade * i.preco_unitario) : ""} onChange={(e) => set(k, { valor: e.target.value === "" ? null : +e.target.value })} /></td>
                    <td className="px-2">{itens.length > 1 && <button className="text-asfalto-400 hover:text-erro" onClick={() => setItens(itens.filter((_, j) => j !== k))} aria-label="Remover item"><Trash2 size={16} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="m-2 inline-flex items-center gap-1 text-sm text-laranja" onClick={() => setItens([...itens, vazio])}><Plus size={15} /> item</button>
          </div>

          {impacto.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {impacto.map((x) => (
                <motion.div key={x.material} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl border border-white/10 bg-asfalto-900 p-3 text-sm">
                  <div className="font-semibold text-white">{mats.find((m) => m.codigo === x.material)?.nome}</div>
                  <div className="num mt-1 grid grid-cols-3 gap-2 text-xs text-asfalto-400">
                    <div>Saldo<br /><b className="text-white">{num(x.antes.saldo)} → {num(x.depois.saldo)}</b></div>
                    <div>Custo desta NF<br /><b className="text-white">{x.custo === null ? "sem custo" : brl(x.custo)}</b></div>
                    <div>Custo médio<br /><b className="text-laranja">{brl(x.antes.custo_medio)} → {brl(x.depois.custo_medio)}</b></div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
          {erros.map((e) => <Aviso key={e} tipo="erro">{e}</Aviso>)}
          {avisos.map((a) => <Aviso key={a}>{a}</Aviso>)}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-white/5 px-4 py-3">
        <span className="num text-sm text-asfalto-400">{itens.length} {itens.length === 1 ? "item" : "itens"} · {num(qtdTotal, 3)} · {brl(linhas.reduce((a, l) => a + (l.valor_produto ?? 0) + (l.frete_total ?? 0), 0))}</span>
        <button className="btn-primario" disabled={erros.length > 0 || gravando} onClick={() => onAprovar(linhas)}>
          <CheckCircle2 size={18} /> {gravando ? "Gravando…" : "Aprovar e dar entrada"}
        </button>
      </div>
    </div>
  );
}

function casarTomador(t: string, d: Dados): string {
  const u = t.toUpperCase();
  if (!u || u.includes("NIEMAIA")) return "";
  const pares: [string, string][] = [["CSR", "#02"], ["TEIXEIRA", "#01"], ["IDEAL", "#03"]];
  return pares.find(([k]) => u.includes(k))?.[1] ?? d.clientes.find((c) => !c.e_niemaia && u.includes(c.nome.split(" ")[0]))?.codigo ?? "";
}
