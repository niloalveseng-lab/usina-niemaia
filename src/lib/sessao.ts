import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/** Sessão do Supabase Auth: undefined = verificando; null = sem login. No modo demonstração não há login. */
export function useSessao(): Session | null | undefined {
  const [s, setS] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setS(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, sessao) => setS(sessao));
    return () => data.subscription.unsubscribe();
  }, []);
  return s;
}
/** Sai e apaga do aparelho os dados guardados para uso sem sinal */
export async function sair() {
  navigator.serviceWorker?.controller?.postMessage("limpar-dados");
  await supabase?.auth.signOut();
}
