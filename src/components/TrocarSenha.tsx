import { useState } from "react";
import { KeyRound, Loader2, LogOut } from "lucide-react";
import { supabase } from "../lib/supabase";
import { sair } from "../lib/sessao";

/** Primeiro acesso com senha provisória: obriga a criar uma senha pessoal */
export default function TrocarSenha({ email }: { email: string | null }) {
  const [s1, setS1] = useState("");
  const [s2, setS2] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const fraca = s1.length < 8 || !/[A-Za-z]/.test(s1) || !/\d/.test(s1);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (fraca) { setErro("Use pelo menos 8 caracteres, com letras e números."); return; }
    if (s1 !== s2) { setErro("As duas senhas não são iguais."); return; }
    setGravando(true); setErro(null);
    const { error } = await supabase!.auth.updateUser({ password: s1, data: { trocar_senha: false } });
    setGravando(false);
    if (error) setErro(/same|different/i.test(error.message) ? "A nova senha precisa ser diferente da provisória." : error.message);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <form onSubmit={salvar} className="card w-full max-w-sm space-y-4 p-6">
        <KeyRound className="text-laranja" size={32} />
        <div>
          <h1 className="text-lg font-extrabold text-white">Crie sua senha</h1>
          <p className="text-sm text-asfalto-300">Primeiro acesso de {email}. Troque a senha provisória por uma senha só sua.</p>
        </div>
        <label className="block"><span className="rotulo">Nova senha</span>
          <input type="password" autoComplete="new-password" className="campo mt-1" value={s1} onChange={(e) => setS1(e.target.value)} /></label>
        <label className="block"><span className="rotulo">Repita a nova senha</span>
          <input type="password" autoComplete="new-password" className="campo mt-1" value={s2} onChange={(e) => setS2(e.target.value)} /></label>
        {erro && <p className="text-sm text-erro" role="alert">{erro}</p>}
        <button className="btn-primario w-full" disabled={gravando}>{gravando ? <Loader2 size={16} className="animate-spin" /> : null} Salvar e entrar</button>
        <button type="button" onClick={sair} className="btn-sec w-full"><LogOut size={14} /> Sair</button>
      </form>
    </div>
  );
}
