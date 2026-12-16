export type Status = "rascunho" | "conferido" | "aprovado";
export type Origem = "manual" | "foto" | "pdf" | "planilha";

export interface Saida {
  id: string;
  data: string; // ISO yyyy-mm-dd
  numero_nota: string;
  placa: string | null;
  motorista?: string | null;
  hora_inicial: string | null; // HH:MM
  hora_final: string | null;
  peso_t: number;
  cliente_codigo: string | null;
  destino: string | null;
  obra_destino: string | null;
  observacao?: string | null;
  origem: Origem;
  status: Status;
  usina_codigo?: number; // ausente = UAQ-02
}

export interface Cliente { codigo: string; nome: string; e_niemaia: boolean }
export interface Veiculo { placa: string; motorista: string | null; empresa: string | null }
export interface Preco { cliente_codigo: string; inicio: string; fim: string | null; preco_t: number }
export interface Usina { codigo: number; nome: string; capacidade_th: number | null; status: string }
export interface Traco { nome: string; teor_cap_pct: number; bpf_l_t: number; tolerancia_pp: number }

export interface InsumoDia {
  data: string;
  usinado_t: number | null;
  espurgo_t: number | null;
  CAP5070?: number; BPF?: number; BRITA19?: number; BRITA12?: number; PO_PEDRA?: number; FILLER?: number;
}

/** Linha lida de uma ficha (foto/PDF) antes da aprovação */
export interface LinhaLida {
  n: number;
  numero_nota: string;
  placa: string;
  hora_inicial: string;
  hora_final: string;
  peso_t: number;
  cliente_lido: string;
  cliente_codigo: string | null;
  destino: string;
  obra_destino?: string | null;
  confianca: "alta" | "media" | "baixa";
  observacao?: string;
}

export interface FichaLida { data: string; imagem: string; linhas: LinhaLida[] }

// ------------------------------------------------------------------ Fase 3
export interface Material { codigo: string; nome: string; unidade: string; grupo: string }
export interface Equipamento { codigo: string; descricao: string; proprio: boolean; custo_mensal: number | null; medidor: "h" | "km" }
export interface Recebimento {
  id: string;
  data: string;
  nf: string;
  fornecedor: string;
  cnpj?: string | null;
  material: string; // código do material
  quantidade: number;
  preco_unitario: number | null;
  valor_produto: number | null;
  frete_total: number | null;
  transportador?: string | null;
  placa?: string | null;
  tomador?: string | null;
  cliente_codigo: string | null; // preenchido quando o material é do cliente (sem custo para a NIEMAIA)
  centro_custo?: string | null;
  observacao?: string | null;
  origem: Origem;
}
export interface EntradaComb { id: string; data: string; fornecedor: string; nf: string; litros: number; preco_l: number | null; origem: Origem }
export interface Abastecimento {
  id: string;
  data: string;
  hora: string | null;
  equipamento: string;
  placa: string | null;
  responsavel: string | null;
  horimetro: number | null;
  bomba_ini: number | null;
  bomba_fim: number | null;
  litros: number;
  locado: boolean | null;
  obra: string | null;
  origem: Origem;
}
export interface Horimetro { data: string; equipamento: string; inicial: number | null; final: number | null; litros: number | null; parado?: boolean; motivo?: string | null }

/** Leitura de NF (PDF/foto) antes da aprovação */
export interface NFLida {
  imagem: string;
  mime: string;
  nf: string;
  data: string;
  fornecedor: string;
  cnpj: string | null;
  tomador: string | null;
  transportador: string | null;
  placa: string | null;
  frete_total: number | null;
  itens: { descricao: string; material: string | null; quantidade: number; unidade: string; preco_unitario: number | null; valor: number | null }[];
  confianca: "alta" | "media" | "baixa";
  aviso?: string;
}

// ------------------------------------------------------------------ Fase 4
export interface TracoComponente { material: string; componente: string; pct: number; consumo_t_t: number }
export interface PrecoMaterial { material: string; fornecedor: string; inicio: string; preco_un: number }
export interface ContaCap { data: string; cliente_codigo: string; cap_t: number; credito_rs_t: number | null; documento: string }
export interface Planejamento { mes: string; cliente_codigo: string | null; orgao: string | null; cidade: string | null; previsto_t: number }
export interface CustoFixo { descricao: string; valor_mensal: number; inicio: string }
export interface Config {
  carreta_cap_t: number | null; carreta_bpf_l: number | null; carrada_agregado_t: number;
  peso_min_t: number; peso_max_t: number; dias_estoque_alerta: number; saldo_min_tanque_l: number | null;
}

export interface Dados {
  usinas: Usina[];
  clientes: Cliente[];
  precos: Preco[];
  veiculos: Veiculo[];
  traco: Traco;
  tanque: { entradas_l: number; saidas_l: number; saldo_l: number };
  saidas: Saida[];
  insumos: InsumoDia[];
  ficha_exemplo?: FichaLida;
  materiais?: Material[];
  equipamentos?: Equipamento[];
  recebimentos?: Recebimento[];
  entradas_combustivel?: EntradaComb[];
  abastecimentos?: Abastecimento[];
  horimetros?: Horimetro[];
  traco_componentes?: TracoComponente[];
  traco_extra?: { diesel_l_t: number; densidade_massa: number; faixa: string; vigencia_inicio: string };
  precos_material?: PrecoMaterial[];
  conta_cap?: ContaCap[];
  planejamento?: Planejamento[];
  custos_fixos?: CustoFixo[];
  custo_equipamentos_mensal?: number;
  config?: Config;
}
