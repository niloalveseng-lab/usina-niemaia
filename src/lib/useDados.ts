import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fonte, type Colecoes, type NomeColecao } from "./fonte";
import type { Saida } from "./tipos";

export const useDados = (ativo = true) => useQuery({ queryKey: ["dados"], queryFn: () => fonte.carregar(), staleTime: 60_000, enabled: ativo });

export function useGravarSaidas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (linhas: Saida[]) => fonte.gravarSaidas(linhas),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dados"] }),
  });
}

export function useGravar<K extends NomeColecao>(colecao: K) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itens: Colecoes[K][]) => fonte.gravar(colecao, itens),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dados"] }),
  });
}
