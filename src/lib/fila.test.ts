import { beforeEach, describe, expect, it } from "vitest";
import { comFila, ehErroDeRede, lerFila, sincronizar, usarArmazem } from "./fila";
import type { Fonte } from "./fonte";
import type { Saida } from "./tipos";

const mem = new Map<string, string>();
usarArmazem({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) });

function falsa(modo: { rede: boolean; recusa?: boolean }) {
  const gravadas: string[] = [];
  const f = {
    carregar: async () => { throw new Error("não usado"); },
    lerFicha: async () => { throw new Error("não usado"); }, lerNF: async () => { throw new Error("não usado"); },
    gravarSaidas: async (l: Saida[]) => {
      if (modo.rede) throw new TypeError("Failed to fetch");
      if (modo.recusa) throw new Error("new row violates row-level security policy");
      gravadas.push(...l.map((x) => x.numero_nota)); return { gravadas: l.length, repetidas: [] };
    },
    gravar: async (_c: string, i: unknown[]) => { if (modo.rede) throw new TypeError("Failed to fetch"); return { gravadas: i.length, repetidas: [] }; },
  } as unknown as Fonte;
  return { f, gravadas };
}
const saida = (n: string) => ({ numero_nota: n }) as Saida;

describe("fila offline", () => {
  beforeEach(() => mem.clear());
  it("distingue erro de rede de recusa do banco", () => {
    expect(ehErroDeRede(new TypeError("Failed to fetch"))).toBe(true);
    expect(ehErroDeRede(new Error("duplicate key value"))).toBe(false);
    expect(ehErroDeRede(new Error("qualquer"), false)).toBe(true);
  });
  it("sem sinal: guarda na fila e devolve naFila; com sinal: envia na ordem e esvazia", async () => {
    const modo = { rede: true };
    const { f, gravadas } = falsa(modo);
    const g = comFila(f);
    expect(await g.gravarSaidas([saida("1"), saida("2")])).toEqual({ gravadas: 0, repetidas: [], naFila: 2 });
    await g.gravar("horimetros", [{} as never]);
    expect(lerFila().map((x) => x.tipo)).toEqual(["saidas", "horimetros"]);
    expect((await sincronizar(f)).pendentes).toBe(2); // ainda sem rede: nada sai
    modo.rede = false;
    expect(await sincronizar(f)).toEqual({ enviados: 2, pendentes: 0, recusados: 0 });
    expect(gravadas).toEqual(["1", "2"]);
    expect(lerFila()).toEqual([]);
  });
  it("recusa do banco não trava a fila: item marcado com o erro", async () => {
    const modo = { rede: true, recusa: false };
    const { f } = falsa(modo);
    await comFila(f).gravarSaidas([saida("9")]);
    modo.rede = false; modo.recusa = true;
    expect(await sincronizar(f)).toEqual({ enviados: 0, pendentes: 0, recusados: 1 });
    expect(lerFila()[0].erro).toMatch(/row-level security/);
  });
  it("erro que não é de rede sobe para a tela (não vai para a fila)", async () => {
    const { f } = falsa({ rede: false, recusa: true });
    await expect(comFila(f).gravarSaidas([saida("5")])).rejects.toThrow(/row-level/);
    expect(lerFila()).toEqual([]);
  });
});
