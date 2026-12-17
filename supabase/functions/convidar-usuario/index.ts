// Convida uma pessoa nova para o app (envia e-mail de convite do Supabase Auth) e já vincula o perfil.
// Só administrador da usina. A chave de serviço é injetada pelo Supabase na função; nunca vai ao navegador.
import { createClient } from "npm:@supabase/supabase-js@^2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const PERFIS = ["admin_usina", "apontador", "laboratorio", "financeiro", "gestao_obras", "leitura"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resp(405, { erro: "Use POST" });
  const auth = req.headers.get("Authorization");
  if (!auth) return resp(401, { erro: "Sem sessão" });

  let corpo: { email?: string; nome?: string; perfil?: string; usina_id?: string | null; redirect?: string };
  try { corpo = await req.json(); } catch { return resp(400, { erro: "JSON inválido" }); }
  const email = (corpo.email ?? "").trim().toLowerCase();
  const perfil = corpo.perfil ?? "";
  if (!EMAIL.test(email)) return resp(400, { erro: "E-mail inválido" });
  if (!PERFIS.includes(perfil)) return resp(400, { erro: "Perfil inválido" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const schema = Deno.env.get("USINA_SCHEMA") ?? "usina";
  const usuario = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } }, db: { schema }, auth: { persistSession: false },
  });
  const { data: eu, error: e1 } = await usuario.auth.getUser();
  if (e1 || !eu.user) return resp(401, { erro: "Sessão inválida" });

  // Confere que quem chama é admin ativo (a função vincular_usuario confere de novo no banco)
  const { data: meus } = await usuario.from("usuarios_usina").select("usina_id, perfil, ativo").eq("user_id", eu.user.id);
  const admin = (meus ?? []).some((m) => m.ativo && m.perfil === "admin_usina" && (m.usina_id === null || m.usina_id === corpo.usina_id));
  if (!admin) return resp(403, { erro: "Apenas o administrador pode convidar" });

  const servico = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const redirect = corpo.redirect && /^https:\/\//.test(corpo.redirect) ? corpo.redirect : undefined;
  const conv = await servico.auth.admin.inviteUserByEmail(email, { redirectTo: redirect, data: { nome: corpo.nome ?? null } });
  const jaExiste = conv.error && /already|registered|exists/i.test(conv.error.message);
  if (conv.error && !jaExiste) return resp(400, { erro: `Convite não enviado: ${conv.error.message}` });

  const { error: e2 } = await usuario.rpc("vincular_usuario", {
    p_email: email, p_perfil: perfil, p_usina: corpo.usina_id ?? null, p_nome: corpo.nome ?? "",
  });
  if (e2) return resp(400, { erro: e2.message });
  return resp(200, { ok: true, convite_enviado: !jaExiste });
});
