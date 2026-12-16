import { motion } from "framer-motion";
import { X } from "lucide-react";
import type { ReactNode } from "react";

/** Janela modal simples (tela cheia no celular) */
export function Modal({ titulo, onFechar, children, largura = "max-w-xl", rodape }: {
  titulo: string; onFechar(): void; children: ReactNode; largura?: string; rodape?: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={titulo}>
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
        className={`card flex max-h-[95dvh] w-full ${largura} flex-col rounded-b-none !bg-asfalto-900 sm:rounded-b-2xl`}>
        <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
          <h2 className="text-lg font-bold text-white">{titulo}</h2>
          <button className="btn-sec !px-3" onClick={onFechar} aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {rodape && <div className="border-t border-white/5 px-5 py-3">{rodape}</div>}
      </motion.div>
    </div>
  );
}

export function Campo({ rotulo, erro, children, className = "" }: { rotulo: string; erro?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="rotulo">{rotulo}</span>
      <div className="mt-1">{children}</div>
      {erro && <span className="mt-1 block text-xs text-erro">{erro}</span>}
    </label>
  );
}

export function Titulo({ sobre, titulo, children }: { sobre: string; titulo: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="rotulo text-laranja">{sobre}</p>
        <h1 className="text-2xl font-extrabold text-white">{titulo}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Aviso({ tipo = "alerta", children }: { tipo?: "alerta" | "erro" | "ok"; children: ReactNode }) {
  const cor = tipo === "erro" ? "border-erro/30 text-erro" : tipo === "ok" ? "border-ok/30 text-ok" : "border-sinal/30 text-sinal";
  return <div className={`rounded-xl border bg-asfalto-950/60 px-4 py-3 text-sm ${cor}`}>{children}</div>;
}

export function Th({ children }: { children: ReactNode }) {
  return <th className="whitespace-nowrap px-3 py-2 font-semibold">{children}</th>;
}
export const thead = "bg-asfalto-950/60 text-left text-[11px] uppercase tracking-wider text-asfalto-400";
export const tr = "num border-t border-white/5 hover:bg-white/[.03]";
export const dica = { background: "#121417", border: "1px solid #31363c", borderRadius: 12, fontSize: 12 };
export const eixo = { stroke: "#454b53", tick: { fill: "#8a929c", fontSize: 11 }, tickLine: false };
