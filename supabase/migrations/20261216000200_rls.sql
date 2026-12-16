-- USINA NIEMAIA – Fase 1 – Segurança (RLS por usina e perfil)
-- Matriz (seção 3 da spec):
--   admin_usina  : tudo na usina
--   apontador    : lança saídas, abastecimentos, horímetros; vê só hoje e 7 dias anteriores; não vê financeiro
--   laboratorio  : traço, produção/insumos; não vê financeiro
--   financeiro   : NFs, preços, receitas, custos
--   gestao_obras : leitura de tudo
--   leitura      : leitura de tudo
-- Ninguém cria conta sozinho: usuarios_usina só é escrito pelo admin (ou service_role).

create or replace function app.tem_perfil(p_usina uuid, p_perfis app.perfil_usuario[])
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1 from public.usuarios_usina u
     where u.user_id = auth.uid() and u.ativo
       and (u.usina_id is null or u.usina_id = p_usina)
       and u.perfil = any (p_perfis))
$$;

create or replace function app.tem_acesso(p_usina uuid)
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.tem_perfil(p_usina, enum_range(null::app.perfil_usuario))
$$;

-- usuário com vínculo ativo em qualquer usina (para cadastros globais)
create or replace function app.usuario_ativo()
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from public.usuarios_usina u where u.user_id = auth.uid() and u.ativo)
$$;

create or replace function app.e_admin_global()
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from public.usuarios_usina u
                  where u.user_id = auth.uid() and u.ativo and u.perfil = 'admin_usina')
$$;

-- admin com vínculo em todas as usinas (usina_id null)
create or replace function app.e_admin_todas()
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from public.usuarios_usina u
                  where u.user_id = auth.uid() and u.ativo and u.perfil = 'admin_usina' and u.usina_id is null)
$$;

-- apontador só enxerga a janela de 8 dias; demais perfis com acesso enxergam tudo
create or replace function app.pode_ver_data(p_usina uuid, p_data date)
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.tem_perfil(p_usina, array['admin_usina','laboratorio','financeiro','gestao_obras','leitura']::app.perfil_usuario[])
      or (app.tem_perfil(p_usina, array['apontador']::app.perfil_usuario[]) and p_data >= current_date - 7)
$$;

grant execute on all functions in schema app to authenticated, service_role;

-- ------------------------------------------------------------ habilita RLS em todas as tabelas
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- ------------------------------------------------------------ políticas geradas por grupo
-- leitura geral (todos os perfis da usina) + escrita por perfis listados
do $$
declare
  r record;
  todos   text := 'array[''admin_usina'',''apontador'',''laboratorio'',''financeiro'',''gestao_obras'',''leitura'']::app.perfil_usuario[]';
  nao_op  text := 'array[''admin_usina'',''financeiro'',''gestao_obras'',''leitura'']::app.perfil_usuario[]';
begin
  for r in select * from (values
      -- tabela,               ler (perfis),  escrever (perfis),                              filtro de data (coluna)
      ('saidas_cbuq',          todos, 'array[''admin_usina'',''apontador'']',                       'data'),
      ('abastecimentos',       todos, 'array[''admin_usina'',''apontador'']',                       'data'),
      ('horimetros',           todos, 'array[''admin_usina'',''apontador'']',                       'data'),
      ('producao_diaria',      todos, 'array[''admin_usina'',''apontador'',''laboratorio'']',       'data'),
      ('consumo_insumos',      todos, 'array[''admin_usina'',''laboratorio'']',                     'data'),
      ('tracos',               todos, 'array[''admin_usina'',''laboratorio'']',                     null),
      ('tracos_componentes',   todos, 'array[''admin_usina'',''laboratorio'']',                     null),
      ('equipamentos',         todos, 'array[''admin_usina'']',                                     null),
      ('tanques',              todos, 'array[''admin_usina'']',                                     null),
      ('planejamento',         todos, 'array[''admin_usina'']',                                     null),
      ('configuracoes',        todos, 'array[''admin_usina'']',                                     null),
      ('estoque_minimo',       todos, 'array[''admin_usina'']',                                     null),
      ('movimentos_estoque',   todos, 'array[''admin_usina'']',                                     null),
      ('arquivos',             todos, 'array[''admin_usina'',''apontador'',''laboratorio'',''financeiro'']', null),
      ('importacoes',          todos, 'array[''admin_usina'',''financeiro'']',                      null),
      ('divergencias_importacao', todos, 'array[''admin_usina'',''financeiro'']',                   null),
      -- financeiro: apontador e laboratório não veem
      ('precos_cliente',       nao_op, 'array[''admin_usina'',''financeiro'']',                     null),
      ('precos_material',      nao_op, 'array[''admin_usina'',''financeiro'']',                     null),
      ('custos_fixos',         nao_op, 'array[''admin_usina'',''financeiro'']',                     null),
      ('conta_cap_cliente',    nao_op, 'array[''admin_usina'',''financeiro'']',                     null),
      ('recebimentos',         nao_op, 'array[''admin_usina'',''financeiro'']',                     null),
      ('entradas_combustivel', nao_op, 'array[''admin_usina'',''financeiro'']',                     null)
    ) as v(tabela, ler, escrever, coluna_data)
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (app.tem_perfil(usina_id, %s)%s)',
      r.tabela || '_sel', r.tabela, r.ler,
      case when r.coluna_data is not null then format(' and app.pode_ver_data(usina_id, %I)', r.coluna_data) else '' end);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (app.tem_perfil(usina_id, %s::app.perfil_usuario[])%s)',
      r.tabela || '_ins', r.tabela, r.escrever,
      case when r.coluna_data is not null then format(' and app.pode_ver_data(usina_id, %I)', r.coluna_data) else '' end);
    execute format(
      'create policy %I on public.%I for update to authenticated using (app.tem_perfil(usina_id, %s::app.perfil_usuario[])%s) with check (app.tem_perfil(usina_id, %s::app.perfil_usuario[]))',
      r.tabela || '_upd', r.tabela, r.escrever,
      case when r.coluna_data is not null then format(' and app.pode_ver_data(usina_id, %I)', r.coluna_data) else '' end,
      r.escrever);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (app.tem_perfil(usina_id, array[''admin_usina'']::app.perfil_usuario[]))',
      r.tabela || '_del', r.tabela);
  end loop;
end $$;

-- apontador não aprova: status 'aprovado' só pelo admin (restritiva, soma-se às permissivas)
create policy saidas_cbuq_aprovacao_ins on public.saidas_cbuq as restrictive for insert to authenticated
  with check (status <> 'aprovado' or app.tem_perfil(usina_id, array['admin_usina']::app.perfil_usuario[]));
create policy saidas_cbuq_aprovacao_upd on public.saidas_cbuq as restrictive for update to authenticated
  using (status <> 'aprovado' or app.tem_perfil(usina_id, array['admin_usina']::app.perfil_usuario[]))
  with check (status <> 'aprovado' or app.tem_perfil(usina_id, array['admin_usina']::app.perfil_usuario[]));

-- ------------------------------------------------------------ usinas
create policy usinas_sel on public.usinas for select to authenticated using (app.tem_acesso(id));
create policy usinas_ins on public.usinas for insert to authenticated with check (app.e_admin_global());
create policy usinas_upd on public.usinas for update to authenticated
  using (app.tem_perfil(id, array['admin_usina']::app.perfil_usuario[]));

-- ------------------------------------------------------------ cadastros globais (usina_id null = todas)
do $$
declare t text;
begin
  foreach t in array array['clientes','materiais','veiculos','apelidos'] loop
    if t = 'materiais' then
      execute format('create policy %I on public.%I for select to authenticated using (app.usuario_ativo())', t||'_sel', t);
    else
      execute format('create policy %I on public.%I for select to authenticated using (usina_id is null and app.usuario_ativo() or usina_id is not null and app.tem_acesso(usina_id))', t||'_sel', t);
    end if;
    execute format('create policy %I on public.%I for insert to authenticated with check (app.e_admin_global())', t||'_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (app.e_admin_global())', t||'_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (app.e_admin_global())', t||'_del', t);
  end loop;
end $$;
-- apelidos também podem ser sugeridos por apontador/financeiro (aprendizado da leitura)
create policy apelidos_ins_operacao on public.apelidos for insert to authenticated with check (app.usuario_ativo() and not confirmado);

-- ------------------------------------------------------------ usuários: só admin gerencia; cada um vê o próprio vínculo
create policy usuarios_usina_sel on public.usuarios_usina for select to authenticated
  using (user_id = auth.uid() or app.tem_perfil(usina_id, array['admin_usina']::app.perfil_usuario[]) or app.e_admin_global() and usina_id is null);
create policy usuarios_usina_ins on public.usuarios_usina for insert to authenticated
  with check (case when usina_id is null then app.e_admin_todas()
                   else app.tem_perfil(usina_id, array['admin_usina']::app.perfil_usuario[]) end);
create policy usuarios_usina_upd on public.usuarios_usina for update to authenticated
  using (app.tem_perfil(usina_id, array['admin_usina']::app.perfil_usuario[]));
create policy usuarios_usina_del on public.usuarios_usina for delete to authenticated
  using (app.tem_perfil(usina_id, array['admin_usina']::app.perfil_usuario[]));

-- ------------------------------------------------------------ auditoria: só admin lê; ninguém escreve direto
create policy auditoria_sel on public.auditoria for select to authenticated
  using (usina_id is not null and app.tem_perfil(usina_id, array['admin_usina']::app.perfil_usuario[]));

-- ------------------------------------------------------------ privilégios
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update, delete on public.auditoria from authenticated;

-- ------------------------------------------------------------ Storage (só existe no Supabase)
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('usina-docs', 'usina-docs', false)
      on conflict (id) do nothing;
    -- caminho obrigatório: <usina_id>/<ano>/<mes>/<arquivo>
    execute $p$create policy usina_docs_sel on storage.objects for select to authenticated
      using (bucket_id = 'usina-docs' and app.tem_acesso(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy usina_docs_ins on storage.objects for insert to authenticated
      with check (bucket_id = 'usina-docs' and app.tem_perfil(((storage.foldername(name))[1])::uuid,
        array['admin_usina','apontador','laboratorio','financeiro']::app.perfil_usuario[]))$p$;
    execute $p$create policy usina_docs_del on storage.objects for delete to authenticated
      using (bucket_id = 'usina-docs' and app.tem_perfil(((storage.foldername(name))[1])::uuid,
        array['admin_usina']::app.perfil_usuario[]))$p$;
  end if;
end $$;
