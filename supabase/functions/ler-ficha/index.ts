// Edge Function "ler-ficha" – lê a foto/PDF da ficha "Controle de Saída – CBUQ".
// Segurança: chave só no secret; arquivo baixado com o JWT do usuário (RLS); nada é gravado sem conferência humana.
import { z } from "npm:zod@^4";
import { lerEstruturado, norm, prepararLeitura, registrarArquivo, resp } from "../_shared/leitura.ts";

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

const INSTRUCOES = `Você transcreve fichas manuscritas "CONTROLE DE SAÍDA - CBUQ" de usina de asfalto.
Colunas: Nº NOTA, PLACA, HORA INICIAL, HORA FINAL, PESO (t), CLIENTE, DESTINO, OBSERVAÇÃO.
Regras:
- Transcreva só linhas preenchidas, na ordem, com o número da linha impresso.
- Não invente: se um campo estiver ilegível, deixe vazio e use confianca "baixa".
- Use confianca "media" quando houver dúvida entre dígitos (ex.: 4/9, 1/7, 0/6) e explique em observacao.
- A foto pode estar girada; leia na orientação correta.
- Peso usa vírgula decimal na ficha; devolva número com ponto (18,34 -> 18.34).
- Nota costuma ser sequencial entre linhas; use isso só para apontar dúvida, nunca para preencher.`;

Deno.serve(async (req) => {
  const ctx = await prepararLeitura(req);
  if (ctx instanceof Response) return ctx;
  const r = await lerEstruturado(ctx, Ficha, INSTRUCOES, "Transcreva a ficha.");
  if (!r.ok) return r.resposta;
  const ficha = r.dados;

  // casa cliente pelo dicionário de apelidos + nome curto/razão social (respeita RLS do usuário)
  const [{ data: apelidos }, { data: clientes }] = await Promise.all([
    ctx.sb.from("apelidos").select("texto_lido, valor").eq("tipo", "cliente"),
    ctx.sb.from("clientes").select("codigo, razao_social, nome_curto"),
  ]);
  const casar = (lido: string): string | null => {
    const t = norm(lido);
    if (!t) return null;
    const ap = (apelidos ?? []).find((a) => norm(a.texto_lido) === t) ?? (apelidos ?? []).find((a) => t.includes(norm(a.texto_lido)));
    if (ap) return ap.valor;
    const c = (clientes ?? []).find((c) => [c.nome_curto, c.razao_social].some((n) => n && (norm(n) === t || norm(n).includes(t) || t.includes(norm(n)))));
    return c?.codigo ?? null;
  };
  await registrarArquivo(ctx, "ficha_saida_cbuq");

  return resp(200, {
    data: ficha.data, usina_lida: ficha.usina_lida, modelo: r.modelo,
    linhas: ficha.linhas.map((l) => ({ ...l, placa: l.placa.toUpperCase().replace(/\s/g, ""), cliente_codigo: casar(l.cliente_lido), obra_destino: null })),
  });
});
