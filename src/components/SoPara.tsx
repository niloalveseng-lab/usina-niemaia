import type { ReactNode } from "react";
import { useAcesso, type Acao } from "../lib/acesso";

/** Mostra o conteúdo só para quem tem permissão na ação */
export default function SoPara({ acao, children }: { acao: Acao; children: ReactNode }) {
  const { data } = useAcesso();
  return data?.pode(acao) ? <>{children}</> : null;
}
