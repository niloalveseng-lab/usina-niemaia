// Fonte de dados: Supabase (produção) ou modo demonstração (JSON local gerado da planilha UAQ.002).
import { supabase } from "./supabase";
import type { Abastecimento, Dados, EntradaComb, FichaLida, Horimetro, LinhaLida, NFLida, Planejamento, Preco, Recebimento, Saida } from "./tipos";
import { chaveNF } from "./estoque";
import { comFila } from "./fila";

const CHAVE_LOCAL = "usina-niemaia:demo:saidas";

export interface ResultadoGravacao { gravadas: number; repetidas: string[]; naFila?: number }

/** Coleções da Fase 3 gravadas pelo app */
export interface Colecoes { recebimentos: Recebimento; entradas_combustivel: EntradaComb; abastecimentos: Abastecimento; horimetros: Horimetro; planejamento: Planejamento; precos: Preco }
export type NomeColecao = keyof Colecoes;

export interface Fonte {
  carregar(): Promise<Dados>;
  gravarSaidas(linhas: Saida[]): Promise<ResultadoGravacao>;
  lerFicha(arquivo: File): Promise<FichaLida>;
  gravar<K extends NomeColecao>(colecao: K, itens: Colecoes[K][]): Promise<ResultadoGravacao>;
  lerNF(arquivo: File): Promise<NFLida>;
}

/** Chave de duplicidade por coleção (mesma regra das unique keys do banco) */
export const CHAVES: { [K in NomeColecao]: (x: Colecoes[K]) => string } = {
  recebimentos: (r) => chaveNF(r),
  entradas_combustivel: (e) => `${e.fornecedor.trim().toUpperCase()}|${e.nf}`,
  abastecimentos: (a) => `${a.data}|${a.hora ?? "00:00"}|${a.equipamento}|${a.bomba_ini ?? -1}`,
  horimetros: (h) => `${h.data}|${h.equipamento}`,
  planejamento: (p) => `${p.mes}|${p.cliente_codigo ?? ""}`,
  precos: (p) => `${p.cliente_codigo}|${p.inicio}`,
};
const chaveLocal = (c: NomeColecao) => `usina-niemaia:demo:${c}`;
const lerLocal = <T,>(c: string): T[] => JSON.parse(localStorage.getItem(c) ?? "[]");

// ------------------------------------------------------------------ demonstração
const demo: Fonte = {
  async carregar() {
    const r = await fetch(`${import.meta.env.BASE_URL}demo/dados.json`);
    if (!r.ok) throw new Error("Dados de demonstração não encontrados. Rode: npm run demo:dados");
    const d = (await r.json()) as Dados;
    const extras: Saida[] = JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? "[]");
    d.saidas = [...d.saidas, ...extras];
    d.recebimentos = [...(d.recebimentos ?? []), ...lerLocal<Recebimento>(chaveLocal("recebimentos"))];
    d.entradas_combustivel = [...(d.entradas_combustivel ?? []), ...lerLocal<EntradaComb>(chaveLocal("entradas_combustivel"))];
    d.abastecimentos = [...(d.abastecimentos ?? []), ...lerLocal<Abastecimento>(chaveLocal("abastecimentos"))];
    d.horimetros = [...(d.horimetros ?? []), ...lerLocal<Horimetro>(chaveLocal("horimetros"))];
    // preços lançados no app substituem o da mesma vigência
    const pr = lerLocal<Preco>(chaveLocal("precos"));
    const kp = new Set(pr.map(CHAVES.precos));
    d.precos = [...d.precos.filter((p) => !kp.has(CHAVES.precos(p))), ...pr];
    // planejamento: o lançado no app substitui o da planilha (mesmo mês e cliente)
    const plan = lerLocal<Planejamento>(chaveLocal("planejamento"));
    const k = new Set(plan.map(CHAVES.planejamento));
    d.planejamento = [...(d.planejamento ?? []).filter((p) => !k.has(CHAVES.planejamento(p))), ...plan];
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
  async gravar(colecao, itens) {
    if (colecao === "planejamento" || colecao === "precos") { // substitui o registro com a mesma chave
      const ch = CHAVES[colecao] as (x: unknown) => string;
      const ks = new Set((itens as unknown[]).map(ch));
      const atual = lerLocal<unknown>(chaveLocal(colecao)).filter((p) => !ks.has(ch(p)));
      localStorage.setItem(chaveLocal(colecao), JSON.stringify([...atual, ...itens]));
      return { gravadas: itens.length, repetidas: [] };
    }
    const d = await this.carregar();
    const chave = CHAVES[colecao] as (x: unknown) => string;
    const existentes = new Set(((d[colecao] ?? []) as unknown[]).map(chave));
    const novas = itens.filter((i) => !existentes.has(chave(i)));
    localStorage.setItem(chaveLocal(colecao), JSON.stringify([...lerLocal(chaveLocal(colecao)), ...novas]));
    return { gravadas: novas.length, repetidas: itens.filter((i) => existentes.has(chave(i))).map(chave) };
  },
  async lerNF(arquivo) {
    // Sem Edge Function no modo demonstração: abre a conferência em branco com o arquivo enviado,
    // para lançar os campos à mão. A leitura automática funciona com o Supabase publicado.
    await new Promise((r) => setTimeout(r, 600));
    return {
      imagem: URL.createObjectURL(arquivo), mime: arquivo.type, nf: "", data: new Date().toISOString().slice(0, 10), fornecedor: "",
      cnpj: null, tomador: "NIEMAIA", transportador: null, placa: null, frete_total: null,
      itens: [{ descricao: "", material: null, quantidade: 0, unidade: "t", preco_unitario: null, valor: null }],
      confianca: "baixa",
      aviso: "Modo demonstração: a leitura automática da NF só funciona com o Supabase publicado. Preencha os campos olhando o documento.",
    };
  },
};

// ------------------------------------------------------------------ Supabase
const USINA_CODIGO = 2;
async function usinaId(): Promise<string> {
  const { data, error } = await supabase!.from("usinas").select("id").eq("codigo", USINA_CODIGO).single();
  if (error) throw new Error(`Usina não encontrada: ${error.message}`);
  return data.id as string;
}

// O Supabase devolve no máximo 1.000 linhas por consulta (max-rows): busca em páginas até acabar.
const PAGINA = 1000;
async function paginado<T>(fazer: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const todos: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await fazer(de, de + PAGINA - 1);
    if (error) return { data: null, error };
    todos.push(...(data ?? []));
    if (!data || data.length < PAGINA) return { data: todos, error: null };
  }
}

const remoto: Fonte = {
  async carregar() {
    const sb = supabase!;
    const [cli, vei, pre, sai, ins, tq, tr, us] = await Promise.all([
      sb.from("clientes").select("codigo, nome:razao_social, e_niemaia"),
      sb.from("veiculos").select("placa, motorista, empresa"),
      sb.from("precos_cliente").select("preco_t, inicio:vigencia_inicio, fim:vigencia_fim, clientes(codigo)").not("preco_t", "is", null),
      paginado((de, ate) => sb.from("saidas_cbuq").select("id, data, numero_nota, placa, motorista, hora_inicial, hora_final, peso_t, destino, obra_destino, observacao, origem, status, clientes(codigo), usinas(codigo)").order("data").order("id").range(de, ate)),
      sb.from("vw_insumos_diario").select("data, usinado_t, espurgo_t, consumo_cap_t, consumo_bpf_l"),
      sb.from("vw_saldo_tanque").select("entradas_l, saidas_l, saldo_l").limit(1),
      sb.from("tracos").select("nome, teor_cap_pct, bpf_l_t").order("vigencia_inicio", { ascending: false }).limit(1),
      sb.from("usinas").select("codigo, nome, capacidade_th, status").order("codigo"),
    ]);
    const [mat, eqp, rec, ent, ab, hor] = await Promise.all([
      sb.from("materiais").select("codigo, nome, unidade, grupo"),
      sb.from("equipamentos").select("codigo, descricao, proprio, custo_mensal"),
      paginado((de, ate) => sb.from("recebimentos").select("id, data, nf, fornecedor, cnpj:cnpj_fornecedor, quantidade, preco_unitario, valor_produto, frete_total, transportador, placa, tomador, centro_custo, observacao, origem, materiais(codigo), clientes(codigo)").order("data").order("id").range(de, ate)),
      sb.from("entradas_combustivel").select("id, data, fornecedor, nf, litros, preco_l, origem").order("data"),
      paginado((de, ate) => sb.from("abastecimentos").select("id, data, hora, equipamento:equipamento_texto, placa, responsavel, horimetro:horimetro_hodometro, bomba_ini:leitura_bomba_inicial, bomba_fim:leitura_bomba_final, litros, locado, obra:destino_obra, origem").order("data").order("id").range(de, ate)),
      paginado((de, ate) => sb.from("horimetros").select("data, inicial, final, litros:litros_abastecidos, parado:dia_parado, motivo:motivo_parada, equipamentos(codigo)").order("data").order("id").range(de, ate)),
    ]);
    for (const r of [mat, eqp, rec, ent, ab, hor]) if (r.error) throw new Error(r.error.message);
    const [tc, tx, pm, cc, pl, cf, cfgR] = await Promise.all([
      sb.from("tracos_componentes").select("componente, pct, consumo_t_t, materiais(codigo)"),
      sb.from("tracos").select("diesel_l_t, densidade_massa, faixa, vigencia_inicio").order("vigencia_inicio", { ascending: false }).limit(1),
      sb.from("precos_material").select("fornecedor, preco_un, inicio:vigencia_inicio, materiais(codigo)").order("vigencia_inicio"),
      sb.from("conta_cap_cliente").select("data, cap_t:cap_fornecido_t, credito_rs_t, documento, clientes(codigo)"),
      sb.from("planejamento").select("data, orgao, cidade, previsto_t, clientes(codigo)"),
      sb.from("custos_fixos").select("descricao, valor_mensal, inicio:vigencia_inicio"),
      sb.from("configuracoes").select("*").limit(1),
    ]);
    const c0 = cfgR.data?.[0];
    const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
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
      materiais: mat.data ?? [],
      equipamentos: (eqp.data ?? []).map((e) => ({ ...e, custo_mensal: n(e.custo_mensal), medidor: e.codigo.startsWith("BT-") ? "km" : "h" })),
      recebimentos: (rec.data ?? []).map((r) => ({ ...r, material: cod(r.materiais)!, cliente_codigo: cod(r.clientes),
        quantidade: Number(r.quantidade), preco_unitario: n(r.preco_unitario), valor_produto: n(r.valor_produto), frete_total: n(r.frete_total) })),
      entradas_combustivel: (ent.data ?? []).map((e) => ({ ...e, litros: Number(e.litros), preco_l: n(e.preco_l) })),
      abastecimentos: (ab.data ?? []).map((a) => ({ ...a, hora: a.hora?.slice(0, 5) ?? null, litros: Number(a.litros),
        horimetro: n(a.horimetro), bomba_ini: n(a.bomba_ini), bomba_fim: n(a.bomba_fim), equipamento: a.equipamento ?? "[sem equipamento]" })),
      horimetros: (hor.data ?? []).map((h) => ({ ...h, equipamento: cod(h.equipamentos)!, inicial: n(h.inicial), final: n(h.final), litros: n(h.litros) })),
      traco_componentes: (tc.data ?? []).map((c) => ({ material: cod(c.materiais)!, componente: c.componente, pct: Number(c.pct), consumo_t_t: Number(c.consumo_t_t) })),
      traco_extra: tx.data?.[0] ? { ...tx.data[0], diesel_l_t: Number(tx.data[0].diesel_l_t), densidade_massa: Number(tx.data[0].densidade_massa) } : undefined,
      precos_material: (pm.data ?? []).filter((p) => p.preco_un !== null).map((p) => ({ material: cod(p.materiais)!, fornecedor: p.fornecedor, inicio: p.inicio, preco_un: Number(p.preco_un) })),
      conta_cap: (cc.data ?? []).map((c) => ({ data: c.data, cliente_codigo: cod(c.clientes)!, cap_t: Number(c.cap_t), credito_rs_t: n(c.credito_rs_t), documento: c.documento })),
      planejamento: (pl.data ?? []).map((p) => ({ mes: p.data.slice(0, 7), cliente_codigo: cod(p.clientes), orgao: p.orgao, cidade: p.cidade, previsto_t: Number(p.previsto_t) })),
      custos_fixos: (cf.data ?? []).map((f) => ({ ...f, valor_mensal: Number(f.valor_mensal) })),
      custo_equipamentos_mensal: (eqp.data ?? []).reduce((a, e) => a + (n(e.custo_mensal) ?? 0), 0),
      config: c0 ? { carreta_cap_t: n(c0.capacidade_carreta_cap_t), carreta_bpf_l: n(c0.capacidade_carreta_bpf_l), carrada_agregado_t: 16,
        peso_min_t: Number(c0.peso_min_t), peso_max_t: Number(c0.peso_max_t), dias_estoque_alerta: Number(c0.dias_estoque_alerta), saldo_min_tanque_l: n(c0.saldo_min_tanque_l) } : undefined,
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
      usina_id: uid, data: l.data, numero_nota: l.numero_nota, placa: l.placa, motorista: l.motorista ?? null, hora_inicial: l.hora_inicial, hora_final: l.hora_final,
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
  async gravar(colecao, itens) {
    const sb = supabase!;
    const uid = await usinaId();
    if (colecao === "planejamento") {
      const { data: cl } = await sb.from("clientes").select("id, codigo");
      const id = new Map((cl ?? []).map((c) => [c.codigo, c.id]));
      for (const p of itens as Planejamento[]) {
        const cid = p.cliente_codigo ? id.get(p.cliente_codigo) ?? null : null;
        let del = sb.from("planejamento").delete().eq("usina_id", uid).eq("data", `${p.mes}-01`);
        del = cid ? del.eq("cliente_id", cid) : del.is("cliente_id", null);
        const r1 = await del;
        if (r1.error) throw new Error(r1.error.message);
        const r2 = await sb.from("planejamento").insert({ usina_id: uid, cliente_id: cid, orgao: p.orgao, cidade: p.cidade, data: `${p.mes}-01`, previsto_t: p.previsto_t });
        if (r2.error) throw new Error(r2.error.message);
      }
      return { gravadas: itens.length, repetidas: [] };
    }
    if (colecao === "precos") {
      const { data: cl } = await sb.from("clientes").select("id, codigo");
      const id = new Map((cl ?? []).map((c) => [c.codigo, c.id]));
      const linhas = (itens as Preco[]).map((p) => ({ usina_id: uid, cliente_id: id.get(p.cliente_codigo), tipo: "usinagem",
        vigencia_inicio: p.inicio, vigencia_fim: p.fim, preco_t: p.preco_t }));
      const { error } = await sb.from("precos_cliente").upsert(linhas, { onConflict: "usina_id,cliente_id,tipo,vigencia_inicio" });
      if (error) throw new Error(`Não foi possível gravar o preço: ${error.message}`);
      return { gravadas: linhas.length, repetidas: [] };
    }
    const chave = CHAVES[colecao] as (x: unknown) => string;
    const atuais = (await this.carregar())[colecao] as unknown[] | undefined;
    const existentes = new Set((atuais ?? []).map(chave));
    const novas = (itens as unknown[]).filter((i) => !existentes.has(chave(i)));
    const repetidas = (itens as unknown[]).filter((i) => existentes.has(chave(i))).map(chave);
    if (!novas.length) return { gravadas: 0, repetidas };
    const mapa = async (tabela: string, campo = "codigo") => {
      const { data, error } = await sb.from(tabela).select(`id, ${campo}`);
      if (error) throw new Error(error.message);
      return new Map((data ?? []).map((x) => [(x as unknown as Record<string, string>)[campo], (x as unknown as { id: string }).id]));
    };
    let linhas: Record<string, unknown>[] = [];
    if (colecao === "recebimentos") {
      const [mat, cli] = await Promise.all([mapa("materiais"), mapa("clientes")]);
      linhas = (novas as Recebimento[]).map((r) => {
        const material_id = mat.get(r.material);
        if (!material_id) throw new Error(`Material ${r.material} não cadastrado`);
        return { usina_id: uid, data: r.data, nf: r.nf, fornecedor: r.fornecedor, cnpj_fornecedor: r.cnpj ?? null, material_id,
          quantidade: r.quantidade, preco_unitario: r.preco_unitario, valor_produto: r.valor_produto, frete_total: r.frete_total ?? 0,
          transportador: r.transportador ?? null, placa: r.placa ?? null, tomador: r.tomador ?? null,
          cliente_fornecedor_id: r.cliente_codigo ? cli.get(r.cliente_codigo) ?? null : null, centro_custo: r.centro_custo ?? null,
          observacao: r.observacao ?? null, origem: r.origem };
      });
    } else if (colecao === "entradas_combustivel" || colecao === "abastecimentos") {
      const { data: tq, error } = await sb.from("tanques").select("id").eq("usina_id", uid).limit(1).single();
      if (error) throw new Error(`Tanque não cadastrado: ${error.message}`);
      linhas = colecao === "entradas_combustivel"
        ? (novas as EntradaComb[]).map((e) => ({ usina_id: uid, tanque_id: tq.id, data: e.data, fornecedor: e.fornecedor, nf: e.nf,
            litros: e.litros, preco_l: e.preco_l, origem: e.origem }))
        : await (async () => {
            const eq = await mapa("equipamentos");
            return (novas as Abastecimento[]).map((a) => ({ usina_id: uid, tanque_id: tq.id, data: a.data, hora: a.hora,
              equipamento_id: eq.get(a.equipamento) ?? null, equipamento_texto: a.equipamento, placa: a.placa, responsavel: a.responsavel,
              horimetro_hodometro: a.horimetro, leitura_bomba_inicial: a.bomba_ini, leitura_bomba_final: a.bomba_fim, litros: a.litros,
              locado: a.locado, destino_obra: a.obra, origem: a.origem }));
          })();
    } else {
      const eq = await mapa("equipamentos");
      linhas = (novas as Horimetro[]).map((h) => {
        const equipamento_id = eq.get(h.equipamento);
        if (!equipamento_id) throw new Error(`Equipamento ${h.equipamento} não cadastrado`);
        return { usina_id: uid, data: h.data, equipamento_id, inicial: h.inicial, final: h.final, litros_abastecidos: h.litros,
          dia_parado: !!h.parado, motivo_parada: h.motivo ?? null, origem: "manual" };
      });
    }
    const { error } = await sb.from(colecao).insert(linhas);
    if (error) throw new Error(`Não foi possível gravar: ${error.message}`);
    return { gravadas: linhas.length, repetidas };
  },
  async lerNF(arquivo) {
    const sb = supabase!;
    const uid = await usinaId();
    const hoje = new Date();
    const caminho = `${uid}/${hoje.getFullYear()}/${String(hoje.getMonth() + 1).padStart(2, "0")}/nf-${crypto.randomUUID()}-${arquivo.name}`;
    const up = await sb.storage.from("usina-docs").upload(caminho, arquivo, { contentType: arquivo.type });
    if (up.error) throw new Error(`Falha no envio: ${up.error.message}`);
    const { data, error } = await sb.functions.invoke("ler-nf", { body: { caminho, usina_id: uid } });
    if (error) throw new Error(`Falha na leitura: ${error.message}`);
    const assinada = await sb.storage.from("usina-docs").createSignedUrl(caminho, 3600);
    return { ...(data as Omit<NFLida, "imagem" | "mime">), imagem: assinada.data?.signedUrl ?? "", mime: arquivo.type };
  },
};

export const fonte: Fonte = supabase ? comFila(remoto) : demo;
