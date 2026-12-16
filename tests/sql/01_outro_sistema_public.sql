-- Simula o projeto que já existe (site das obras) no schema public, com nomes de tabela iguais aos do app.
-- O teste confere que a instalação isolada não altera nada aqui.
create table public.perfis (id uuid primary key, nome text, email text, admin boolean default false);
create table public.equipamentos (id serial primary key, codigo text, descricao text);
create table public.materiais (id serial primary key, nome text);
create table public.abastecimentos (id serial primary key, litros numeric);
create table public.auditoria (id serial primary key, tabela text);
create table public.clientes_obras (id serial primary key);
insert into public.equipamentos (codigo, descricao) values ('OBRA-01', 'Equipamento da obra');
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.perfis (id, email) values (new.id, new.email); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
