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
}
