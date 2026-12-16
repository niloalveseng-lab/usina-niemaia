// Fila offline do apontador: sem sinal, o lançamento fica guardado no aparelho e é enviado quando a conexão volta.
// O reenvio é seguro porque o banco barra duplicidade (nota por usina, NF por fornecedor, etc.).
import type { Colecoes, Fonte, NomeColecao, ResultadoGravacao } from "./fonte";
import type { Saida } from "./tipos";

export interface ItemFila { id: string; criado: string; tipo: "saidas" | NomeColecao; itens: unknown[]; erro?: string }
export interface Armazem { getItem(k: string): string | null; setItem(k: string, v: string): void }

const CHAVE = "usina-niemaia:fila";
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
export const ouvirFila = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

let armazem: Armazem | null = typeof localStorage === "undefined" ? null : localStorage;
export const usarArmazem = (a: Armazem) => { armazem = a; };

export const lerFila = (): ItemFila[] => JSON.parse(armazem?.getItem(CHAVE) ?? "[]");
const salvar = (f: ItemFila[]) => { armazem?.setItem(CHAVE, JSON.stringify(f)); avisar(); };

export function enfileirar(tipo: ItemFila["tipo"], itens: unknown[]): ItemFila {
  const item = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, criado: new Date().toISOString(), tipo, itens };
  salvar([...lerFila(), item]);
  return item;
}

/** Falha de rede (sem sinal, DNS, timeout) – não confundir com recusa do banco (RLS, validação) */
const estaOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;
export function ehErroDeRede(e: unknown, online = estaOnline()): boolean {
  if (!online) return true;
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /Failed to fetch|NetworkError|Load failed|network|fetch failed|ERR_INTERNET|timeout|TypeError: Failed/i.test(m);
}

/** Envia a fila na ordem. Para no primeiro erro de rede; recusa do banco fica marcada no item para o usuário ver. */
export async function sincronizar(f: Fonte): Promise<{ enviados: number; pendentes: number; recusados: number }> {
  let enviados = 0;
  for (const item of lerFila()) {
    if (item.erro) continue;
    try {
      if (item.tipo === "saidas") await f.gravarSaidas(item.itens as Saida[]);
      else await f.gravar(item.tipo, item.itens as Colecoes[NomeColecao][]);
      salvar(lerFila().filter((x) => x.id !== item.id));
      enviados += 1;
    } catch (e) {
      if (ehErroDeRede(e)) break;
      salvar(lerFila().map((x) => (x.id === item.id ? { ...x, erro: (e as Error).message } : x)));
    }
  }
  const fila = lerFila();
  return { enviados, pendentes: fila.filter((x) => !x.erro).length, recusados: fila.filter((x) => x.erro).length };
}

export const descartar = (id: string) => salvar(lerFila().filter((x) => x.id !== id));

/** Envolve a fonte remota: sem sinal, grava na fila em vez de dar erro */
export function comFila(f: Fonte): Fonte {
  const tentar = async (tipo: ItemFila["tipo"], itens: unknown[], envio: () => Promise<ResultadoGravacao>): Promise<ResultadoGravacao> => {
    if (!estaOnline()) { enfileirar(tipo, itens); return { gravadas: 0, repetidas: [], naFila: itens.length }; }
    try { return await envio(); }
    catch (e) {
      if (!ehErroDeRede(e)) throw e;
      enfileirar(tipo, itens);
      return { gravadas: 0, repetidas: [], naFila: itens.length };
    }
  };
  return {
    ...f,
    carregar: () => f.carregar(),
    lerFicha: (a) => f.lerFicha(a),
    lerNF: (a) => f.lerNF(a),
    gravarSaidas: (linhas) => tentar("saidas", linhas, () => f.gravarSaidas(linhas)),
    gravar: (colecao, itens) => tentar(colecao, itens, () => f.gravar(colecao, itens)),
  };
}

export const textoFila = (n: number) => `Sem sinal: ${n} lançamento(s) guardado(s) no aparelho. O envio é automático quando a conexão voltar.`;
