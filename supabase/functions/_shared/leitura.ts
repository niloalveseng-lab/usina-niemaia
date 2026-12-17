// Utilidades comuns das Edge Functions de leitura de documentos (ficha de saída, NF).
// A chave da Anthropic vem SÓ do secret ANTHROPIC_API_KEY da função.
import Anthropic from "npm:@anthropic-ai/sdk@^1.22";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk@^1.22/helpers/zod";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@^2";
import type { z } from "npm:zod@^4";

export const MODELO = Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5";
export const MODELO_RESERVA = Deno.env.get("ANTHROPIC_MODEL_FALLBACK") ?? "claude-sonnet-5";
const TAM_MAX = 15 * 1024 * 1024; // 15 MB
const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

export const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const resp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function b64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export interface Contexto { sb: SupabaseClient; caminho: string; usina_id: string; mime: string; bloco: Anthropic.ContentBlockParam }

/** Valida a requisição, autentica o usuário e baixa o arquivo do bucket respeitando o RLS. Devolve Response em caso de erro. */
export async function prepararLeitura(req: Request): Promise<Contexto | Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resp(405, { erro: "Use POST" });
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return resp(500, { erro: "Secret ANTHROPIC_API_KEY não configurado na função" });
  const auth = req.headers.get("Authorization");
  if (!auth) return resp(401, { erro: "Sem sessão" });

  let corpo: { caminho?: string; usina_id?: string };
  try { corpo = await req.json(); } catch { return resp(400, { erro: "JSON inválido" }); }
  const { caminho, usina_id } = corpo;
  if (!caminho || !usina_id || !caminho.startsWith(`${usina_id}/`) || caminho.includes(".."))
    return resp(400, { erro: "Caminho do arquivo inválido" });

  // cliente com o JWT do usuário → RLS vale para storage e tabelas
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    db: { schema: Deno.env.get("USINA_SCHEMA") ?? "usina" }, // projeto só da usina: secret USINA_SCHEMA=public
  }) as unknown as SupabaseClient;
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return resp(401, { erro: "Sessão inválida" });

  const { data: arquivo, error } = await sb.storage.from("usina-docs").download(caminho);
  if (error || !arquivo) return resp(403, { erro: "Sem acesso ao arquivo ou arquivo inexistente" });
  if (arquivo.size > TAM_MAX) return resp(413, { erro: "Arquivo acima de 15 MB" });

  const mime = arquivo.type || (caminho.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg");
  const dados = b64(await arquivo.arrayBuffer());
  let bloco: Anthropic.ContentBlockParam;
  if (mime === "application/pdf") bloco = { type: "document", source: { type: "base64", media_type: "application/pdf", data: dados } };
  else if ((TIPOS_IMAGEM as readonly string[]).includes(mime))
    bloco = { type: "image", source: { type: "base64", media_type: mime as (typeof TIPOS_IMAGEM)[number], data: dados } };
  else return resp(415, { erro: `Formato ${mime} não suportado. Envie JPG, PNG, WEBP ou PDF (HEIC: converta para JPG).` });
  return { sb, caminho, usina_id, mime, bloco };
}

/** Lê o documento com saída estruturada. Recusa do classificador → tenta uma vez no modelo reserva. */
export async function lerEstruturado<T extends z.ZodType>(ctx: Contexto, esquema: T, instrucoes: string, pedido: string, maxTokens = 8000):
  Promise<{ ok: true; dados: z.infer<T>; modelo: string } | { ok: false; resposta: Response }> {
  const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  const pedir = (modelo: string) => client.messages.parse({
    model: modelo,
    max_tokens: maxTokens,
    system: instrucoes,
    messages: [{ role: "user", content: [ctx.bloco, { type: "text", text: pedido }] }],
    output_config: { format: zodOutputFormat(esquema) },
  });
  try {
    let modelo = MODELO;
    let r = await pedir(modelo);
    if (r.stop_reason === "refusal") { modelo = MODELO_RESERVA; r = await pedir(modelo); }
    if (r.stop_reason === "refusal") return { ok: false, resposta: resp(422, { erro: "A IA recusou a leitura. Lance manualmente." }) };
    if (r.stop_reason === "max_tokens") return { ok: false, resposta: resp(422, { erro: "Leitura incompleta (limite de tokens). Envie só o documento." }) };
    if (!r.parsed_output) return { ok: false, resposta: resp(422, { erro: "Não foi possível estruturar a leitura" }) };
    return { ok: true, dados: r.parsed_output as z.infer<T>, modelo };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { ok: false, resposta: resp(429, { erro: "Muitas leituras ao mesmo tempo. Tente em 1 minuto." }) };
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, resposta: resp(500, { erro: "Chave da API inválida no secret da função" }) };
    if (e instanceof Anthropic.BadRequestError) return { ok: false, resposta: resp(400, { erro: `Arquivo recusado pela API: ${e.message}` }) };
    if (e instanceof Anthropic.APIError) return { ok: false, resposta: resp(502, { erro: `Falha na API de leitura (${e.status ?? "rede"})` }) };
    console.error(e);
    return { ok: false, resposta: resp(500, { erro: "Erro inesperado na leitura" }) };
  }
}

export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/** Registra o arquivo lido (ignora duplicidade) */
export async function registrarArquivo(ctx: Contexto, tipo: string) {
  await ctx.sb.from("arquivos").upsert(
    { usina_id: ctx.usina_id, bucket: "usina-docs", caminho: ctx.caminho, tipo_documento: tipo, mime: ctx.mime },
    { onConflict: "bucket,caminho", ignoreDuplicates: true },
  );
}
