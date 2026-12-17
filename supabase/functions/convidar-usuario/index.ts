// Dá acesso a uma pessoa nova: modo "senha" cria o login com senha provisória (troca obrigatória no 1º acesso);
// modo "convite" envia o e-mail de convite do Supabase Auth. Nos dois casos já vincula o perfil.
// Quem já tem login (ex.: site das obras) NUNCA tem a senha alterada aqui: só é vinculado.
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

/** 10 caracteres sem os ambíguos (0/O, 1/l/I), com maiúscula, minúscula e dígito */
function senhaProvisoria(): string {
  const grupos = ["ABCDEFGHJKMNPQRSTUVWXYZ", "abcdefghjkmnpqrstuvwxyz", "23456789"];
  const todos = grupos.join("");
  const r = crypto.getRandomValues(new Uint32Array(10));
  const c = Array.from(r, (n, i) => (i < 3 ? grupos[i] : todos)[n % (i < 3 ? grupos[i] : todos).length]);
  for (let i = c.length - 1; i > 0; i--) { const j = r[i] % (i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  return c.join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resp(405, { erro: "Use POST" });
  const auth = req.headers.get("Authorization");
  if (!auth) return resp(401, { erro: "Sem sessão" });

  let corpo: { email?: string; nome?: string; perfil?: string; usina_id?: string | null; redirect?: string; modo?: "senha" | "convite" };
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
  let senha: string | null = null;
  let jaExiste = false;
  if (corpo.modo === "senha") {
    senha = senhaProvisoria();
    const cri = await servico.auth.admin.createUser({
      email, password: senha, email_confirm: true, user_metadata: { nome: corpo.nome ?? null, trocar_senha: true },
    });
    jaExiste = !!cri.error && /already|registered|exists/i.test(cri.error.message);
    if (cri.error && !jaExiste) return resp(400, { erro: `Usuário não criado: ${cri.error.message}` });
    if (jaExiste) senha = null; // não mexe na senha de quem já tem login
  } else {
    const conv = await servico.auth.admin.inviteUserByEmail(email, { redirectTo: redirect, data: { nome: corpo.nome ?? null } });
    jaExiste = !!conv.error && /already|registered|exists/i.test(conv.error.message);
    if (conv.error && !jaExiste) return resp(400, { erro: `Convite não enviado: ${conv.error.message}` });
  }

  const { error: e2 } = await usuario.rpc("vincular_usuario", {
    p_email: email, p_perfil: perfil, p_usina: corpo.usina_id ?? null, p_nome: corpo.nome ?? "",
  });
  if (e2) return resp(400, { erro: e2.message });
  return resp(200, { ok: true, ja_tinha_login: jaExiste, convite_enviado: corpo.modo !== "senha" && !jaExiste, senha });
});
