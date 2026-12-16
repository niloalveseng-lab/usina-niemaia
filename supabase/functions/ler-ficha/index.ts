// Edge Function "ler-ficha" – lê a foto/PDF da ficha "Controle de Saída – CBUQ" com a API da Anthropic.
// Segurança:
//  - A chave fica SOMENTE no secret da função (supabase secrets set ANTHROPIC_API_KEY=...). Nunca no front nem no repositório.
//  - O arquivo é baixado com o JWT do próprio usuário: as policies RLS do bucket usina-docs decidem se ele pode ler.
//  - A função só devolve a leitura; quem grava as saídas é o front, depois da conferência humana.
import Anthropic from "npm:@anthropic-ai/sdk@^1.22";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk@^1.22/helpers/zod";
import { createClient } from "npm:@supabase/supabase-js@^2";
import { z } from "npm:zod@^4";

const MODELO = Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5";
const MODELO_RESERVA = Deno.env.get("ANTHROPIC_MODEL_FALLBACK") ?? "claude-sonnet-5";
const TAM_MAX = 15 * 1024 * 1024; // 15 MB
const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Estrutura que o modelo deve devolver (structured outputs)
const Linha = z.object({
  n: z.number().int().describe("Número da linha impressa na ficha (1 a 20)"),
  numero_nota: z.string().describe("Nº da nota/ticket, só dígitos; vazio se ilegível"),
  placa: z.string().describe("Placa no formato AAA-9A99 ou AAA-9999, maiúsculas"),
  hora_inicial: z.string().describe("HH:MM 24h"),
  hora_final: z.string().describe("HH:MM 24h"),
  peso_t: z.number().describe("Peso em toneladas, ex.: 18.34"),
  cliente_lido: z.string().describe("Cliente exatamente como escrito"),
  destino: z.string(),
  observacao: z.string().describe("Observação da linha ou dúvida de leitura; vazio se nada"),
  confianca: z.enum(["alta", "media", "baixa"]),
});
const Ficha = z.object({
  data: z.string().describe("Data da ficha em AAAA-MM-DD; vazio se ilegível"),
  usina_lida: z.string().describe("Usina/cidade escrita no cabeçalho"),
  linhas: z.array(Linha),
});
type FichaT = z.infer<typeof Ficha>;

const INSTRUCOES = `Você transcreve fichas manuscritas "CONTROLE DE SAÍDA - CBUQ" de usina de asfalto.
Colunas: Nº NOTA, PLACA, HORA INICIAL, HORA FINAL, PESO (t), CLIENTE, DESTINO, OBSERVAÇÃO.
Regras:
- Transcreva só linhas preenchidas, na ordem, com o número da linha impresso.
- Não invente: se um campo estiver ilegível, deixe vazio e use confianca "baixa".
- Use confianca "media" quando houver dúvida entre dígitos (ex.: 4/9, 1/7, 0/6) e explique em observacao.
- A foto pode estar girada; leia na orientação correta.
- Peso usa vírgula decimal na ficha; devolva número com ponto (18,34 -> 18.34).
- Nota costuma ser sequencial entre linhas; use isso só para apontar dúvida, nunca para preencher.`;

function b64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resp(405, { erro: "Use POST" });

  const chave = Deno.env.get("ANTHROPIC_API_KEY");
  if (!chave) return resp(500, { erro: "Secret ANTHROPIC_API_KEY não configurado na função" });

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
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return resp(401, { erro: "Sessão inválida" });

  const { data: arquivo, error: errDown } = await sb.storage.from("usina-docs").download(caminho);
  if (errDown || !arquivo) return resp(403, { erro: "Sem acesso ao arquivo ou arquivo inexistente" });
  if (arquivo.size > TAM_MAX) return resp(413, { erro: "Arquivo acima de 15 MB" });

  const mime = arquivo.type || (caminho.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg");
  const dados = b64(await arquivo.arrayBuffer());
  let bloco: Anthropic.ContentBlockParam;
  if (mime === "application/pdf") {
    bloco = { type: "document", source: { type: "base64", media_type: "application/pdf", data: dados } };
  } else if ((TIPOS_IMAGEM as readonly string[]).includes(mime)) {
    bloco = { type: "image", source: { type: "base64", media_type: mime as (typeof TIPOS_IMAGEM)[number], data: dados } };
  } else {
    return resp(415, { erro: `Formato ${mime} não suportado. Envie JPG, PNG, WEBP ou PDF (HEIC: converta para JPG).` });
  }

  const client = new Anthropic({ apiKey: chave });
  const pedir = (modelo: string) =>
    client.messages.parse({
      model: modelo,
      max_tokens: 8000,
      system: INSTRUCOES,
      messages: [{ role: "user", content: [bloco, { type: "text", text: "Transcreva a ficha." }] }],
      output_config: { format: zodOutputFormat(Ficha) },
    });

  let ficha: FichaT | null = null;
  let modeloUsado = MODELO;
  try {
    let r = await pedir(MODELO);
    if (r.stop_reason === "refusal") {
      // recusa do classificador de segurança: tenta uma vez no modelo reserva
      modeloUsado = MODELO_RESERVA;
      r = await pedir(MODELO_RESERVA);
    }
    if (r.stop_reason === "refusal") return resp(422, { erro: "A IA recusou a leitura. Lance manualmente." });
    if (r.stop_reason === "max_tokens") return resp(422, { erro: "Leitura incompleta (limite de tokens). Tente uma foto só da ficha." });
    ficha = r.parsed_output ?? null;
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return resp(429, { erro: "Muitas leituras ao mesmo tempo. Tente em 1 minuto." });
    if (e instanceof Anthropic.AuthenticationError) return resp(500, { erro: "Chave da API inválida no secret da função" });
    if (e instanceof Anthropic.BadRequestError) return resp(400, { erro: `Arquivo recusado pela API: ${e.message}` });
    if (e instanceof Anthropic.APIError) return resp(502, { erro: `Falha na API de leitura (${e.status ?? "rede"})` });
    console.error(e);
    return resp(500, { erro: "Erro inesperado na leitura" });
  }
  if (!ficha) return resp(422, { erro: "Não foi possível estruturar a leitura" });

  // casa cliente pelo dicionário de apelidos + nome curto/razão social (respeita RLS do usuário)
  const [{ data: apelidos }, { data: clientes }] = await Promise.all([
    sb.from("apelidos").select("texto_lido, valor").eq("tipo", "cliente"),
    sb.from("clientes").select("codigo, razao_social, nome_curto"),
  ]);
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
  const casar = (lido: string): string | null => {
    const t = norm(lido);
    if (!t) return null;
    const ap = (apelidos ?? []).find((a) => norm(a.texto_lido) === t) ?? (apelidos ?? []).find((a) => t.includes(norm(a.texto_lido)));
    if (ap) return ap.valor;
    const c = (clientes ?? []).find((c) => [c.nome_curto, c.razao_social].some((n) => n && (norm(n) === t || norm(n).includes(t) || t.includes(norm(n)))));
    return c?.codigo ?? null;
  };

  // registra o arquivo (ignora duplicidade)
  await sb.from("arquivos").upsert(
    { usina_id, bucket: "usina-docs", caminho, tipo_documento: "ficha_saida_cbuq", mime },
    { onConflict: "bucket,caminho", ignoreDuplicates: true },
  );

  return resp(200, {
    data: ficha.data,
    usina_lida: ficha.usina_lida,
    modelo: modeloUsado,
    linhas: ficha.linhas.map((l) => ({
      ...l,
      placa: l.placa.toUpperCase().replace(/\s/g, ""),
      cliente_codigo: casar(l.cliente_lido),
      obra_destino: null,
    })),
  });
});
