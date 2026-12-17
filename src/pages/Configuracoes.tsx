import { useState } from "react";
import { Titulo, Aviso } from "../components/ui";
import TabelaEditavel, { type Coluna } from "../components/TabelaEditavel";
import { useCadastro, useRemoverCadastro, useSalvarCadastro, useUsinas, type Linha } from "../lib/cadastros";
import { useFiltro } from "../lib/contexto";
import { modoDemo } from "../lib/supabase";

const ABAS = ["Usinas", "Parâmetros", "Clientes", "Veículos", "Equipamentos", "Materiais", "Estoque mínimo", "Custos fixos", "Tanque"] as const;
type Aba = (typeof ABAS)[number];

const sim = (o: string[]) => o.map((v) => ({ valor: v, rotulo: v }));

/** Aba genérica: lista, edita, cria e exclui um cadastro */
function Cadastro({ tabela, select = "*", ordem, colunas, novo, conflito, chave, filtro, excluir = true }: {
  tabela: string; select?: string; ordem?: string; colunas: Coluna[]; novo?: Linha; conflito?: string; chave?: string;
  filtro?: (l: Linha) => boolean; excluir?: boolean;
}) {
  const q = useCadastro(tabela, select, ordem);
  const gravar = useSalvarCadastro(tabela, conflito);
  const apagar = useRemoverCadastro(tabela);
  if (q.error) return <Aviso tipo="erro">{(q.error as Error).message}</Aviso>;
  const linhas = (q.data ?? []).filter(filtro ?? (() => true));
  return <TabelaEditavel linhas={linhas} colunas={colunas} novo={novo} chave={chave} carregando={q.isLoading}
    onSalvar={(l) => gravar.mutateAsync(l)} onRemover={excluir ? (l) => apagar.mutateAsync(String(l.id)) : undefined} />;
}

export default function Configuracoes() {
  const [aba, setAba] = useState<Aba>("Parâmetros");
  const { usina } = useFiltro();
  const usinas = useUsinas();
  const materiais = useCadastro("materiais", "id, codigo, nome", "codigo");
  const u = (usinas.data ?? []).find((x) => x.codigo === (usina === "todas" ? 2 : usina)) ?? usinas.data?.[0];
  const uid = u?.id as string | undefined;
  const opUsinas = (usinas.data ?? []).map((x) => ({ valor: String(x.id), rotulo: String(x.nome) }));
  const opMat = (materiais.data ?? []).map((m) => ({ valor: String(m.id), rotulo: `${m.codigo} – ${m.nome}` }));
  const daUsina = (l: Linha) => !uid || l.usina_id === uid;

  if (modoDemo) return <div className="space-y-5"><Titulo sobre="Administração" titulo="Configurações" /><Aviso>As configurações gravam direto no banco. No modo demonstração ficam desligadas.</Aviso></div>;

  return (
    <div className="space-y-5">
      <Titulo sobre="Administração" titulo="Configurações e cadastros" />
      <p className="text-sm text-asfalto-400">
        Os lançamentos (cargas, NFs, abastecimentos, horímetros) usam estes cadastros. Alterar aqui atualiza todas as telas.
        Cadastros já usados em lançamentos não podem ser excluídos: desative ou mantenha. {u && <>Usina em edição: <b className="text-white">{String(u.nome)}</b> (troque no seletor do topo).</>}
      </p>
      <div className="no-print flex flex-wrap gap-1 rounded-2xl bg-asfalto-900 p-1" role="tablist">
        {ABAS.map((a) => (
          <button key={a} role="tab" aria-selected={aba === a} onClick={() => setAba(a)}
            className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${aba === a ? "bg-laranja text-white" : "text-asfalto-300 hover:bg-white/5"}`}>{a}</button>
        ))}
      </div>

      {aba === "Usinas" && <Cadastro tabela="usinas" ordem="codigo" excluir={false}
        novo={{ codigo: null, nome: "", cidade: "", uf: "PB", status: "cadastrada" }}
        colunas={[
          { campo: "codigo", rotulo: "Código", tipo: "numero", obrigatorio: true, somenteNovo: true, largura: "w-20" },
          { campo: "sigla", rotulo: "Sigla" }, { campo: "nome", rotulo: "Nome", obrigatorio: true, maiusculo: true },
          { campo: "cidade", rotulo: "Cidade", obrigatorio: true, maiusculo: true }, { campo: "uf", rotulo: "UF", obrigatorio: true, maiusculo: true, largura: "w-16" },
          { campo: "modelo", rotulo: "Modelo" }, { campo: "capacidade_th", rotulo: "Capacidade (t/h)", tipo: "numero" },
          { campo: "status", rotulo: "Status", tipo: "select", obrigatorio: true, opcoes: sim(["cadastrada", "operacao", "parada", "desmobilizada"]) },
          { campo: "em_operacao_desde", rotulo: "Em operação desde", tipo: "data" },
        ]} />}

      {aba === "Parâmetros" && <>
        <Aviso>Faixa de peso, tolerância da taxa de CAP e dias de estoque disparam os alertas do sino. Carretas e densidade entram no planejamento de suprimentos.</Aviso>
        <Cadastro tabela="configuracoes" conflito="usina_id" chave="usina_id" excluir={false}
          colunas={[
            { campo: "usina_id", rotulo: "Usina", tipo: "select", opcoes: opUsinas, obrigatorio: true, somenteNovo: true },
            { campo: "peso_min_t", rotulo: "Peso mín. (t)", tipo: "numero", obrigatorio: true },
            { campo: "peso_max_t", rotulo: "Peso máx. (t)", tipo: "numero", obrigatorio: true },
            { campo: "tolerancia_cap_pp", rotulo: "Tolerância CAP (p.p.)", tipo: "numero", obrigatorio: true },
            { campo: "dias_estoque_alerta", rotulo: "Alerta estoque (dias)", tipo: "numero", obrigatorio: true },
            { campo: "saldo_min_tanque_l", rotulo: "Mín. tanque diesel (l)", tipo: "numero" },
            { campo: "capacidade_carreta_cap_t", rotulo: "Carreta CAP (t)", tipo: "numero" },
            { campo: "capacidade_carreta_bpf_l", rotulo: "Carreta BPF (l)", tipo: "numero" },
            { campo: "densidade_cbuq_tm3", rotulo: "Densidade CBUQ (t/m³)", tipo: "numero", obrigatorio: true },
            { campo: "espessura_padrao_m", rotulo: "Espessura (m)", tipo: "numero", obrigatorio: true },
          ]} />
      </>}

      {aba === "Clientes" && <Cadastro tabela="clientes" ordem="codigo"
        novo={{ codigo: "", razao_social: "", e_niemaia: false }}
        colunas={[
          { campo: "codigo", rotulo: "Código", obrigatorio: true, largura: "w-20" },
          { campo: "razao_social", rotulo: "Razão social", obrigatorio: true, maiusculo: true },
          { campo: "nome_curto", rotulo: "Nome curto", maiusculo: true }, { campo: "cnpj", rotulo: "CNPJ" },
          { campo: "cidade", rotulo: "Cidade", maiusculo: true }, { campo: "e_niemaia", rotulo: "É NIEMAIA", tipo: "bool" },
          { campo: "contrato_t", rotulo: "Contrato (t)", tipo: "numero" }, { campo: "observacao", rotulo: "Observação" },
        ]} />}

      {aba === "Veículos" && <Cadastro tabela="veiculos" ordem="placa"
        novo={{ placa: "", tipo: "cacamba", proprio: false }}
        colunas={[
          { campo: "placa", rotulo: "Placa", obrigatorio: true, maiusculo: true, largura: "w-32" },
          { campo: "tipo", rotulo: "Tipo", tipo: "select", obrigatorio: true, opcoes: sim(["cacamba", "bitruck", "rodotrem", "carreta", "comboio", "leve", "outro"]) },
          { campo: "motorista", rotulo: "Motorista", maiusculo: true }, { campo: "empresa", rotulo: "Empresa", maiusculo: true },
          { campo: "proprio", rotulo: "Próprio", tipo: "bool" }, { campo: "capacidade_t", rotulo: "Capacidade (t)", tipo: "numero" },
        ]} />}

      {aba === "Equipamentos" && <Cadastro tabela="equipamentos" ordem="codigo" filtro={daUsina}
        novo={{ usina_id: uid, codigo: "", descricao: "", proprio: true, ativo: true }}
        colunas={[
          { campo: "codigo", rotulo: "Código", obrigatorio: true, maiusculo: true, largura: "w-32" },
          { campo: "descricao", rotulo: "Descrição", obrigatorio: true, maiusculo: true },
          { campo: "proprio", rotulo: "Próprio", tipo: "bool" }, { campo: "fornecedor", rotulo: "Fornecedor / locador", maiusculo: true },
          { campo: "custo_mensal", rotulo: "Custo mensal (R$)", tipo: "numero" }, { campo: "custo_hora", rotulo: "Custo/h (R$)", tipo: "numero" },
          { campo: "horimetro_inicial", rotulo: "Horímetro inicial", tipo: "numero" }, { campo: "ativo", rotulo: "Ativo", tipo: "bool" },
        ]} />}

      {aba === "Materiais" && <Cadastro tabela="materiais" ordem="codigo"
        novo={{ codigo: "", nome: "", unidade: "t", grupo: "agregado" }}
        colunas={[
          { campo: "codigo", rotulo: "Código", obrigatorio: true, maiusculo: true, somenteNovo: true, largura: "w-32" },
          { campo: "nome", rotulo: "Nome", obrigatorio: true },
          { campo: "unidade", rotulo: "Unidade", tipo: "select", obrigatorio: true, opcoes: sim(["t", "l", "un", "sc", "balde", "kg", "m3"]) },
          { campo: "grupo", rotulo: "Grupo", tipo: "select", obrigatorio: true, opcoes: sim(["betuminoso", "agregado", "combustivel", "aditivo", "outro"]) },
          { campo: "densidade", rotulo: "Densidade", tipo: "numero" },
        ]} />}

      {aba === "Estoque mínimo" && <>
        <Aviso>Abaixo do mínimo, o material aparece em vermelho no Estoque e gera alerta no sino.</Aviso>
        <Cadastro tabela="estoque_minimo" select="usina_id, material_id, minimo" conflito="usina_id,material_id" chave="material_id" filtro={daUsina} excluir={false}
          novo={{ usina_id: uid, material_id: "", minimo: null }}
          colunas={[
            { campo: "material_id", rotulo: "Material", tipo: "select", opcoes: opMat, obrigatorio: true, somenteNovo: true },
            { campo: "minimo", rotulo: "Estoque mínimo (na unidade do material)", tipo: "numero" },
          ]} />
      </>}

      {aba === "Custos fixos" && <>
        <Aviso>Para reajuste, encerre a vigência do valor antigo (fim) e crie um novo a partir do mês seguinte. O custo/t do Financeiro usa a vigência de cada mês.</Aviso>
        <Cadastro tabela="custos_fixos" ordem="vigencia_inicio" filtro={daUsina}
          novo={{ usina_id: uid, descricao: "", valor_mensal: null, vigencia_inicio: `${new Date().toISOString().slice(0, 7)}-01` }}
          colunas={[
            { campo: "descricao", rotulo: "Descrição", obrigatorio: true, maiusculo: true },
            { campo: "valor_mensal", rotulo: "Valor mensal (R$)", tipo: "numero", obrigatorio: true },
            { campo: "vigencia_inicio", rotulo: "Início", tipo: "data", obrigatorio: true },
            { campo: "vigencia_fim", rotulo: "Fim", tipo: "data" },
          ]} />
      </>}

      {aba === "Tanque" && <Cadastro tabela="tanques" ordem="nome" filtro={daUsina} excluir={false}
        colunas={[
          { campo: "nome", rotulo: "Tanque", obrigatorio: true },
          { campo: "capacidade_l", rotulo: "Capacidade (l)", tipo: "numero" },
          { campo: "saldo_inicial_l", rotulo: "Saldo inicial (l)", tipo: "numero", obrigatorio: true },
          { campo: "data_saldo_inicial", rotulo: "Data do saldo inicial", tipo: "data" },
        ]} />}
    </div>
  );
}
