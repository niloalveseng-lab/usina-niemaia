// Leitura e gravação direta dos cadastros (Configurações e Usuários). Só funciona com o banco publicado.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";

export type Linha = Record<string, unknown> & { id?: string };

const sb = () => {
  if (!supabase) throw new Error("Disponível só com o banco publicado (fora do modo demonstração).");
  return supabase;
};

/** Mensagem clara para os erros mais comuns do banco */
export function traduzir(msg: string): string {
  if (/foreign key|violates foreign key/i.test(msg)) return "Não dá para excluir: este cadastro está vinculado a lançamentos. Desative ou mantenha.";
  if (/duplicate key|unique/i.test(msg)) return "Já existe um cadastro com esse código/placa.";
  if (/row-level security|permission denied|42501/i.test(msg)) return "Seu perfil não tem permissão para esta alteração.";
  if (/check constraint/i.test(msg)) return "Valor fora do permitido (confira placa, números e faixas).";
  if (/not-null|null value/i.test(msg)) return "Preencha os campos obrigatórios.";
  return msg;
}

export async function listar(tabela: string, select = "*", ordem?: string): Promise<Linha[]> {
  let q = sb().from(tabela).select(select);
  if (ordem) q = q.order(ordem);
  const { data, error } = await q;
  if (error) throw new Error(traduzir(error.message));
  return (data ?? []) as unknown as Linha[];
}

export async function salvar(tabela: string, linha: Linha, conflito?: string): Promise<void> {
  const { id, ...resto } = linha;
  const r = conflito
    ? await sb().from(tabela).upsert(resto, { onConflict: conflito })
    : id ? await sb().from(tabela).update(resto).eq("id", id) : await sb().from(tabela).insert(resto);
  if (r.error) throw new Error(traduzir(r.error.message));
}

export async function remover(tabela: string, id: string): Promise<void> {
  const { error } = await sb().from(tabela).delete().eq("id", id);
  if (error) throw new Error(traduzir(error.message));
}

export const useCadastro = (tabela: string, select = "*", ordem?: string) =>
  useQuery({ queryKey: ["cad", tabela, select], queryFn: () => listar(tabela, select, ordem), enabled: !!supabase });

/** Grava e atualiza todas as telas (os lançamentos usam os cadastros) */
export function useSalvarCadastro(tabela: string, conflito?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (l: Linha) => salvar(tabela, l, conflito),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cad"] }); qc.invalidateQueries({ queryKey: ["dados"] }); },
  });
}
export function useRemoverCadastro(tabela: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => remover(tabela, id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cad"] }); qc.invalidateQueries({ queryKey: ["dados"] }); },
  });
}

/** id da usina pelo código (o seletor do topo trabalha com o código) */
export const useUsinas = () => useCadastro("usinas", "id, codigo, nome, cidade, uf, modelo, capacidade_th, status", "codigo");
