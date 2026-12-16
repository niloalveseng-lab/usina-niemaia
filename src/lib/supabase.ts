import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Só a URL e a chave pública (anon) vão para o front. A RLS do banco protege os dados.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon) : null;
export const modoDemo = !supabase;
