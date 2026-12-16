import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fonte } from "./fonte";
import type { Saida } from "./tipos";

export const useDados = () => useQuery({ queryKey: ["dados"], queryFn: () => fonte.carregar(), staleTime: 60_000 });

export function useGravarSaidas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (linhas: Saida[]) => fonte.gravarSaidas(linhas),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dados"] }),
  });
}
