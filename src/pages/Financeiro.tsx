import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Kpi from "../components/Kpi";
import { Aviso, Th, Titulo, dica, eixo, thead, tr } from "../components/ui";
import { useFiltro } from "../lib/contexto";
import { brl, mesBR, num } from "../lib/format";
import { financeiro, receitaClientes } from "../lib/gestao";
import type { Dados } from "../lib/tipos";

const GRUPOS = [
  { k: "insumos", rotulo: "Insumos (líq. CAP do cliente)", cor: "#f95414" },
  { k: "diesel_rs", rotulo: "Diesel da usina", cor: "#c08a5a" },
  { k: "equipamentos_rs", rotulo: "Equipamentos", cor: "#6f8fb0" },
  { k: "fixos_rs", rotulo: "Equipe, alimentação e alojamento", cor: "#a07ad6" },
] as const;

/** Financeiro: receita por cliente/mês, custo por grupo, margem e R$/t */
export default function Financeiro({ dados }: { dados: Dados }) {
  const { data } = useFiltro();
  const fin = useMemo(() => financeiro(dados), [dados]);
  const [mes, setMes] = useState(fin.some((f) => f.mes === data.slice(0, 7)) ? data.slice(0, 7) : fin.at(-1)?.mes ?? data.slice(0, 7));
  const f = fin.find((x) => x.mes === mes);
  const rc = receitaClientes(dados, mes);
  const nome = (c: string) => dados.clientes.find((x) => x.codigo === c)?.nome ?? c;
  const serie = fin.map((x) => ({ mes: mesBR(x.mes), insumos: x.insumos_rs - x.deducao_cap_rs, diesel_rs: x.diesel_rs, equipamentos_rs: x.equipamentos_rs,
    fixos_rs: x.fixos_rs, Receita: x.t_sem_preco > 0.005 ? null : x.receita_rs, "Receita parcial": x.t_sem_preco > 0.005 ? x.receita_rs : null, "R$/t": x.custo_rs_t }));
  const acum = fin.reduce((a, x) => ({ t: a.t + x.producao_t, c: a.c + x.custo_total_rs }), { t: 0, c: 0 });

  return (
    <div className="space-y-5">
      <Titulo sobre="Financeiro da usina" titulo={`Receita, custo e margem · ${mesBR(mes)}`}>
        <select className="campo !w-auto" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">
          {[...fin].reverse().map((x) => <option key={x.mes} value={x.mes}>{mesBR(x.mes)}</option>)}
        </select>
      </Titulo>

      {f && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi i={0} rotulo="Receita" valor={f.receita_rs} unidade="R$" sub={f.t_sem_preco > 0.005 ? <span className="text-sinal">{num(f.t_sem_preco)} t sem preço · parcial</span> : "todo o mês com preço"} />
          <Kpi i={1} rotulo="Custo total" valor={f.custo_total_rs} unidade="R$" sub={`${num(f.producao_t)} t produzidas`} />
          <Kpi i={2} destaque rotulo="Custo por tonelada" valor={f.custo_rs_t} unidade="R$/t" sub={`acumulado ${brl(acum.t ? acum.c / acum.t : null)}/t`} />
          <Kpi i={3} rotulo="Margem" valor={f.margem_rs} unidade="R$" sub={f.margem_pct === null ? "sem margem: falta preço [a preencher]" : `${num(f.margem_pct, 1)}% da receita`} />
        </div>
      )}

      <div className="card p-5">
        <h2 className="font-bold text-white">Receita × custo por mês (R$) e custo por tonelada</h2>
        <p className="mb-3 text-xs text-asfalto-400">Barras = custo por grupo · linha branca = receita (tracejada quando parcial) · linha laranja = R$/t (eixo da direita)</p>
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={serie} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
            <CartesianGrid stroke="#25292e" vertical={false} />
            <XAxis dataKey="mes" {...eixo} />
            <YAxis yAxisId="rs" {...eixo} width={64} tickFormatter={(v: number) => `${num(v / 1000, 0)} mil`} />
            <YAxis yAxisId="t" orientation="right" {...eixo} width={48} />
            <Tooltip contentStyle={dica} formatter={(v, n) => [n === "R$/t" ? `${brl(Number(v))}/t` : brl(Number(v)), n]} cursor={{ fill: "#ffffff08" }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {GRUPOS.map((g) => <Bar key={g.k} yAxisId="rs" dataKey={g.k} name={g.rotulo} stackId="c" fill={g.cor} animationDuration={900} />)}
            <Line yAxisId="rs" dataKey="Receita" stroke="#ffffff" strokeWidth={2} animationDuration={1200} connectNulls={false} />
            <Line yAxisId="rs" dataKey="Receita parcial" stroke="#d9dde2" strokeDasharray="5 4" strokeWidth={2} animationDuration={1200} />
            <Line yAxisId="t" dataKey="R$/t" stroke="#f95414" strokeWidth={2.5} dot={{ r: 3 }} animationDuration={1400} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card overflow-x-auto p-5">
          <h2 className="mb-3 font-bold text-white">Receita por cliente · {mesBR(mes)}</h2>
          <table className="w-full whitespace-nowrap text-sm">
            <thead className={thead}><tr><Th>Cliente</Th><Th>t</Th><Th>R$/t</Th><Th>Receita</Th></tr></thead>
            <tbody>
              {rc.map((r) => (
                <tr key={r.cliente} className={tr}>
                  <td className="px-3 py-2 text-white">{nome(r.cliente)}</td><td className="px-3">{num(r.t)}</td>
                  <td className={`px-3 ${r.preco === null ? "text-sinal" : ""}`}>{r.preco === null ? "[a preencher]" : brl(r.preco)}</td>
                  <td className="px-3 font-semibold text-white">{r.sem > 0.005 && r.rs === 0 ? "—" : brl(r.rs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {f && (
          <div className="card overflow-x-auto p-5">
            <h2 className="mb-3 font-bold text-white">Custo por grupo · {mesBR(mes)}</h2>
            <table className="w-full whitespace-nowrap text-sm">
              <thead className={thead}><tr><Th>Grupo</Th><Th>R$</Th><Th>R$/t</Th><Th>%</Th></tr></thead>
              <tbody>
                {[["Insumos (consumo × custo médio)", f.insumos_rs], ["(−) CAP fornecido por cliente", -f.deducao_cap_rs], ["Diesel da usina", f.diesel_rs],
                  [`Equipamentos${f.fator < 1 ? ` (${num(f.fator * 100, 0)}% do mês)` : ""}`, f.equipamentos_rs], [`Equipe, alimentação e alojamento${f.fator < 1 ? ` (${num(f.fator * 100, 0)}% do mês)` : ""}`, f.fixos_rs]]
                  .map(([r, v]) => (
                    <tr key={r as string} className={tr}>
                      <td className="px-3 py-2 text-white">{r}</td><td className="px-3">{brl(v as number)}</td>
                      <td className="px-3">{brl(f.producao_t ? (v as number) / f.producao_t : null)}</td>
                      <td className="px-3">{num(f.custo_total_rs ? (100 * (v as number)) / f.custo_total_rs : null, 1)}%</td>
                    </tr>
                  ))}
                <tr className="num border-t border-white/10 bg-asfalto-950/60 font-bold text-white">
                  <td className="px-3 py-2">Total</td><td className="px-3">{brl(f.custo_total_rs)}</td><td className="px-3 text-laranja">{brl(f.custo_rs_t)}</td><td className="px-3">100%</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Aviso>
        Margem só aparece quando todo o mês tem preço por cliente (a planilha tinha #REF!; hoje só há preço legível de jul a set para CSR, A L Teixeira e Ideal).
        Custos fixos e de equipamentos do 1º mês são proporcionais ao início da operação (18/07). Diesel conta só quando o destino é a usina.
        Custo médio do estoque considera só o que a NIEMAIA comprou; o CAP consumido pelos clientes que fornecem CAP é descontado pela taxa real do mês.
      </Aviso>
    </div>
  );
}
