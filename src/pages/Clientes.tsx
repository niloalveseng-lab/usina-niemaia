import SoPara from "../components/SoPara";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Mensagem, { type Msg } from "../components/Mensagem";
import { Aviso, Campo, Modal, Th, Titulo, dica, eixo, thead, tr } from "../components/ui";
import { precoVigente } from "../lib/calculos";
import { useFiltro } from "../lib/contexto";
import { brl, dataBR, num } from "../lib/format";
import { contaCap, porClienteTotal, taxaCapReal } from "../lib/gestao";
import type { Dados, Preco } from "../lib/tipos";
import { useGravar } from "../lib/useDados";

/** Clientes e contratos: preço/t com vigência, fornecido, e conta corrente de CAP fornecido pelo cliente */
export default function Clientes({ dados }: { dados: Dados }) {
  const { data } = useFiltro();
  const real = taxaCapReal(dados) ?? dados.traco.teor_cap_pct;
  const opcoes = [
    { id: "real", rotulo: `Real da usina (${num(real)}%)`, v: real },
    { id: "planilha", rotulo: "Planilha C.C CSR (4,76%)", v: 4.76 },
    { id: "traco", rotulo: `Traço (${num(dados.traco.teor_cap_pct)}%)`, v: dados.traco.teor_cap_pct },
  ];
  const [taxaId, setTaxaId] = useState("real");
  const taxa = opcoes.find((o) => o.id === taxaId)!.v;
  const [form, setForm] = useState<Preco | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const tot = useMemo(() => porClienteTotal(dados), [dados]);
  const cap = useMemo(() => contaCap(dados, taxa), [dados, taxa]);
  const nome = (c: string) => dados.clientes.find((x) => x.codigo === c)?.nome ?? c;
  const historico = [...dados.precos].sort((a, b) => a.cliente_codigo.localeCompare(b.cliente_codigo) || a.inicio.localeCompare(b.inicio));

  return (
    <div className="space-y-5">
      <Titulo sobre="Clientes e contratos" titulo="Preços, fornecimento e conta de CAP">
        <SoPara acao="precos"><button className="btn-primario" onClick={() => setForm({ cliente_codigo: "#02", inicio: `${data.slice(0, 7)}-01`, fim: null, preco_t: 0 })}><Plus size={16} /> Preço / vigência</button></SoPara>
      </Titulo>
      <Mensagem msg={msg} />

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className={thead}><tr><Th>Cliente</Th><Th>Tipo</Th><Th>Fornecido (t)</Th><Th>Cargas</Th><Th>Período</Th><Th>Contrato (t)</Th><Th>Preço em {dataBR(data)}</Th></tr></thead>
          <tbody>
            {dados.clientes.map((c) => {
              const x = tot.get(c.codigo);
              const p = precoVigente(dados.precos, c.codigo, data);
              return (
                <tr key={c.codigo} className={tr}>
                  <td className="px-3 py-2 text-white">{c.codigo} · {c.nome}</td>
                  <td className="px-3 text-xs text-asfalto-400">{c.e_niemaia ? "obra NIEMAIA" : "terceiro"}</td>
                  <td className="px-3 font-semibold text-white">{num(x?.t ?? 0)}</td>
                  <td className="px-3">{x?.cargas ?? 0}</td>
                  <td className="px-3 text-xs">{x ? `${dataBR(x.primeira)} a ${dataBR(x.ultima)}` : "—"}</td>
                  <td className="px-3 text-asfalto-400">[a preencher]</td>
                  <td className={`px-3 ${p === null && x ? "text-sinal" : ""}`}>{p === null ? (x ? "[a preencher]" : "—") : `${brl(p)}/t`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] 2xl:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-bold text-white">Histórico de preços (R$/t, usinagem)</h2>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className={thead}><tr><Th>Cliente</Th><Th>Início</Th><Th>Fim</Th><Th>R$/t</Th><Th> </Th></tr></thead>
            <tbody>
              {historico.map((p) => (
                <tr key={`${p.cliente_codigo}${p.inicio}`} className={tr}>
                  <td className="px-2 py-2 text-white">{nome(p.cliente_codigo).split(" - ")[0]}</td><td className="px-2">{dataBR(p.inicio)}</td><td className="px-2">{p.fim ? dataBR(p.fim) : "em aberto"}</td>
                  <td className="whitespace-nowrap px-2 font-semibold text-white">{brl(p.preco_t)}</td>
                  <td className="px-2"><button className="text-xs text-laranja" onClick={() => setForm(p)}>editar</button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="mt-3 text-xs text-asfalto-400">Só estes preços estavam legíveis na planilha (os demais tinham #REF!). Sem preço, a receita do mês fica incompleta e a margem não aparece.</p>
        </div>

        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-white">Conta corrente de CAP do cliente</h2>
            <select className="campo !w-auto" value={taxaId} onChange={(e) => setTaxaId(e.target.value)} aria-label="Taxa de CAP">
              {opcoes.map((o) => <option key={o.id} value={o.id}>{o.rotulo}</option>)}
            </select>
          </div>
          <p className="mb-3 mt-1 text-xs text-asfalto-400">Saldo = CAP fornecido − t de CBUQ do cliente × taxa</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={cap.map((c) => ({ nome: nome(c.cliente).split(" - ")[0].replace("A L TEIXEIRA", "AL TEIXEIRA").split(" ").slice(0, 2).join(" "), "Fornecido (NFs)": c.fornecido_nf_t, Consumido: c.consumido_t }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#25292e" vertical={false} />
              <XAxis dataKey="nome" {...eixo} />
              <YAxis {...eixo} width={48} />
              <Tooltip contentStyle={dica} formatter={(v) => `${num(Number(v))} t`} cursor={{ fill: "#ffffff08" }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Fornecido (NFs)" fill="#d9dde2" radius={[4, 4, 0, 0]} animationDuration={900} />
              <Bar dataKey="Consumido" fill="#f95414" radius={[4, 4, 0, 0]} animationDuration={1100} />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-3 overflow-x-auto"><table className="w-full text-sm">
            <thead className={thead}><tr><Th>Cliente</Th><Th>CBUQ (t)</Th><Th>Consumido (t)</Th><Th>CAP pelas NFs (t)</Th><Th>Saldo (t)</Th><Th>C.C plan. (t)</Th></tr></thead>
            <tbody>
              {cap.map((c) => (
                <tr key={c.cliente} className={tr}>
                  <td className="px-2 py-2 text-white">{nome(c.cliente).split(" - ")[0]}</td><td className="px-3">{num(c.cbuq_t)}</td><td className="px-3">{num(c.consumido_t)}</td>
                  <td className="px-3">{num(c.fornecido_nf_t)}<span className="block text-xs text-asfalto-400">{c.nfs} NFs</span></td>
                  <td className={`px-3 font-semibold ${c.saldo_nf_t < 0 ? "text-erro" : "text-ok"}`}>{num(c.saldo_nf_t)}</td>
                  <td className="px-3">{c.saldo_cc_t === null ? "—" : <span className={c.saldo_cc_t < 0 ? "text-erro" : ""}>{num(c.saldo_cc_t)}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>
      <Aviso>Decisão pendente do Felipe: qual taxa vale para a conta (real, 4,76% da planilha ou traço) e se todas as NFs de CAP com tomador cliente entram na conta. A C.C da planilha só tem 2 lançamentos da CSR (60,49 t); pelas NFs são 647,91 t.</Aviso>

      {form && <FormPreco dados={dados} inicial={form} onFechar={() => setForm(null)} onMsg={setMsg} />}
    </div>
  );
}

function FormPreco({ dados, inicial, onFechar, onMsg }: { dados: Dados; inicial: Preco; onFechar(): void; onMsg(m: Msg): void }) {
  const gravar = useGravar("precos");
  const [v, setV] = useState({ ...inicial, preco: inicial.preco_t ? String(inicial.preco_t) : "" });
  const erros = [!(+v.preco > 0) && "Informe o preço por tonelada", v.fim && v.fim < v.inicio && "Fim antes do início"].filter(Boolean) as string[];
  const sobrepoe = dados.precos.some((p) => p.cliente_codigo === v.cliente_codigo && p.inicio !== v.inicio && p.inicio <= (v.fim ?? "9999") && (p.fim ?? "9999") >= v.inicio);
  async function salvar() {
    try {
      await gravar.mutateAsync([{ cliente_codigo: v.cliente_codigo, inicio: v.inicio, fim: v.fim || null, preco_t: +v.preco }]);
      onMsg({ tipo: "ok", texto: `Preço de ${brl(+v.preco)}/t gravado a partir de ${dataBR(v.inicio)}.` }); onFechar();
    } catch (e) { onMsg({ tipo: "erro", texto: (e as Error).message }); }
  }
  return (
    <Modal titulo="Preço por tonelada" onFechar={onFechar}
      rodape={<div className="flex justify-end"><button className="btn-primario" disabled={!!erros.length || gravar.isPending} onClick={salvar}>{gravar.isPending ? "Gravando…" : "Salvar"}</button></div>}>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Cliente" className="col-span-2">
          <select className="campo" value={v.cliente_codigo} onChange={(e) => setV({ ...v, cliente_codigo: e.target.value })}>
            {dados.clientes.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.nome}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Início da vigência"><input type="date" className="campo" value={v.inicio} onChange={(e) => setV({ ...v, inicio: e.target.value })} /></Campo>
        <Campo rotulo="Fim (vazio = em aberto)"><input type="date" className="campo" value={v.fim ?? ""} onChange={(e) => setV({ ...v, fim: e.target.value || null })} /></Campo>
        <Campo rotulo="R$ por tonelada"><input type="number" step="0.01" inputMode="decimal" className="campo" value={v.preco} onChange={(e) => setV({ ...v, preco: e.target.value })} /></Campo>
      </div>
      <div className="mt-3 space-y-2">
        {erros.map((e) => <Aviso key={e} tipo="erro">{e}</Aviso>)}
        {sobrepoe && <Aviso>Há outro preço deste cliente no mesmo período; vale o de início mais recente.</Aviso>}
      </div>
    </Modal>
  );
}
