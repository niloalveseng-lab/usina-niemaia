import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Minus, UserPlus, Loader2 } from "lucide-react";
import { Titulo, Aviso, Campo, thead } from "../components/ui";
import TabelaEditavel from "../components/TabelaEditavel";
import Mensagem, { type Msg } from "../components/Mensagem";
import { useCadastro, useRemoverCadastro, useSalvarCadastro, useUsinas, traduzir, type Linha } from "../lib/cadastros";
import { NOME_PERFIL, PERFIS, PERMISSOES, useAcesso, type Acao, type Perfil } from "../lib/acesso";
import { supabase, modoDemo } from "../lib/supabase";
import { dataBR } from "../lib/format";

const opPerfis = PERFIS.map((p) => ({ valor: p, rotulo: NOME_PERFIL[p] }));

export default function Usuarios() {
  const qc = useQueryClient();
  const usinas = useUsinas();
  const { data: acesso } = useAcesso();
  const lista = useCadastro("usuarios_usina", "id, user_id, usina_id, perfil, nome, email, ativo", "nome");
  const gravar = useSalvarCadastro("usuarios_usina");
  const apagar = useRemoverCadastro("usuarios_usina");
  const acessos = useQuery({
    queryKey: ["cad", "ultimos_acessos"], enabled: !!supabase,
    queryFn: async () => {
      const { data } = await supabase!.rpc("ultimos_acessos");
      return new Map(((data ?? []) as { user_id: string; ultimo_acesso: string | null }[]).map((x) => [x.user_id, x.ultimo_acesso]));
    },
  });
  const opUsinas = [{ valor: "", rotulo: "Todas as usinas" }, ...(usinas.data ?? []).map((u) => ({ valor: String(u.id), rotulo: String(u.nome) }))];
  const [v, setV] = useState({ email: "", nome: "", perfil: "apontador" as Perfil, usina: "" });
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  if (modoDemo) return <div className="space-y-5"><Titulo sobre="Administração" titulo="Usuários e permissões" /><Aviso>Os usuários ficam no banco publicado. No modo demonstração esta tela fica desligada.</Aviso></div>;

  async function liberar() {
    setEnviando(true); setMsg(null);
    const email = v.email.trim().toLowerCase();
    try {
      const r = await supabase!.rpc("vincular_usuario", { p_email: email, p_perfil: v.perfil, p_usina: v.usina || null, p_nome: v.nome });
      if (r.error && !/USUARIO_SEM_LOGIN/.test(r.error.message)) throw new Error(traduzir(r.error.message));
      if (r.error) { // não tem login ainda: envia convite por e-mail
        const c = await supabase!.functions.invoke("convidar-usuario", {
          body: { email, nome: v.nome, perfil: v.perfil, usina_id: v.usina || null, redirect: window.location.origin },
        });
        const erro = (c.data as { erro?: string } | null)?.erro ?? c.error?.message;
        if (erro) throw new Error(erro);
        setMsg({ tipo: "ok", texto: `Convite enviado para ${email}. A pessoa define a senha pelo link do e-mail e já entra como ${NOME_PERFIL[v.perfil]}.` });
      } else {
        setMsg({ tipo: "ok", texto: `${email} já tinha login (o mesmo do site das obras) e agora tem acesso como ${NOME_PERFIL[v.perfil]}.` });
      }
      setV({ email: "", nome: "", perfil: "apontador", usina: "" });
      qc.invalidateQueries({ queryKey: ["cad"] });
    } catch (e) { setMsg({ tipo: "erro", texto: (e as Error).message }); } finally { setEnviando(false); }
  }

  const linhas: Linha[] = (lista.data ?? []).map((l) => ({ ...l, usina_id: l.usina_id ?? "", ultimo: acessos.data?.get(String(l.user_id)) ?? null }));
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim());

  return (
    <div className="space-y-5">
      <Titulo sobre="Administração" titulo="Usuários e permissões" />
      <p className="text-sm text-asfalto-400">O login é o mesmo do site das obras. Ter login não dá acesso à usina: só quem está nesta lista entra no app, com o perfil definido aqui. O banco confere cada permissão.</p>

      <div className="card space-y-3 p-4">
        <h2 className="flex items-center gap-2 font-bold text-white"><UserPlus size={18} /> Dar acesso</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Campo rotulo="E-mail"><input className="campo" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} placeholder="nome@construtoraniemaia.com.br" /></Campo>
          <Campo rotulo="Nome"><input className="campo" value={v.nome} onChange={(e) => setV({ ...v, nome: e.target.value })} /></Campo>
          <Campo rotulo="Perfil"><select className="campo" value={v.perfil} onChange={(e) => setV({ ...v, perfil: e.target.value as Perfil })}>{opPerfis.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</select></Campo>
          <Campo rotulo="Usina"><select className="campo" value={v.usina} onChange={(e) => setV({ ...v, usina: e.target.value })}>{opUsinas.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</select></Campo>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primario" disabled={!emailOk || enviando} onClick={liberar}>{enviando ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} Liberar acesso</button>
          <span className="text-xs text-asfalto-400">Quem ainda não tem login recebe um convite por e-mail (o envio gratuito do Supabase tem limite de poucos e-mails por hora).</span>
        </div>
        <Mensagem msg={msg} />
      </div>

      <div>
        <h2 className="mb-2 font-bold text-white">Quem tem acesso</h2>
        <TabelaEditavel linhas={linhas} carregando={lista.isLoading}
          onSalvar={async (l) => { const { ultimo: _u, ...r } = l; await gravar.mutateAsync({ ...r, usina_id: r.usina_id || null }); }}
          onRemover={async (l) => {
            if (l.user_id === acesso?.userId) throw new Error("Você não pode remover o seu próprio acesso.");
            await apagar.mutateAsync(String(l.id));
          }}
          colunas={[
            { campo: "nome", rotulo: "Nome", obrigatorio: true },
            { campo: "email", rotulo: "E-mail", somenteNovo: true },
            { campo: "perfil", rotulo: "Perfil", tipo: "select", obrigatorio: true, opcoes: opPerfis },
            { campo: "usina_id", rotulo: "Usina", tipo: "select", obrigatorio: true, opcoes: opUsinas },
            { campo: "ativo", rotulo: "Ativo", tipo: "bool" },
          ]} />
        <p className="mt-2 text-xs text-asfalto-400">Último acesso: {linhas.map((l) => `${String(l["nome"])}: ${l.ultimo ? dataBR(String(l.ultimo).slice(0, 10)) : "nunca"}`).join(" · ") || "—"}</p>
      </div>

      <div>
        <h2 className="mb-2 font-bold text-white">O que cada perfil pode fazer</h2>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className={thead}><tr><th className="px-3 py-2">Ação</th>{PERFIS.map((p) => <th key={p} className="whitespace-nowrap px-3 py-2 text-center">{NOME_PERFIL[p]}</th>)}</tr></thead>
            <tbody>
              {(Object.keys(PERMISSOES) as Acao[]).map((a) => (
                <tr key={a} className="border-t border-white/5">
                  <td className="px-3 py-2 text-asfalto-200">{PERMISSOES[a].rotulo}</td>
                  {PERFIS.map((p) => <td key={p} className="px-3 py-2 text-center">{PERMISSOES[a].perfis.includes(p) ? <Check size={16} className="inline text-ok" aria-label="sim" /> : <Minus size={16} className="inline text-asfalto-600" aria-label="não" />}</td>)}
                </tr>
              ))}
              <tr className="border-t border-white/5"><td className="px-3 py-2 text-asfalto-200">Ver produção, estoque e painéis</td>{PERFIS.map((p) => <td key={p} className="px-3 py-2 text-center text-xs text-asfalto-300">{p === "apontador" ? "últimos 7 dias" : <Check size={16} className="inline text-ok" aria-label="sim" />}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
