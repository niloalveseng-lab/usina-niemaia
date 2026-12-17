import SoPara from "../components/SoPara";
import { textoFila } from "../lib/fila";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, FileText, Loader2, Plus, Printer, Sparkles } from "lucide-react";
import Conferencia from "../components/Conferencia";
import FormSaida from "../components/FormSaida";
import { CORES } from "../components/graficos";
import { daUsina, porCliente, tempoCarga } from "../lib/calculos";
import { useFiltro } from "../lib/contexto";
import { fonte } from "../lib/fonte";
import { dataBR, num } from "../lib/format";
import { modoDemo, leituraIA } from "../lib/supabase";
import { useGravarSaidas } from "../lib/useDados";
import type { Dados, FichaLida, Saida } from "../lib/tipos";

const ORIGEM: Record<string, string> = { planilha: "planilha", foto: "foto", pdf: "PDF", manual: "manual" };

export default function Expedicao({ dados }: { dados: Dados }) {
  const { data, setData, usina } = useFiltro();
  const [cli, setCli] = useState("");
  const [placa, setPlaca] = useState("");
  const [ficha, setFicha] = useState<{ f: FichaLida; origem: "foto" | "pdf" } | null>(null);
  const [lendo, setLendo] = useState(false);
  const [form, setForm] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "alerta"; texto: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const gravar = useGravarSaidas();

  const nomes = Object.fromEntries(dados.clientes.map((c) => [c.codigo, c.nome]));
  const doDia = useMemo(() => dados.saidas.filter(daUsina(usina)).filter((s) => s.data === data)
    .sort((a, b) => a.numero_nota.localeCompare(b.numero_nota, "pt-BR", { numeric: true })), [dados.saidas, data, usina]);
  const lista = doDia.filter((s) => (!cli || s.cliente_codigo === cli) && (!placa || (s.placa ?? "").includes(placa.toUpperCase())));
  const totais = porCliente(doDia);
  const total = lista.reduce((a, s) => a + s.peso_t, 0);

  async function enviarArquivo(arq: File) {
    setLendo(true); setMsg(null);
    try {
      const f = await fonte.lerFicha(arq);
      setFicha({ f, origem: arq.type === "application/pdf" ? "pdf" : "foto" });
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as Error).message });
    } finally { setLendo(false); }
  }

  async function salvar(linhas: Saida[]) {
    try {
      const r = await gravar.mutateAsync(linhas);
      setFicha(null); setForm(false);
      if (linhas[0]) setData(linhas[0].data);
      setMsg(r.naFila ? { tipo: "alerta", texto: textoFila(r.naFila) } : { tipo: "ok", texto: `${r.gravadas} carga(s) lançada(s).${r.repetidas.length ? ` Já lançadas antes (não duplicadas): ${r.repetidas.join(", ")}.` : ""}` });
    } catch (e) { setMsg({ tipo: "erro", texto: (e as Error).message }); }
  }

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-end gap-3">
        <div>
          <p className="rotulo text-laranja">Expedição · CBUQ</p>
          <h1 className="text-2xl font-extrabold text-white">Saídas de {dataBR(data)}</h1>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button className="btn-sec" onClick={() => window.print()}><Printer size={16} /> Imprimir controle</button>
          <SoPara acao="expedicao"><button className="btn-primario" onClick={() => setForm(true)}><Plus size={16} /> Nova carga</button></SoPara>
        </div>
      </div>

      {/* envio de foto – botão grande (só com a leitura por IA ligada) */}
      {leituraIA && <SoPara acao="expedicao"><motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} onClick={() => inputRef.current?.click()} disabled={lendo}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) enviarArquivo(f); }}
        className="no-print card textura group flex w-full items-center gap-4 border-dashed border-laranja/40 p-5 text-left transition hover:border-laranja">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-laranja text-white shadow-lg shadow-laranja/30">
          {lendo ? <Loader2 className="animate-spin" /> : <Camera />}
        </span>
        <span>
          <span className="block text-lg font-extrabold text-white">{lendo ? "Lendo a ficha…" : "Enviar foto da ficha"}</span>
          <span className="text-sm text-asfalto-400">Foto do celular, JPG, PNG ou PDF. Arraste aqui ou toque. A IA lê as 20 linhas e você confere antes de aprovar.</span>
          {modoDemo && <span className="mt-1 flex items-center gap-1 text-xs text-sinal"><Sparkles size={12} /> Demonstração: usa a leitura da ficha de 16/12/2026.</span>}
        </span>
      </motion.button></SoPara>}
      <input ref={inputRef} type="file" accept="image/*,application/pdf" capture="environment" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) enviarArquivo(f); e.target.value = ""; }} />

      <AnimatePresence>
        {msg && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className={`no-print rounded-xl border px-4 py-3 text-sm ${msg.tipo === "ok" ? "border-ok/30 bg-ok/10 text-ok" : msg.tipo === "alerta" ? "border-sinal/30 bg-sinal/10 text-sinal" : "border-erro/30 bg-erro/10 text-erro"}`}>
            {msg.texto}
          </motion.div>
        )}
      </AnimatePresence>

      {/* totais por cliente */}
      <div className="no-print grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4"><div className="rotulo">Total do dia</div>
          <div className="num text-2xl font-extrabold text-laranja">{num(doDia.reduce((a, s) => a + s.peso_t, 0))} <span className="text-sm text-asfalto-400">t</span></div>
          <div className="text-xs text-asfalto-400">{doDia.length} cargas</div></div>
        {totais.map((t, i) => (
          <button key={t.codigo} onClick={() => setCli(cli === t.codigo ? "" : t.codigo)}
            className={`card p-4 text-left transition hover:bg-asfalto-800 ${cli === t.codigo ? "ring-1 ring-laranja/50" : ""}`}>
            <div className="rotulo flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: CORES[i % CORES.length] }} />{nomes[t.codigo] ?? t.codigo}</div>
            <div className="num text-2xl font-extrabold text-white">{num(t.producao_t)} <span className="text-sm text-asfalto-400">t</span></div>
            <div className="text-xs text-asfalto-400">{t.cargas} cargas</div>
          </button>
        ))}
      </div>

      {/* filtros + tabela */}
      <div className="card overflow-hidden">
        <div className="no-print flex flex-wrap gap-2 border-b border-white/5 p-3">
          <select className="campo w-auto" value={cli} onChange={(e) => setCli(e.target.value)} aria-label="Filtrar cliente">
            <option value="">Todos os clientes</option>{dados.clientes.map((c) => <option key={c.codigo} value={c.codigo}>{c.nome}</option>)}
          </select>
          <input className="campo w-36" placeholder="Placa" value={placa} onChange={(e) => setPlaca(e.target.value)} aria-label="Filtrar placa" />
          <span className="ml-auto self-center text-xs text-asfalto-400">{lista.length} cargas · <b className="num text-white">{num(total)} t</b></span>
        </div>
        {lista.length === 0 ? (
          <div className="p-10 text-center text-sm text-asfalto-400"><FileText className="mx-auto mb-2" />Nenhuma carga neste dia. Envie a foto da ficha ou lance uma carga.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-asfalto-950/60 text-left text-[11px] uppercase tracking-wider text-asfalto-400">
                <tr>{["Nº", "Nota", "Placa", "Início", "Fim", "Carga", "Peso (t)", "Cliente", "Destino", "Obra", "Origem"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {lista.map((s, i) => (
                  <motion.tr key={s.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.015, 0.4) }}
                    className="border-t border-white/5 hover:bg-white/[.03]">
                    <td className="px-3 py-2 text-asfalto-400">{String(i + 1).padStart(2, "0")}</td>
                    <td className="num px-3 font-semibold text-white">{s.numero_nota}</td>
                    <td className="px-3">{s.placa ?? "—"}</td>
                    <td className="num px-3">{s.hora_inicial ?? "—"}</td>
                    <td className="num px-3">{s.hora_final ?? "—"}</td>
                    <td className="num px-3">{tempoCarga(s) !== null ? `${tempoCarga(s)} min` : "—"}</td>
                    <td className="num px-3 font-semibold text-white">{num(s.peso_t)}</td>
                    <td className="px-3">{nomes[s.cliente_codigo ?? ""] ?? "—"}</td>
                    <td className="px-3">{s.destino ?? "—"}</td>
                    <td className="px-3">{s.obra_destino ?? (dados.clientes.find((c) => c.codigo === s.cliente_codigo)?.e_niemaia ? <span className="text-sinal">a definir</span> : "—")}</td>
                    <td className="px-3"><span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px]">{ORIGEM[s.origem]}</span></td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* impressão no padrão da ficha */}
      <div className="print-only text-black">
        <div style={{ display: "flex", alignItems: "center", gap: 16, borderBottom: "2px solid #000", paddingBottom: 8 }}>
          <img src={`${import.meta.env.BASE_URL}brand/niemaia-logo-light-420.png`} alt="NIEMAIA" style={{ height: 60 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: 18 }}>CONTROLE DE SAÍDA – CBUQ</div>
            <div>USINA MAGNUM 120 MAX · CIDADE: APARECIDA/PB</div>
          </div>
          <div style={{ fontWeight: 700 }}>DATA: {dataBR(data)}</div>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8, fontSize: 11 }}>
          <thead><tr>{["Nº", "Nº NOTA", "PLACA", "HORA INICIAL", "HORA FINAL", "PESO (t)", "CLIENTE", "DESTINO", "OBSERVAÇÃO"].map((h) =>
            <th key={h} style={{ border: "1px solid #000", padding: 4 }}>{h}</th>)}</tr></thead>
          <tbody>
            {Array.from({ length: Math.max(20, doDia.length) }, (_, i) => doDia[i]).map((s, i) => (
              <tr key={i}>{[String(i + 1).padStart(2, "0"), s?.numero_nota, s?.placa, s?.hora_inicial, s?.hora_final, s ? num(s.peso_t) : "",
                s ? nomes[s.cliente_codigo ?? ""] : "", s?.destino, s?.obra_destino].map((v, j) =>
                <td key={j} style={{ border: "1px solid #000", padding: 4, height: 20 }}>{v ?? ""}</td>)}</tr>
            ))}
            <tr><td colSpan={5} style={{ border: "1px solid #000", padding: 4, fontWeight: 700, textAlign: "right" }}>TOTAL</td>
              <td style={{ border: "1px solid #000", padding: 4, fontWeight: 700 }}>{num(doDia.reduce((a, s) => a + s.peso_t, 0))}</td><td colSpan={3} style={{ border: "1px solid #000" }} /></tr>
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {ficha && <Conferencia ficha={ficha.f} origem={ficha.origem} dados={dados} gravando={gravar.isPending} onFechar={() => setFicha(null)} onAprovar={salvar} />}
        {form && <FormSaida dados={dados} dataPadrao={data} gravando={gravar.isPending} onFechar={() => setForm(false)} onSalvar={(s) => salvar([s])} />}
      </AnimatePresence>
    </div>
  );
}
