# USINA NIEMAIA – Controle das usinas de asfalto

App web (PWA) de gestão das usinas de CBUQ da NIEMAIA Construções Ltda. Gestor: Eng. Felipe.
Este repositório está na **Fase 1** da spec REV01 (16/12/2026): banco, segurança, cadastros, importação da planilha UAQ.002 e relatório de divergências.

## Fase 1 – banco, RLS e importação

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

## Fase 2 – Expedição, produção e painel

| Tela | O que faz |
|---|---|
| Painel | 8 KPIs animados, ilustração própria da usina (clicável), produção diária (clique muda o dia), velocímetro t/h × 120 t/h, rosca por cliente (filtro cruzado), taxa de CAP × traço ±0,30 p.p., linha do tempo das cargas, produção mensal |
| Expedição | Botão grande "Enviar foto da ficha" (câmera do celular, JPG/PNG/WEBP/PDF, arrastar e soltar) → conferência lado a lado (foto com zoom/giro × tabela editável, alertas de placa/peso/hora/nota) → aprovar. Lançamento manual rápido, filtros e impressão no layout da ficha |
| Produção | Usinado × expedido por dia, espurgo, consumo de CAP e BPF |

### Rodar a demonstração (sem Supabase, sem custo)
```bash
npm install
npm run demo:dados   # planilha em data/raw/; gera public/demo/dados.json (fora do git)
npm run dev        # http://localhost:5173
npm test           # vitest – fórmulas e leitura da ficha 16/12
```
Sem `VITE_SUPABASE_URL` o app entra em **modo demonstração**: lê `public/demo/dados.json`, grava no navegador e a "leitura da foto" devolve a ficha de 16/12/2026 já transcrita.

### Leitura da foto (Edge Function `ler-ficha`)
- Código em `supabase/functions/ler-ficha/index.ts` (Deno, SDK oficial `@anthropic-ai/sdk`, saída estruturada validada com Zod).
- Fluxo: front envia a foto para `usina-docs/{usina_id}/{aaaa}/{mm}/…` → chama a função com o JWT do usuário → a função baixa o arquivo respeitando o RLS, lê com o modelo `claude-sonnet-5-5` (variável `ANTHROPIC_MODEL`), casa o cliente pelo dicionário `apelidos` e devolve as linhas. **Nada é gravado sem a conferência humana.**
- Se o classificador de segurança recusar, tenta uma vez em `claude-sonnet-5` (`ANTHROPIC_MODEL_FALLBACK`).
- HEIC (iPhone) não é aceito pela API: o celular normalmente converte para JPG ao enviar pelo navegador; se não, converter.

Deploy (só quando aprovado – gera custo por leitura):
```bash
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...      # chave fica SÓ aqui
supabase secrets set APP_ORIGIN=https://seu-dominio     # CORS restrito
supabase functions deploy ler-ficha
```
Custo estimado por ficha (premissas: ~2 mil tokens de entrada, 3–5 mil de saída incluindo raciocínio; Sonnet 5.5 a US$ 2 / US$ 10 por milhão de tokens):

| Item | Fórmula | Valor |
|---|---|---|
| Entrada | 2.000 × 2 / 1.000.000 | US$ 0,004 |
| Saída | 3.000–5.000 × 10 / 1.000.000 | US$ 0,03–0,05 |
| Total por ficha | | ≈ US$ 0,035–0,055 (≈ R$ 0,20–0,30) |
| 26 fichas/mês | | ≈ US$ 1–1,5 |

Conferir a tabela de preços e o câmbio vigentes antes de ativar.

## Fase 3 – Estoque, recebimentos, combustível e equipamentos

| Tela | O que faz |
|---|---|
| Estoque | Saldo físico e financeiro por material na data escolhida, custo médio ponderado (NF + frete), valor do estoque, dias de estoque (consumo médio dos últimos 7 dias), previsão de ruptura, curva de saldo e alertas (negativo / abaixo de N dias) |
| Recebimentos | NFs por mês, material e fornecedor. Botão "Enviar NF (PDF ou foto)" → conferência com o documento ao lado, itens editáveis, rateio do frete e **impacto no custo médio antes de aprovar**. Material de cliente (ex.: CAP da CSR) entra no físico sem custo. NF repetida é barrada |
| Combustível | Tanque com nível animado, entradas (NF), abastecimentos por equipamento e obra, conferência bomba inicial/final, preço médio e custo |
| Equipamentos | Horímetro (h) ou hodômetro (km), consumo l/h ou km/l, disponibilidade, dias sem uso, diesel e custo mensal; lançamento diário com motivo de parada |

Banco (`20261216000400_fase3.sql`): `vw_estoque_diario`, `vw_abastecimento_conferencia`, `vw_preco_medio_diesel`, `vw_diesel_mensal`, `vw_equipamento_mensal`.
Edge Function `ler-nf` (mesma base da `ler-ficha`, código comum em `supabase/functions/_shared/leitura.ts`): lê DANFE em PDF ou foto e casa cada item com o cadastro de materiais. Deploy: `supabase functions deploy ler-nf`.

## Fase 4 – Traço, clientes, planejamento, financeiro e alertas

| Tela | O que faz |
|---|---|
| Traço | Composição vigente (faixa C), consumo real × traço por mês com desvio (amarelo acima de 10%), custo do traço por tonelada pelo custo médio do estoque e pelos preços de cadastro |
| Clientes | Fornecimento por cliente, preço vigente, histórico de preços com edição por vigência e conta corrente de CAP (CAP pelas NFs de tomador cliente − t de CBUQ × taxa escolhida: real, 4,76% da planilha ou traço) |
| Planejamento | Previsto por cliente no mês (editável), curva acumulada previsto × produzido (dias de segunda a sábado) e necessidade de suprimentos para as t que faltam usinar, já descontando o estoque, em carretas e carradas |
| Financeiro | Receita, custo por grupo, custo R$/t e margem por mês. 1º mês proporcional aos dias desde a 1ª saída. CAP fornecido por cliente é abatido do custo. Sem preço, a margem não aparece |
| Sino (cabeçalho) | Alertas: estoque negativo/baixo, saldo de CAP de cliente negativo, taxa de CAP fora do traço, tanque baixo, peso de carga fora da faixa, nota fora de sequência e dias sem lançamento (opcional) |

Banco (`20261216000500_fase4.sql`): `vw_custo_traco`, `vw_saldo_cap_cliente_nf`, `vw_previsto_produzido_mensal`, `vw_alertas`. `vw_custo_usina_mensal` ganhou rateio do 1º mês (`fator_mes`). O gatilho de entrada de estoque deixa o custo **nulo** quando a NF não tem valor, em vez de zero (zero puxava o custo médio para baixo). Banco e tela dão o mesmo custo mensal (teste `test_custo_mensal_bate_com_o_front`).

## Fase 5 – Relatórios, PWA, login e preparo do deploy

| Item | O que faz |
|---|---|
| Relatórios | Resumo diário (texto pronto para o WhatsApp), resumo mensal (padrão da aba RESUMO MENSAL), boletim por cliente para faturamento, CBUQ por obra NIEMAIA e custo mensal. Prévia em folha A4 com logo; **PDF** pela impressão do navegador ("Salvar como PDF"), **Excel** (.xlsx com aba Resumo, cabeçalho congelado e filtro) e **CSV** (; e vírgula decimal) |
| PWA | Instalável (manifest + ícones). Service worker gerado no build (`pwa/`): tela e arquivos guardados no aparelho, dados do Supabase rede-primeiro com a última leitura para uso sem sinal. Ao sair, os dados guardados são apagados |
| Fila offline | Sem sinal, lançamento de carga, abastecimento, horímetro etc. fica guardado no aparelho ("N na fila") e é enviado sozinho quando o sinal volta. Recusa do banco aparece como "recusado" |
| Login | Com Supabase configurado, entrada por e-mail e senha (Supabase Auth) e "Esqueci a senha". Modo demonstração continua sem login |
| Hero com vídeo | Vídeo em loop, sem som, atrás do painel, carregado só depois da página (respeita "reduzir movimento" e economia de dados). Desligado até chegar o vídeo real: `scripts/preparar_video.sh` + `VITE_HERO_VIDEO` |
| Deploy | `docs/DEPLOY.md` (passo a passo), CI (`.github/workflows/ci.yml`), GitHub Pages manual (`deploy-pages.yml`), `vercel.json` com CSP e cabeçalhos, `npm run seguranca` (verificador de segredos) |
| Testes | `npm test` (vitest), `pytest`, `npm run e2e` (Playwright: foto → conferir → aprovar → painel; relatórios; PWA sem sinal; celular) |

```bash
npm run build && npx vite preview --port 4173 &   # build de produção (o service worker só existe no build)
npm run e2e                                        # CHROME=/caminho/do/chrome se não for /usr/bin/google-chrome
npm run seguranca                                  # nenhum segredo no código nem no dist/
```

## Próximas fases
5. Publicação (após autorização): ver `docs/DEPLOY.md`.
6. Endpoint/exportações para o site de gestão de obras (`vw_cbuq_por_obra`, `vw_custo_usina_mensal`).
