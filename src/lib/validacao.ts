// Validações da tela de conferência (seção 7.3 da spec)
import { minutos } from "./calculos";
import type { LinhaLida, Veiculo } from "./tipos";

export const RE_PLACA = /^[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}$/;
export const normPlaca = (p: string) => {
  const v = p.toUpperCase().replace(/\s/g, "");
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(v) ? `${v.slice(0, 3)}-${v.slice(3)}` : v;
};

/** Distância de edição (Levenshtein) para sugerir a placa mais parecida */
export function distancia(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export function placaParecida(placa: string, cadastro: string[]): string | null {
  let melhor: string | null = null, d = 99;
  for (const c of cadastro) {
    const x = distancia(placa.replace("-", ""), c.replace("-", ""));
    if (x < d) { d = x; melhor = c; }
  }
  return d > 0 && d <= 2 ? melhor : null;
}

export type Nivel = "erro" | "alerta";
export interface Aviso { linha: number; campo: keyof LinhaLida | "folha"; nivel: Nivel; texto: string }

export interface OpcoesValidacao {
  pesoMin: number; pesoMax: number;
  veiculos: Veiculo[];
  notasExistentes: Map<string, string>; // nota -> data já lançada
}

export function validarFicha(linhas: LinhaLida[], o: OpcoesValidacao): Aviso[] {
  const av: Aviso[] = [];
  const cad = o.veiculos.map((v) => v.placa);
  const vistas = new Map<string, number>();
  const ordenadas = [...linhas].filter((l) => /^\d+$/.test(l.numero_nota)).sort((a, b) => +a.numero_nota - +b.numero_nota);
  for (let i = 1; i < ordenadas.length; i++) {
    const salto = +ordenadas[i].numero_nota - +ordenadas[i - 1].numero_nota;
    if (salto > 1) av.push({ linha: ordenadas[i].n, campo: "numero_nota", nivel: "alerta",
      texto: `Salto de numeração: ${ordenadas[i - 1].numero_nota} → ${ordenadas[i].numero_nota}` });
  }
  for (const l of linhas) {
    const placa = normPlaca(l.placa ?? "");
    if (!RE_PLACA.test(placa)) av.push({ linha: l.n, campo: "placa", nivel: "erro", texto: `Placa "${l.placa}" fora do padrão Mercosul/antigo` });
    else if (!cad.includes(placa)) {
      const sug = placaParecida(placa, cad);
      av.push({ linha: l.n, campo: "placa", nivel: "alerta", texto: `Placa ${placa} sem cadastro${sug ? ` – parecida: ${sug}` : ""}` });
    }
    if (!(l.peso_t >= o.pesoMin && l.peso_t <= o.pesoMax))
      av.push({ linha: l.n, campo: "peso_t", nivel: "erro", texto: `Peso ${l.peso_t} t fora da faixa ${o.pesoMin}–${o.pesoMax} t` });
    const a = minutos(l.hora_inicial), b = minutos(l.hora_final);
    if (a === null || b === null) av.push({ linha: l.n, campo: "hora_final", nivel: "alerta", texto: "Hora inicial/final ilegível" });
    else if (b <= a) av.push({ linha: l.n, campo: "hora_final", nivel: "erro", texto: "Hora final deve ser maior que a inicial" });
    else if (b - a < 5) av.push({ linha: l.n, campo: "hora_inicial", nivel: "alerta", texto: `Carga de ${b - a} min – conferir horário` });
    if (!l.cliente_codigo) av.push({ linha: l.n, campo: "cliente_codigo", nivel: "erro", texto: `Cliente "${l.cliente_lido}" não casado com o cadastro` });
    if (vistas.has(l.numero_nota)) av.push({ linha: l.n, campo: "numero_nota", nivel: "erro", texto: `Nota ${l.numero_nota} repetida na folha` });
    vistas.set(l.numero_nota, l.n);
    const ja = o.notasExistentes.get(l.numero_nota);
    if (ja) av.push({ linha: l.n, campo: "numero_nota", nivel: "erro", texto: `Nota ${l.numero_nota} já lançada em ${ja}` });
    if (l.confianca !== "alta") av.push({ linha: l.n, campo: "folha", nivel: "alerta", texto: `Leitura com confiança ${l.confianca}${l.observacao ? `: ${l.observacao}` : ""}` });
  }
  return av;
}

/** Casa o cliente lido com o cadastro usando o dicionário de apelidos */
export const APELIDOS: Record<string, string> = { "SOUZA-REIS": "#02", "SOUZA REIS": "#02", NIEMAIA: "#04", CSR: "#02" };
export function casarCliente(texto: string): string | null {
  const t = texto.toUpperCase().trim();
  return APELIDOS[t] ?? Object.entries(APELIDOS).find(([k]) => t.includes(k))?.[1] ?? null;
}
