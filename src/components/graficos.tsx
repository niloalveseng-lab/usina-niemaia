import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { dataBR, mesBR, num } from "../lib/format";
import { minutos } from "../lib/calculos";
import type { Saida } from "../lib/tipos";

export const CORES = ["#f95414", "#d9dde2", "#6f8fb0", "#a07ad6", "#c08a5a", "#5fa8a0", "#8a929c", "#e3a5a5", "#b8c06a"];
const eixo = { stroke: "#454b53", tick: { fill: "#8a929c", fontSize: 11 }, tickLine: false };
const grade = <CartesianGrid stroke="#25292e" vertical={false} />;

function Dica({ active, payload, label, fmt }: { active?: boolean; payload?: { name: string; value: number; color?: string }[]; label?: string; fmt?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-asfalto-950/95 px-3 py-2 text-xs shadow-xl">
      {label && <div className="mb-1 font-semibold text-white">{fmt ? fmt(label) : label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-asfalto-400">{p.name}</span><b className="num ml-auto text-white">{num(p.value)}</b>
        </div>
      ))}
    </div>
  );
}

export function ProducaoDiaria({ dados, selecionado, onClique }: {
  dados: { data: string; dia: string; producao_t: number; acumulado_t: number }[]; selecionado?: string; onClique?(data: string): void;
}) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={dados} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
        onClick={(e) => { const p = (e as { activeLabel?: string })?.activeLabel; const d = dados.find((x) => x.dia === p); if (d && onClique) onClique(d.data); }}>
        {grade}
        <XAxis dataKey="dia" {...eixo} />
        <YAxis yAxisId="t" {...eixo} width={44} />
        <YAxis yAxisId="a" orientation="right" {...eixo} width={52} />
        <Tooltip content={<Dica fmt={(l) => `Dia ${l}`} />} cursor={{ fill: "rgba(255,255,255,.04)" }} />
        <Bar yAxisId="t" dataKey="producao_t" name="Produção (t)" radius={[6, 6, 0, 0]} animationDuration={900} style={{ cursor: "pointer" }}>
          {dados.map((d) => <Cell key={d.data} fill={d.data === selecionado ? "#f95414" : "#6b4a3c"} />)}
        </Bar>
        <Line yAxisId="a" dataKey="acumulado_t" name="Acumulado (t)" stroke="#d9dde2" strokeWidth={2} dot={false} animationDuration={1400} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function Rosca({ dados, nomes, ativo, onClique }: {
  dados: { codigo: string; producao_t: number }[]; nomes: Record<string, string>; ativo: string | null; onClique(c: string | null): void;
}) {
  const total = dados.reduce((a, d) => a + d.producao_t, 0);
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row">
      <div className="relative h-[200px] w-[200px] shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={dados} dataKey="producao_t" nameKey="codigo" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none"
              animationDuration={1000} onClick={(_, i) => { const c = dados[i]?.codigo ?? null; onClique(ativo === c ? null : c); }}>
              {dados.map((d, i) => <Cell key={d.codigo} fill={CORES[i % CORES.length]} opacity={!ativo || ativo === d.codigo ? 1 : 0.25} style={{ cursor: "pointer" }} />)}
            </Pie>
            <Tooltip content={<Dica />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="num text-xl font-extrabold text-white">{num(total)}</span><span className="text-[11px] text-asfalto-400">t no mês</span>
        </div>
      </div>
      <ul className="w-full space-y-1.5 text-xs">
        {dados.map((d, i) => (
          <li key={d.codigo}>
            <button onClick={() => onClique(ativo === d.codigo ? null : d.codigo)}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-white/5 ${ativo === d.codigo ? "bg-white/5 ring-1 ring-laranja/40" : ""}`}>
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: CORES[i % CORES.length] }} />
              <span className="truncate text-asfalto-200">{nomes[d.codigo] ?? d.codigo}</span>
              <span className="num ml-auto font-semibold text-white">{num(d.producao_t)} t</span>
              <span className="num w-12 text-right text-asfalto-400">{num((100 * d.producao_t) / (total || 1), 1)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TaxaCap({ dados, teor, tol }: { dados: { dia: string; taxa: number }[]; teor: number; tol: number }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={dados} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        {grade}
        <XAxis dataKey="dia" {...eixo} />
        <YAxis {...eixo} width={44} domain={[3.8, 6]} tickFormatter={(v) => num(v, 1)} />
        <ReferenceArea y1={teor - tol} y2={teor + tol} fill="#3ccf91" fillOpacity={0.08} />
        <ReferenceLine y={teor} stroke="#3ccf91" strokeDasharray="4 4" label={{ value: `traço ${num(teor)}%`, fill: "#3ccf91", fontSize: 10, position: "insideTopRight" }} />
        <Tooltip content={<Dica fmt={(l) => `Dia ${l}`} />} />
        <Line dataKey="taxa" name="Taxa real (%)" stroke="#f95414" strokeWidth={2.5} animationDuration={1200}
          dot={(p: { cx?: number; cy?: number; payload?: { taxa: number }; index?: number }) => {
            const fora = p.payload && Math.abs(p.payload.taxa - teor) > tol;
            return <circle key={p.index} cx={p.cx} cy={p.cy} r={fora ? 4 : 2.5} fill={fora ? "#ffc629" : "#f95414"} />;
          }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function ProducaoMensal({ dados }: { dados: { mes: string; producao_t: number; cargas: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={dados} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        {grade}
        <XAxis dataKey="mes" {...eixo} tickFormatter={mesBR} />
        <YAxis {...eixo} width={52} />
        <Tooltip content={<Dica fmt={mesBR} />} cursor={{ fill: "rgba(255,255,255,.04)" }} />
        <Bar dataKey="producao_t" name="CBUQ (t)" fill="#f95414" radius={[6, 6, 0, 0]} animationDuration={900} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Linha do tempo das cargas do dia (hora inicial → final), mostrando a ociosidade entre cargas */
export function LinhaTempo({ saidas, cores }: { saidas: Saida[]; cores: Record<string, string> }) {
  const s = saidas.filter((x) => minutos(x.hora_inicial) !== null && minutos(x.hora_final) !== null)
    .sort((a, b) => minutos(a.hora_inicial)! - minutos(b.hora_inicial)!);
  if (!s.length) return <p className="py-8 text-center text-sm text-asfalto-400">A planilha não guarda horários. A linha do tempo aparece nos dias lançados pela ficha (hora inicial e final).</p>;
  const ini = minutos(s[0].hora_inicial)! - 10, fim = Math.max(...s.map((x) => minutos(x.hora_final)!)) + 10;
  const x = (m: number) => ((m - ini) / (fim - ini)) * 100;
  let ocioso = 0;
  for (let i = 1; i < s.length; i++) ocioso += Math.max(0, minutos(s[i].hora_inicial)! - minutos(s[i - 1].hora_final)!);
  const horas = [];
  for (let h = Math.ceil(ini / 60); h * 60 <= fim; h++) horas.push(h);
  return (
    <div>
      <div className="relative h-16 rounded-lg bg-asfalto-950">
        {horas.map((h) => (
          <div key={h} className="absolute inset-y-0 border-l border-white/5" style={{ left: `${x(h * 60)}%` }}>
            <span className="absolute -bottom-5 -translate-x-1/2 text-[10px] text-asfalto-400">{String(h).padStart(2, "0")}h</span>
          </div>
        ))}
        {s.map((c, i) => (
          <div key={c.id} title={`Nota ${c.numero_nota} · ${c.placa} · ${c.hora_inicial}–${c.hora_final} · ${num(c.peso_t)} t`}
            className="absolute top-3 h-10 origin-left rounded-md transition hover:brightness-125"
            style={{ left: `${x(minutos(c.hora_inicial)!)}%`, width: `${x(minutos(c.hora_final)!) - x(minutos(c.hora_inicial)!)}%`,
              background: cores[c.cliente_codigo ?? ""] ?? "#8a929c", animation: `crescer .5s ${i * 0.04}s both` }} />
        ))}
      </div>
      <style>{"@keyframes crescer{from{transform:scaleX(0)}to{transform:scaleX(1)}}"}</style>
      <p className="mt-7 text-xs text-asfalto-400">
        {s.length} cargas · {s[0].hora_inicial} → {s.at(-1)!.hora_final} · ociosidade entre cargas: <b className="text-white">{ocioso} min</b>
      </p>
    </div>
  );
}

export const tituloDia = (d: string) => dataBR(d);
