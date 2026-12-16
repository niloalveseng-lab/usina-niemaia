// Edge Function "ler-nf" – lê DANFE/NF (PDF ou foto) de betuminosos, agregados ou combustível.
// Devolve cabeçalho + itens com o material casado ao cadastro. A entrada no estoque só acontece
// depois da conferência no app (o front grava em recebimentos; o trigger gera o movimento e o custo médio).
import { z } from "npm:zod@^4";
import { lerEstruturado, norm, prepararLeitura, registrarArquivo, resp } from "../_shared/leitura.ts";

const Item = z.object({
  descricao: z.string().describe("Descrição do produto como está na nota"),
  quantidade: z.number().describe("Quantidade na unidade da nota"),
  unidade: z.string().describe("Unidade da nota: t, kg, l, m3, sc, un…"),
  preco_unitario: z.number().nullable().describe("Valor unitário em R$; null se não houver"),
  valor: z.number().nullable().describe("Valor total do item em R$; null se não houver"),
});
const NF = z.object({
  nf: z.string().describe("Número da NF, só dígitos, sem zeros à esquerda"),
  data: z.string().describe("Data de emissão AAAA-MM-DD"),
  fornecedor: z.string().describe("Razão social do emitente"),
  cnpj: z.string().nullable().describe("CNPJ do emitente, só dígitos"),
  tomador: z.string().nullable().describe("Destinatário/tomador (quem compra)"),
  transportador: z.string().nullable(),
  placa: z.string().nullable().describe("Placa do veículo transportador, maiúsculas"),
  frete_total: z.number().nullable().describe("Valor do frete em R$, se destacado na nota"),
  itens: z.array(Item),
  confianca: z.enum(["alta", "media", "baixa"]).describe("Confiança geral na leitura"),
  observacao: z.string().describe("Dúvidas de leitura; vazio se nada"),
});

const INSTRUCOES = `Você extrai dados de notas fiscais (DANFE) de insumos de usina de asfalto: CAP 50/70, emulsões (RR-2C, EAI),
BPF/óleo combustível, diesel, brita 12 e 19, pó de pedra, filler/cal, ECO-DOPE.
Regras:
- Não invente valores. Campo ausente ou ilegível = null (ou vazio), com confiança "baixa" ou "media".
- Números com ponto decimal (4.120,00 -> 4120.00). Quantidade na unidade da nota.
- Converta kg para t só se a nota trouxer as duas; senão mantenha a unidade original.
- Liste cada produto como um item; não some itens diferentes.`;

// casamento do item com o cadastro de materiais (mesmos códigos do seed.sql)
const REGRAS: [RegExp, string][] = [
  [/CAP|CIMENTO ASF/, "CAP5070"], [/RR.?2C/, "RR2C"], [/EAI|IMPRIMA/, "EAI"], [/BPF|OLEO COMB|OC.?1A/, "BPF"],
  [/DIESEL|S.?10/, "DIESEL"], [/ECO.?DOPE|DOPE/, "ECODOPE"], [/PO DE PEDRA|PO-DE-PEDRA/, "PO_PEDRA"],
  [/(BRITA|PEDRA).*(19|3\/4)|N.? ?19/, "BRITA19"], [/(BRITA|PEDRA|CASCALH).*(12|1\/2|3\/8)|N.? ?12/, "BRITA12"],
  [/FILLER|FILEER|CAL HIDR|CH.?1/, "FILLER"],
];
const casarMaterial = (d: string) => REGRAS.find(([re]) => re.test(norm(d)))?.[1] ?? null;

Deno.serve(async (req) => {
  const ctx = await prepararLeitura(req);
  if (ctx instanceof Response) return ctx;
  const r = await lerEstruturado(ctx, NF, INSTRUCOES, "Extraia os dados desta nota fiscal.");
  if (!r.ok) return r.resposta;
  const nf = r.dados;

  // NF já lançada? (mesmo fornecedor e número) – só aviso; a regra definitiva fica na unique key do banco
  const { data: ja } = await ctx.sb.from("recebimentos").select("id").eq("usina_id", ctx.usina_id).eq("nf", nf.nf).limit(1);
  await registrarArquivo(ctx, "nf_recebimento");

  return resp(200, {
    nf: nf.nf.replace(/^0+/, ""), data: nf.data, fornecedor: nf.fornecedor, cnpj: nf.cnpj, tomador: nf.tomador,
    transportador: nf.transportador, placa: nf.placa?.toUpperCase().replace(/\s/g, "") ?? null, frete_total: nf.frete_total,
    confianca: nf.confianca, modelo: r.modelo,
    aviso: [nf.observacao, ja?.length ? `Já existe lançamento com a NF ${nf.nf} nesta usina – confira antes de aprovar.` : ""].filter(Boolean).join(" ") || undefined,
    itens: nf.itens.map((i) => ({ ...i, material: casarMaterial(i.descricao) })),
  });
});
