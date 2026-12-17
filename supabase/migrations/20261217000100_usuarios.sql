-- USINA NIEMAIA – Usuários e permissões pelo app (17/12/2026)

-- Perfil em qualquer usina (cadastros compartilhados, como veículos, não têm usina)
create or replace function app.tem_perfil_algum(p_perfis app.perfil_usuario[])
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from public.usuarios_usina u
                  where u.user_id = auth.uid() and u.ativo and u.perfil = any (p_perfis))
$$;
grant execute on function app.tem_perfil_algum(app.perfil_usuario[]) to authenticated;

-- Apontador pode cadastrar placa nova na hora da expedição (a saída fica vinculada ao veículo)
create policy veiculos_ins_operacao on public.veiculos for insert to authenticated
  with check (app.tem_perfil_algum(array['admin_usina','apontador']::app.perfil_usuario[]));
create policy veiculos_upd_operacao on public.veiculos for update to authenticated
  using (app.tem_perfil_algum(array['admin_usina','apontador']::app.perfil_usuario[]));

-- Vincula ao app uma pessoa que já tem login (mesmo login do site das obras).
-- Só admin da usina (ou admin de todas, para acesso a todas). O e-mail é procurado em auth.users
-- dentro da função, sem expor a lista de usuários ao navegador.
create or replace function public.vincular_usuario(p_email text, p_perfil app.perfil_usuario, p_usina uuid, p_nome text)
returns uuid language plpgsql security definer set search_path = public, app as $$
declare
  v_user uuid;
  v_id uuid;
begin
  if p_usina is null and not app.e_admin_todas() then
    raise exception 'Só um administrador de todas as usinas pode dar acesso a todas.' using errcode = '42501';
  end if;
  if p_usina is not null and not app.tem_perfil(p_usina, array['admin_usina']::app.perfil_usuario[]) then
    raise exception 'Apenas o administrador da usina pode liberar acesso.' using errcode = '42501';
  end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if v_user is null then
    raise exception 'USUARIO_SEM_LOGIN' using errcode = 'P0002';
  end if;
  update public.usuarios_usina set perfil = p_perfil, nome = coalesce(nullif(trim(p_nome), ''), nome), ativo = true
   where user_id = v_user and usina_id is not distinct from p_usina
  returning id into v_id;
  if v_id is null then
    insert into public.usuarios_usina (user_id, usina_id, perfil, nome, email)
    values (v_user, p_usina, p_perfil, coalesce(nullif(trim(p_nome), ''), split_part(p_email, '@', 1)), lower(trim(p_email)))
    returning id into v_id;
  end if;
  return v_id;
end $$;
revoke all on function public.vincular_usuario(text, app.perfil_usuario, uuid, text) from public, anon;
grant execute on function public.vincular_usuario(text, app.perfil_usuario, uuid, text) to authenticated;

-- Último acesso de cada pessoa do app (só para admin)
create or replace function public.ultimos_acessos()
returns table (user_id uuid, ultimo_acesso timestamptz) language sql stable security definer set search_path = public, app as $$
  select u.id, u.last_sign_in_at from auth.users u
   where app.e_admin_global() and exists (select 1 from public.usuarios_usina x where x.user_id = u.id)
$$;
revoke all on function public.ultimos_acessos() from public, anon;
grant execute on function public.ultimos_acessos() to authenticated;
