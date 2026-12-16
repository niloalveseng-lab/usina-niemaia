import { useRef } from "react";
import { motion } from "framer-motion";
import { Camera, Loader2, Sparkles } from "lucide-react";

/** Botão grande de envio de documento (foto do celular, PDF, arrastar e soltar) */
export default function Envio({ titulo, lendo, textoLendo, descricao, demo, onArquivo }: {
  titulo: string; lendo: boolean; textoLendo: string; descricao: string; demo?: string; onArquivo(f: File): void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} onClick={() => ref.current?.click()} disabled={lendo}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) onArquivo(f); }}
        className="no-print card textura group flex w-full items-center gap-4 border-dashed border-laranja/40 p-5 text-left transition hover:border-laranja">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-laranja text-white shadow-lg shadow-laranja/30">
          {lendo ? <Loader2 className="animate-spin" /> : <Camera />}
        </span>
        <span>
          <span className="block text-lg font-extrabold text-white">{lendo ? textoLendo : titulo}</span>
          <span className="text-sm text-asfalto-400">{descricao}</span>
          {demo && <span className="mt-1 flex items-center gap-1 text-xs text-sinal"><Sparkles size={12} /> {demo}</span>}
        </span>
      </motion.button>
      <input ref={ref} type="file" accept="image/*,application/pdf" capture="environment" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onArquivo(f); e.target.value = ""; }} />
    </>
  );
}
