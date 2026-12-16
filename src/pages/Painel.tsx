import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Activity, Droplets, Fuel, Layers, Scale, Truck, Wallet, Waves } from "lucide-react";
import Kpi from "../components/Kpi";
import Velocimetro from "../components/Velocimetro";
import UsinaSVG, { type Peca } from "../components/UsinaSVG";
import HeroVideo from "../components/HeroVideo";
import { HERO_VIDEO } from "../lib/midia";
import { CORES, LinhaTempo, ProducaoDiaria, ProducaoMensal, Rosca, TaxaCap } from "../components/graficos";
import { daUsina, porCliente, porDia, porMes, receita, resumoDia, taxaCap } from "../lib/calculos";
import { useFiltro } from "../lib/contexto";
import { arred, dataBR, mesBR, num } from "../lib/format";
import type { Dados } from "../lib/tipos";
import { posicaoEstoque } from "../lib/estoque";

export default function Painel({ dados }: { dados: Dados }) {
  const { data, setData, usina } = useFiltro();
  const nav = useNavigate();
  const [cliente, setCliente] = useState<string | null>(null);
  const refs = { estoque: useRef<HTMLDivElement>(null), cap: useRef<HTMLDivElement>(null), th: useRef<HTMLDivElement>(null) };

  const saidas = useMemo(() => dados.saidas.filter(daUsina(usina)), [dados.saidas, usina]);
  const mes = data.slice(0, 7);
  const nomes = Object.fromEntries(dados.clientes.map((c) => [c.codigo, c.nome]));
  const cap = dados.usinas.find((u) => u.codigo === (usina === "todas" ? 2 : usina))?.capacidade_th ?? 120;

  const k = useMemo(() => {
    const dia = resumoDia(saidas, data);
    const doMes = porDia(saidas, mes);
    const doMesFiltrado = cliente ? porDia(saidas.filter((s) => s.cliente_codigo === cliente), mes) : doMes;
    const mensal = porMes(saidas);
    const acumulado = arred(mensal.reduce((a, m) => a + m.producao_t, 0));
    const prodMes = doMes.at(-1)?.acumulado_t ?? 0;
    const mesAnt = mensal.filter((m) => m.mes < mes).at(-1);
    const insumosMes = dados.insumos.filter((i) => i.data.startsWith(mes));
    const taxas = insumosMes.map((i) => ({ dia: i.data.slice(8, 10), data: i.data, ...taxaCap(i, dados.traco.teor_cap_pct) }))
      .filter((t): t is { dia: string; data: string; taxa: number; desvio: number } => typeof t.taxa === "number");
    const ultTaxa = taxas.filter((t) => t.data <= data).at(-1);
    const capMes = insumosMes.reduce((a, i) => a + (i.CAP5070 ?? 0), 0);
    const usinadoMes = insumosMes.reduce((a, i) => a + (i.CAP5070 ? i.usinado_t ?? 0 : 0), 0);
    const bpfMes = insumosMes.reduce((a, i) => a + (i.BPF ?? 0), 0);
    const espMes = insumosMes.reduce((a, i) => a + (i.espurgo_t ?? 0), 0);
    const usinadoTot = insumosMes.reduce((a, i) => a + (i.usinado_t ?? 0), 0);
    const rec = receita(saidas, dados.precos, mes);
    return {
      dia, doMes, doMesFiltrado, mensal, acumulado, prodMes, mesAnt, taxas, ultTaxa, rec,
      taxaMes: usinadoMes ? arred((100 * capMes) / usinadoMes) : null,
      bpfLt: usinadoMes ? arred(bpfMes / usinadoMes) : null,
      espurgo: usinadoTot ? arred((100 * espMes) / usinadoTot) : null,
      clientesMes: porCliente(saidas, (s) => s.data.startsWith(mes)),
      saidasDia: saidas.filter((s) => s.data === data && s.status === "aprovado"),
    };
  }, [saidas, data, mes, cliente, dados]);

  const est = useMemo(() => {
    const d = (c: string) => posicaoEstoque(c, dados.recebimentos ?? [], dados.insumos, data);
    return { cap: d("CAP5070"), bpf: d("BPF"), b12: d("BRITA12"), po: d("PO_PEDRA") };
  }, [dados, data]);
  const diasTxt = (p: { saldo: number; dias_estoque: number | null }) => (p.saldo < 0 ? "saldo negativo" : p.dias_estoque === null ? "—" : `${num(p.dias_estoque, 1)} dias`);
  const coresCli = Object.fromEntries(k.clientesMes.map((c, i) => [c.codigo, CORES[i % CORES.length]]));
  const ir = (p: Peca) => {
    if (p === "silo_cbuq") return nav("/expedicao");
    if (p === "silos") return nav("/estoque");
    const alvo = p === "tambor" ? refs.th : refs.cap;
    alvo.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  if (!saidas.length)
    return <div className="card p-10 text-center text-asfalto-400">Nenhuma produção registrada nesta usina.</div>;

  return (
    <div className="space-y-6">
      {/* herói */}
      <section className="card textura relative overflow-hidden p-5 lg:p-7">
        {HERO_VIDEO && <HeroVideo video={HERO_VIDEO} />}
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-laranja/10 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_1.6fr] lg:items-center">
          <div>
            <p className="rotulo text-laranja">Usina Aparecida/PB · UAQ-02 · {dataBR(data)}</p>
            <h1 className="mt-2 text-3xl font-extrabold leading-tight text-white lg:text-4xl">Produção de CBUQ<br />em tempo real</h1>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[
                { r: "Produção do dia", v: num(k.dia.producao_t), u: "t" },
                { r: "Cargas", v: String(k.dia.cargas), u: "un" },
                { r: "Ritmo", v: k.dia.th_estimado ? num(k.dia.th_estimado, 1) : "—", u: "t/h" },
              ].map((x, i) => (
                <motion.div key={x.r} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }}>
                  <div className="rotulo">{x.r}</div>
                  <div className="num text-2xl font-extrabold text-white">{x.v} <span className="text-sm text-asfalto-400">{x.u}</span></div>
                </motion.div>
              ))}
            </div>
            <p className="mt-4 text-xs text-asfalto-400">Toque nas partes da usina para abrir o indicador.</p>
          </div>
          <UsinaSVG onSelecionar={ir} info={{
            filtro: { titulo: "Filtro de mangas · espurgo do mês", valor: k.espurgo === null ? "—" : `${num(k.espurgo)} %` },
            tambor: { titulo: "Tambor secador · ritmo do dia", valor: k.dia.th_estimado ? `${num(k.dia.th_estimado, 1)} t/h` : "sem horários" },
            silos: { titulo: "Silos dosadores · estoque", valor: `pó ${diasTxt(est.po)} · brita 12 ${diasTxt(est.b12)}` },
            tanque: { titulo: "Tanque · CAP e BPF", valor: `CAP ${num(k.taxaMes)} % · BPF ${diasTxt(est.bpf)}` },
            silo_cbuq: { titulo: "Silo de CBUQ · expedição do dia", valor: `${num(k.dia.producao_t)} t em ${k.dia.cargas} cargas` },
          }} />
        </div>
      </section>

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi i={0} destaque rotulo="Produção do dia" valor={k.dia.producao_t} unidade="t" icone={<Scale size={16} />}
          sub={<>{k.dia.cargas} cargas · {num(k.dia.peso_medio_t)} t/carga</>} />
        <Kpi i={1} rotulo={`Produção ${mesBR(mes)}`} valor={k.prodMes} unidade="t" icone={<Layers size={16} />}
          sub={k.mesAnt ? <>mês anterior: {num(k.mesAnt.producao_t)} t</> : "primeiro mês"} />
        <Kpi i={2} rotulo="Acumulada desde 18/07" valor={k.acumulado} unidade="t" icone={<Activity size={16} />}
          sub={<>{k.mensal.reduce((a, m) => a + m.cargas, 0)} cargas</>} />
        <Kpi i={3} rotulo="Cargas do dia" valor={k.dia.cargas} casas={0} unidade="un" icone={<Truck size={16} />}
          sub={k.dia.tempo_medio_min ? <>carga média de {num(k.dia.tempo_medio_min, 1)} min</> : "tempo de carga: lançar pela ficha"} />
        <Kpi i={4} rotulo="Taxa de CAP do mês" valor={k.taxaMes} unidade="%" icone={<Droplets size={16} />}
          sub={<>traço {num(dados.traco.teor_cap_pct)}% · desvio {k.taxaMes === null ? "—" : num(k.taxaMes - dados.traco.teor_cap_pct)} p.p.</>} />
        <Kpi i={5} rotulo="BPF do mês" valor={k.bpfLt} unidade="l/t" icone={<Waves size={16} />} sub={<>traço {num(dados.traco.bpf_l_t)} l/t · espurgo {num(k.espurgo)}%</>} />
        <Kpi i={6} rotulo={`Receita ${mesBR(mes)}`} valor={k.rec.t_sem_preco > 0 && k.rec.receita_rs === 0 ? null : k.rec.receita_rs} unidade="R$" icone={<Wallet size={16} />}
          sub={k.rec.t_sem_preco > 0 ? <span className="text-sinal">{num(k.rec.t_sem_preco)} t sem preço cadastrado</span> : "preços vigentes"} />
        <Kpi i={7} rotulo="Saldo do tanque diesel" valor={dados.tanque.saldo_l} casas={0} unidade="l" icone={<Fuel size={16} />}
          sub={<>entradas {num(dados.tanque.entradas_l, 0)} l · saídas {num(dados.tanque.saidas_l, 0)} l · <a className="text-laranja underline underline-offset-2" href={`${import.meta.env.BASE_URL}combustivel`} onClick={(e) => { e.preventDefault(); nav("/combustivel"); }}>abrir</a></>} />
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-bold text-white">Produção diária · {mesBR(mes)} {cliente && <span className="text-laranja">· {nomes[cliente]}</span>}</h2>
            <span className="text-xs text-asfalto-400">Clique numa barra para mudar o dia · clique num cliente para filtrar</span>
          </div>
          <ProducaoDiaria dados={k.doMesFiltrado} selecionado={data} onClique={setData} />
        </div>
        <div ref={refs.th} className="card flex flex-col justify-center p-5">
          <h2 className="font-bold text-white">Ritmo × capacidade</h2>
          <Velocimetro valor={k.dia.th_estimado} max={cap} rotulo="Ritmo do dia" />
          <p className="text-center text-xs text-asfalto-400">
            {k.dia.th_estimado ? <>Aproveitamento {num((100 * k.dia.th_estimado) / cap, 1)}% · janela {num(k.dia.janela_h)} h ({k.dia.cargas_hora} cargas/h)</>
              : "Estimado pela 1ª e última carga. Os dias da planilha não têm horário."}
          </p>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-bold text-white">Produção por cliente · {mesBR(mes)}</h2>
          <Rosca dados={k.clientesMes} nomes={nomes} ativo={cliente} onClique={setCliente} />
        </div>
        <div ref={refs.cap} className="card p-5">
          <h2 className="mb-1 font-bold text-white">Taxa de CAP diária × traço</h2>
          <p className="mb-2 text-xs text-asfalto-400">Faixa verde = traço ± {num(dados.traco.tolerancia_pp)} p.p. · pontos amarelos fora da faixa</p>
          {k.taxas.length ? <TaxaCap dados={k.taxas} teor={dados.traco.teor_cap_pct} tol={dados.traco.tolerancia_pp} />
            : <p className="py-10 text-center text-sm text-asfalto-400">Sem leituras de CAP neste mês.</p>}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-bold text-white">Linha do tempo das cargas · {dataBR(data)}</h2>
          <LinhaTempo saidas={k.saidasDia} cores={coresCli} />
        </div>
        <div ref={refs.estoque} className="card p-5">
          <h2 className="mb-3 font-bold text-white">Produção mensal</h2>
          <ProducaoMensal dados={k.mensal} />
        </div>
      </section>
    </div>
  );
}
