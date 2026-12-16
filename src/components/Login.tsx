import { useState } from "react";
import { Loader2, LogIn } from "lucide-react";
import { supabase } from "../lib/supabase";

/** Entrada com e-mail e senha (Supabase Auth). Usuários são criados pelo admin; o perfil fica em usuarios_usina. */
export default function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [estado, setEstado] = useState<{ carregando: boolean; erro?: string; info?: string }>({ carregando: false });

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEstado({ carregando: true });
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password: senha });
    setEstado({ carregando: false, erro: error ? (error.message.includes("Invalid") ? "E-mail ou senha incorretos." : `Não foi possível entrar: ${error.message}`) : undefined });
  }
  async function esqueci() {
    if (!email.trim()) return setEstado({ carregando: false, erro: "Digite o e-mail para receber o link." });
    const { error } = await supabase!.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + import.meta.env.BASE_URL });
    setEstado({ carregando: false, erro: error?.message, info: error ? undefined : "Se o e-mail estiver cadastrado, o link de nova senha chega em alguns minutos." });
  }

  return (
    <div className="textura flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={entrar} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}brand/niemaia-mark.png`} alt="NIEMAIA" className="h-10 w-auto" />
          <div className="leading-tight"><div className="text-sm font-extrabold tracking-[.18em] text-white">USINA</div><div className="text-[11px] font-semibold tracking-[.3em] text-laranja">NIEMAIA</div></div>
        </div>
        <label className="block"><span className="rotulo">E-mail</span><input type="email" autoComplete="username" required className="campo mt-1" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="block"><span className="rotulo">Senha</span><input type="password" autoComplete="current-password" required className="campo mt-1" value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        {estado.erro && <p className="text-sm text-erro" role="alert">{estado.erro}</p>}
        {estado.info && <p className="text-sm text-ok">{estado.info}</p>}
        <button className="btn-primario w-full" disabled={estado.carregando}>{estado.carregando ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />} Entrar</button>
        <button type="button" onClick={esqueci} className="w-full text-xs text-asfalto-400 hover:text-white">Esqueci a senha</button>
      </form>
    </div>
  );
}
