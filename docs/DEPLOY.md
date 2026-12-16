# Deploy – passo a passo (Fase 5)

Nada disto foi executado. Cada passo cria conta, projeto ou publicação e precisa da autorização do Eng. Felipe / Nilo.
Ordem: **1 banco → 2 funções → 3 usuários → 4 front → 5 conferência**.

## 0. Antes de começar

| Item | Para quê | Observação |
|---|---|---|
| Repositório GitHub **privado** | código + CI (`.github/workflows/ci.yml`) | o CI roda testes e o verificador de segredos a cada push |
| Projeto Supabase **novo** | banco, login, arquivos, Edge Functions | começar no plano gratuito; conferir limites atuais em supabase.com/pricing |
| Chave da API Anthropic | leitura de fichas e NFs (`ler-ficha`, `ler-nf`) | cobrada por uso; fica **só** em `supabase secrets` |
| Hospedagem do front | site do app | ver tabela abaixo |

Hospedagem do front (confirmar condições antes de escolher):

| Opção | Prós | Contras / risco |
|---|---|---|
| GitHub Pages (workflow `deploy-pages.yml`, manual) | mesmo lugar do código, sem conta extra | Pages em repositório **privado** depende do plano pago do GitHub; sem cabeçalhos de segurança customizados |
| Vercel (`vercel.json` pronto) | cabeçalhos de segurança (CSP), rotas do app, deploy por push | o plano Hobby tem restrição de uso comercial na política de uso justo da Vercel: para app da empresa, avaliar plano Pro |

Recomendação: **Vercel**, pelos cabeçalhos de segurança, se o plano for aprovado. Fontes para conferir: docs.github.com (GitHub's plans) e vercel.com/docs/limits/fair-use-guidelines.

## 1. Banco (Supabase)

```bash
npm i -g supabase                      # ou: brew install supabase/tap/supabase
supabase login
supabase link --project-ref <ref-do-projeto>
supabase db push                       # aplica supabase/migrations/* (schema, RLS, views, fases 3 e 4)
psql "<connection string do projeto>" -v ON_ERROR_STOP=1 -f supabase/seed.sql
python scripts/import_uaq.py "data/raw/CONTROLE DE USINA - UAQ.002.xlsx" --saida out --ficha data/ficha_2026-12-16.csv
psql "<connection string do projeto>" -v ON_ERROR_STOP=1 -f out/import_uaq.sql
```

Conferir no SQL Editor: `select count(*), sum(peso_t) from saidas_cbuq;` → **1.333 cargas / 25.483,47 t** (+ a ficha de 16/12 se importada).
Em Authentication → URL Configuration, colocar a URL final do site em *Site URL* e *Redirect URLs* (link de nova senha).

## 2. Edge Functions (leitura por foto/PDF)

```bash
supabase secrets set ANTHROPIC_API_KEY=<chave>   # digitar no terminal; nunca em arquivo versionado
supabase functions deploy ler-ficha
supabase functions deploy ler-nf
```

Opcional: `ANTHROPIC_MODEL` e `ANTHROPIC_MODEL_FALLBACK` (padrões no código).

## 3. Usuários

1. Authentication → Users → *Invite user* (e-mail de cada pessoa). Ninguém se cadastra sozinho.
2. Vincular perfil e usina em `usuarios_usina` (admin_usina para o Felipe; apontador; leitura para diretoria).
3. Testar com um apontador: não deve ver Financeiro nem outra usina (RLS).

## 4. Front

Variáveis (Vercel → Settings → Environment Variables; ou GitHub → Settings → Secrets → Actions):

| Variável | Valor |
|---|---|
| `VITE_SUPABASE_URL` | URL do projeto (Settings → API) |
| `VITE_SUPABASE_ANON_KEY` | chave **anon/publishable** (pública; a RLS protege). **Nunca** a service_role |
| `VITE_BASE` | Vercel: `/` · GitHub Pages: `/<nome-do-repo>/` (o workflow já preenche) |
| `VITE_HERO_VIDEO` | opcional, ex.: `media/usina-hero` (ver `scripts/preparar_video.sh`) |

- **Vercel:** importar o repositório; framework Vite; o `vercel.json` já define build, rotas e cabeçalhos.
- **GitHub Pages:** Settings → Pages → Source = GitHub Actions; Actions → *Deploy Pages* → *Run workflow*.

O build roda `npm run seguranca`, que falha se encontrar chave da Anthropic, service_role, token do GitHub, senha de banco, `.env` ou `.xlsx` no código ou no `dist/`.

## 5. Conferência depois do deploy (critérios de aceite da spec)

| # | Teste | Como |
|---|---|---|
| 1 | Felipe entra, escolhe a usina e vê o painel do dia | login → painel |
| 2 | Foto da ficha → 20 cargas conferidas e aprovadas em < 1 min | Expedição → Enviar foto |
| 3 | NF de CAP em PDF entra no estoque com custo atualizado | Recebimentos → Enviar NF |
| 4 | Totais da UAQ.002 batem | 1.333 cargas / 25.483,47 t |
| 5 | Receita, custo e margem sem erro de fórmula | Financeiro / Relatórios → Custo mensal |
| 6 | CBUQ por obra e custo mensal em Excel/CSV | Relatórios → CBUQ por obra / Custo mensal → Excel |
| 7 | Nenhum segredo no front | `npm run seguranca` + ver código-fonte da página |
| — | App abre sem sinal e lança na fila | celular em modo avião → lançar carga → religar → "na fila" some |

## Voltar atrás

- Front: Vercel → Deployments → *Promote* a versão anterior; Pages → rodar o workflow num commit anterior.
- Banco: migrations são aditivas; antes de qualquer migration nova, fazer backup (Database → Backups).
