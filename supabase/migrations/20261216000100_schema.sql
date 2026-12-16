-- USINA NIEMAIA – Fase 1 – Schema base
-- Convenções: snake_case, id uuid, created_at/created_by, usina_id em todo registro operacional.
-- Cadastros compartilhados entre usinas (clientes, materiais, veículos) têm usina_id opcional (null = todas).

create schema if not exists app;
grant usage on schema app to authenticated, service_role;

-- ---------------------------------------------------------------- tipos
create type app.perfil_usuario as enum ('admin_usina','apontador','laboratorio','financeiro','gestao_obras','leitura');
create type app.origem_registro as enum ('manual','foto','pdf','planilha');
create type app.status_registro as enum ('rascunho','conferido','aprovado');
create type app.tipo_movimento as enum ('entrada','saida','ajuste');
create type app.tipo_preco as enum ('usinagem','usinagem_sem_cap','usinagem_aplicacao','aplicacao','transporte');
create type app.tipo_veiculo as enum ('cacamba','bitruck','rodotrem','carreta','comboio','leve','outro');

-- ---------------------------------------------------------------- cadastros
create table public.usinas (
  id uuid primary key default gen_random_uuid(),
  codigo int not null unique,
  sigla text,
  nome text not null,
  cidade text not null,
  uf char(2) not null,
  modelo text,                       -- '[a preencher]' quando não informado
  capacidade_th numeric(8,2) check (capacidade_th is null or capacidade_th > 0),
  latitude numeric(9,6),
  longitude numeric(9,6),
  status text not null default 'cadastrada' check (status in ('cadastrada','operacao','parada','desmobilizada')),
  em_operacao_desde date,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

-- vínculo usuário × usina × perfil (um usuário pode ter perfis diferentes em usinas diferentes)
create table public.usuarios_usina (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  usina_id uuid references public.usinas(id) on delete cascade, -- null = todas as usinas
  perfil app.perfil_usuario not null,
  nome text not null,
  email text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create unique index usuarios_usina_uk on public.usuarios_usina (user_id, coalesce(usina_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table public.configuracoes (
  usina_id uuid primary key references public.usinas(id) on delete cascade,
  peso_min_t numeric(6,2) not null default 5,
  peso_max_t numeric(6,2) not null default 40,
  tolerancia_cap_pp numeric(5,2) not null default 0.30,
  dias_estoque_alerta int not null default 5,
  saldo_min_tanque_l numeric(12,2),            -- [a preencher]
  capacidade_carreta_cap_t numeric(8,2),       -- [a preencher]
  capacidade_carreta_bpf_l numeric(10,2),      -- [a preencher]
  densidade_cbuq_tm3 numeric(6,3) not null default 2.40,
  espessura_padrao_m numeric(6,3) not null default 0.05,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  check (peso_min_t > 0 and peso_max_t > peso_min_t)
);

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,                 -- '#01'...
  razao_social text not null,
  nome_curto text,
  cnpj text,
  cidade text,
  e_niemaia boolean not null default false,
  contrato_t numeric(12,2),
  observacao text,
  usina_id uuid references public.usinas(id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

-- dicionário de apelidos (aprendizado da leitura por foto)
create table public.apelidos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('cliente','placa','motorista','destino','material')),
  texto_lido text not null,
  valor text not null,                          -- código do cliente, placa correta etc.
  confirmado boolean not null default false,
  usina_id uuid references public.usinas(id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tipo, texto_lido)
);

create table public.precos_cliente (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  cliente_id uuid not null references public.clientes(id),
  tipo app.tipo_preco not null default 'usinagem',
  vigencia_inicio date not null,
  vigencia_fim date,
  preco_t numeric(12,2) check (preco_t is null or preco_t >= 0), -- null = [a preencher]
  pendente boolean generated always as (preco_t is null) stored,
  observacao text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  check (vigencia_fim is null or vigencia_fim >= vigencia_inicio),
  unique (usina_id, cliente_id, tipo, vigencia_inicio)
);

create table public.materiais (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,                 -- CAP5070, BPF, BRITA19...
  nome text not null,
  unidade text not null check (unidade in ('t','l','un','sc','balde','kg','m3')),
  densidade numeric(8,4),
  grupo text not null check (grupo in ('betuminoso','agregado','combustivel','aditivo','outro')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table public.precos_material (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  material_id uuid not null references public.materiais(id),
  fornecedor text,
  vigencia_inicio date not null,
  vigencia_fim date,
  preco_un numeric(14,4) check (preco_un is null or preco_un >= 0),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, material_id, vigencia_inicio, fornecedor)
);

create table public.estoque_minimo (
  usina_id uuid not null references public.usinas(id),
  material_id uuid not null references public.materiais(id),
  minimo numeric(14,3),                         -- [a preencher]
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  primary key (usina_id, material_id)
);

create table public.veiculos (
  id uuid primary key default gen_random_uuid(),
  placa text not null unique check (placa ~ '^[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}$'),
  tipo app.tipo_veiculo not null default 'cacamba',
  motorista text,
  empresa text,
  proprio boolean not null default false,
  capacidade_t numeric(6,2),
  usina_id uuid references public.usinas(id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table public.equipamentos (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  codigo text not null,
  descricao text not null,
  proprio boolean not null default true,
  fornecedor text,
  custo_mensal numeric(14,2),
  custo_hora numeric(14,2),
  horimetro_inicial numeric(12,1),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, codigo)
);

create table public.tracos (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  nome text not null,
  faixa text,
  vigencia_inicio date not null,
  vigencia_fim date,
  teor_cap_pct numeric(6,3) not null check (teor_cap_pct > 0 and teor_cap_pct < 15),
  bpf_l_t numeric(8,3),
  diesel_l_t numeric(8,3),
  densidade_massa numeric(6,3),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, nome, vigencia_inicio)
);

create table public.tracos_componentes (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  traco_id uuid not null references public.tracos(id) on delete cascade,
  material_id uuid references public.materiais(id),
  componente text not null,
  pct numeric(7,4) not null check (pct >= 0 and pct <= 100),
  densidade numeric(8,4),
  consumo_t_t numeric(10,6),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (traco_id, componente)
);

-- ---------------------------------------------------------------- arquivos e importações
create table public.arquivos (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  bucket text not null default 'usina-docs',
  caminho text not null,
  tipo_documento text,
  mime text,
  hash_sha256 text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (bucket, caminho)
);

create table public.importacoes (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  arquivo text not null,
  hash_sha256 text,
  tipo text not null,
  registros_lidos int not null default 0,
  aprovados int not null default 0,
  rejeitados int not null default 0,
  relatorio jsonb,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table public.divergencias_importacao (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  importacao_id uuid references public.importacoes(id) on delete cascade,
  codigo text not null,
  severidade text not null check (severidade in ('erro','alerta','info')),
  aba text,
  linha int,
  descricao text not null,
  resolvido boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

-- ---------------------------------------------------------------- operação
create table public.saidas_cbuq (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  data date not null,
  numero_nota text not null,
  placa text,
  motorista text,
  hora_inicial time,
  hora_final time,
  peso_t numeric(8,2) not null check (peso_t > 0 and peso_t <= 60),
  peso_transportado_t numeric(8,2) check (peso_transportado_t is null or peso_transportado_t > 0),
  cliente_id uuid references public.clientes(id),
  destino text,
  obra_destino text,                            -- RUAS, ALÇA, POLO ou outra (cliente NIEMAIA)
  observacao text,
  origem app.origem_registro not null default 'manual',
  arquivo_id uuid references public.arquivos(id),
  importacao_id uuid references public.importacoes(id),
  linha_origem int,
  status app.status_registro not null default 'rascunho',
  aprovado_por uuid,
  aprovado_em timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz,
  updated_by uuid,
  check (hora_final is null or hora_inicial is null or hora_final > hora_inicial),
  unique (usina_id, numero_nota)
);
create index saidas_cbuq_data_idx on public.saidas_cbuq (usina_id, data);
create index saidas_cbuq_cliente_idx on public.saidas_cbuq (cliente_id);

create table public.producao_diaria (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  data date not null,
  horas_trabalhadas numeric(5,2) check (horas_trabalhadas is null or horas_trabalhadas between 0 and 24),
  t_produzidas numeric(10,2) check (t_produzidas is null or t_produzidas >= 0), -- null = calcular das saídas
  qtd_usinada_t numeric(10,2),                  -- informado no controle de insumos
  espurgo_t numeric(10,2) check (espurgo_t is null or espurgo_t >= 0),
  temperatura_media_c numeric(5,1),
  paradas_min int,
  motivo_parada text,
  origem app.origem_registro not null default 'manual',
  importacao_id uuid references public.importacoes(id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, data)
);

create table public.consumo_insumos (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  data date not null,
  material_id uuid not null references public.materiais(id),
  leitura_inicial numeric(14,4),
  leitura_final numeric(14,4),
  consumo numeric(14,4) not null check (consumo >= 0),
  origem app.origem_registro not null default 'manual',
  importacao_id uuid references public.importacoes(id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, data, material_id)
);

create table public.recebimentos (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  data date not null,
  nf text not null,
  fornecedor text not null,
  cnpj_fornecedor text,
  material_id uuid not null references public.materiais(id),
  quantidade numeric(14,4) not null check (quantidade > 0),
  preco_unitario numeric(14,4) check (preco_unitario is null or preco_unitario >= 0),
  valor_produto numeric(14,2),
  frete_total numeric(14,2) default 0,
  transportador text,
  placa text,
  local_carga text,
  tomador text,                                  -- quem compra (NIEMAIA ou cliente que fornece CAP)
  cliente_fornecedor_id uuid references public.clientes(id), -- preenchido quando o CAP é do cliente
  centro_custo text,
  observacao text,
  origem app.origem_registro not null default 'manual',
  arquivo_id uuid references public.arquivos(id),
  importacao_id uuid references public.importacoes(id),
  linha_origem int,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, fornecedor, nf, material_id, data, quantidade)
);

create table public.movimentos_estoque (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  data date not null,
  material_id uuid not null references public.materiais(id),
  tipo app.tipo_movimento not null,
  quantidade numeric(14,4) not null,            -- entrada/saída sempre positiva; ajuste pode ser ±
  custo_unitario numeric(14,4),
  documento text,
  recebimento_id uuid unique references public.recebimentos(id) on delete cascade,
  consumo_id uuid unique references public.consumo_insumos(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  check (tipo = 'ajuste' or quantidade > 0)
);
create index movimentos_estoque_idx on public.movimentos_estoque (usina_id, material_id, data);

create table public.tanques (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  nome text not null,
  material_id uuid not null references public.materiais(id),
  capacidade_l numeric(12,2),
  saldo_inicial_l numeric(12,2) not null default 0,
  data_saldo_inicial date,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, nome)
);

create table public.entradas_combustivel (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  tanque_id uuid not null references public.tanques(id),
  data date not null,
  fornecedor text not null,
  nf text not null,
  litros numeric(12,2) not null check (litros > 0),
  preco_l numeric(10,4) check (preco_l is null or preco_l >= 0),
  origem app.origem_registro not null default 'manual',
  importacao_id uuid references public.importacoes(id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, fornecedor, nf)
);

create table public.abastecimentos (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  tanque_id uuid references public.tanques(id),
  data date not null,
  hora time,
  equipamento_id uuid references public.equipamentos(id),
  equipamento_texto text,                       -- como veio na planilha/ficha
  placa text,
  responsavel text,
  horimetro_hodometro numeric(12,1),
  leitura_bomba_inicial numeric(14,1),
  leitura_bomba_final numeric(14,1),
  litros numeric(10,2) not null check (litros > 0),
  locado boolean,
  abasteceu_acompanhou text,
  destino_obra text,
  origem app.origem_registro not null default 'manual',
  importacao_id uuid references public.importacoes(id),
  linha_origem int,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  check (leitura_bomba_final is null or leitura_bomba_inicial is null or leitura_bomba_final >= leitura_bomba_inicial)
);
create unique index abastecimentos_uk on public.abastecimentos (usina_id, data, coalesce(hora, '00:00'), coalesce(equipamento_texto,''), coalesce(leitura_bomba_inicial, -1));

create table public.horimetros (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  data date not null,
  equipamento_id uuid not null references public.equipamentos(id),
  inicial numeric(12,1),
  final numeric(12,1),
  horas numeric(8,2) generated always as (final - inicial) stored,
  litros_abastecidos numeric(10,2),
  dia_parado boolean not null default false,
  motivo_parada text,
  origem app.origem_registro not null default 'manual',
  importacao_id uuid references public.importacoes(id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  check (final is null or inicial is null or final >= inicial),
  unique (usina_id, data, equipamento_id)
);

create table public.conta_cap_cliente (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  cliente_id uuid not null references public.clientes(id),
  data date not null,
  cap_fornecido_t numeric(10,3) not null check (cap_fornecido_t > 0),
  credito_rs_t numeric(12,2),
  documento text,
  observacao text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, cliente_id, data, documento)
);

create table public.planejamento (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  cliente_id uuid references public.clientes(id),
  orgao text,
  cidade text,
  data date not null,
  previsto_t numeric(10,2) not null check (previsto_t >= 0),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create unique index planejamento_uk on public.planejamento (usina_id, data, coalesce(cliente_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(orgao,''));

create table public.custos_fixos (
  id uuid primary key default gen_random_uuid(),
  usina_id uuid not null references public.usinas(id),
  descricao text not null,
  equipamento_id uuid references public.equipamentos(id),
  valor_mensal numeric(14,2) not null check (valor_mensal >= 0),
  vigencia_inicio date not null,
  vigencia_fim date,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (usina_id, descricao, vigencia_inicio)
);

-- ---------------------------------------------------------------- auditoria
create table public.auditoria (
  id bigserial primary key,
  tabela text not null,
  registro_id uuid,
  usina_id uuid,
  acao text not null check (acao in ('INSERT','UPDATE','DELETE')),
  dados_antes jsonb,
  dados_depois jsonb,
  usuario uuid default auth.uid(),
  quando timestamptz not null default now()
);

create or replace function app.fn_auditoria() returns trigger
language plpgsql security definer set search_path = public, app as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
begin
  insert into public.auditoria (tabela, registro_id, usina_id, acao, dados_antes, dados_depois)
  values (tg_table_name,
          coalesce((v_new->>'id')::uuid, (v_old->>'id')::uuid),
          coalesce((v_new->>'usina_id')::uuid, (v_old->>'usina_id')::uuid),
          tg_op, v_old, v_new);
  return coalesce(new, old);
end $$;

create or replace function app.fn_marca_update() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

create trigger saidas_cbuq_upd before update on public.saidas_cbuq
  for each row execute function app.fn_marca_update();

do $$
declare t text;
begin
  foreach t in array array['saidas_cbuq','producao_diaria','consumo_insumos','recebimentos','movimentos_estoque',
    'entradas_combustivel','abastecimentos','horimetros','conta_cap_cliente','precos_cliente','precos_material',
    'custos_fixos','clientes','veiculos','equipamentos','tracos','usuarios_usina','configuracoes']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function app.fn_auditoria()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------- movimentos automáticos de estoque
-- Recebimento => entrada; consumo => saída. O saldo nunca é digitado (sai da view vw_saldo_estoque).
create or replace function app.fn_mov_recebimento() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if tg_op = 'INSERT' then
    insert into public.movimentos_estoque (usina_id, data, material_id, tipo, quantidade, custo_unitario, documento, recebimento_id)
    values (new.usina_id, new.data, new.material_id, 'entrada', new.quantidade,
            -- material fornecido por cliente não entra no custo médio da NIEMAIA (custo null)
            -- sem valor do produto (nem preço) = custo desconhecido (null), para não puxar a média para baixo
            case when new.cliente_fornecedor_id is null and new.quantidade > 0 then
              (coalesce(nullif(new.valor_produto, 0), new.quantidade * new.preco_unitario) + coalesce(new.frete_total,0)) / new.quantidade end,
            'NF ' || new.nf, new.id);
  elsif tg_op = 'UPDATE' then
    update public.movimentos_estoque
       set data = new.data, material_id = new.material_id, quantidade = new.quantidade,
           custo_unitario = case when new.cliente_fornecedor_id is null then
             (coalesce(nullif(new.valor_produto, 0), new.quantidade * new.preco_unitario) + coalesce(new.frete_total,0)) / new.quantidade end,
           documento = 'NF ' || new.nf
     where recebimento_id = new.id;
  end if;
  return new;
end $$;
create trigger recebimentos_mov after insert or update on public.recebimentos
  for each row execute function app.fn_mov_recebimento();

create or replace function app.fn_mov_consumo() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if tg_op = 'INSERT' and new.consumo > 0 then
    insert into public.movimentos_estoque (usina_id, data, material_id, tipo, quantidade, documento, consumo_id)
    values (new.usina_id, new.data, new.material_id, 'saida', new.consumo, 'Consumo diário', new.id);
  elsif tg_op = 'UPDATE' then
    delete from public.movimentos_estoque where consumo_id = new.id;
    if new.consumo > 0 then
      insert into public.movimentos_estoque (usina_id, data, material_id, tipo, quantidade, documento, consumo_id)
      values (new.usina_id, new.data, new.material_id, 'saida', new.consumo, 'Consumo diário', new.id);
    end if;
  end if;
  return new;
end $$;
create trigger consumo_insumos_mov after insert or update on public.consumo_insumos
  for each row execute function app.fn_mov_consumo();
