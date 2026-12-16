import { useMemo, useState } from "react";
import { CalendarDays, CalendarRange, Copy, FileSpreadsheet, FileText, HardHat, MessageCircle, Printer, Receipt, Wallet } from "lucide-react";
import { Aviso, Titulo } from "../components/ui";
import { useFiltro } from "../lib/contexto";
import { baixar, csv, xlsxBlob } from "../lib/excel";
import { mesBR } from "../lib/format";
import { boletimCliente, cbuqPorObra, custoMensal, fmt, resumoDiario, resumoMensal, textoWhatsApp, type Coluna, type Relatorio } from "../lib/relatorios";
import type { Dados } from "../lib/tipos";

type Tipo = "diario" | "mensal" | "boletim" | "obra" | "custo";
const TIPOS: { id: Tipo; rotulo: string; icone: typeof FileText }[] = [
  { id: "diario", rotulo: "Resumo diário", icone: CalendarDays },
  { id: "mensal", rotulo: "Resumo mensal", icone: CalendarRange },
  { id: "boletim", rotulo: "Boletim por cliente", icone: Receipt },
  { id: "obra", rotulo: "CBUQ por obra NIEMAIA", icone: HardHat },
  { id: "custo", rotulo: "Custo mensal", icone: Wallet },
];

/** Relatórios: prévia em folha A4, PDF pela impressão do navegador, Excel com filtros e CSV */
export default function Relatorios({ dados }: { dados: Dados }) {
  const { data, usina } = useFiltro();
  const [tipo, setTipo] = useState<Tipo>("diario");
  const meses = useMemo(() => [...new Set(dados.saidas.map((s) => s.data.slice(0, 7)))].sort().reverse(), [dados.saidas]);
  const [mes, setMes] = useState(data.slice(0, 7));
  const clientes = useMemo(() => [...new Set(dados.saidas.map((s) => s.cliente_codigo).filter(Boolean))].sort() as string[], [dados.saidas]);
  const [cliente, setCliente] = useState(clientes.includes("#02") ? "#02" : clientes[0] ?? "");
  const [ini, setIni] = useState(`${data.slice(0, 7)}-01`);
  const [fim, setFim] = useState(data);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [gerando, setGerando] = useState(false);

  const rel: Relatorio = useMemo(() => {
    switch (tipo) {
      case "diario": return resumoDiario(dados, data, usina);
      case "mensal": return resumoMensal(dados, mes, usina);
      case "boletim": return boletimCliente(dados, cliente, ini, fim, usina);
      case "obra": return cbuqPorObra(dados, ini, fim, usina);
      default: return custoMensal(dados, usina);
    }
  }, [tipo, dados, data, usina, mes, cliente, ini, fim]);

  const excel = async () => {
    setGerando(true); setMsg(null);
    try { baixar(await xlsxBlob(rel), `${rel.arquivo}.xlsx`); setMsg({ tipo: "ok", texto: `Planilha ${rel.arquivo}.xlsx gerada.` }); }
    catch (e) { setMsg({ tipo: "erro", texto: `Não foi possível gerar o Excel: ${(e as Error).message}` }); }
    finally { setGerando(false); }
  };
  const principal = rel.tabelas.reduce((a, t) => (t.linhas.length > a.linhas.length ? t : a), rel.tabelas[0]);
  const baixarCsv = () => baixar(new Blob([csv(principal)], { type: "text/csv;charset=utf-8" }), `${rel.arquivo}.csv`);
  const texto = tipo === "diario" ? textoWhatsApp(rel) : "";
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); setMsg({ tipo: "ok", texto: "Resumo copiado. Cole no grupo do WhatsApp." }); }
    catch { setMsg({ tipo: "erro", texto: "O navegador bloqueou a cópia. Selecione o texto abaixo e copie manualmente." }); }
  };

  return (
    <div className="space-y-5">
      <div className="no-print space-y-4">
        <Titulo sobre="Relatórios" titulo="Relatórios para gestão e faturamento">
          {tipo === "diario" && <>
            <button className="btn-sec" onClick={copiar}><Copy size={16} /> Copiar para WhatsApp</button>
            <a className="btn-sec" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> Abrir no WhatsApp</a>
          </>}
          <button className="btn-sec" onClick={baixarCsv}><FileText size={16} /> CSV</button>
          <button className="btn-sec" onClick={excel} disabled={gerando}><FileSpreadsheet size={16} /> {gerando ? "Gerando…" : "Excel"}</button>
          <button className="btn-primario" onClick={() => window.print()}><Printer size={16} /> PDF (A4)</button>
        </Titulo>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {TIPOS.map(({ id, rotulo, icone: I }) => (
            <button key={id} onClick={() => setTipo(id)} aria-pressed={tipo === id}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition ${tipo === id ? "border-laranja/50 bg-laranja/10 text-white" : "border-white/10 text-asfalto-400 hover:text-white"}`}>
              <I size={16} className={tipo === id ? "text-laranja" : ""} />{rotulo}
            </button>
          ))}
        </div>

        <div className="card flex flex-wrap items-end gap-3 p-4 text-sm">
          {tipo === "diario" && <p className="text-asfalto-400">Dia: a data escolhida no topo da tela.</p>}
          {tipo === "mensal" && (
            <label className="block"><span className="rotulo">Mês</span>
              <select className="campo mt-1 !w-auto" value={mes} onChange={(e) => setMes(e.target.value)}>
                {meses.map((m) => <option key={m} value={m}>{mesBR(m)}</option>)}
              </select></label>
          )}
          {tipo === "boletim" && (
            <label className="block"><span className="rotulo">Cliente</span>
              <select className="campo mt-1 !w-auto" value={cliente} onChange={(e) => setCliente(e.target.value)}>
                {clientes.map((c) => <option key={c} value={c}>{c} · {dados.clientes.find((x) => x.codigo === c)?.nome ?? c}</option>)}
              </select></label>
          )}
          {(tipo === "boletim" || tipo === "obra") && <>
            <label className="block"><span className="rotulo">De</span><input type="date" className="campo mt-1 !w-auto" value={ini} onChange={(e) => setIni(e.target.value)} /></label>
            <label className="block"><span className="rotulo">Até</span><input type="date" className="campo mt-1 !w-auto" value={fim} onChange={(e) => setFim(e.target.value)} /></label>
          </>}
          {tipo === "custo" && <p className="text-asfalto-400">Todos os meses desde o início da operação (mesma base da view vw_custo_usina_mensal).</p>}
          <p className="ml-auto text-xs text-asfalto-400">PDF: na janela de impressão, escolha “Salvar como PDF”, papel A4.</p>
        </div>
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        {tipo === "diario" && <details className="card p-4 text-sm"><summary className="cursor-pointer font-semibold text-white">Texto do WhatsApp</summary>
          <pre className="mt-3 whitespace-pre-wrap font-sans text-asfalto-200">{texto}</pre></details>}
      </div>

      <Folha rel={rel} />
    </div>
  );
}

/** Texto longo quebra; números, datas e códigos ficam numa linha só */
const alinhar = (c: Coluna) => (c.tipo === "texto" ? ((c.largura ?? 0) >= 20 ? "" : "whitespace-nowrap") : c.tipo === "data" ? "whitespace-nowrap" : "whitespace-nowrap text-right");

/** Folha A4 (prévia e impressão) – fundo branco, logo NIEMAIA */
export function Folha({ rel }: { rel: Relatorio }) {
  const agora = new Date();
  return (
    <article className="folha-a4 mx-auto w-full max-w-[210mm] rounded-xl bg-white p-[12mm] text-[11px] leading-snug text-neutral-800 shadow-2xl" aria-label={rel.titulo}>
      <header className="flex items-center justify-between gap-4 border-b-2 border-[#F95414] pb-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#F95414]">Usina NIEMAIA</p>
          <h2 className="text-lg font-extrabold text-neutral-900">{rel.titulo}</h2>
          <p className="text-neutral-500">{rel.subtitulo}</p>
        </div>
        <img src={`${import.meta.env.BASE_URL}brand/niemaia-logo-light-420.png`} alt="NIEMAIA" className="h-16 w-auto" />
      </header>

      <section className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {rel.destaques.map((d) => (
          <div key={d.rotulo} className="rounded-lg border border-neutral-200 px-3 py-2">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-neutral-500">{d.rotulo}</div>
            <div className={`num text-sm font-bold ${d.valor.includes("[a preencher]") ? "text-amber-600" : "text-neutral-900"}`}>{d.valor}</div>
          </div>
        ))}
      </section>

      {rel.tabelas.map((t) => (
        <section key={t.titulo} className="mt-5">
          <h3 className="mb-1.5 break-after-avoid text-xs font-bold text-neutral-900">{t.titulo}</h3>
          {t.linhas.length === 0 ? <p className="text-neutral-500">Sem registros no período.</p> : (
            <div className="overflow-x-auto">
              <table className="num w-full border-collapse">
                <thead><tr className="bg-[#1C1F23] text-left text-[9px] uppercase tracking-wider text-white">
                  {t.colunas.map((c) => <th key={c.rotulo} className={`px-2 py-1.5 font-semibold ${alinhar(c)}`}>{c.rotulo}</th>)}
                </tr></thead>
                <tbody>
                  {t.linhas.map((l, i) => (
                    <tr key={i} className="border-b border-neutral-200 even:bg-neutral-50">
                      {l.map((v, j) => <td key={j} className={`px-2 py-1 ${alinhar(t.colunas[j])} ${v === "[a definir]" ? "text-amber-600" : ""}`}>{fmt(v, t.colunas[j].tipo)}</td>)}
                    </tr>
                  ))}
                </tbody>
                {t.total && <tfoot><tr className="border-t-2 border-neutral-800 font-bold">
                  {t.total.map((v, j) => <td key={j} className={`px-2 py-1.5 ${j === 0 ? "whitespace-nowrap" : alinhar(t.colunas[j])}`}>{v === null && j > 0 ? "" : fmt(v, t.colunas[j].tipo)}</td>)}
                </tr></tfoot>}
              </table>
            </div>
          )}
        </section>
      ))}

      {rel.notas.length > 0 && (
        <section className="mt-5 rounded-lg bg-neutral-100 px-3 py-2 text-[10px] text-neutral-600">
          {rel.notas.map((n) => <p key={n}>• {n}</p>)}
        </section>
      )}
      <footer className="mt-6 flex justify-between border-t border-neutral-200 pt-2 text-[9px] text-neutral-400">
        <span>NIEMAIA Construções Ltda · gerado pelo app USINA NIEMAIA</span>
        <span>{agora.toLocaleDateString("pt-BR")} {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
      </footer>
    </article>
  );
}
