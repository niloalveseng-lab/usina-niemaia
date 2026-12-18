// Perfil do usuário logado e o que cada perfil pode fazer (espelha as regras de RLS do banco).
import { useQuery } from "@tanstack/react-query";
import { supabase } from "./supabase";

export const PERFIS = ["admin_usina", "apontador", "laboratorio", "financeiro", "gestao_obras", "leitura"] as const;
export type Perfil = (typeof PERFIS)[number];

export const NOME_PERFIL: Record<Perfil, string> = {
  admin_usina: "Administrador", apontador: "Apontador", laboratorio: "Laboratório",
  financeiro: "Financeiro", gestao_obras: "Gestão de obras", leitura: "Somente leitura",
};

export type Acao = "expedicao" | "aprovar" | "combustivel" | "horimetro" | "recebimento" | "precos" | "laboratorio" | "financeiro" | "admin";

/** Quem pode cada ação (o banco confere de novo: isto só esconde botões que dariam erro) */
export const PERMISSOES: Record<Acao, { rotulo: string; perfis: Perfil[] }> = {
  expedicao: { rotulo: "Lançar cargas de CBUQ (ficha, foto ou manual)", perfis: ["admin_usina", "apontador"] },
  aprovar: { rotulo: "Aprovar cargas lançadas", perfis: ["admin_usina"] },
  combustivel: { rotulo: "Lançar abastecimentos de diesel", perfis: ["admin_usina", "apontador"] },
  horimetro: { rotulo: "Lançar horímetros", perfis: ["admin_usina", "apontador"] },
  recebimento: { rotulo: "Lançar NFs de insumos e entradas de diesel", perfis: ["admin_usina", "financeiro"] },
  precos: { rotulo: "Cadastrar preços por cliente", perfis: ["admin_usina", "financeiro"] },
  laboratorio: { rotulo: "Lançar consumo de insumos e traço", perfis: ["admin_usina", "laboratorio"] },
  financeiro: { rotulo: "Ver preços, NFs, custos e margem", perfis: ["admin_usina", "financeiro", "gestao_obras", "leitura"] },
  admin: { rotulo: "Configurações, cadastros e usuários", perfis: ["admin_usina"] },
};
export const VE_7_DIAS: Perfil[] = ["apontador"];

export interface Vinculo { id: string; usina_id: string | null; perfil: Perfil; ativo: boolean }
export interface Acesso { perfis: Perfil[]; vinculos: Vinculo[]; userId: string | null; pode(a: Acao): boolean }

const montar = (vinculos: Vinculo[], userId: string | null): Acesso => {
  const perfis = [...new Set(vinculos.filter((v) => v.ativo).map((v) => v.perfil))];
  return { perfis, vinculos, userId, pode: (a) => PERMISSOES[a].perfis.some((p) => perfis.includes(p)) };
};

export function useAcesso(ativo = true) {
  return useQuery({
    queryKey: ["acesso"], enabled: ativo, staleTime: 5 * 60_000,
    queryFn: async (): Promise<Acesso> => {
      if (!supabase) return montar([{ id: "demo", usina_id: null, perfil: "admin_usina", ativo: true }], null);
      // getSession lê a sessão guardada no aparelho (getUser ia ao servidor: sem sinal virava "Sem acesso à usina")
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return montar([], null);
      const { data, error } = await supabase.from("usuarios_usina").select("id, usina_id, perfil, ativo").eq("user_id", user.id);
      if (error) throw new Error(error.message);
      return montar((data ?? []) as Vinculo[], user.id);
    },
  });
}
