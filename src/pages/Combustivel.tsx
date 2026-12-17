import SoPara from "../components/SoPara";
import { textoFila } from "../lib/fila";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Fuel, Plus } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Kpi from "../components/Kpi";
import Mensagem, { type Msg } from "../components/Mensagem";
import { Aviso, Campo, Modal, Th, Titulo, dica, eixo, thead, tr } from "../components/ui";
import { useFiltro } from "../lib/contexto";
import { curvaTanque, difBomba, porEquipamentoAbast, porObraAbast, tanque } from "../lib/estoque";
import { brl, dataBR, num } from "../lib/format";
import type { Abastecimento, Dados, EntradaComb } from "../lib/tipos";
import { useGravar } from "../lib/useDados";

/** Tanque desenhado com nível animado */
function Tanque({ nivel, saldo }: { nivel: number; saldo: number }) {
  const h = 150, y = 25 + h * (1 - Math.min(Math.max(nivel, saldo > 0 ? 0.03 : 0), 1)); // fio mínimo visível quando há saldo
  const cor = nivel < 0.15 ? "#ffc629" : "#f95414";
  return (
    <svg viewBox="0 0 220 210" className="mx-auto w-full max-w-[260px]" role="img" aria-label={`Tanque de diesel: ${num(saldo, 0)} litros`}>
      <defs>
        <clipPath id="tq"><rect x="40" y="25" width="140" height={h} rx="22" /></clipPath>
        <linearGradient id="liq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={cor} stopOpacity=".95" /><stop offset="1" stopColor="#7a2a0a" /></linearGradient>
      </defs>
      <rect x="40" y="25" width="140" height={h} rx="22" fill="#121417" stroke="#454b53" strokeWidth="3" />
      <g clipPath="url(#tq)">
        <motion.g initial={{ y: 175 }} animate={{ y }} transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}>
          <motion.path d="M0 6 Q 27 0 55 6 T 110 6 T 165 6 T 220 6 T 275 6 V 200 H 0 Z" fill="url(#liq)"
            animate={{ x: [-55, 0] }} transition={{ repeat: Infinity, duration: 3, ease: "linear" }} />
        </motion.g>
      </g>
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="168" x2="180" y1={25 + h * (1 - f)} y2={25 + h * (1 - f)} stroke="#8a929c" />)}
      <rect x="95" y="12" width="30" height="14" rx="3" fill="#31363c" />
      <rect x="55" y="175" width="10" height="22" fill="#31363c" /><rect x="155" y="175" width="10" height="22" fill="#31363c" />
      <text x="110" y="105" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="800">{num(saldo, 0)} l</text>
      <text x="110" y="122" textAnchor="middle" fill="#d9dde2" fontSize="10">diesel S-10</text>
    </svg>
  );
}

export default function Combustivel({ dados }: { dados: Dados }) {
  const { data } = useFiltro();
  const [form, setForm] = useState<"abast" | "entrada" | null>(null);
  const [equip, setEquip] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const ent = (dados.entradas_combustivel ?? []).filter((e) => e.data <= data);
  const ab = (dados.abastecimentos ?? []).filter((a) => a.data <= data);
  const t = tanque(ent, ab);
  const curva = useMemo(() => curvaTanque(ent, ab), [ent, ab]);
  const maxSaldo = Math.max(1, ...curva.map((c) => c.saldo));
  const porEq = porEquipamentoAbast(ab).slice(0, 10);
  const porObra = porObraAbast(ab).slice(0, 8);
  const divergentes = ab.filter((a) => (difBomba(a) ?? 0) !== 0);
  const lista = ab.filter((a) => !equip || a.equipamento === equip).sort((a, b) => b.data.localeCompare(a.data) || (b.hora ?? "").localeCompare(a.hora ?? ""));
  const ultimaBomba = [...(dados.abastecimentos ?? [])].filter((a) => a.bomba_fim !== null).sort((a, b) => a.data.localeCompare(b.data) || (a.hora ?? "").localeCompare(b.hora ?? "")).at(-1)?.bomba_fim ?? null;

  return (
    <div className="space-y-5">
      <Titulo sobre="Combustível · tanque da usina" titulo={`Diesel até ${dataBR(data)}`}>
        <SoPara acao="recebimento"><button className="btn-sec" onClick={() => setForm("entrada")}><Plus size={16} /> Entrada (NF)</button></SoPara>
        <SoPara acao="combustivel"><button className="btn-primario" onClick={() => setForm("abast")}><Fuel size={16} /> Abastecimento</button></SoPara>
      </Titulo>
      <Mensagem msg={msg} />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="card flex flex-col justify-center p-5">
          <Tanque nivel={t.saldo_l / maxSaldo} saldo={t.saldo_l} />
          <p className="mt-2 text-center text-xs text-asfalto-400">Escala: maior saldo já registrado ({num(maxSaldo, 0)} l). Capacidade do tanque [a preencher].</p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:col-span-2">
          <Kpi i={0} rotulo="Saldo do tanque" valor={t.saldo_l} unidade="l" casas={0} destaque sub="entradas − abastecimentos" />
          <Kpi i={1} rotulo="Entradas (NFs)" valor={t.entradas_l} unidade="l" casas={0} sub={`${ent.length} NFs`} />
          <Kpi i={2} rotulo="Abastecimentos" valor={t.saidas_l} unidade="l" casas={0} sub={`${ab.length} lançamentos`} />
          <Kpi i={3} rotulo="Preço médio" valor={t.preco_medio} unidade="R$/l" sub={`custo das saídas ${brl(t.preco_medio !== null ? t.preco_medio * t.saidas_l : null)}`} />
          {divergentes.length > 0 && <div className="col-span-2"><Aviso>{divergentes.length} abastecimento(s) com bomba (final − inicial) diferente dos litros lançados. Linhas em amarelo na tabela.</Aviso></div>}
          {t.saldo_l < 1000 && <div className="col-span-2"><Aviso tipo="erro">Saldo do tanque abaixo de 1.000 l (mínimo provisório; definir com o Felipe).</Aviso></div>}
        </div>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 font-bold text-white">Saldo do tanque (l)</h2>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={curva} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs><linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f95414" stopOpacity={0.45} /><stop offset="1" stopColor="#f95414" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="#25292e" vertical={false} />
            <XAxis dataKey="data" {...eixo} tickFormatter={(d: string) => `${d.slice(8)}/${d.slice(5, 7)}`} minTickGap={24} />
            <YAxis {...eixo} width={56} tickFormatter={(v: number) => num(v, 0)} />
            <Tooltip contentStyle={dica} labelFormatter={(d) => dataBR(String(d))} formatter={(v, n) => [`${num(Number(v), 0)} l`, n]} />
            <Area type="stepAfter" dataKey="saldo" name="Saldo" stroke="#f95414" fill="url(#gt)" strokeWidth={2} animationDuration={1200} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-bold text-white">Litros por equipamento</h2>
          <p className="mb-2 text-xs text-asfalto-400">Clique numa barra para filtrar a tabela</p>
          <ResponsiveContainer width="100%" height={Math.max(180, porEq.length * 30)}>
            <BarChart data={porEq} layout="vertical" margin={{ left: 0, right: 16 }}>
              <CartesianGrid stroke="#25292e" horizontal={false} />
              <XAxis type="number" {...eixo} tickFormatter={(v: number) => num(v, 0)} />
              <YAxis type="category" dataKey="equipamento" width={130} {...eixo} />
              <Tooltip contentStyle={dica} formatter={(v) => [`${num(Number(v), 0)} l`, "Diesel"]} cursor={{ fill: "#ffffff08" }} />
              <Bar dataKey="litros" fill="#f95414" radius={[0, 6, 6, 0]} className="cursor-pointer" animationDuration={900}
                onClick={(_, i) => setEquip(equip === porEq[i].equipamento ? "" : porEq[i].equipamento)} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-bold text-white">Litros por obra / destino</h2>
          <div className="space-y-2">
            {porObra.map((o) => (
              <div key={o.obra} className="text-sm">
                <div className="flex justify-between"><span className="text-asfalto-200">{o.obra}</span><b className="num text-white">{num(o.litros, 0)} l</b></div>
                <div className="mt-1 h-2 rounded-full bg-asfalto-800">
                  <motion.div className="h-2 rounded-full bg-laranja" initial={{ width: 0 }} animate={{ width: `${(100 * o.litros) / (porObra[0]?.litros || 1)}%` }} transition={{ duration: 0.9 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="flex items-center justify-between p-3">
          <h2 className="font-bold text-white">Abastecimentos {equip && <span className="text-laranja">· {equip}</span>}</h2>
          {equip && <button className="text-sm text-laranja" onClick={() => setEquip("")}>limpar filtro</button>}
        </div>
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-sm">
            <thead className={`${thead} sticky top-0`}><tr><Th>Data</Th><Th>Hora</Th><Th>Equipamento</Th><Th>Placa</Th><Th>Horím./hodôm.</Th><Th>Bomba inicial</Th><Th>Bomba final</Th><Th>Litros</Th><Th>Dif. bomba</Th><Th>Obra</Th></tr></thead>
            <tbody>
              {lista.map((a) => {
                const d = difBomba(a);
                return (
                  <tr key={a.id} className={`${tr} ${d ? "bg-sinal/5" : ""}`}>
                    <td className="px-3 py-2 text-white">{dataBR(a.data)}</td><td className="px-3">{a.hora ?? "—"}</td>
                    <td className="px-3">{a.equipamento}{a.locado ? <span className="ml-1 text-[10px] text-asfalto-400">locado</span> : null}</td>
                    <td className="px-3">{a.placa ?? "—"}</td><td className="px-3">{num(a.horimetro, 1)}</td>
                    <td className="px-3">{num(a.bomba_ini, 0)}</td><td className="px-3">{num(a.bomba_fim, 0)}</td>
                    <td className="px-3 font-semibold text-white">{num(a.litros, 0)}</td>
                    <td className={`px-3 ${d ? "font-semibold text-sinal" : "text-asfalto-400"}`}>{d === null ? "—" : d === 0 ? "ok" : num(d, 0)}</td>
                    <td className="max-w-[200px] truncate px-3" title={a.obra ?? ""}>{a.obra ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {form === "abast" && <FormAbast dados={dados} dataPadrao={data} bomba={ultimaBomba} onFechar={() => setForm(null)} onMsg={setMsg} />}
      {form === "entrada" && <FormEntrada dataPadrao={data} onFechar={() => setForm(null)} onMsg={setMsg} />}
    </div>
  );
}

function FormAbast({ dados, dataPadrao, bomba, onFechar, onMsg }: { dados: Dados; dataPadrao: string; bomba: number | null; onFechar(): void; onMsg(m: Msg): void }) {
  const gravar = useGravar("abastecimentos");
  const equipamentos = [...(dados.equipamentos ?? [])].sort((a, b) => a.codigo.localeCompare(b.codigo));
  const obras = [...new Set((dados.abastecimentos ?? []).map((a) => a.obra).filter(Boolean))] as string[];
  const [v, setV] = useState({ data: dataPadrao, hora: "", equipamento: "", placa: "", horimetro: "", ini: bomba !== null ? String(bomba) : "", fim: "", litros: "", obra: obras[0] ?? "", locado: false, responsavel: "" });
  const litros = v.litros ? +v.litros : v.ini && v.fim ? +v.fim - +v.ini : 0;
  const erros = [
    !v.equipamento && "Escolha o equipamento (cadastre novos em Configurações → Equipamentos)",
    !(litros > 0) && "Litros deve ser maior que zero",
    v.ini && v.fim && +v.fim < +v.ini && "Bomba final menor que a inicial",
  ].filter(Boolean) as string[];
  const dif = v.ini && v.fim && v.litros ? +v.fim - +v.ini - +v.litros : 0;
  async function salvar() {
    const a: Abastecimento = { id: `novo-${Date.now()}`, data: v.data, hora: v.hora || null, equipamento: v.equipamento, placa: v.placa || null,
      responsavel: v.responsavel || null, horimetro: v.horimetro ? +v.horimetro : null, bomba_ini: v.ini ? +v.ini : null, bomba_fim: v.fim ? +v.fim : null,
      litros, locado: v.locado, obra: v.obra || null, origem: "manual" };
    try { const r = await gravar.mutateAsync([a]); onMsg(r.naFila ? { tipo: "alerta", texto: textoFila(r.naFila) } : { tipo: "ok", texto: r.gravadas ? `Abastecimento de ${num(litros, 0)} l lançado.` : "Abastecimento já lançado." }); onFechar(); }
    catch (e) { onMsg({ tipo: "erro", texto: (e as Error).message }); }
  }
  const s = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  return (
    <Modal titulo="Novo abastecimento" onFechar={onFechar}
      rodape={<div className="flex items-center justify-between gap-2"><span className="num text-sm text-asfalto-400">{num(litros, 0)} l</span><button className="btn-primario" disabled={!!erros.length || gravar.isPending} onClick={salvar}>{gravar.isPending ? "Gravando…" : "Salvar"}</button></div>}>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Data"><input type="date" className="campo" value={v.data} onChange={s("data")} /></Campo>
        <Campo rotulo="Hora"><input type="time" className="campo" value={v.hora} onChange={s("hora")} /></Campo>
        <Campo rotulo="Equipamento" className="col-span-2"><select className="campo" value={v.equipamento} onChange={s("equipamento")}>
          <option value="">Escolha…</option>{equipamentos.map((e) => <option key={e.codigo} value={e.codigo}>{e.codigo} – {e.descricao}</option>)}
        </select></Campo>
        <Campo rotulo="Placa"><input className="campo" value={v.placa} onChange={(e) => setV({ ...v, placa: e.target.value.toUpperCase() })} /></Campo>
        <Campo rotulo="Horímetro / hodômetro"><input type="number" step="0.1" inputMode="decimal" className="campo" value={v.horimetro} onChange={s("horimetro")} /></Campo>
        <Campo rotulo="Bomba inicial"><input type="number" inputMode="decimal" className="campo" value={v.ini} onChange={s("ini")} /></Campo>
        <Campo rotulo="Bomba final"><input type="number" inputMode="decimal" className="campo" value={v.fim} onChange={s("fim")} /></Campo>
        <Campo rotulo="Litros (vazio = final − inicial)"><input type="number" inputMode="decimal" className="campo" value={v.litros} onChange={s("litros")} /></Campo>
        <Campo rotulo="Responsável"><input className="campo" value={v.responsavel} onChange={s("responsavel")} /></Campo>
        <Campo rotulo="Obra / destino" className="col-span-2"><input className="campo" list="obras" value={v.obra} onChange={s("obra")} /></Campo>
        <datalist id="obras">{obras.map((o) => <option key={o} value={o} />)}</datalist>
        <label className="col-span-2 flex items-center gap-2 text-sm text-asfalto-200"><input type="checkbox" checked={v.locado} onChange={s("locado")} /> Equipamento locado</label>
      </div>
      <div className="mt-3 space-y-2">
        {erros.map((e) => <Aviso key={e} tipo="erro">{e}</Aviso>)}
        {Math.abs(dif) > 0.5 && <Aviso>Bomba indica {num(+v.fim - +v.ini, 0)} l e foram lançados {num(+v.litros, 0)} l (diferença {num(dif, 0)} l).</Aviso>}
      </div>
    </Modal>
  );
}

function FormEntrada({ dataPadrao, onFechar, onMsg }: { dataPadrao: string; onFechar(): void; onMsg(m: Msg): void }) {
  const gravar = useGravar("entradas_combustivel");
  const [v, setV] = useState({ data: dataPadrao, fornecedor: "", nf: "", litros: "", preco: "" });
  const erros = [!v.fornecedor && "Informe o fornecedor", !/^\d+$/.test(v.nf) && "NF: só dígitos", !(+v.litros > 0) && "Litros deve ser maior que zero"].filter(Boolean) as string[];
  async function salvar() {
    const e: EntradaComb = { id: `novo-${Date.now()}`, data: v.data, fornecedor: v.fornecedor.toUpperCase(), nf: v.nf, litros: +v.litros, preco_l: v.preco ? +v.preco : null, origem: "manual" };
    try { const r = await gravar.mutateAsync([e]); onMsg(r.naFila ? { tipo: "alerta", texto: textoFila(r.naFila) } : { tipo: r.gravadas ? "ok" : "erro", texto: r.gravadas ? `Entrada de ${num(+v.litros, 0)} l lançada.` : `NF ${v.nf} já lançada para este fornecedor.` }); onFechar(); }
    catch (er) { onMsg({ tipo: "erro", texto: (er as Error).message }); }
  }
  return (
    <Modal titulo="Entrada de diesel (NF)" onFechar={onFechar}
      rodape={<div className="flex justify-end"><button className="btn-primario" disabled={!!erros.length || gravar.isPending} onClick={salvar}>{gravar.isPending ? "Gravando…" : "Salvar"}</button></div>}>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Data"><input type="date" className="campo" value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} /></Campo>
        <Campo rotulo="Nº NF"><input className="campo" inputMode="numeric" value={v.nf} onChange={(e) => setV({ ...v, nf: e.target.value })} /></Campo>
        <Campo rotulo="Fornecedor" className="col-span-2"><input className="campo" value={v.fornecedor} onChange={(e) => setV({ ...v, fornecedor: e.target.value })} /></Campo>
        <Campo rotulo="Litros"><input type="number" className="campo" value={v.litros} onChange={(e) => setV({ ...v, litros: e.target.value })} /></Campo>
        <Campo rotulo="Preço (R$/l)"><input type="number" step="0.01" className="campo" value={v.preco} onChange={(e) => setV({ ...v, preco: e.target.value })} /></Campo>
      </div>
      <div className="mt-3 space-y-2">{erros.map((e) => <Aviso key={e} tipo="erro">{e}</Aviso>)}</div>
    </Modal>
  );
}
