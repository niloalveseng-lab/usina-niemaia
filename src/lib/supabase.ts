import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Só a URL e a chave pública (anon) vão para o front. A RLS do banco protege os dados.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Schema do app no banco: "public" num projeto só da usina; "usina" quando divide o projeto com outro sistema (site das obras)
const schema = (import.meta.env.VITE_SUPABASE_SCHEMA as string | undefined) || "public";

/** Sinal fraco no celular deixa a requisição pendurada por minutos: corta e devolve erro (o React Query tenta de novo).
 * Envio de arquivos (storage) e leitura por IA (functions) ganham mais tempo. */
const LIMITE_MS = 25_000, LIMITE_LONGO_MS = 120_000;
export function fetchComLimite(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const u = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const ms = /\/(storage|functions)\/v1\//.test(u) ? LIMITE_LONGO_MS : LIMITE_MS;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(new DOMException(`timeout: sem resposta do servidor em ${ms / 1000} s`, "TimeoutError")), ms);
  const externo = init?.signal;
  if (externo) { if (externo.aborted) ctrl.abort(externo.reason); else externo.addEventListener("abort", () => ctrl.abort(externo.reason), { once: true }); }
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(t));
}

export const supabase: SupabaseClient | null = url && anon
  ? (createClient(url, anon, { db: { schema }, global: { fetch: fetchComLimite } }) as unknown as SupabaseClient)
  : null;
export const modoDemo = !supabase;

/** Leitura de ficha/NF por IA (Edge Functions + secret ANTHROPIC_API_KEY). Para esconder: VITE_LEITURA_IA=0 */
export const leituraIA = modoDemo || import.meta.env.VITE_LEITURA_IA !== "0";
