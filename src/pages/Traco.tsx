import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Kpi from "../components/Kpi";
import { CORES } from "../components/graficos";
import { Aviso, Th, Titulo, dica, eixo, thead, tr } from "../components/ui";
import { useFiltro } from "../lib/contexto";
import { brl, dataBR, mesBR, num } from "../lib/format";
import { custoTraco, realXTraco, taxaCapReal } from "../lib/gestao";
import type { Dados } from "../lib/tipos";

/** Traço vigente, composição, custo do traço por tonelada e consumo real × traço */
export default function Traco({ dados }: { dados: Dados }) {
  const { data } = useFiltro();
  const [mes, setMes] = useState(data.slice(0, 7));
  const meses = useMemo(() => [...new Set(dados.insumos.map((i) => i.data.slice(0, 7)))].sort().reverse(), [dados.insumos]);
  const ct = useMemo(() => custoTraco(dados), [dados]);
  const real = useMemo(() => realXTraco(dados, mes), [dados, mes]);
  const taxaMes = taxaCapReal(dados, mes);
  const t = dados.traco;
  const comp = dados.traco_componentes ?? [];
  const barras = real.map((r) => ({ nome: r.componente, Traço: r.traco, Real: r.real }));

  return (
    <div className="space-y-5">
      <Titulo sobre="Traço e laboratório" titulo={t.nome}>
        <select className="campo !w-auto" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês do real">
          {meses.map((m) => <option key={m} value={m}>Real de {mesBR(m)}</option>)}
        </select>
      </Titulo>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi i={0} destaque rotulo="Custo do traço (custo médio)" valor={ct.total_medio} unidade="R$/t" sub="insumos + BPF + diesel, pelo custo médio do estoque" />
        <Kpi i={1} rotulo="Custo do traço (preço jul/26)" valor={ct.total_cadastro} unidade="R$/t" sub="preços da aba CADASTROS" />
        <Kpi i={2} rotulo={`Taxa de CAP real · ${mesBR(mes)}`} valor={taxaMes} unidade="%" sub={`traço ${num(t.teor_cap_pct)}% ± ${num(t.tolerancia_pp)} p.p.`} />
        <Kpi i={3} rotulo="BPF do traço" valor={t.bpf_l_t} unidade="l/t" sub={`diesel ${num(dados.traco_extra?.diesel_l_t ?? null)} l/t · densidade ${num(dados.traco_extra?.densidade_massa ?? null, 3)} t/m³`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="card p-5 lg:col-span-2">
          <h2 className="font-bold text-white">Composição · faixa {dados.traco_extra?.faixa ?? "[a preencher]"}</h2>
          <p className="mb-3 text-xs text-asfalto-400">Vigente desde {dataBR(dados.traco_extra?.vigencia_inicio ?? null)}</p>
          <div className="flex h-8 overflow-hidden rounded-lg">
            {comp.map((c, i) => (
              <motion.div key={c.material} title={`${c.componente}: ${num(c.pct)}%`} className="h-full" style={{ background: CORES[i % CORES.length] }}
                initial={{ width: 0 }} animate={{ width: `${c.pct}%` }} transition={{ duration: 0.9, delay: i * 0.08 }} />
            ))}
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            {comp.map((c, i) => (
              <li key={c.material} className="num flex items-center justify-between">
                <span className="flex items-center gap-2 text-asfalto-200"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CORES[i % CORES.length] }} />{c.componente}</span>
                <span><b className="text-white">{num(c.pct)}%</b> <span className="text-xs text-asfalto-400">· {num(c.consumo_t_t, 3)} t/t</span></span>
              </li>
            ))}
            <li className="num flex justify-between border-t border-white/5 pt-2 text-xs text-asfalto-400"><span>Soma</span><span>{num(comp.reduce((a, c) => a + c.pct, 0))}%</span></li>
          </ul>
        </div>
        <div className="card p-5 lg:col-span-3">
          <h2 className="font-bold text-white">Consumo real × traço (t por t de CBUQ) · {mesBR(mes)}</h2>
          <p className="mb-3 text-xs text-asfalto-400">Real = consumo do controle de insumos ÷ quantidade usinada</p>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={barras} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#25292e" vertical={false} />
              <XAxis dataKey="nome" {...eixo} />
              <YAxis {...eixo} width={44} />
              <Tooltip contentStyle={dica} formatter={(v) => num(Number(v), 3)} cursor={{ fill: "#ffffff08" }} />
              <Bar dataKey="Traço" fill="#6b4a3a" radius={[4, 4, 0, 0]} animationDuration={900} />
              <Bar dataKey="Real" radius={[4, 4, 0, 0]} animationDuration={1100}>
                {real.map((r) => <Cell key={r.material} fill={r.desvio_pct !== null && Math.abs(r.desvio_pct) > 10 ? "#ffc629" : "#f95414"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-slate-300">
          {[["#6b4a3a", "Traço"], ["#f95414", "Real"], ["#ffc629", "Real com desvio > 10%"]].map(([c, t]) => (
            <span key={t} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{t}</span>
          ))}
        </div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className={thead}><tr><Th>Componente</Th><Th>Consumo</Th><Th>Real {mesBR(mes)}</Th><Th>Desvio</Th><Th>Custo médio</Th><Th>R$/t (médio)</Th><Th>Preço jul/26</Th><Th>R$/t (jul/26)</Th></tr></thead>
          <tbody>
            {ct.linhas.map((l) => {
              const r = real.find((x) => x.material === l.material);
              const un = l.material === "FILLER" ? "sc" : "t";
              return (
                <tr key={l.material} className={tr}>
                  <td className="px-3 py-2 text-white">{l.componente}</td>
                  <td className="px-3">{num(l.consumo_t_t, 3)} t/t</td>
                  <td className="px-3">{num(r?.real ?? null, 3)}</td>
                  <td className={`px-3 ${r?.desvio_pct !== null && r?.desvio_pct !== undefined && Math.abs(r.desvio_pct) > 10 ? "font-semibold text-sinal" : ""}`}>{r?.desvio_pct === null || r?.desvio_pct === undefined ? "—" : `${num(r.desvio_pct, 1)}%`}</td>
                  <td className="px-3">{l.custo_medio === null ? "[a preencher]" : `${brl(l.custo_medio)}/${un}`}</td>
                  <td className="px-3 font-semibold text-white">{brl(l.rs_t_medio)}</td>
                  <td className="px-3">{l.preco_cadastro === null ? "[a preencher]" : `${brl(l.preco_cadastro)}/${un}`}</td>
                  <td className="px-3">{brl(l.rs_t_cadastro)}</td>
                </tr>
              );
            })}
            {ct.extras.map((x) => (
              <tr key={x.componente} className={tr}>
                <td className="px-3 py-2 text-white">{x.componente}</td><td className="px-3">{x.consumo}</td><td className="px-3">—</td><td className="px-3">—</td><td className="px-3">—</td>
                <td className="px-3 font-semibold text-white">{brl(x.rs_t_medio)}</td><td className="px-3">—</td><td className="px-3">{brl(x.rs_t_cadastro)}</td>
              </tr>
            ))}
            <tr className="num border-t border-white/10 bg-asfalto-950/60 font-bold text-white">
              <td className="px-3 py-2" colSpan={5}>Custo do traço por tonelada</td><td className="px-3 text-laranja">{brl(ct.total_medio)}</td><td /><td className="px-3">{brl(ct.total_cadastro)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Aviso>Filler sem NF de compra: custo médio [a preencher], então fica fora do custo pelo estoque. O custo do CAP considera só o CAP comprado pela NIEMAIA; para clientes que fornecem CAP, o custo do traço real é menor (ver Financeiro).</Aviso>
    </div>
  );
}
