import { Component, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

const CHAVE_RECARGA = "usina-niemaia:recarregou-modulo";

/** Arquivo da tela que não chegou (sinal fraco ou versão nova publicada enquanto o app estava aberto) */
export function ehFalhaDeModulo(e: unknown): boolean {
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to load module|ChunkLoadError|Expected a JavaScript/i.test(m);
}

/** Recarrega a página uma única vez por minuto (evita laço de recarga sem sinal) */
export function recarregarUmaVez(): boolean {
  const ultima = Number(sessionStorage.getItem(CHAVE_RECARGA) ?? 0);
  if (Date.now() - ultima < 60_000) return false;
  sessionStorage.setItem(CHAVE_RECARGA, String(Date.now()));
  location.reload();
  return true;
}

interface P { children: ReactNode; chave?: string }
interface S { erro: Error | null; chave?: string }

/** Erro numa tela não derruba o app inteiro: mostra o aviso com "Tentar de novo" e a barra de abas continua funcionando. */
export default class Falha extends Component<P, S> {
  state: S = { erro: null, chave: this.props.chave };

  static getDerivedStateFromError(erro: Error): Partial<S> { return { erro }; }

  // trocou de aba: limpa o erro da aba anterior
  static getDerivedStateFromProps(p: P, s: S): Partial<S> | null {
    return p.chave !== s.chave ? { erro: null, chave: p.chave } : null;
  }

  componentDidCatch(erro: Error) {
    console.error("Falha na tela:", erro);
    if (ehFalhaDeModulo(erro) && navigator.onLine) recarregarUmaVez();
  }

  render() {
    const { erro } = this.state;
    if (!erro) return this.props.children;
    const modulo = ehFalhaDeModulo(erro);
    return (
      <div className="card flex items-start gap-3 border-erro/30 p-5 text-sm" role="alert">
        <AlertTriangle className="shrink-0 text-erro" />
        <div className="space-y-2">
          <b className="block text-white">{modulo ? "Esta aba não carregou." : "Algo deu errado nesta aba."}</b>
          <p className="text-asfalto-300">
            {modulo ? (navigator.onLine ? "O app foi atualizado ou o sinal caiu no meio do carregamento." : "Sem sinal no momento. Assim que voltar, toque em recarregar.")
              : erro.message}
          </p>
          <div className="flex flex-wrap gap-2">
            {/* módulo que falhou fica marcado pelo navegador: só recarregando a página ele baixa de novo */}
            {!modulo && <button className="btn-sec !py-1.5" onClick={() => this.setState({ erro: null })}><RefreshCw size={14} /> Tentar de novo</button>}
            <button className="btn-sec !py-1.5" onClick={() => location.reload()}>{modulo && <RefreshCw size={14} />} Recarregar o app</button>
          </div>
        </div>
      </div>
    );
  }
}
