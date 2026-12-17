import SoPara from "../components/SoPara";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ConferenciaNF from "../components/ConferenciaNF";
import Envio from "../components/Envio";
import Mensagem, { type Msg } from "../components/Mensagem";
import { Th, Titulo, dica, eixo, thead, tr } from "../components/ui";
import { useFiltro } from "../lib/contexto";
import { custoEntrada, porFornecedor } from "../lib/estoque";
import { fonte } from "../lib/fonte";
import { brl, dataBR, mesBR, num } from "../lib/format";
import { modoDemo, leituraIA } from "../lib/supabase";
import type { Dados, NFLida, Recebimento } from "../lib/tipos";
import { useGravar } from "../lib/useDados";

const GRUPOS = { betuminoso: "Betuminosos", agregado: "Agregados", combustivel: "Betuminosos", aditivo: "Betuminosos" } as Record<string, string>;

/** Recebimentos: NFs de betuminosos e agregados (manual ou leitura de PDF/foto) */
export default function Recebimentos({ dados }: { dados: Dados }) {
  const { data } = useFiltro();
  const [mes, setMes] = useState(data.slice(0, 7));
  const [mat, setMat] = useState("");
  const [busca, setBusca] = useState("");
  const [conf, setConf] = useState<{ nf: NFLida | null } | null>(null);
  const [lendo, setLendo] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const gravar = useGravar("recebimentos");
  const receb = dados.recebimentos ?? [];
  const mats = dados.materiais ?? [];
  const nomeMat = (c: string) => mats.find((m) => m.codigo === c)?.nome ?? c;
  const unid = (c: string) => mats.find((m) => m.codigo === c)?.unidade ?? "t";

  const meses = useMemo(() => [...new Set(receb.map((r) => r.data.slice(0, 7)))].sort().reverse(), [receb]);
  const doMes = receb.filter((r) => r.data.startsWith(mes));
  const lista = doMes.filter((r) => (!mat || r.material === mat) &&
    (!busca || `${r.nf} ${r.fornecedor} ${r.placa ?? ""}`.toUpperCase().includes(busca.toUpperCase())))
    .sort((a, b) => b.data.localeCompare(a.data) || a.nf.localeCompare(b.nf));

  const porMat = useMemo(() => {
    const m = new Map<string, { codigo: string; nome: string; qtd: number; valor: number; cliente: number }>();
    for (const r of doMes) {
      const x = m.get(r.material) ?? { codigo: r.material, nome: nomeMat(r.material), qtd: 0, valor: 0, cliente: 0 };
      x.qtd += r.quantidade; if (r.cliente_codigo) x.cliente += r.quantidade; else x.valor += (r.valor_produto || 0) + (r.frete_total || 0);
      m.set(r.material, x);
    }
    return [...m.values()].sort((a, b) => b.valor - a.valor);
  }, [doMes]); // eslint-disable-line react-hooks/exhaustive-deps
  const fornecedores = porFornecedor(doMes).slice(0, 6);
  const valorMes = porMat.reduce((a, x) => a + x.valor, 0);
  const nfsMes = new Set(doMes.map((r) => `${r.fornecedor}|${r.nf}`)).size;
  const semPreco = doMes.filter((r) => !r.cliente_codigo && custoEntrada(r) === null).length;

  async function ler(f: File) {
    setLendo(true); setMsg(null);
    try { setConf({ nf: await fonte.lerNF(f) }); } catch (e) { setMsg({ tipo: "erro", texto: (e as Error).message }); } finally { setLendo(false); }
  }
  async function aprovar(linhas: Recebimento[]) {
    try {
      const r = await gravar.mutateAsync(linhas);
      setConf(null); setMes(linhas[0].data.slice(0, 7));
      setMsg({ tipo: "ok", texto: `NF ${linhas[0].nf}: ${r.gravadas} item(ns) com entrada no estoque.${r.repetidas.length ? ` ${r.repetidas.length} já lançado(s), não duplicado(s).` : ""}` });
    } catch (e) { setMsg({ tipo: "erro", texto: (e as Error).message }); }
  }

  return (
    <div className="space-y-5">
      <Titulo sobre="Recebimentos · NFs" titulo={`Entradas de ${mesBR(mes)}`}>
        <select className="campo !w-auto" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">
          {meses.map((m) => <option key={m} value={m}>{mesBR(m)}</option>)}
        </select>
        <SoPara acao="recebimento"><button className="btn-primario" onClick={() => setConf({ nf: null })}><Plus size={16} /> Lançar NF</button></SoPara>
      </Titulo>

      {leituraIA && <SoPara acao="recebimento"><Envio titulo="Enviar NF (PDF ou foto)" textoLendo="Lendo a NF…" lendo={lendo} onArquivo={ler}
        descricao="DANFE em PDF, foto da nota ou do ticket. A IA lê fornecedor, itens, quantidades, preço e frete; você confere e aprova."
        demo={modoDemo ? "Demonstração: abre a conferência para lançar à mão (leitura automática exige Supabase)." : undefined} /></SoPara>}
      <Mensagem msg={msg} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["NFs no mês", String(nfsMes), "un"], ["Valor + frete (NIEMAIA)", num(valorMes), "R$"], ["Itens lançados", String(doMes.length), "un"], ["Itens sem preço", String(semPreco), "un"]].map(([r, v, u]) => (
          <div key={r} className="card p-4"><div className="rotulo">{r}</div><div className={`num text-2xl font-extrabold ${r === "Itens sem preço" && semPreco ? "text-sinal" : "text-white"}`}>{v} <span className="text-sm text-asfalto-400">{u}</span></div></div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-bold text-white">Por material · {mesBR(mes)}</h2>
          <div className="space-y-2">
            {porMat.map((x) => (
              <button key={x.codigo} onClick={() => setMat(mat === x.codigo ? "" : x.codigo)}
                className={`num flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition hover:bg-white/5 ${mat === x.codigo ? "bg-laranja/10 ring-1 ring-laranja/40" : ""}`}>
                <span className="text-left text-white">{x.nome}<span className="block text-[11px] text-asfalto-400">{GRUPOS[mats.find((m) => m.codigo === x.codigo)?.grupo ?? ""] ?? ""}{x.cliente ? ` · ${num(x.cliente)} ${unid(x.codigo)} do cliente` : ""}</span></span>
                <span className="text-right"><b className="text-white">{num(x.qtd)} {unid(x.codigo)}</b><span className="block text-xs text-asfalto-400">{brl(x.valor)}</span></span>
              </button>
            ))}
            {!porMat.length && <p className="text-sm text-asfalto-400">Sem NFs neste mês.</p>}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-bold text-white">Maiores fornecedores · valor + frete (R$)</h2>
          <ResponsiveContainer width="100%" height={Math.max(160, fornecedores.length * 38)}>
            <BarChart data={fornecedores} layout="vertical" margin={{ left: 0, right: 16 }}>
              <CartesianGrid stroke="#25292e" horizontal={false} />
              <XAxis type="number" {...eixo} tickFormatter={(v: number) => `${num(v / 1000, 0)} mil`} />
              <YAxis type="category" dataKey="fornecedor" width={150} {...eixo} tickFormatter={(v: string) => v.slice(0, 20)} />
              <Tooltip contentStyle={dica} formatter={(v, n) => [brl(Number(v)), n === "valor" ? "Produto" : "Frete"]} cursor={{ fill: "#ffffff08" }} />
              <Bar dataKey="valor" stackId="a" fill="#f95414" animationDuration={900} />
              <Bar dataKey="frete" stackId="a" fill="#d9dde2" radius={[0, 6, 6, 0]} animationDuration={1100} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="flex flex-wrap gap-2 p-3">
          <select className="campo !w-auto" value={mat} onChange={(e) => setMat(e.target.value)} aria-label="Material">
            <option value="">Todos os materiais</option>{mats.map((m) => <option key={m.codigo} value={m.codigo}>{m.nome}</option>)}
          </select>
          <input className="campo !w-auto flex-1" placeholder="NF, fornecedor ou placa" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full text-sm">
            <thead className={`${thead} sticky top-0`}><tr><Th>Data</Th><Th>NF</Th><Th>Fornecedor</Th><Th>Material</Th><Th>Qtd</Th><Th>Preço un.</Th><Th>Valor</Th><Th>Frete</Th><Th>Custo/un</Th><Th>Origem</Th></tr></thead>
            <tbody>
              {lista.slice(0, 400).map((r) => {
                const c = custoEntrada(r);
                return (
                  <tr key={r.id} className={tr}>
                    <td className="px-3 py-2 text-white">{dataBR(r.data)}</td>
                    <td className="px-3">{r.nf}</td>
                    <td className="max-w-[220px] truncate px-3" title={r.fornecedor}>{r.fornecedor}</td>
                    <td className="px-3">{nomeMat(r.material)}</td>
                    <td className="px-3 font-semibold text-white">{num(r.quantidade, 2)} {unid(r.material)}</td>
                    <td className="px-3">{r.cliente_codigo ? "—" : brl(r.preco_unitario)}</td>
                    <td className="px-3">{r.cliente_codigo ? <span className="text-xs text-asfalto-400">cliente {r.cliente_codigo}</span> : brl(r.valor_produto)}</td>
                    <td className="px-3">{r.frete_total ? brl(r.frete_total) : "—"}</td>
                    <td className={`px-3 ${c === null && !r.cliente_codigo ? "text-sinal" : ""}`}>{c === null ? (r.cliente_codigo ? "sem custo" : "sem preço") : brl(c)}</td>
                    <td className="px-3 text-xs text-asfalto-400">{r.origem}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {lista.length > 400 && <p className="p-3 text-xs text-asfalto-400">Mostrando 400 de {lista.length}. Use os filtros.</p>}
        </div>
      </div>

      {conf && <ConferenciaNF dados={dados} nf={conf.nf} onFechar={() => setConf(null)} onAprovar={aprovar} gravando={gravar.isPending} />}
    </div>
  );
}
