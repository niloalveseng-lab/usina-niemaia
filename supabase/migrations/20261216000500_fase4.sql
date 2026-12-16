-- Fase 4: custo do traço, conta de CAP pelas NFs, previsto × produzido mensal e alertas automáticos

-- Custo do traço por tonelada: consumo t/t × custo médio do estoque (e × preço de cadastro vigente, para comparar)
create or replace view public.vw_custo_traco with (security_invoker = true) as
select t.usina_id, t.id as traco_id, t.nome as traco, c.componente, m.codigo, c.pct, c.consumo_t_t,
       e.custo_medio,
       pm.preco_un as preco_cadastro,
       round(c.consumo_t_t * e.custo_medio, 2) as custo_rs_t_medio,
       round(c.consumo_t_t * pm.preco_un, 2) as custo_rs_t_cadastro
  from public.tracos t
  join public.tracos_componentes c on c.traco_id = t.id
  left join public.materiais m on m.id = c.material_id
  left join public.vw_saldo_estoque e on e.usina_id = t.usina_id and e.material_id = c.material_id
  left join lateral (
    select p.preco_un from public.precos_material p
     where p.usina_id = t.usina_id and p.material_id = c.material_id and p.vigencia_inicio <= current_date
       and (p.vigencia_fim is null or p.vigencia_fim >= current_date)
     order by p.vigencia_inicio desc limit 1) pm on true;

-- Saldo de CAP do cliente pelas NFs com tomador = cliente (alternativa à conta corrente da planilha)
create or replace view public.vw_saldo_cap_cliente_nf with (security_invoker = true) as
with forn as (
  select r.usina_id, r.cliente_fornecedor_id as cliente_id, count(*) as nfs, sum(r.quantidade) as cap_fornecido_t
    from public.recebimentos r join public.materiais m on m.id = r.material_id
   where m.codigo = 'CAP5070' and r.cliente_fornecedor_id is not null
   group by r.usina_id, r.cliente_fornecedor_id
), prod as (
  select usina_id, cliente_id, sum(peso_t) as cbuq_t from public.vw_saidas_validas group by usina_id, cliente_id
)
select f.usina_id, f.cliente_id, c.codigo, c.razao_social, f.nfs,
       round(coalesce(p.cbuq_t, 0), 2) as cbuq_cliente_t, tm.taxa_media_pct,
       round(coalesce(p.cbuq_t, 0) * tm.taxa_media_pct / 100, 2) as cap_consumido_t,
       round(f.cap_fornecido_t, 2) as cap_fornecido_t,
       round(f.cap_fornecido_t - coalesce(p.cbuq_t, 0) * tm.taxa_media_pct / 100, 2) as saldo_cap_t
  from forn f
  join public.clientes c on c.id = f.cliente_id
  left join prod p on p.usina_id = f.usina_id and p.cliente_id = f.cliente_id
  left join public.vw_taxa_cap_media tm on tm.usina_id = f.usina_id;

-- Previsto × produzido por mês e cliente (o planejamento da planilha é mensal)
create or replace view public.vw_previsto_produzido_mensal with (security_invoker = true) as
with prev as (
  select usina_id, date_trunc('month', data)::date as mes, cliente_id, sum(previsto_t) as previsto_t
    from public.planejamento group by 1, 2, 3
), prod as (
  select usina_id, date_trunc('month', data)::date as mes, cliente_id, sum(peso_t) as produzido_t
    from public.vw_saidas_validas group by 1, 2, 3
)
select coalesce(a.usina_id, b.usina_id) as usina_id, coalesce(a.mes, b.mes) as mes, coalesce(a.cliente_id, b.cliente_id) as cliente_id,
       c.codigo, c.razao_social, round(a.previsto_t, 2) as previsto_t, round(coalesce(b.produzido_t, 0), 2) as produzido_t,
       round(100 * coalesce(b.produzido_t, 0) / nullif(a.previsto_t, 0), 1) as atendimento_pct
  from prev a
  full join prod b on b.usina_id = a.usina_id and b.mes = a.mes and b.cliente_id is not distinct from a.cliente_id
  left join public.clientes c on c.id = coalesce(a.cliente_id, b.cliente_id);

-- Alertas automáticos (seção 10 da especificação). Aparecem no sino do app e no resumo diário.
create or replace view public.vw_alertas with (security_invoker = true) as
-- taxa de CAP do dia fora da tolerância do traço
select i.usina_id, i.data, 'taxa_cap'::text as tipo, 'alerta'::text as severidade,
       format('Taxa de CAP %s%% × traço %s%% (desvio %s p.p.)', i.taxa_cap_real_pct, i.teor_traco_pct, i.desvio_taxa_pp) as mensagem
  from public.vw_insumos_diario i where i.fora_tolerancia
union all
-- estoque abaixo de N dias ou negativo
select e.usina_id, current_date, 'estoque', case when e.saldo < 0 then 'erro' else 'alerta' end,
       case when e.saldo < 0 then format('%s com saldo negativo (%s %s): falta NF ou inventário', e.nome, e.saldo, e.unidade)
            else format('%s: %s dias de estoque (mínimo %s)', e.nome, e.dias_estoque, cfg.dias_estoque_alerta) end
  from public.vw_dias_estoque e join public.configuracoes cfg on cfg.usina_id = e.usina_id
 where e.codigo in ('CAP5070','BPF','BRITA19','BRITA12','PO_PEDRA','FILLER')
   and (e.saldo < 0 or e.dias_estoque < cfg.dias_estoque_alerta)
union all
-- saldo do tanque abaixo do mínimo
select t.usina_id, current_date, 'tanque', 'alerta', format('Tanque de diesel com %s l (mínimo %s l)', t.saldo_l, cfg.saldo_min_tanque_l)
  from public.vw_saldo_tanque t join public.configuracoes cfg on cfg.usina_id = t.usina_id
 where cfg.saldo_min_tanque_l is not null and t.saldo_l < cfg.saldo_min_tanque_l
union all
-- carga com peso fora da faixa
select s.usina_id, s.data, 'peso', 'alerta', format('Nota %s com %s t (faixa %s–%s t)', s.numero_nota, s.peso_t, cfg.peso_min_t, cfg.peso_max_t)
  from public.saidas_cbuq s join public.configuracoes cfg on cfg.usina_id = s.usina_id
 where s.status <> 'rascunho' and (s.peso_t < cfg.peso_min_t or s.peso_t > cfg.peso_max_t)
union all
-- nota fora de sequência (salto) no mesmo dia
select x.usina_id, x.data, 'nota_sequencia', 'alerta', format('Salto de numeração: nota %s depois da %s', x.numero_nota, x.anterior)
  from (select s.usina_id, s.data, s.numero_nota,
               lag(s.numero_nota) over (partition by s.usina_id, s.data order by s.numero_nota::bigint) as anterior
          from public.saidas_cbuq s where s.numero_nota ~ '^\d+$' and s.status <> 'rascunho') x
 where x.anterior is not null and x.numero_nota::bigint - x.anterior::bigint > 1
union all
-- saldo de CAP do cliente negativo (pelas NFs)
select n.usina_id, current_date, 'saldo_cap_cliente', 'erro',
       format('%s: saldo de CAP %s t (fornecido %s t − consumido %s t)', n.razao_social, n.saldo_cap_t, n.cap_fornecido_t, n.cap_consumido_t)
  from public.vw_saldo_cap_cliente_nf n where n.saldo_cap_t < 0
union all
-- dia útil (seg–sáb) sem lançamento de produção entre a 1ª e a última saída
select u.usina_id, d::date, 'dia_sem_lancamento', 'info', 'Dia útil sem saída de CBUQ lançada'
  from (select usina_id, min(data) as ini, max(data) as fim from public.vw_saidas_validas group by usina_id) u
  cross join lateral generate_series(u.ini, u.fim, interval '1 day') d
 where extract(isodow from d) < 7
   and not exists (select 1 from public.vw_saidas_validas s where s.usina_id = u.usina_id and s.data = d::date);
