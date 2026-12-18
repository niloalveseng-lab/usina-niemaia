import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { m } from "framer-motion";
import { Factory, Gauge, Truck, AlertTriangle, Loader2, Boxes, FileInput, Fuel, Cog, FlaskConical, Users, CalendarRange, Wallet, ClipboardList, LogOut, Settings, UserCog, ShieldOff, RefreshCw } from "lucide-react";
import { useAcesso, NOME_PERFIL, type Acao } from "./lib/acesso";
import Sino from "./components/Sino";
import Conexao from "./components/Conexao";
import Falha from "./components/Falha";
import Login from "./components/Login";
import TrocarSenha from "./components/TrocarSenha";
import { sair, useSessao } from "./lib/sessao";
import { FiltroCtx } from "./lib/contexto";
import { useDados } from "./lib/useDados";
import { modoDemo } from "./lib/supabase";
const Painel = lazy(() => import("./pages/Painel"));
const Expedicao = lazy(() => import("./pages/Expedicao"));
const Producao = lazy(() => import("./pages/Producao"));
const Estoque = lazy(() => import("./pages/Estoque"));
const Recebimentos = lazy(() => import("./pages/Recebimentos"));
const Combustivel = lazy(() => import("./pages/Combustivel"));
const Equipamentos = lazy(() => import("./pages/Equipamentos"));
const Traco = lazy(() => import("./pages/Traco"));
const Clientes = lazy(() => import("./pages/Clientes"));
const Planejamento = lazy(() => import("./pages/Planejamento"));
const Financeiro = lazy(() => import("./pages/Financeiro"));
const Relatorios = lazy(() => import("./pages/Relatorios"));
const Configuracoes = lazy(() => import("./pages/Configuracoes"));
const Usuarios = lazy(() => import("./pages/Usuarios"));

const NAV: { to: string; rotulo: string; icone: typeof Gauge; acao?: Acao }[] = [
  { to: "/", rotulo: "Painel", icone: Gauge },
  { to: "/expedicao", rotulo: "Expedição", icone: Truck },
  { to: "/producao", rotulo: "Produção", icone: Factory },
  { to: "/estoque", rotulo: "Estoque", icone: Boxes },
  { to: "/recebimentos", rotulo: "Recebimentos", icone: FileInput },
  { to: "/combustivel", rotulo: "Combustível", icone: Fuel },
  { to: "/equipamentos", rotulo: "Equipamentos", icone: Cog },
  { to: "/traco", rotulo: "Traço", icone: FlaskConical },
  { to: "/clientes", rotulo: "Clientes", icone: Users, acao: "financeiro" },
  { to: "/planejamento", rotulo: "Planejamento", icone: CalendarRange },
  { to: "/financeiro", rotulo: "Financeiro", icone: Wallet, acao: "financeiro" },
  { to: "/relatorios", rotulo: "Relatórios", icone: ClipboardList },
  { to: "/configuracoes", rotulo: "Configurações", icone: Settings, acao: "admin" },
  { to: "/usuarios", rotulo: "Usuários", icone: UserCog, acao: "admin" },
];

export default function App() {
  const sessao = useSessao();
  if (sessao === undefined) return <div className="flex min-h-dvh items-center justify-center text-asfalto-400"><Loader2 className="animate-spin" /></div>;
  if (!modoDemo && !sessao) return <Login />;
  if (sessao?.user.user_metadata?.trocar_senha) return <TrocarSenha email={sessao.user.email ?? null} />;
  return <ComAcesso email={sessao?.user.email ?? null} />;
}

/** Login sem vínculo com a usina (ex.: só usa o site das obras) não vê dados */
function ComAcesso({ email }: { email: string | null }) {
  const acesso = useAcesso();
  if (acesso.isLoading) return <div className="flex min-h-dvh items-center justify-center text-asfalto-400"><Loader2 className="animate-spin" /></div>;
  // falha de rede ao ler o perfil não é "sem acesso": mostra o erro com "Tentar de novo"
  if (!modoDemo && acesso.isError && !acesso.data) return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-md space-y-3 p-6 text-center">
        <AlertTriangle className="mx-auto text-erro" size={36} />
        <h1 className="text-lg font-extrabold text-white">Não foi possível conferir seu acesso</h1>
        <p className="text-sm text-asfalto-300">{navigator.onLine ? "A conexão está lenta ou caiu." : "Sem sinal no momento."} {(acesso.error as Error).message}</p>
        <button onClick={() => acesso.refetch()} disabled={acesso.isFetching} className="btn-primario mx-auto"><RefreshCw size={14} className={acesso.isFetching ? "animate-spin" : ""} /> Tentar de novo</button>
      </div>
    </div>
  );
  if (!modoDemo && !acesso.data?.perfis.length) return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-md space-y-3 p-6 text-center">
        <ShieldOff className="mx-auto text-sinal" size={36} />
        <h1 className="text-lg font-extrabold text-white">Sem acesso à usina</h1>
        <p className="text-sm text-asfalto-300">O login {email} está certo, mas ainda não foi liberado no app da usina. Peça ao administrador para liberar em Usuários.</p>
        <button onClick={sair} className="btn-sec mx-auto"><LogOut size={14} /> Sair</button>
      </div>
    </div>
  );
  return <Aplicativo email={email} />;
}

function Aplicativo({ email }: { email: string | null }) {
  const { data, isLoading, error, refetch, isFetching } = useDados();
  const { data: acesso } = useAcesso();
  const nav = NAV.filter((n) => !n.acao || acesso?.pode(n.acao));
  const [usina, setUsina] = useState<number | "todas">(2);
  const [dataRef, setData] = useState<string>("");
  const loc = useLocation();
  const barra = useRef<HTMLElement>(null);

  // barra de abas do celular rola sozinha até a aba aberta (são 12+ abas; a ativa ficava escondida fora da tela)
  useEffect(() => {
    barra.current?.querySelector<HTMLElement>('a[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [loc.pathname]);

  // data de referência = último dia com saída aprovada
  useEffect(() => {
    if (data && !dataRef) {
      const ult = data.saidas.filter((s) => s.status === "aprovado").map((s) => s.data).sort().at(-1);
      setData(ult ?? new Date().toISOString().slice(0, 10));
    }
  }, [data, dataRef]);

  const filtro = useMemo(() => ({ usina, data: dataRef, setUsina, setData }), [usina, dataRef]);

  return (
    <FiltroCtx.Provider value={filtro}>
      <div className="min-h-dvh lg:pl-60">
        {/* lateral (desktop) */}
        <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-white/5 bg-asfalto-900 lg:flex">
          <div className="flex items-center gap-3 px-5 py-6">
            <img src={`${import.meta.env.BASE_URL}brand/niemaia-mark.png`} alt="NIEMAIA" className="h-9 w-auto" />
            <div className="leading-tight">
              <div className="text-sm font-extrabold tracking-[.18em] text-white">USINA</div>
              <div className="text-[11px] font-semibold tracking-[.3em] text-laranja">NIEMAIA</div>
            </div>
          </div>
          <nav className="mt-2 flex flex-col gap-1 px-3">
            {nav.map(({ to, rotulo, icone: I }) => (
              <NavLink key={to} to={to} end={to === "/"}
                className={({ isActive }) => `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? "text-white" : "text-asfalto-400 hover:text-white"}`}>
                {({ isActive }) => (<>
                  {isActive && <m.span layoutId="nav-ativo" className="absolute inset-0 rounded-xl bg-white/[.06] ring-1 ring-laranja/40" />}
                  <I size={18} className={`relative ${isActive ? "text-laranja" : ""}`} /><span className="relative">{rotulo}</span>
                </>)}
              </NavLink>
            ))}
          </nav>
          <div className="mt-auto p-5 text-[11px] text-asfalto-400">
            {email ? <><span className="block truncate" title={email}>{email}</span>
              {acesso && <span className="block text-laranja">{acesso.perfis.map((p) => NOME_PERFIL[p]).join(" · ")}</span>}
              <button onClick={sair} className="mt-2 flex items-center gap-1.5 text-asfalto-400 hover:text-white"><LogOut size={13} /> Sair</button></>
              : <>Gestor: Eng. Felipe<br />NIEMAIA Construções Ltda</>}
          </div>
        </aside>

        {/* topo */}
        <header className="no-print sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-white/5 bg-asfalto-950/85 px-4 py-3 backdrop-blur lg:px-8">
          <img src={`${import.meta.env.BASE_URL}brand/niemaia-mark.png`} alt="" className="h-7 lg:hidden" />
          <select aria-label="Usina" className="campo !w-auto max-w-xs font-semibold" value={usina}
            onChange={(e) => setUsina(e.target.value === "todas" ? "todas" : Number(e.target.value))}>
            <option value="todas">Todas as usinas</option>
            {data?.usinas.map((u) => <option key={u.codigo} value={u.codigo}>{u.nome}</option>)}
          </select>
          <input type="date" aria-label="Data de referência" className="campo !w-auto" value={dataRef} onChange={(e) => setData(e.target.value)} />
          {modoDemo && (
            <span className="ml-auto hidden rounded-full border border-sinal/30 bg-sinal/10 px-3 py-1 text-[11px] font-semibold text-sinal sm:inline">
              Modo demonstração · dados da planilha UAQ.002
            </span>
          )}
          {modoDemo && <span className="ml-auto rounded-full border border-sinal/30 bg-sinal/10 px-2 py-1 text-[10px] font-semibold text-sinal sm:hidden">Demo</span>}
          <div className={`flex items-center gap-2 ${modoDemo ? "sm:ml-0" : "ml-auto"}`}><Conexao />{data && dataRef && <Sino dados={data} dataRef={dataRef} />}</div>
        </header>

        <main className="px-4 pb-28 pt-6 lg:px-8 lg:pb-10">
          {isLoading && <div className="flex items-center gap-2 text-asfalto-400"><Loader2 className="animate-spin" size={18} /> Carregando dados…</div>}
          {error && !data && (
            <div className="card flex items-start gap-3 border-erro/30 p-5 text-sm" role="alert">
              <AlertTriangle className="shrink-0 text-erro" />
              <div className="space-y-2">
                <b className="block text-white">Não foi possível carregar os dados.</b>
                <p>{navigator.onLine ? "A conexão está lenta ou caiu no meio do carregamento." : "Sem sinal no momento."} <span className="text-asfalto-400">{(error as Error).message}</span></p>
                <button className="btn-sec !py-1.5" onClick={() => refetch()} disabled={isFetching}><RefreshCw size={14} className={isFetching ? "animate-spin" : ""} /> Tentar de novo</button>
              </div>
            </div>
          )}
          {data && dataRef && (
            // Sem animação de saída: com AnimatePresence mode="wait" a aba nova só montava depois da antiga sair,
            // e toques rápidos/aparelho lento podiam deixar a tela em branco.
            <m.div key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
              <Falha chave={loc.pathname}>
                <Suspense fallback={<div className="flex items-center gap-2 text-asfalto-400"><Loader2 className="animate-spin" size={18} /> Abrindo…</div>}>
                <Routes location={loc}>
                  <Route path="/" element={<Painel dados={data} />} />
                  <Route path="/expedicao" element={<Expedicao dados={data} />} />
                  <Route path="/producao" element={<Producao dados={data} />} />
                  <Route path="/estoque" element={<Estoque dados={data} />} />
                  <Route path="/recebimentos" element={<Recebimentos dados={data} />} />
                  <Route path="/combustivel" element={<Combustivel dados={data} />} />
                  <Route path="/equipamentos" element={<Equipamentos dados={data} />} />
                  <Route path="/traco" element={<Traco dados={data} />} />
                  <Route path="/clientes" element={<Clientes dados={data} />} />
                  <Route path="/planejamento" element={<Planejamento dados={data} />} />
                  <Route path="/financeiro" element={<Financeiro dados={data} />} />
                  <Route path="/relatorios" element={<Relatorios dados={data} />} />
                  {acesso?.pode("admin") && <Route path="/configuracoes" element={<Configuracoes />} />}
                  {acesso?.pode("admin") && <Route path="/usuarios" element={<Usuarios />} />}
                </Routes>
                </Suspense>
              </Falha>
            </m.div>
          )}
        </main>

        {/* navegação inferior (celular do apontador) */}
        <nav ref={barra} className="no-print fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto overscroll-x-contain border-t border-white/10 bg-asfalto-900/95 backdrop-blur lg:hidden">
          {nav.map(({ to, rotulo, icone: I }) => (
            <NavLink key={to} to={to} end={to === "/"}
              className={({ isActive }) => `flex min-w-[76px] flex-1 flex-col items-center gap-1 py-3 text-[11px] font-semibold ${isActive ? "text-laranja" : "text-asfalto-400"}`}>
              <I size={22} />{rotulo}
            </NavLink>
          ))}
        </nav>
      </div>
    </FiltroCtx.Provider>
  );
}

