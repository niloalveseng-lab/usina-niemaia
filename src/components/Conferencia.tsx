import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Minus, Plus, RotateCw, X } from "lucide-react";
import { validarFicha, normPlaca } from "../lib/validacao";
import { dataBR, num, arred } from "../lib/format";
import type { Dados, FichaLida, LinhaLida, Saida } from "../lib/tipos";

export const OBRAS = ["RUAS", "ALÇA", "POLO", "OUTRA"];

interface Props {
  ficha: FichaLida; dados: Dados; origem: "foto" | "pdf";
  onFechar(): void; onAprovar(linhas: Saida[]): Promise<void>; gravando: boolean;
}

/** Tela de conferência: imagem à esquerda (zoom, giro, realce) e tabela editável à direita */
export default function Conferencia({ ficha, dados, origem, onFechar, onAprovar, gravando }: Props) {
  const [linhas, setLinhas] = useState<LinhaLida[]>(ficha.linhas);
  const [data, setData] = useState(ficha.data);
  const [sel, setSel] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [giro, setGiro] = useState(270); // a foto da ficha costuma vir de lado (cabeçalho à esquerda)
  const niemaia = new Set(dados.clientes.filter((c) => c.e_niemaia).map((c) => c.codigo));

  const notasExistentes = useMemo(
    () => new Map(dados.saidas.map((s) => [s.numero_nota, dataBR(s.data)] as [string, string])), [dados.saidas]);
  const avisos = useMemo(() => validarFicha(linhas, { pesoMin: 5, pesoMax: 40, veiculos: dados.veiculos, notasExistentes }),
    [linhas, dados.veiculos, notasExistentes]);
  const erros = avisos.filter((a) => a.nivel === "erro");
  const soma = arred(linhas.reduce((a, l) => a + (Number(l.peso_t) || 0), 0));
  const porCli = linhas.reduce<Record<string, { n: number; t: number }>>((a, l) => {
    const k = l.cliente_codigo ?? "?"; a[k] = { n: (a[k]?.n ?? 0) + 1, t: arred((a[k]?.t ?? 0) + Number(l.peso_t)) }; return a;
  }, {});
  const nomes = Object.fromEntries(dados.clientes.map((c) => [c.codigo, c.nome]));
  const avisoDe = (n: number, campo: string) => avisos.find((a) => a.linha === n && a.campo === campo);

  const set = (n: number, campo: keyof LinhaLida, v: string) =>
    setLinhas((ls) => ls.map((l) => (l.n === n ? { ...l, [campo]: campo === "peso_t" ? Number(v.replace(",", ".")) : v, confianca: "alta" } : l)));

  const aprovar = () => onAprovar(linhas.map((l) => ({
    id: crypto.randomUUID(), data, numero_nota: l.numero_nota, placa: normPlaca(l.placa), hora_inicial: l.hora_inicial,
    hora_final: l.hora_final, peso_t: Number(l.peso_t), cliente_codigo: l.cliente_codigo, destino: l.destino,
    obra_destino: l.obra_destino ?? null, observacao: l.observacao || null, origem, status: "aprovado",
  })));

  const cel = (l: LinhaLida, campo: keyof LinhaLida, w = "w-20", tipo = "text") => {
    const av = avisoDe(l.n, campo);
    return (
      <input type={tipo} value={String(l[campo] ?? "")} onChange={(e) => set(l.n, campo, e.target.value)} title={av?.texto}
        className={`${w} rounded-md border bg-asfalto-950 px-1.5 py-1 text-xs text-white outline-none focus:border-laranja ${
          av?.nivel === "erro" ? "border-erro/70" : av ? "border-sinal/60 bg-sinal/5" : l.confianca !== "alta" ? "border-sinal/40" : "border-white/10"}`} />
    );
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col bg-asfalto-950/98 backdrop-blur" role="dialog" aria-label="Conferência da ficha">
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3">
        <h2 className="text-lg font-extrabold text-white">Conferir ficha de saída</h2>
        <label className="flex items-center gap-2 text-sm">Data <input type="date" className="campo w-auto" value={data} onChange={(e) => setData(e.target.value)} /></label>
        <span className="text-sm text-asfalto-400">{linhas.length} cargas · <b className="num text-white">{num(soma)} t</b></span>
        <button onClick={onFechar} className="btn-sec ml-auto" aria-label="Fechar"><X size={16} /> Fechar</button>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* imagem */}
        <div className="relative min-h-[260px] overflow-auto border-b border-white/10 bg-black lg:border-b-0 lg:border-r">
          <div className="sticky left-2 top-2 z-10 flex w-fit gap-1">
            <button className="btn-sec px-2 py-1.5" onClick={() => setZoom((z) => Math.min(4, z + 0.25))} aria-label="Aproximar"><Plus size={14} /></button>
            <button className="btn-sec px-2 py-1.5" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label="Afastar"><Minus size={14} /></button>
            <button className="btn-sec px-2 py-1.5" onClick={() => setGiro((g) => (g + 90) % 360)} aria-label="Girar"><RotateCw size={14} /></button>
          </div>
          <div className="flex min-h-full items-center justify-center p-6">
            <div className="relative" style={{ transform: `scale(${zoom}) rotate(${giro}deg)`, transformOrigin: "center", transition: "transform .3s" }}>
              <img src={ficha.imagem} alt="Ficha de saída enviada" className="select-none" draggable={false}
                style={giro % 180 ? { maxWidth: "62vh", maxHeight: "38vw" } : { maxHeight: "70vh", maxWidth: "100%" }} />
              {sel !== null && (
                // realce aproximado da linha selecionada no modelo de ficha de 20 linhas (coordenadas da foto original)
                <div className="pointer-events-none absolute rounded-sm border-2 border-laranja bg-laranja/15"
                  style={{ left: `${11.2 + (sel - 1) * 4.05}%`, width: "4.2%", top: "8%", bottom: "15%" }} />
              )}
            </div>
          </div>
        </div>

        {/* tabela */}
        <div className="flex min-h-0 flex-col">
          <div className="min-h-0 flex-1 overflow-auto p-3">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-asfalto-950 text-left text-asfalto-400">
                <tr>{["Nº", "Nota", "Placa", "Início", "Fim", "Peso (t)", "Cliente", "Destino", "Obra"].map((h) => <th key={h} className="px-1 py-2 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.n} onClick={() => setSel(l.n)} className={`border-t border-white/5 ${sel === l.n ? "bg-laranja/10" : ""}`}>
                    <td className="px-1 py-1 text-asfalto-400">{String(l.n).padStart(2, "0")}</td>
                    <td className="px-1">{cel(l, "numero_nota", "w-16")}</td>
                    <td className="px-1">
                      {cel(l, "placa", "w-24")}
                    </td>
                    <td className="px-1">{cel(l, "hora_inicial", "w-16")}</td>
                    <td className="px-1">{cel(l, "hora_final", "w-16")}</td>
                    <td className="px-1">{cel(l, "peso_t", "w-16")}</td>
                    <td className="px-1">
                      <select value={l.cliente_codigo ?? ""} onChange={(e) => set(l.n, "cliente_codigo", e.target.value)}
                        className={`w-32 rounded-md border bg-asfalto-950 px-1 py-1 text-xs text-white ${l.cliente_codigo ? "border-white/10" : "border-erro/70"}`}
                        title={`Lido: ${l.cliente_lido}`}>
                        <option value="">— {l.cliente_lido}</option>
                        {dados.clientes.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} {c.nome}</option>)}
                      </select>
                    </td>
                    <td className="px-1">{cel(l, "destino", "w-24")}</td>
                    <td className="px-1">
                      {niemaia.has(l.cliente_codigo ?? "") ? (
                        <select value={l.obra_destino ?? ""} onChange={(e) => set(l.n, "obra_destino", e.target.value)}
                          className="w-20 rounded-md border border-white/10 bg-asfalto-950 px-1 py-1 text-xs text-white">
                          <option value="">a definir</option>{OBRAS.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      ) : <span className="text-asfalto-600">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-white/10 p-3">
            <div className="mb-2 flex flex-wrap gap-2 text-xs">
              {Object.entries(porCli).map(([c, v]) => (
                <span key={c} className="rounded-lg bg-white/5 px-2 py-1">{nomes[c] ?? "sem cliente"}: <b className="num text-white">{v.n} cargas · {num(v.t)} t</b></span>
              ))}
            </div>
            <div className="max-h-28 space-y-1 overflow-auto text-xs">
              {avisos.length === 0 && <p className="flex items-center gap-2 text-ok"><CheckCircle2 size={14} /> Nenhuma pendência.</p>}
              {avisos.map((a, i) => (
                <button key={i} onClick={() => setSel(a.linha)} className={`flex w-full items-start gap-2 text-left ${a.nivel === "erro" ? "text-erro" : "text-sinal"}`}>
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" /> Linha {a.linha}: {a.texto}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="text-xs text-asfalto-400">{erros.length ? `${erros.length} erro(s) bloqueiam a aprovação` : "Alertas não bloqueiam; confira antes de aprovar."}</span>
              <button className="btn-primario ml-auto" disabled={!!erros.length || gravando} onClick={aprovar}>
                <CheckCircle2 size={16} /> {gravando ? "Gravando…" : `Aprovar ${linhas.length} cargas`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
