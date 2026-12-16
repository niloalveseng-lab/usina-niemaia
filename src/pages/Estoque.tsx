import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Boxes, CalendarClock, Wallet } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Kpi from "../components/Kpi";
import { Aviso, Titulo, dica, eixo } from "../components/ui";
import { useFiltro } from "../lib/contexto";
import { DIAS_MINIMOS_PADRAO, MATERIAIS_CONSUMO, curvaSaldo, posicaoEstoque } from "../lib/estoque";
import { brl, dataBR, num } from "../lib/format";
import type { Dados } from "../lib/tipos";

/** Estoque físico e financeiro por material, com dias de estoque e previsão de ruptura */
export default function Estoque({ dados }: { dados: Dados }) {
  const { data } = useFiltro();
  const [sel, setSel] = useState<string>("CAP5070");
  const [diasMin, setDiasMin] = useState(DIAS_MINIMOS_PADRAO);
  const receb = dados.recebimentos ?? [];
  const nome = (c: string) => dados.materiais?.find((m) => m.codigo === c)?.nome ?? c;
  const unid = (c: string) => dados.materiais?.find((m) => m.codigo === c)?.unidade ?? "t";

  const pos = useMemo(() => MATERIAIS_CONSUMO.map((c) => posicaoEstoque(c, receb, dados.insumos, data)), [receb, dados.insumos, data]);
  const curva = useMemo(() => curvaSaldo(sel, receb.filter((r) => r.data <= data), dados.insumos.filter((i) => i.data <= data)), [sel, receb, dados.insumos, data]);
  const valor = pos.reduce((a, p) => a + (p.valor_estoque ?? 0), 0);
  const alerta = pos.filter((p) => p.saldo < -0.01 || (p.dias_estoque !== null && p.dias_estoque < diasMin));
  const p = (c: string) => pos.find((x) => x.codigo === c)!;
  const barras = pos.map((x) => ({ codigo: x.codigo, nome: nome(x.codigo), dias: x.saldo < 0 ? 0 : arredonda(x.dias_estoque) }));
  const atual = p(sel);

  return (
    <div className="space-y-5">
      <Titulo sobre="Estoque físico e financeiro" titulo={`Posição em ${dataBR(data)}`}>
        <label className="flex items-center gap-2 text-sm text-asfalto-400">Alerta abaixo de
          <input type="number" min={1} max={60} className="campo !w-20" value={diasMin} onChange={(e) => setDiasMin(Math.max(1, +e.target.value || 1))} /> dias
        </label>
      </Titulo>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi i={0} rotulo="Valor do estoque" valor={valor} unidade="R$" destaque icone={<Wallet size={16} />} sub="saldo positivo × custo médio" />
        <Kpi i={1} rotulo="Materiais em alerta" valor={alerta.length} unidade={`de ${pos.length}`} casas={0} icone={<AlertTriangle size={16} />} sub={alerta.map((a) => nome(a.codigo).split(" ")[0]).join(" · ") || "nenhum"} />
        <Kpi i={2} rotulo="Dias de CAP" valor={p("CAP5070").saldo < 0 ? 0 : p("CAP5070").dias_estoque} unidade="dias" casas={1} icone={<CalendarClock size={16} />} sub={`saldo ${num(p("CAP5070").saldo)} t`} />
        <Kpi i={3} rotulo="Dias de BPF" valor={p("BPF").dias_estoque} unidade="dias" casas={1} icone={<Boxes size={16} />} sub={`saldo ${num(p("BPF").saldo, 0)} l`} />
      </div>

      {pos.some((x) => x.saldo < -0.01) && (
        <Aviso tipo="erro">
          <b>Saldo negativo em {pos.filter((x) => x.saldo < -0.01).map((x) => nome(x.codigo)).join(", ")}.</b> A planilha não tem estoque inicial
          e há NFs faltando. O número certo só aparece depois de um inventário físico lançado como ajuste.
        </Aviso>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="card p-5 lg:col-span-2">
          <h2 className="font-bold text-white">Dias de estoque por material</h2>
          <p className="mb-3 text-xs text-asfalto-400">Saldo ÷ consumo médio dos últimos 7 dias com consumo · clique para ver a curva</p>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={barras} layout="vertical" margin={{ left: 0, right: 16 }}>
              <CartesianGrid stroke="#25292e" horizontal={false} />
              <XAxis type="number" {...eixo} />
              <YAxis type="category" dataKey="nome" width={110} {...eixo} tickFormatter={(v: string) => v.split(" (")[0].slice(0, 16)} />
              <Tooltip contentStyle={dica} formatter={(v) => [`${num(Number(v), 1)} dias`, "Estoque"]} cursor={{ fill: "#ffffff08" }} />
              <ReferenceLine x={diasMin} stroke="#ffc629" strokeDasharray="4 4" />
              <Bar dataKey="dias" radius={[0, 6, 6, 0]} animationDuration={1000} onClick={(_, i) => setSel(barras[i].codigo)} className="cursor-pointer">
                {barras.map((b) => <Cell key={b.codigo} fill={b.dias < diasMin ? "#ffc629" : b.codigo === sel ? "#f95414" : "#6b4a3a"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5 lg:col-span-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-bold text-white">Curva de saldo · {nome(sel)}</h2>
            <span className="text-xs text-asfalto-400">{atual.ruptura && atual.saldo > 0 ? `ruptura prevista em ${dataBR(atual.ruptura)}` : atual.saldo <= 0 ? "sem saldo" : ""}</span>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={curva} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
              <defs><linearGradient id="gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f95414" stopOpacity={0.45} /><stop offset="1" stopColor="#f95414" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="#25292e" vertical={false} />
              <XAxis dataKey="data" {...eixo} tickFormatter={(d: string) => `${d.slice(8)}/${d.slice(5, 7)}`} minTickGap={24} />
              <YAxis {...eixo} width={56} tickFormatter={(v: number) => num(v, 0)} />
              <Tooltip contentStyle={dica} labelFormatter={(d) => dataBR(String(d))} formatter={(v, n) => [`${num(Number(v))} ${unid(sel)}`, n]} />
              <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="3 3" />
              <Area type="stepAfter" dataKey="saldo" name="Saldo" stroke="#f95414" fill="url(#gs)" strokeWidth={2} animationDuration={1200} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {pos.map((x, i) => {
          const baixo = x.dias_estoque !== null && x.dias_estoque < diasMin;
          return (
            <motion.button key={x.codigo} onClick={() => setSel(x.codigo)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
              className={`card p-4 text-left transition hover:border-laranja/40 ${x.codigo === sel ? "ring-1 ring-laranja/50" : ""}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{nome(x.codigo)}</span>
                {x.saldo < -0.01 ? <span className="rounded-full bg-erro/15 px-2 py-0.5 text-[11px] font-semibold text-erro">negativo</span>
                  : baixo ? <span className="rounded-full bg-sinal/15 px-2 py-0.5 text-[11px] font-semibold text-sinal">baixo</span> : null}
              </div>
              <div className="num mt-2 text-2xl font-extrabold text-white">{num(x.saldo, unid(x.codigo) === "t" ? 2 : 0)} <span className="text-sm text-asfalto-400">{unid(x.codigo)}</span></div>
              <dl className="num mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-asfalto-400">
                <dt>Entradas</dt><dd className="text-right text-asfalto-200">{num(x.entradas, 2)}</dd>
                <dt>Consumos</dt><dd className="text-right text-asfalto-200">{num(x.saidas, 2)}</dd>
                <dt>Custo médio</dt><dd className="text-right text-asfalto-200">{x.custo_medio === null ? "[a preencher]" : `${brl(x.custo_medio)}/${unid(x.codigo)}`}</dd>
                <dt>Valor</dt><dd className="text-right text-asfalto-200">{brl(x.valor_estoque)}</dd>
                <dt>Consumo médio</dt><dd className="text-right text-asfalto-200">{num(x.consumo_medio_7d)} /dia</dd>
                <dt>Dias de estoque</dt><dd className={`text-right font-semibold ${baixo || x.saldo < 0 ? "text-sinal" : "text-white"}`}>{x.saldo < 0 ? "0" : num(x.dias_estoque, 1)}</dd>
                {x.entradas_cliente > 0 && <><dt>Do cliente (sem custo)</dt><dd className="text-right text-asfalto-200">{num(x.entradas_cliente)}</dd></>}
              </dl>
            </motion.button>
          );
        })}
      </div>
      <p className="text-xs text-asfalto-400">
        Premissas: estoque mínimo por material está [a preencher], então o alerta usa dias de consumo ({diasMin} dias, ajustável acima).
        Custo médio = (valor da NF + frete) ÷ quantidade, ponderado; CAP fornecido por cliente entra no físico, mas não no custo.
        Consumo diário vem do controle de insumos.
      </p>
    </div>
  );
}

const arredonda = (v: number | null) => (v === null ? 0 : Math.round(v * 10) / 10);
