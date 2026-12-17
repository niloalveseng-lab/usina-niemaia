import { useEffect, useState } from "react";
import { Plus, Save, Trash2, Loader2 } from "lucide-react";
import { thead } from "./ui";
import type { Linha } from "../lib/cadastros";

export interface Coluna {
  campo: string; rotulo: string; tipo?: "texto" | "numero" | "bool" | "select" | "data";
  opcoes?: { valor: string; rotulo: string }[]; obrigatorio?: boolean; largura?: string; maiusculo?: boolean; somenteNovo?: boolean;
}

/** Tabela de cadastro editável: altera na linha e salva; "Novo" abre uma linha em branco */
export default function TabelaEditavel({ linhas, colunas, novo, onSalvar, onRemover, carregando, chave = "id" }: {
  linhas: Linha[]; colunas: Coluna[]; novo?: Linha; carregando?: boolean; chave?: string;
  onSalvar(l: Linha): Promise<void>; onRemover?(l: Linha): Promise<void>;
}) {
  const [edit, setEdit] = useState<Record<string, Linha>>({});
  const [extras, setExtras] = useState<Linha[]>([]);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => { setEdit({}); }, [linhas]);

  const k = (l: Linha, i: number) => String(l[chave] ?? `novo-${i}`);
  const todas = [...extras.map((l, i) => ({ ...l, __k: `novo-${i}` })), ...linhas.map((l, i) => ({ ...l, __k: k(l, i) }))];
  const valor = (l: Linha & { __k: string }) => ({ ...l, ...(edit[l.__k] ?? {}) });
  const mudou = (key: string) => !!edit[key] || key.startsWith("novo-");
  const faltando = (l: Linha) => colunas.filter((c) => c.obrigatorio && (l[c.campo] === "" || l[c.campo] === null || l[c.campo] === undefined)).map((c) => c.rotulo);

  async function salvar(l: Linha & { __k: string }) {
    const v = valor(l);
    const f = faltando(v);
    if (f.length) { setErro(`Preencha: ${f.join(", ")}`); return; }
    const { __k, ...limpo } = v;
    setSalvando(__k); setErro(null);
    try {
      await onSalvar(limpo);
      if (__k.startsWith("novo-")) setExtras((x) => x.filter((_, i) => `novo-${i}` !== __k));
      setEdit((e) => { const n = { ...e }; delete n[__k]; return n; });
    } catch (e) { setErro((e as Error).message); } finally { setSalvando(null); }
  }
  async function remover(l: Linha & { __k: string }) {
    if (l.__k.startsWith("novo-")) { setExtras((x) => x.filter((_, i) => `novo-${i}` !== l.__k)); return; }
    if (!onRemover || !window.confirm("Excluir este cadastro?")) return;
    setErro(null);
    try { await onRemover(l); } catch (e) { setErro((e as Error).message); }
  }
  const set = (key: string, campo: string, v: unknown) => {
    if (key.startsWith("novo-")) { setExtras((x) => x.map((l, i) => (`novo-${i}` === key ? { ...l, [campo]: v } : l))); return; }
    setEdit((e) => ({ ...e, [key]: { ...(e[key] ?? {}), [campo]: v } }));
  };

  function celula(l: Linha & { __k: string }, c: Coluna) {
    const v = valor(l)[c.campo];
    const travado = c.somenteNovo && !l.__k.startsWith("novo-");
    const cls = "campo !py-1.5 text-sm";
    if (c.tipo === "bool") return <input type="checkbox" aria-label={c.rotulo} checked={!!v} onChange={(e) => set(l.__k, c.campo, e.target.checked)} />;
    if (c.tipo === "select") return (
      <select className={cls} aria-label={c.rotulo} value={String(v ?? "")} disabled={travado} onChange={(e) => set(l.__k, c.campo, e.target.value || null)}>
        {!c.obrigatorio && <option value="">—</option>}
        {c.opcoes?.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>);
    return <input className={cls} aria-label={c.rotulo} disabled={travado}
      type={c.tipo === "numero" ? "number" : c.tipo === "data" ? "date" : "text"} step="any"
      value={v === null || v === undefined ? "" : String(v)}
      onChange={(e) => {
        const t = e.target.value;
        set(l.__k, c.campo, c.tipo === "numero" ? (t === "" ? null : Number(t)) : c.maiusculo ? t.toUpperCase() : t === "" && !c.obrigatorio ? null : t);
      }} />;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        {novo && <button className="btn-primario" onClick={() => setExtras((x) => [{ ...novo }, ...x])}><Plus size={16} /> Novo</button>}
        {carregando && <Loader2 className="animate-spin text-asfalto-400" size={18} />}
        {erro && <span className="text-sm text-erro" role="alert">{erro}</span>}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className={thead}><tr>{colunas.map((c) => <th key={c.campo} className={`whitespace-nowrap px-2 py-2 font-semibold ${c.largura ?? ""}`}>{c.rotulo}{c.obrigatorio ? " *" : ""}</th>)}<th className="w-24" /></tr></thead>
          <tbody>
            {todas.map((l) => (
              <tr key={l.__k} className={`border-t border-white/5 ${l.__k.startsWith("novo-") ? "bg-laranja/5" : ""}`}>
                {colunas.map((c) => <td key={c.campo} className={`px-2 py-1.5 ${c.largura ?? ""}`}>{celula(l, c)}</td>)}
                <td className="whitespace-nowrap px-2 py-1.5 text-right">
                  {mudou(l.__k) && <button className="btn-primario !px-2 !py-1" onClick={() => salvar(l)} disabled={salvando === l.__k} aria-label="Salvar">{salvando === l.__k ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}</button>}
                  {(onRemover || l.__k.startsWith("novo-")) && <button className="btn-sec ml-1 !px-2 !py-1" onClick={() => remover(l)} aria-label="Excluir"><Trash2 size={14} /></button>}
                </td>
              </tr>
            ))}
            {!todas.length && <tr><td colSpan={colunas.length + 1} className="px-3 py-6 text-center text-asfalto-400">Nenhum cadastro.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
