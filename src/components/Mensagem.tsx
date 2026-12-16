import { AnimatePresence, motion } from "framer-motion";

export type Msg = { tipo: "ok" | "erro" | "alerta"; texto: string } | null;
export default function Mensagem({ msg }: { msg: Msg }) {
  return (
    <AnimatePresence>
      {msg && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status"
          className={`no-print rounded-xl border px-4 py-3 text-sm ${msg.tipo === "ok" ? "border-ok/30 bg-ok/10 text-ok" : msg.tipo === "alerta" ? "border-sinal/30 bg-sinal/10 text-sinal" : "border-erro/30 bg-erro/10 text-erro"}`}>
          {msg.texto}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
