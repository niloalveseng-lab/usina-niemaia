import { motion } from "framer-motion";
import type { ReactNode } from "react";
import Contador from "./Contador";

interface Props { rotulo: string; valor: number | null; unidade: string; casas?: number; sub?: ReactNode; destaque?: boolean; icone?: ReactNode; i?: number }
export default function Kpi({ rotulo, valor, unidade, casas = 2, sub, destaque, icone, i = 0 }: Props) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.4 }}
      whileHover={{ y: -3 }}
      className={`card group relative overflow-hidden p-4 ${destaque ? "ring-1 ring-laranja/40" : ""}`}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-laranja/0 blur-2xl transition group-hover:bg-laranja/15" />
      <div className="flex items-center justify-between"><span className="rotulo">{rotulo}</span><span className="text-asfalto-600">{icone}</span></div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className={`text-[28px] font-extrabold leading-none tracking-tight ${destaque ? "text-laranja" : "text-white"}`}>
          <Contador valor={valor} casas={casas} />
        </span>
        <span className="text-sm font-semibold text-asfalto-400">{unidade}</span>
      </div>
      {sub && <div className="mt-2 text-xs text-asfalto-400">{sub}</div>}
    </motion.div>
  );
}
