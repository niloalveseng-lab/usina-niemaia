import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Só a URL e a chave pública (anon) vão para o front. A RLS do banco protege os dados.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Schema do app no banco: "public" num projeto só da usina; "usina" quando divide o projeto com outro sistema (site das obras)
const schema = (import.meta.env.VITE_SUPABASE_SCHEMA as string | undefined) || "public";

export const supabase: SupabaseClient | null = url && anon ? (createClient(url, anon, { db: { schema } }) as unknown as SupabaseClient) : null;
export const modoDemo = !supabase;

/** Leitura de ficha/NF por IA (Edge Functions + chave Anthropic). Desligada por padrão: só liga com VITE_LEITURA_IA=1 */
export const leituraIA = modoDemo || import.meta.env.VITE_LEITURA_IA === "1";
