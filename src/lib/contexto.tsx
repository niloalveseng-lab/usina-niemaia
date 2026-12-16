import { createContext, useContext } from "react";

export interface Filtro { usina: number | "todas"; data: string; setUsina(u: number | "todas"): void; setData(d: string): void }
export const FiltroCtx = createContext<Filtro | null>(null);
export function useFiltro(): Filtro {
  const f = useContext(FiltroCtx);
  if (!f) throw new Error("FiltroCtx ausente");
  return f;
}
