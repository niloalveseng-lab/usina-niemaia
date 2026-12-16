import { useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CloudOff, RefreshCw } from "lucide-react";
import { fonte } from "../lib/fonte";
import { lerFila, ouvirFila, sincronizar } from "../lib/fila";

const online = () => navigator.onLine;
const ouvirRede = (f: () => void) => { addEventListener("online", f); addEventListener("offline", f); return () => { removeEventListener("online", f); removeEventListener("offline", f); }; };
const filaJson = () => JSON.stringify(lerFila());

/** Indicador de sinal e da fila offline; envia sozinho quando a conexão volta */
export default function Conexao() {
  const conectado = useSyncExternalStore(ouvirRede, online);
  const fila = JSON.parse(useSyncExternalStore(ouvirFila, filaJson)) as ReturnType<typeof lerFila>;
  const [enviando, setEnviando] = useState(false);
  const qc = useQueryClient();
  const pendentes = fila.filter((x) => !x.erro).length, recusados = fila.length - pendentes;

  const enviar = async () => {
    if (enviando || !navigator.onLine || !lerFila().some((x) => !x.erro)) return;
    setEnviando(true);
    try { const r = await sincronizar(fonte); if (r.enviados) qc.invalidateQueries({ queryKey: ["dados"] }); }
    finally { setEnviando(false); }
  };
  useEffect(() => { if (conectado) void enviar(); }, [conectado]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => void enviar(), 60_000); return () => clearInterval(t); });

  if (conectado && !fila.length) return null;
  return (
    <div className="flex items-center gap-2" role="status">
      {!conectado && <span className="flex items-center gap-1.5 rounded-full border border-sinal/30 bg-sinal/10 px-2.5 py-1 text-[11px] font-semibold text-sinal"><CloudOff size={13} /> Sem sinal</span>}
      {pendentes > 0 && (
        <button onClick={enviar} disabled={!conectado || enviando} title="Lançamentos guardados no aparelho"
          className="flex items-center gap-1.5 rounded-full border border-white/10 bg-asfalto-800 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-60">
          <RefreshCw size={13} className={enviando ? "animate-spin" : ""} /> {pendentes} na fila
        </button>
      )}
      {recusados > 0 && <span className="rounded-full border border-erro/30 bg-erro/10 px-2.5 py-1 text-[11px] font-semibold text-erro" title={fila.filter((x) => x.erro).map((x) => x.erro).join("\n")}>{recusados} recusado(s)</span>}
    </div>
  );
}
