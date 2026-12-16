import { motion, useSpring, useTransform } from "framer-motion";
import { useEffect } from "react";
import { num } from "../lib/format";

/** Velocímetro animado: t/h × capacidade nominal */
export default function Velocimetro({ valor, max = 120, rotulo }: { valor: number | null; max?: number; rotulo: string }) {
  const v = Math.max(0, Math.min(valor ?? 0, max));
  const ang = -120 + (240 * v) / max;
  // ponteiro animado por atributo SVG (rotate(a cx cy)) – evita problemas de transform-origin em SVG
  const giro = useSpring(-120, { stiffness: 70, damping: 12 });
  useEffect(() => { giro.set(ang); }, [ang, giro]);
  const transform = useTransform(giro, (a) => `rotate(${a} 100 100)`);
  const arco = (a0: number, a1: number, r = 80) => {
    const p = (a: number) => [100 + r * Math.sin((a * Math.PI) / 180), 100 - r * Math.cos((a * Math.PI) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 150" className="w-full max-w-[260px]" role="img" aria-label={`${rotulo}: ${num(valor)} t/h de ${max}`}>
        <path d={arco(-120, 120)} stroke="#31363c" strokeWidth="14" fill="none" strokeLinecap="round" />
        <motion.path d={arco(-120, 120)} stroke="url(#gv)" strokeWidth="14" fill="none" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: v / max }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }} />
        <defs><linearGradient id="gv" x1="0" x2="1"><stop offset="0" stopColor="#ffc629" /><stop offset="1" stopColor="#f95414" /></linearGradient></defs>
        {[0, 30, 60, 90, 120].map((t) => {
          const a = ((-120 + (240 * t) / max) * Math.PI) / 180;
          return <text key={t} x={100 + 60 * Math.sin(a)} y={104 - 60 * Math.cos(a)} fill="#8a929c" fontSize="9" textAnchor="middle">{t}</text>;
        })}
        <motion.g transform={transform}>
          <line x1="100" y1="100" x2="100" y2="34" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </motion.g>
        <circle cx="100" cy="100" r="7" fill="#f95414" />
        <text x="100" y="136" textAnchor="middle" fill="#fff" fontSize="20" fontWeight="800">{valor === null ? "—" : num(valor, 1)}</text>
        <text x="100" y="148" textAnchor="middle" fill="#8a929c" fontSize="8">t/h · nominal {max}</text>
      </svg>
    </div>
  );
}
