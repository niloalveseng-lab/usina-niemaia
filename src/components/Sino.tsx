import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { AlertOctagon, AlertTriangle, Bell, Info } from "lucide-react";
import { alertas, type Alerta, type Severidade } from "../lib/gestao";
import { dataBR } from "../lib/format";
import type { Dados } from "../lib/tipos";

const ICONE: Record<Severidade, typeof Info> = { erro: AlertOctagon, alerta: AlertTriangle, info: Info };
const COR: Record<Severidade, string> = { erro: "text-erro", alerta: "text-sinal", info: "text-asfalto-400" };

/** Sino de alertas automáticos (seção 10 da especificação) */
export default function Sino({ dados, dataRef }: { dados: Dados; dataRef: string }) {
  const [aberto, setAberto] = useState(false);
  const [verInfo, setVerInfo] = useState(false);
  const nav = useNavigate();
  // calcula depois da primeira pintura da tela, para não atrasar o painel
  const [lista, setLista] = useState<Alerta[]>([]);
  useEffect(() => { const t = setTimeout(() => setLista(alertas(dados, dataRef)), 150); return () => clearTimeout(t); }, [dados, dataRef]);
  const importantes = lista.filter((a) => a.severidade !== "info");
  const mostrados = verInfo ? lista : importantes;
  return (
    <div className="relative">
      <button className="btn-sec relative !px-3" onClick={() => setAberto(!aberto)} aria-label={`Alertas: ${importantes.length}`} aria-expanded={aberto}>
        <Bell size={18} />
        {importantes.length > 0 && (
          <m.span key={importantes.length} initial={{ scale: 0.4 }} animate={{ scale: 1 }}
            className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#c2410c] px-1 text-[10px] font-bold text-white">{importantes.length}</m.span>
        )}
      </button>
      <AnimatePresence>
        {aberto && (
          <m.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="card absolute right-0 top-12 z-40 max-h-[70vh] w-[min(92vw,420px)] overflow-y-auto p-2 shadow-2xl" role="dialog" aria-label="Alertas">
            <div className="flex items-center justify-between px-2 py-1.5">
              <b className="text-white">Alertas até {dataBR(dataRef)}</b>
              <label className="flex items-center gap-1 text-xs text-asfalto-400"><input type="checkbox" checked={verInfo} onChange={(e) => setVerInfo(e.target.checked)} /> dias sem lançamento</label>
            </div>
            {!mostrados.length && <p className="px-2 py-4 text-sm text-asfalto-400">Nenhum alerta.</p>}
            {mostrados.map((a, i) => {
              const I = ICONE[a.severidade];
              return (
                <button key={i} onClick={() => { setAberto(false); nav(a.rota); }} className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5">
                  <I size={16} className={`mt-0.5 shrink-0 ${COR[a.severidade]}`} />
                  <span className="text-asfalto-200">{a.texto}{a.data && <span className="block text-[11px] text-asfalto-400">{dataBR(a.data)}</span>}</span>
                </button>
              );
            })}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
