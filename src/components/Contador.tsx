import { animate, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { num } from "../lib/format";

/** Número que "sobe" até o valor quando entra na tela */
export default function Contador({ valor, casas = 2, duracao = 1.2 }: { valor: number | null; casas?: number; duracao?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const visivel = useInView(ref, { once: true });
  const reduzir = useReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (valor === null || !visivel) return;
    if (reduzir) { setV(valor); return; }
    const c = animate(0, valor, { duration: duracao, ease: [0.16, 1, 0.3, 1], onUpdate: setV });
    return () => c.stop();
  }, [valor, visivel, reduzir, duracao]);
  return <span ref={ref} className="num">{valor === null ? "—" : num(v, casas)}</span>;
}
