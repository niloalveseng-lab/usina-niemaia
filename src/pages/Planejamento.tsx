import { useEffect, useMemo, useState } from "react";
import { Save } from "lucide-react";
import { Area, CartesianGrid, ComposedChart, Bar, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import Kpi from "../components/Kpi";
import Mensagem, { type Msg } from "../components/Mensagem";
import { Aviso, Th, Titulo, dica, eixo, thead, tr } from "../components/ui";
import { useFiltro } from "../lib/contexto";
import { dataBR, mesBR, num } from "../lib/format";
import { curvaPrevisto, previstoMes, suprimentos } from "../lib/gestao";
import type { Dados, Planejamento as Plan } from "../lib/tipos";
import { useGravar } from "../lib/useDados";

const proximo = (m: string) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

/** Planejamento: previsto × produzido por cliente e necessidade de suprimentos */
export default function Planejamento({ dados }: { dados: Dados }) {
  const { data } = useFiltro();
  const [mes, setMes] = useState(data.slice(0, 7));
  const [msg, setMsg] = useState<Msg>(null);
  const gravar = useGravar("planejamento");
  const meses = useMemo(() => {
    const ms = [...new Set([...dados.saidas.map((s) => s.data.slice(0, 7)), ...(dados.planejamento ?? []).map((p) => p.mes)])].sort();
    const ult = ms.at(-1) ?? data.slice(0, 7);
    return [...ms, proximo(ult)].reverse();
  }, [dados, data]);
  const plan = previstoMes(dados.planejamento ?? [], mes);
  const prodCli = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of dados.saidas) if (s.status === "aprovado" && s.data.startsWith(mes)) m.set(s.cliente_codigo ?? "", (m.get(s.cliente_codigo ?? "") ?? 0) + s.peso_t);
    return m;
  }, [dados.saidas, mes]);
  const [edit, setEdit] = useState<Record<string, string>>({});
  useEffect(() => { setEdit(Object.fromEntries(dados.clientes.map((c) => [c.codigo, String(plan.find((p) => p.cliente_codigo === c.codigo)?.previsto_t ?? "")]))); }, [mes, dados.planejamento]); // eslint-disable-line react-hooks/exhaustive-deps

  const linhas = dados.clientes.map((c) => ({ c, previsto: plan.find((p) => p.cliente_codigo === c.codigo)?.previsto_t ?? null, produzido: prodCli.get(c.codigo) ?? 0 }))
    .filter((l) => l.previsto || l.produzido || edit[l.c.codigo]);
  const prevTot = plan.reduce((a, p) => a + p.previsto_t, 0);
  const prodTot = [...prodCli.values()].reduce((a, v) => a + v, 0);
  const curva = useMemo(() => curvaPrevisto(dados.saidas, prevTot, mes), [dados.saidas, prevTot, mes]);
  const [aUsinar, setAUsinar] = useState<string>("");
  const tUsinar = aUsinar !== "" ? +aUsinar : Math.max(0, prevTot - prodTot);
  const sup = useMemo(() => suprimentos(dados, tUsinar), [dados, tUsinar]);
  const alterados = dados.clientes.filter((c) => (edit[c.codigo] ?? "") !== String(plan.find((p) => p.cliente_codigo === c.codigo)?.previsto_t ?? ""));

  async function salvar() {
    const itens: Plan[] = alterados.map((c) => ({ mes, cliente_codigo: c.codigo, orgao: plan.find((p) => p.cliente_codigo === c.codigo)?.orgao ?? null,
      cidade: plan.find((p) => p.cliente_codigo === c.codigo)?.cidade ?? null, previsto_t: +(edit[c.codigo] || 0) }));
    try { await gravar.mutateAsync(itens); setMsg({ tipo: "ok", texto: `Previsto de ${mesBR(mes)} gravado (${itens.length} cliente(s)).` }); }
    catch (e) { setMsg({ tipo: "erro", texto: (e as Error).message }); }
  }

  return (
    <div className="space-y-5">
      <Titulo sobre="Planejamento e suprimentos" titulo={`Previsto × produzido · ${mesBR(mes)}`}>
        <select className="campo !w-auto" value={mes} onChange={(e) => { setMes(e.target.value); setAUsinar(""); }} aria-label="Mês">
          {meses.map((m) => <option key={m} value={m}>{mesBR(m)}</option>)}
        </select>
      </Titulo>
      <Mensagem msg={msg} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi i={0} rotulo="Previsto" valor={prevTot || null} unidade="t" sub={prevTot ? `${plan.length} cliente(s)` : "sem planejamento [a preencher]"} />
        <Kpi i={1} destaque rotulo="Produzido" valor={prodTot} unidade="t" />
        <Kpi i={2} rotulo="Atendimento" valor={prevTot ? (100 * prodTot) / prevTot : null} unidade="%" casas={1} sub="produzido ÷ previsto" />
        <Kpi i={3} rotulo="Saldo a usinar" valor={prevTot ? Math.max(0, prevTot - prodTot) : null} unidade="t" />
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="card p-5 lg:col-span-3">
          <h2 className="font-bold text-white">Curva acumulada do mês (t)</h2>
          <p className="mb-3 text-xs text-asfalto-400">Previsto distribuído por igual nos dias de segunda a sábado (o planejamento da planilha é mensal)</p>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={curva} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs><linearGradient id="gp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f95414" stopOpacity={0.4} /><stop offset="1" stopColor="#f95414" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="#25292e" vertical={false} />
              <XAxis dataKey="dia" {...eixo} />
              <YAxis {...eixo} width={52} tickFormatter={(v: number) => num(v, 0)} />
              <Tooltip contentStyle={dica} labelFormatter={(d) => `Dia ${d}`} formatter={(v, n) => [`${num(Number(v))} t`, n]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="produzido_dia" name="Produzido no dia" fill="#6b4a3a" radius={[3, 3, 0, 0]} animationDuration={900} />
              <Area dataKey="produzido" name="Produzido acumulado" stroke="#f95414" fill="url(#gp)" strokeWidth={2} animationDuration={1200} />
              {prevTot > 0 && <Line dataKey="previsto" name="Previsto acumulado" stroke="#d9dde2" strokeDasharray="5 4" dot={false} strokeWidth={2} animationDuration={1400} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white">Previsto por cliente (t)</h2>
            <button className="btn-primario !py-1.5" disabled={!alterados.length || gravar.isPending} onClick={salvar}><Save size={15} /> Salvar</button>
          </div>
          <div className="mt-3 overflow-x-auto"><table className="w-full text-sm">
            <thead className={thead}><tr><Th>Cliente</Th><Th>Previsto</Th><Th>Produzido</Th><Th>%</Th></tr></thead>
            <tbody>
              {dados.clientes.map((c) => {
                const l = linhas.find((x) => x.c.codigo === c.codigo);
                const pct = l?.previsto ? (100 * l.produzido) / l.previsto : null;
                return (
                  <tr key={c.codigo} className={tr}>
                    <td className="px-3 py-1.5 text-white">{c.nome}</td>
                    <td className="px-3"><input type="number" inputMode="decimal" className="campo !w-24 !py-1" value={edit[c.codigo] ?? ""} placeholder="—"
                      onChange={(e) => setEdit({ ...edit, [c.codigo]: e.target.value })} aria-label={`Previsto ${c.nome}`} /></td>
                    <td className="px-3">{num(l?.produzido ?? 0)}</td>
                    <td className={`px-3 font-semibold ${pct === null ? "text-asfalto-400" : pct < 80 ? "text-sinal" : "text-ok"}`}>{pct === null ? "—" : `${num(pct, 0)}%`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </div>
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-bold text-white">Necessidade de suprimentos</h2>
            <p className="text-xs text-asfalto-400">Pelo traço vigente (CAP {num(dados.traco.teor_cap_pct)}%, BPF {num(dados.traco.bpf_l_t)} l/t, agregados em t/t), descontando o saldo atual do estoque</p>
          </div>
          <label className="flex items-center gap-2 text-sm text-asfalto-400">t a usinar
            <input type="number" className="campo !w-32" value={aUsinar !== "" ? aUsinar : String(Math.round(tUsinar))} onChange={(e) => setAUsinar(e.target.value)} />
          </label>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className={thead}><tr><Th>Material</Th><Th>Necessidade</Th><Th>Saldo em estoque</Th><Th>Comprar</Th><Th>Transporte</Th></tr></thead>
            <tbody>
              {sup.map((s) => (
                <tr key={s.material} className={tr}>
                  <td className="px-3 py-2 text-white">{s.nome}</td>
                  <td className="px-3">{num(s.necessidade, s.unidade === "t" ? 2 : 0)} {s.unidade}</td>
                  <td className="px-3">{num(s.saldo, s.unidade === "t" ? 2 : 0)} {s.unidade}</td>
                  <td className={`px-3 font-semibold ${s.comprar > 0 ? "text-laranja" : "text-ok"}`}>{num(s.comprar, s.unidade === "t" ? 2 : 0)} {s.unidade}</td>
                  <td className="px-3">{s.comprar > 0 ? s.transporte : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-asfalto-400">Carretas: CAP 37 t e BPF 15.000 l (aba SUPRIMENTOS); agregados em carradas de 16 t. A planilha usava teor 5% e BPF 6 l/t; aqui vale o traço. Saldo negativo conta como zero.</p>
      </div>
      {!plan.length && <Aviso>Sem previsto em {mesBR(mes)}. Na planilha, só julho e outubro tinham planejamento que fechava com a produção; agosto, setembro, novembro e dezembro estão [a preencher]. Lance acima e salve.</Aviso>}
      <p className="text-xs text-asfalto-400">Atualizado até {dataBR(data)}.</p>
    </div>
  );
}
