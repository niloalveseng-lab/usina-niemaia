import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { daUsina, taxaCap } from "../lib/calculos";
import { useFiltro } from "../lib/contexto";
import { arred, dataBR, mesBR, num } from "../lib/format";
import type { Dados } from "../lib/tipos";

/** Produção e insumos do mês: usinado × expedido, CAP, espurgo, BPF e agregados por tonelada */
export default function Producao({ dados }: { dados: Dados }) {
  const { data, usina } = useFiltro();
  const mes = data.slice(0, 7);
  const tol = dados.traco.tolerancia_pp, teor = dados.traco.teor_cap_pct;

  const linhas = useMemo(() => {
    const exp = new Map<string, { t: number; n: number }>();
    for (const s of dados.saidas.filter(daUsina(usina))) {
      if (s.status !== "aprovado" || !s.data.startsWith(mes)) continue;
      const e = exp.get(s.data) ?? { t: 0, n: 0 }; e.t += s.peso_t; e.n += 1; exp.set(s.data, e);
    }
    const dias = new Set([...exp.keys(), ...dados.insumos.filter((i) => i.data.startsWith(mes)).map((i) => i.data)]);
    return [...dias].sort().map((d) => {
      const i = dados.insumos.find((x) => x.data === d);
      const e = exp.get(d);
      const u = i?.usinado_t ?? null;
      const tc = i ? taxaCap(i, teor) : null;
      return {
        data: d, dia: d.slice(8, 10), cargas: e?.n ?? 0, expedido: e ? arred(e.t) : 0, usinado: u,
        dif: u !== null && e ? arred(u - e.t) : null, cap: i?.CAP5070 ?? null, taxa: tc?.taxa ?? null, desvio: tc?.desvio ?? null,
        espurgo: u && i?.espurgo_t ? arred((100 * i.espurgo_t) / u) : null,
        bpf: u && i?.BPF ? arred(i.BPF / u) : null,
        b19: u && i?.BRITA19 ? arred(i.BRITA19 / u, 3) : null, b12: u && i?.BRITA12 ? arred(i.BRITA12 / u, 3) : null,
        po: u && i?.PO_PEDRA ? arred(i.PO_PEDRA / u, 3) : null,
      };
    });
  }, [dados, mes, usina, teor]);

  const tot = linhas.reduce((a, l) => ({ exp: a.exp + l.expedido, us: a.us + (l.usinado ?? 0), n: a.n + l.cargas }), { exp: 0, us: 0, n: 0 });

  return (
    <div className="space-y-5">
      <div>
        <p className="rotulo text-laranja">Produção e insumos</p>
        <h1 className="text-2xl font-extrabold text-white">{mesBR(mes)} · usinado × expedido</h1>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Expedido", num(tot.exp), "t"], ["Usinado (controle de insumos)", num(tot.us), "t"], ["Diferença", num(tot.us - tot.exp), "t"], ["Cargas", String(tot.n), "un"]].map(([r, v, u]) => (
          <div key={r} className="card p-4"><div className="rotulo">{r}</div><div className="num text-2xl font-extrabold text-white">{v} <span className="text-sm text-asfalto-400">{u}</span></div></div>
        ))}
      </div>
      <div className="card p-5">
        <h2 className="mb-3 font-bold text-white">Usinado × expedido por dia (t)</h2>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={linhas} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <defs><linearGradient id="gu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f95414" stopOpacity={0.5} /><stop offset="1" stopColor="#f95414" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="#25292e" vertical={false} />
            <XAxis dataKey="dia" stroke="#454b53" tick={{ fill: "#8a929c", fontSize: 11 }} tickLine={false} />
            <YAxis stroke="#454b53" tick={{ fill: "#8a929c", fontSize: 11 }} tickLine={false} width={44} />
            <Tooltip contentStyle={{ background: "#121417", border: "1px solid #31363c", borderRadius: 12, fontSize: 12 }} formatter={(v) => num(Number(v))} />
            <Area dataKey="usinado" name="Usinado" stroke="#f95414" fill="url(#gu)" strokeWidth={2} animationDuration={1100} />
            <Area dataKey="expedido" name="Expedido" stroke="#d9dde2" fill="transparent" strokeWidth={2} strokeDasharray="5 4" animationDuration={1300} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-asfalto-950/60 text-left text-[11px] uppercase tracking-wider text-asfalto-400">
            <tr>{["Data", "Cargas", "Expedido (t)", "Usinado (t)", "Dif. (t)", "CAP (t)", "Taxa CAP (%)", "Desvio (p.p.)", "Espurgo (%)", "BPF (l/t)", "Brita 19 (t/t)", "Brita 12 (t/t)", "Pó (t/t)"].map((h) =>
              <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.data} className="num border-t border-white/5 hover:bg-white/[.03]">
                <td className="px-3 py-2 text-white">{dataBR(l.data)}</td>
                <td className="px-3">{l.cargas}</td>
                <td className="px-3 font-semibold text-white">{num(l.expedido)}</td>
                <td className="px-3">{num(l.usinado)}</td>
                <td className={`px-3 ${l.dif !== null && Math.abs(l.dif) > 0.5 ? "text-sinal" : ""}`}>{num(l.dif)}</td>
                <td className="px-3">{num(l.cap, 3)}</td>
                <td className="px-3">{num(l.taxa)}</td>
                <td className={`px-3 ${l.desvio !== null && Math.abs(l.desvio) > tol ? "font-semibold text-sinal" : ""}`}>{num(l.desvio)}</td>
                <td className="px-3">{num(l.espurgo)}</td>
                <td className="px-3">{num(l.bpf)}</td>
                <td className="px-3">{num(l.b19, 3)}</td>
                <td className="px-3">{num(l.b12, 3)}</td>
                <td className="px-3">{num(l.po, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-asfalto-400">Traço vigente: {dados.traco.nome} · CAP {num(teor)}% ± {num(tol)} p.p. · BPF {num(dados.traco.bpf_l_t)} l/t. Valores em amarelo pedem conferência. Lançamento de leituras de CAP/BPF e paradas entra na fase 3.</p>
    </div>
  );
}
