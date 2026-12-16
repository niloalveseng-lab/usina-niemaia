# USINA NIEMAIA – Controle das usinas de asfalto

App web (PWA) de gestão das usinas de CBUQ da NIEMAIA Construções Ltda. Gestor: Eng. Felipe.
Este repositório está na **Fase 1** da spec REV01 (16/12/2026): banco, segurança, cadastros, importação da planilha UAQ.002 e relatório de divergências.

## O que já existe (Fase 1)

| Item | Arquivo | Situação |
|---|---|---|
| Schema (29 tabelas, multiusina, auditoria, estoque por movimentos) | `supabase/migrations/20261216000100_schema.sql` | pronto |
| RLS por usina e perfil (6 perfis da seção 3) + bucket privado `usina-docs` | `supabase/migrations/20261216000200_rls.sql` | pronto |
| Regras de cálculo da seção 6 em views | `supabase/migrations/20261216000300_views.sql` | pronto |
| Seed dos cadastros (usinas, clientes, materiais, preços legíveis, equipamentos, traço Faixa C) | `supabase/seed.sql` | pronto; faltas em `docs/PENDENCIAS.md` |
| Importador da planilha + relatório de divergências | `scripts/import_uaq.py` | pronto |
| Ficha de 16/12/2026 lida da foto (entra como rascunho) | `data/ficha_2026-12-16.csv` | conferir com tickets |
| Testes (totais, reimportação, fórmulas, RLS) | `tests/` | 27 testes passando |

Views principais: `vw_producao_diaria`, `vw_producao_mensal`, `vw_producao_cliente_mes`, `vw_insumos_diario` (taxa de CAP × traço, espurgo, BPF l/t), `vw_saldo_estoque`, `vw_dias_estoque`, `vw_saldo_tanque`, `vw_saldo_cap_cliente`, `vw_receita_mensal`, `vw_custo_usina_mensal`, `vw_margem_mensal`, `vw_cbuq_por_obra`, `vw_previsto_produzido`, `vw_validacao_saidas` e a função `fn_necessidade_suprimentos(usina, t_a_usinar)`.

## Rodar localmente

Requisitos: Python 3.11+, Postgres 15+ **ou** Supabase CLI (Docker).

```bash
pip install -r requirements.txt
mkdir -p data/raw && cp "/caminho/CONTROLE DE USINA - UAQ.002.xlsx" data/raw/   # não vai pro git

# 1) relatório de divergências + SQL de importação (não grava nada)
python scripts/import_uaq.py "data/raw/CONTROLE DE USINA - UAQ.002.xlsx" --saida out --ficha data/ficha_2026-12-16.csv
#   -> out/divergencias.md, out/divergencias.csv, out/import_uaq.sql, out/resumo.json

# 2a) com Supabase CLI
supabase init            # só na 1ª vez (cria supabase/config.toml; mantém migrations e seed)
supabase start
supabase db reset        # aplica migrations + seed.sql
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f out/import_uaq.sql

# 2b) ou com Postgres puro (testes)
TEST_PG="host=localhost port=5432 user=postgres" pytest -q
```

O SQL de importação é idempotente: rodar duas vezes não duplica (chaves naturais: usina + nº da nota, NF + material, data + equipamento…).

## Publicar no Supabase (quando aprovado)

1. Criar um projeto Supabase **novo** só para o app (plano gratuito serve).
2. `supabase link --project-ref <ref>` e `supabase db push` (aplica as migrations).
3. Rodar `supabase/seed.sql` e depois `out/import_uaq.sql` no SQL Editor ou via `psql` com a connection string do projeto.
4. Criar os usuários em Authentication (convite por e-mail) e o vínculo em `usuarios_usina` (perfil + usina). Ninguém se cadastra sozinho.
5. Segredos: `ANTHROPIC_API_KEY` só em `supabase secrets set` (Edge Function, fase 2). Nada de chave no front ou no git.

## Premissas adotadas (confirmar)

| Premissa | Onde | Impacto |
|---|---|---|
| Cliente `#N/A` com código #07 = CLC | importador | 96,12 t saem de "sem cadastro" |
| Carga de 30/09 sem nota importada como `SN-20260930-L704` | importador | totais batem com a spec |
| Material comprado por cliente (tomador CSR, A L Teixeira, Ideal) entra no estoque **sem custo** para a NIEMAIA | importador + trigger | custo médio reflete só o que a NIEMAIA pagou |
| CAP do cliente consumido = t do cliente × taxa real do mês, deduzido do custo de insumos | `vw_custo_usina_mensal` | custo R$/t sem o CAP que o cliente pagou |
| Custo de equipamentos = valores da aba CADASTROS como custo mensal | seed | R$ 161.300/mês na UAQ-02 |
| Diesel conta como custo da usina só quando o destino é a usina | `vw_custo_usina_mensal` | abastecimentos de outras obras ficam fora |
| Margem só aparece quando todo o mês tem preço (`receita_incompleta`) | `vw_margem_mensal` | out–dez sem preço = margem nula, sem #REF! |
| Tolerância da taxa de CAP ±0,30 p.p.; faixa de peso 5–40 t | `configuracoes` | editável pelo admin |

## Próximas fases
2. Expedição (manual + foto da ficha via Edge Function), produção e painel com KPIs animados.
3. Estoque, recebimentos (NF por PDF), combustível, equipamentos.
4. Traço, conta de CAP, planejamento/suprimentos, financeiro, alertas.
5. Hero com vídeo, ilustração da usina, relatórios PDF/Excel, PWA offline, deploy.
6. Endpoint/exportações para o site de gestão de obras (`vw_cbuq_por_obra`, `vw_custo_usina_mensal`).
