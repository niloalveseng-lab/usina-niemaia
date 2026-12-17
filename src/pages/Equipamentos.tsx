import SoPara from "../components/SoPara";
import { textoFila } from "../lib/fila";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Mensagem, { type Msg } from "../components/Mensagem";
import { Aviso, Campo, Modal, Titulo, dica, eixo } from "../components/ui";
import { resumoEquipamentos, serieEquip, tanque } from "../lib/estoque";
import { brl, dataBR, mesBR, num } from "../lib/format";
import type { Dados, Horimetro } from "../lib/tipos";
import { useGravar } from "../lib/useDados";

/** Equipamentos: horímetro/hodômetro, horas, consumo, disponibilidade e custo mensal */
export default function Equipamentos({ dados }: { dados: Dados }) {
  const horim = dados.horimetros ?? [];
  const equip = dados.equipamentos ?? [];
  const meses = useMemo(() => [...new Set(horim.map((h) => h.data.slice(0, 7)))].sort().reverse(), [horim]);
  const [mes, setMes] = useState("");
  const [sel, setSel] = useState(equip[0]?.codigo ?? "");
  const [form, setForm] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const res = resumoEquipamentos(equip, horim, mes || undefined);
  const serie = serieEquip(sel, horim.filter((h) => !mes || h.data.startsWith(mes)));
  const atual = res.find((r) => r.codigo === sel);
  const preco = tanque(dados.entradas_combustivel ?? [], []).preco_medio;
  const ultima = horim.map((h) => h.data).sort().at(-1);
  const custoFixo = equip.reduce((a, e) => a + (e.custo_mensal ?? 0), 0);

  return (
    <div className="space-y-5">
      <Titulo sobre="Equipamentos" titulo={mes ? `Uso em ${mesBR(mes)}` : "Uso no período"}>
        <select className="campo !w-auto" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Período">
          <option value="">Todo o período</option>{meses.map((m) => <option key={m} value={m}>{mesBR(m)}</option>)}
        </select>
        <SoPara acao="horimetro"><button className="btn-primario" onClick={() => setForm(true)}><Plus size={16} /> Leitura do dia</button></SoPara>
      </Titulo>
      <Mensagem msg={msg} />
      {ultima && ultima < (dados.saidas.map((s) => s.data).sort().at(-1) ?? "") && (
        <Aviso>Última leitura de horímetro na planilha: {dataBR(ultima)}. Depois disso a aba CONTROLE_EQP não foi preenchida; os lançamentos seguem por aqui.</Aviso>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {res.map((r, i) => (
          <motion.button key={r.codigo} onClick={() => setSel(r.codigo)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            className={`card p-4 text-left transition hover:border-laranja/40 ${sel === r.codigo ? "ring-1 ring-laranja/50" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white">{r.descricao}</span>
              <span className="text-[11px] text-asfalto-400">{r.leituras} leituras</span>
            </div>
            <div className="num mt-2 flex items-baseline gap-4">
              <span className="text-2xl font-extrabold text-white">{num(r.uso, 1)} <span className="text-sm text-asfalto-400">{r.medidor}</span></span>
              <span className="text-lg font-bold text-laranja">{num(r.consumo, r.medidor === "h" ? 1 : 2)} <span className="text-xs text-asfalto-400">{r.medidor === "h" ? "l/h" : "km/l"}</span></span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-asfalto-800" title="Disponibilidade: dias com uso ÷ dias com leitura">
              <motion.div className="h-2 rounded-full bg-ok" initial={{ width: 0 }} animate={{ width: `${r.disponibilidade ?? 0}%` }} transition={{ duration: 0.9 }} />
            </div>
            <dl className="num mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-asfalto-400">
              <dt>Disponibilidade</dt><dd className="text-right text-asfalto-200">{num(r.disponibilidade, 0)}%</dd>
              <dt>Dias sem uso</dt><dd className="text-right text-asfalto-200">{r.dias_parados}</dd>
              <dt>Diesel</dt><dd className="text-right text-asfalto-200">{num(r.litros, 0)} l · {brl(preco !== null ? preco * r.litros : null)}</dd>
              <dt>Custo mensal</dt><dd className="text-right text-asfalto-200">{r.custo_mensal === null ? "[a preencher]" : brl(r.custo_mensal)}</dd>
            </dl>
          </motion.button>
        ))}
      </div>

      {atual && (
        <div className="card p-5">
          <h2 className="font-bold text-white">{atual.descricao} · uso diário ({atual.medidor}) e diesel (l)</h2>
          <p className="mb-3 text-xs text-asfalto-400">{atual.primeira ? `${dataBR(atual.primeira)} a ${dataBR(atual.ultima)}` : "sem leituras"}</p>
          <ResponsiveContainer width="100%" height={240}>
            <ComposedChart data={serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#25292e" vertical={false} />
              <XAxis dataKey="data" {...eixo} tickFormatter={(d: string) => `${d.slice(8)}/${d.slice(5, 7)}`} minTickGap={20} />
              <YAxis yAxisId="u" {...eixo} width={44} />
              <YAxis yAxisId="l" orientation="right" {...eixo} width={44} />
              <Tooltip contentStyle={dica} labelFormatter={(d) => dataBR(String(d))} formatter={(v, n) => [num(Number(v), 1), n]} />
              <Bar yAxisId="u" dataKey="uso" name={atual.medidor === "h" ? "Horas" : "km"} fill="#f95414" radius={[4, 4, 0, 0]} animationDuration={900} />
              <Line yAxisId="l" dataKey="litros" name="Diesel (l)" stroke="#d9dde2" dot={false} strokeWidth={2} animationDuration={1200} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="text-xs text-asfalto-400">
        Custo fixo mensal cadastrado (aba CADASTROS): {brl(custoFixo)} nestes equipamentos. Consumo = diesel ÷ horas (horímetro) ou km ÷ diesel (hodômetro das caçambas).
        Disponibilidade = dias com uso ÷ dias com leitura; motivos de parada passam a ser registrados no lançamento diário.
      </p>
      {form && <FormHorimetro dados={dados} onFechar={() => setForm(false)} onMsg={setMsg} />}
    </div>
  );
}

function FormHorimetro({ dados, onFechar, onMsg }: { dados: Dados; onFechar(): void; onMsg(m: Msg): void }) {
  const gravar = useGravar("horimetros");
  const equip = dados.equipamentos ?? [];
  const horim = dados.horimetros ?? [];
  const ultimoFinal = (c: string) => horim.filter((h) => h.equipamento === c && h.final !== null).sort((a, b) => a.data.localeCompare(b.data)).at(-1)?.final ?? null;
  const [v, setV] = useState({ data: new Date().toISOString().slice(0, 10), equipamento: equip[0]?.codigo ?? "", inicial: String(ultimoFinal(equip[0]?.codigo ?? "") ?? ""), final: "", litros: "", parado: false, motivo: "" });
  const repetida = horim.some((h) => h.data === v.data && h.equipamento === v.equipamento);
  const erros = [
    !v.parado && v.inicial !== "" && v.final !== "" && +v.final < +v.inicial && "Leitura final menor que a inicial",
    !v.parado && v.final === "" && "Informe a leitura final",
    v.parado && !v.motivo.trim() && "Informe o motivo da parada",
    repetida && "Já existe leitura deste equipamento nesta data",
  ].filter(Boolean) as string[];
  const uso = v.inicial !== "" && v.final !== "" ? +v.final - +v.inicial : 0;
  const medidor = equip.find((e) => e.codigo === v.equipamento)?.medidor ?? "h";
  async function salvar() {
    const h: Horimetro = { data: v.data, equipamento: v.equipamento, inicial: v.inicial === "" ? null : +v.inicial,
      final: v.parado ? (v.inicial === "" ? null : +v.inicial) : +v.final, litros: v.litros ? +v.litros : null, parado: v.parado, motivo: v.parado ? v.motivo : null };
    try { const r = await gravar.mutateAsync([h]); onMsg(r.naFila ? { tipo: "alerta", texto: textoFila(r.naFila) } : { tipo: "ok", texto: `Leitura de ${dataBR(v.data)} lançada.` }); onFechar(); }
    catch (e) { onMsg({ tipo: "erro", texto: (e as Error).message }); }
  }
  return (
    <Modal titulo="Leitura do dia" onFechar={onFechar}
      rodape={<div className="flex items-center justify-between"><span className="num text-sm text-asfalto-400">{v.parado ? "parado" : `${num(uso, 1)} ${medidor}`}</span><button className="btn-primario" disabled={!!erros.length || gravar.isPending} onClick={salvar}>{gravar.isPending ? "Gravando…" : "Salvar"}</button></div>}>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Data"><input type="date" className="campo" value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} /></Campo>
        <Campo rotulo="Equipamento">
          <select className="campo" value={v.equipamento} onChange={(e) => setV({ ...v, equipamento: e.target.value, inicial: String(ultimoFinal(e.target.value) ?? "") })}>
            {equip.map((e) => <option key={e.codigo} value={e.codigo}>{e.descricao}</option>)}
          </select>
        </Campo>
        <Campo rotulo={`Leitura inicial (${medidor})`}><input type="number" step="0.1" inputMode="decimal" className="campo" value={v.inicial} onChange={(e) => setV({ ...v, inicial: e.target.value })} /></Campo>
        <Campo rotulo={`Leitura final (${medidor})`}><input type="number" step="0.1" inputMode="decimal" className="campo" value={v.final} disabled={v.parado} onChange={(e) => setV({ ...v, final: e.target.value })} /></Campo>
        <Campo rotulo="Diesel abastecido (l)"><input type="number" inputMode="decimal" className="campo" value={v.litros} onChange={(e) => setV({ ...v, litros: e.target.value })} /></Campo>
        <label className="flex items-end gap-2 pb-2 text-sm text-asfalto-200"><input type="checkbox" checked={v.parado} onChange={(e) => setV({ ...v, parado: e.target.checked })} /> Parado no dia</label>
        {v.parado && <Campo rotulo="Motivo da parada" className="col-span-2"><input className="campo" value={v.motivo} onChange={(e) => setV({ ...v, motivo: e.target.value })} placeholder="manutenção, chuva, sem demanda…" /></Campo>}
      </div>
      <div className="mt-3 space-y-2">{erros.map((e) => <Aviso key={e} tipo="erro">{e}</Aviso>)}</div>
    </Modal>
  );
}
