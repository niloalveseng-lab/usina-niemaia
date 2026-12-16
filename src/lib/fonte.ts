// Fonte de dados: Supabase (produção) ou modo demonstração (JSON local gerado da planilha UAQ.002).
import { supabase } from "./supabase";
import type { Dados, FichaLida, LinhaLida, Saida } from "./tipos";

const CHAVE_LOCAL = "usina-niemaia:demo:saidas";

export interface ResultadoGravacao { gravadas: number; repetidas: string[] }

export interface Fonte {
  carregar(): Promise<Dados>;
  gravarSaidas(linhas: Saida[]): Promise<ResultadoGravacao>;
  lerFicha(arquivo: File): Promise<FichaLida>;
}

// ------------------------------------------------------------------ demonstração
const demo: Fonte = {
  async carregar() {
    const r = await fetch(`${import.meta.env.BASE_URL}demo/dados.json`);
    if (!r.ok) throw new Error("Dados de demonstração não encontrados. Rode: npm run demo:dados");
    const d = (await r.json()) as Dados;
    const extras: Saida[] = JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? "[]");
    d.saidas = [...d.saidas, ...extras];
    return d;
  },
  async gravarSaidas(linhas) {
    const d = await this.carregar();
    const existentes = new Set(d.saidas.map((s) => s.numero_nota));
    const novas = linhas.filter((l) => !existentes.has(l.numero_nota));
    const extras: Saida[] = JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? "[]");
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify([...extras, ...novas]));
    return { gravadas: novas.length, repetidas: linhas.filter((l) => existentes.has(l.numero_nota)).map((l) => l.numero_nota) };
  },
  async lerFicha() {
    // No modo demonstração não há Edge Function: devolve a leitura de exemplo da ficha de 16/12/2026.
    const d = await this.carregar();
    if (!d.ficha_exemplo) throw new Error("Sem ficha de exemplo no modo demonstração.");
    await new Promise((r) => setTimeout(r, 1200));
    return { ...d.ficha_exemplo, imagem: `${import.meta.env.BASE_URL}${d.ficha_exemplo.imagem.replace(/^\//, "")}` };
  },
};

// ------------------------------------------------------------------ Supabase
const USINA_CODIGO = 2;
async function usinaId(): Promise<string> {
  const { data, error } = await supabase!.from("usinas").select("id").eq("codigo", USINA_CODIGO).single();
  if (error) throw new Error(`Usina não encontrada: ${error.message}`);
  return data.id as string;
}

const remoto: Fonte = {
  async carregar() {
    const sb = supabase!;
    const [cli, vei, pre, sai, ins, tq, tr, us] = await Promise.all([
      sb.from("clientes").select("codigo, nome:razao_social, e_niemaia"),
      sb.from("veiculos").select("placa, motorista, empresa"),
      sb.from("precos_cliente").select("preco_t, inicio:vigencia_inicio, fim:vigencia_fim, clientes(codigo)").not("preco_t", "is", null),
      sb.from("saidas_cbuq").select("id, data, numero_nota, placa, motorista, hora_inicial, hora_final, peso_t, destino, obra_destino, observacao, origem, status, clientes(codigo), usinas(codigo)").order("data").range(0, 99999),
      sb.from("vw_insumos_diario").select("data, usinado_t, espurgo_t, consumo_cap_t, consumo_bpf_l"),
      sb.from("vw_saldo_tanque").select("entradas_l, saidas_l, saldo_l").limit(1),
      sb.from("tracos").select("nome, teor_cap_pct, bpf_l_t").order("vigencia_inicio", { ascending: false }).limit(1),
      sb.from("usinas").select("codigo, nome, capacidade_th, status").order("codigo"),
    ]);
    for (const r of [cli, vei, sai, us]) if (r.error) throw new Error(r.error.message);
    const cod = (x: unknown) => (x as { codigo?: string } | null)?.codigo ?? null;
    return {
      usinas: us.data ?? [],
      clientes: cli.data ?? [],
      veiculos: vei.data ?? [],
      precos: (pre.data ?? []).map((p) => ({ cliente_codigo: cod(p.clientes)!, inicio: p.inicio, fim: p.fim, preco_t: Number(p.preco_t) })),
      saidas: (sai.data ?? []).map((s) => ({ ...s, peso_t: Number(s.peso_t), hora_inicial: s.hora_inicial?.slice(0, 5) ?? null,
        hora_final: s.hora_final?.slice(0, 5) ?? null, cliente_codigo: cod(s.clientes),
        usina_codigo: (s.usinas as { codigo?: number } | null)?.codigo })) as Saida[],
      insumos: (ins.data ?? []).map((i) => ({ data: i.data, usinado_t: i.usinado_t, espurgo_t: i.espurgo_t,
        CAP5070: i.consumo_cap_t ?? undefined, BPF: i.consumo_bpf_l ?? undefined })),
      tanque: tq.data?.[0] ?? { entradas_l: 0, saidas_l: 0, saldo_l: 0 },
      traco: { ...(tr.data?.[0] ?? { nome: "[a preencher]", teor_cap_pct: 5.1, bpf_l_t: 7.06 }), tolerancia_pp: 0.3 },
    } as Dados;
  },
  async gravarSaidas(linhas) {
    const sb = supabase!;
    const uid = await usinaId();
    const { data: clientes } = await sb.from("clientes").select("id, codigo");
    const idCli = new Map((clientes ?? []).map((c) => [c.codigo, c.id]));
    const notas = linhas.map((l) => l.numero_nota);
    const { data: ja } = await sb.from("saidas_cbuq").select("numero_nota").eq("usina_id", uid).in("numero_nota", notas);
    const repetidas = new Set((ja ?? []).map((x) => x.numero_nota));
    const novas = linhas.filter((l) => !repetidas.has(l.numero_nota)).map((l) => ({
      usina_id: uid, data: l.data, numero_nota: l.numero_nota, placa: l.placa, hora_inicial: l.hora_inicial, hora_final: l.hora_final,
      peso_t: l.peso_t, cliente_id: idCli.get(l.cliente_codigo ?? "") ?? null, destino: l.destino, obra_destino: l.obra_destino,
      observacao: l.observacao ?? null, origem: l.origem, status: l.status,
    }));
    if (novas.length) {
      const { error } = await sb.from("saidas_cbuq").insert(novas);
      if (error) throw new Error(`Não foi possível gravar: ${error.message}`);
    }
    return { gravadas: novas.length, repetidas: [...repetidas] };
  },
  async lerFicha(arquivo) {
    const sb = supabase!;
    const uid = await usinaId();
    const hoje = new Date();
    const caminho = `${uid}/${hoje.getFullYear()}/${String(hoje.getMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}-${arquivo.name}`;
    const up = await sb.storage.from("usina-docs").upload(caminho, arquivo, { contentType: arquivo.type });
    if (up.error) throw new Error(`Falha no envio do arquivo: ${up.error.message}`);
    const { data, error } = await sb.functions.invoke("ler-ficha", { body: { caminho, usina_id: uid } });
    if (error) throw new Error(`Falha na leitura: ${error.message}`);
    const assinada = await sb.storage.from("usina-docs").createSignedUrl(caminho, 3600);
    return { data: data.data, imagem: assinada.data?.signedUrl ?? "", linhas: data.linhas as LinhaLida[] };
  },
};

export const fonte: Fonte = supabase ? remoto : demo;
