-- USINA NIEMAIA – Fase 1 – Regras de cálculo (seção 6) em views.
-- Todas com security_invoker: a RLS de quem consulta vale também na view.
-- Arredondamento: t, %, R$ com 2 casas (apresentação no front formata em pt-BR).

-- saídas que contam para produção/receita
create or replace view public.vw_saidas_validas with (security_invoker = true) as
select s.*,
       c.codigo as cliente_codigo, c.razao_social as cliente_nome, c.e_niemaia,
       case when s.hora_inicial is not null and s.hora_final is not null
            then round(extract(epoch from (s.hora_final - s.hora_inicial)) / 60.0, 0) end as tempo_carga_min
  from public.saidas_cbuq s
  left join public.clientes c on c.id = s.cliente_id
 where s.status = 'aprovado';

-- Produção do dia, produtividade, aproveitamento, tempo de carga, peso médio
create or replace view public.vw_producao_diaria with (security_invoker = true) as
with s as (
  select usina_id, data,
         count(*) as cargas,
         sum(peso_t) as producao_t,
         avg(tempo_carga_min) as tempo_carga_medio_min,
         min(hora_inicial) as primeira_carga, max(hora_final) as ultima_carga
    from public.vw_saidas_validas group by usina_id, data
)
select s.usina_id, s.data, s.cargas,
       round(coalesce(p.t_produzidas, s.producao_t), 2) as producao_t,
       round(s.producao_t / nullif(s.cargas, 0), 2) as peso_medio_carga_t,
       p.horas_trabalhadas,
       round(coalesce(p.t_produzidas, s.producao_t) / nullif(p.horas_trabalhadas, 0), 2) as produtividade_th,
       round(100 * coalesce(p.t_produzidas, s.producao_t) / nullif(p.horas_trabalhadas, 0) / nullif(u.capacidade_th, 0), 2) as aproveitamento_pct,
       round(s.tempo_carga_medio_min, 1) as tempo_carga_medio_min,
       s.primeira_carga, s.ultima_carga,
       round(s.cargas / nullif(extract(epoch from (s.ultima_carga - s.primeira_carga)) / 3600.0, 0), 2) as cargas_por_hora,
       p.qtd_usinada_t, p.espurgo_t,
       round(100 * p.espurgo_t / nullif(p.qtd_usinada_t, 0), 2) as espurgo_pct
  from s
  join public.usinas u on u.id = s.usina_id
  left join public.producao_diaria p on p.usina_id = s.usina_id and p.data = s.data;

create or replace view public.vw_producao_mensal with (security_invoker = true) as
select usina_id, date_trunc('month', data)::date as mes,
       count(*) as cargas,
       round(sum(peso_t), 2) as producao_t,
       round(sum(peso_t) / nullif(count(*), 0), 2) as t_por_carga
  from public.vw_saidas_validas
 group by usina_id, date_trunc('month', data);

create or replace view public.vw_producao_cliente_mes with (security_invoker = true) as
select usina_id, date_trunc('month', data)::date as mes, cliente_id, cliente_codigo, cliente_nome,
       count(*) as cargas, round(sum(peso_t), 2) as producao_t
  from public.vw_saidas_validas
 group by usina_id, date_trunc('month', data), cliente_id, cliente_codigo, cliente_nome;

-- traço vigente numa data
create or replace function public.fn_traco_vigente(p_usina uuid, p_data date)
returns public.tracos language sql stable security invoker as $$
  select t.* from public.tracos t
   where t.usina_id = p_usina and t.vigencia_inicio <= p_data
     and (t.vigencia_fim is null or t.vigencia_fim >= p_data)
   order by t.vigencia_inicio desc limit 1
$$;

-- Taxa de CAP real × traço, espurgo, BPF l/t, agregados t/t
create or replace view public.vw_insumos_diario with (security_invoker = true) as
with ci as (
  select c.usina_id, c.data,
         sum(c.consumo) filter (where m.codigo = 'CAP5070') as cap_t,
         sum(c.consumo) filter (where m.codigo = 'BPF') as bpf_l,
         sum(c.consumo) filter (where m.codigo = 'BRITA19') as brita19_t,
         sum(c.consumo) filter (where m.codigo = 'BRITA12') as brita12_t,
         sum(c.consumo) filter (where m.codigo = 'PO_PEDRA') as po_pedra_t,
         sum(c.consumo) filter (where m.codigo = 'FILLER') as filler_sc
    from public.consumo_insumos c join public.materiais m on m.id = c.material_id
   group by c.usina_id, c.data
)
select ci.usina_id, ci.data,
       coalesce(p.qtd_usinada_t, pd.producao_t) as usinado_t,
       round(ci.cap_t, 4) as consumo_cap_t,
       round(100 * ci.cap_t / nullif(coalesce(p.qtd_usinada_t, pd.producao_t), 0), 2) as taxa_cap_real_pct,
       tv.teor_cap_pct as teor_traco_pct,
       round(100 * ci.cap_t / nullif(coalesce(p.qtd_usinada_t, pd.producao_t), 0) - tv.teor_cap_pct, 2) as desvio_taxa_pp,
       abs(100 * ci.cap_t / nullif(coalesce(p.qtd_usinada_t, pd.producao_t), 0) - tv.teor_cap_pct) > cfg.tolerancia_cap_pp as fora_tolerancia,
       p.espurgo_t,
       round(100 * p.espurgo_t / nullif(p.qtd_usinada_t, 0), 2) as espurgo_pct,
       round(ci.bpf_l, 0) as consumo_bpf_l,
       round(ci.bpf_l / nullif(coalesce(p.qtd_usinada_t, pd.producao_t), 0), 2) as bpf_l_t,
       tv.bpf_l_t as bpf_traco_l_t,
       round(ci.brita19_t / nullif(coalesce(p.qtd_usinada_t, pd.producao_t), 0), 3) as brita19_t_t,
       round(ci.brita12_t / nullif(coalesce(p.qtd_usinada_t, pd.producao_t), 0), 3) as brita12_t_t,
       round(ci.po_pedra_t / nullif(coalesce(p.qtd_usinada_t, pd.producao_t), 0), 3) as po_pedra_t_t
  from ci
  left join public.producao_diaria p on p.usina_id = ci.usina_id and p.data = ci.data
  left join public.vw_producao_diaria pd on pd.usina_id = ci.usina_id and pd.data = ci.data
  left join public.configuracoes cfg on cfg.usina_id = ci.usina_id
  left join lateral public.fn_traco_vigente(ci.usina_id, ci.data) tv on true;

-- Estoque físico-financeiro: saldo = entradas − saídas ± ajustes; custo médio ponderado das entradas
create or replace view public.vw_saldo_estoque with (security_invoker = true) as
select m.usina_id, m.material_id, mt.codigo, mt.nome, mt.unidade,
       round(sum(m.quantidade) filter (where m.tipo = 'entrada'), 3) as entradas,
       round(sum(m.quantidade) filter (where m.tipo = 'saida'), 3) as saidas,
       round(coalesce(sum(m.quantidade) filter (where m.tipo = 'ajuste'), 0), 3) as ajustes,
       round(coalesce(sum(m.quantidade) filter (where m.tipo = 'entrada'), 0)
           - coalesce(sum(m.quantidade) filter (where m.tipo = 'saida'), 0)
           + coalesce(sum(m.quantidade) filter (where m.tipo = 'ajuste'), 0), 3) as saldo,
       round(sum(m.quantidade * m.custo_unitario) filter (where m.tipo = 'entrada' and m.custo_unitario is not null)
             / nullif(sum(m.quantidade) filter (where m.tipo = 'entrada' and m.custo_unitario is not null), 0), 4) as custo_medio,
       em.minimo as estoque_minimo
  from public.movimentos_estoque m
  join public.materiais mt on mt.id = m.material_id
  left join public.estoque_minimo em on em.usina_id = m.usina_id and em.material_id = m.material_id
 group by m.usina_id, m.material_id, mt.codigo, mt.nome, mt.unidade, em.minimo;

-- Dias de estoque = saldo ÷ consumo médio dos últimos 7 dias com consumo
create or replace view public.vw_dias_estoque with (security_invoker = true) as
select e.*, round(e.saldo * e.custo_medio, 2) as valor_estoque,
       c.consumo_medio_7d,
       round(greatest(e.saldo, 0) / nullif(c.consumo_medio_7d, 0), 1) as dias_estoque,
       (e.estoque_minimo is not null and e.saldo < e.estoque_minimo) as abaixo_minimo
  from public.vw_saldo_estoque e
  left join lateral (
    select avg(x.consumo) as consumo_medio_7d from (
      select ci.consumo from public.consumo_insumos ci
       where ci.usina_id = e.usina_id and ci.material_id = e.material_id and ci.consumo > 0
       order by ci.data desc limit 7) x
  ) c on true;

-- Saldo do tanque = saldo inicial + entradas − abastecimentos
create or replace view public.vw_saldo_tanque with (security_invoker = true) as
select t.usina_id, t.id as tanque_id, t.nome, t.capacidade_l,
       t.saldo_inicial_l,
       coalesce((select sum(e.litros) from public.entradas_combustivel e where e.tanque_id = t.id), 0) as entradas_l,
       coalesce((select sum(a.litros) from public.abastecimentos a where a.tanque_id = t.id), 0) as saidas_l,
       t.saldo_inicial_l
         + coalesce((select sum(e.litros) from public.entradas_combustivel e where e.tanque_id = t.id), 0)
         - coalesce((select sum(a.litros) from public.abastecimentos a where a.tanque_id = t.id), 0) as saldo_l
  from public.tanques t;

-- Taxa média de CAP da usina (consumo CAP ÷ usinado, todo o período com leitura)
create or replace view public.vw_taxa_cap_media with (security_invoker = true) as
select usina_id,
       round(sum(consumo_cap_t), 3) as consumo_cap_t,
       round(sum(usinado_t) filter (where consumo_cap_t is not null), 2) as usinado_t,
       round(100 * sum(consumo_cap_t) / nullif(sum(usinado_t) filter (where consumo_cap_t is not null), 0), 2) as taxa_media_pct
  from public.vw_insumos_diario group by usina_id;

-- Saldo de CAP do cliente = CAP fornecido − (t do cliente × taxa média)
-- taxa_regra_pct: taxa usada na planilha C.C CSR (4,76%) até o Felipe confirmar a regra comercial
create or replace view public.vw_saldo_cap_cliente with (security_invoker = true) as
with forn as (
  select usina_id, cliente_id, sum(cap_fornecido_t) as cap_fornecido_t,
         sum(cap_fornecido_t * coalesce(credito_rs_t, 0)) as credito_rs
    from public.conta_cap_cliente group by usina_id, cliente_id
), prod as (
  select usina_id, cliente_id, sum(peso_t) as cbuq_t
    from public.vw_saidas_validas group by usina_id, cliente_id
)
select f.usina_id, f.cliente_id, c.codigo, c.razao_social,
       round(p.cbuq_t, 2) as cbuq_cliente_t,
       tm.taxa_media_pct,
       round(p.cbuq_t * tm.taxa_media_pct / 100, 2) as cap_consumido_t,
       round(f.cap_fornecido_t, 2) as cap_fornecido_t,
       round(f.cap_fornecido_t - p.cbuq_t * tm.taxa_media_pct / 100, 2) as saldo_cap_t,
       round(f.credito_rs, 2) as credito_rs
  from forn f
  join public.clientes c on c.id = f.cliente_id
  left join prod p on p.usina_id = f.usina_id and p.cliente_id = f.cliente_id
  left join public.vw_taxa_cap_media tm on tm.usina_id = f.usina_id;

-- Receita = Σ (t por cliente × preço vigente na data). Prioridade de tipo: usinagem > usinagem_sem_cap > outros
create or replace view public.vw_receita_saida with (security_invoker = true) as
select s.id as saida_id, s.usina_id, s.data, s.cliente_id, s.cliente_codigo, s.cliente_nome, s.peso_t,
       pr.preco_t, pr.tipo as tipo_preco,
       s.peso_t * pr.preco_t as receita_rs,  -- sem arredondar por carga; arredonda no total
       pr.preco_t is null as sem_preco
  from public.vw_saidas_validas s
  left join lateral (
    select p.preco_t, p.tipo from public.precos_cliente p
     where p.usina_id = s.usina_id and p.cliente_id = s.cliente_id
       and p.vigencia_inicio <= s.data and (p.vigencia_fim is null or p.vigencia_fim >= s.data)
       and p.preco_t is not null
     order by case p.tipo when 'usinagem' then 1 when 'usinagem_sem_cap' then 2 else 3 end, p.vigencia_inicio desc
     limit 1) pr on true;

create or replace view public.vw_receita_mensal with (security_invoker = true) as
select usina_id, date_trunc('month', data)::date as mes, cliente_id, cliente_codigo, cliente_nome,
       round(sum(peso_t), 2) as producao_t,
       round(sum(receita_rs), 2) as receita_rs,
       round(sum(peso_t) filter (where sem_preco), 2) as t_sem_preco
  from public.vw_receita_saida
 group by usina_id, date_trunc('month', data), cliente_id, cliente_codigo, cliente_nome;

-- Custo mensal da usina: insumos (consumo × custo médio) + diesel da usina + equipamentos + fixos
create or replace view public.vw_custo_usina_mensal with (security_invoker = true) as
with meses as (
  select usina_id, mes, producao_t from public.vw_producao_mensal
), insumos as (
  select ci.usina_id, date_trunc('month', ci.data)::date as mes,
         sum(ci.consumo * e.custo_medio) as custo_insumos_rs
    from public.consumo_insumos ci
    join public.vw_saldo_estoque e on e.usina_id = ci.usina_id and e.material_id = ci.material_id
   group by ci.usina_id, date_trunc('month', ci.data)
), cap_mes as (           -- taxa real de CAP do mês (consumo ÷ usinado)
  select usina_id, date_trunc('month', data)::date as mes,
         sum(consumo_cap_t) / nullif(sum(usinado_t) filter (where consumo_cap_t is not null), 0) as taxa
    from public.vw_insumos_diario group by usina_id, date_trunc('month', data)
), clientes_cap as (       -- clientes que fornecem o próprio CAP (NF com tomador cliente ou conta corrente)
  select distinct r.usina_id, r.cliente_fornecedor_id as cliente_id
    from public.recebimentos r join public.materiais m on m.id = r.material_id
   where m.codigo = 'CAP5070' and r.cliente_fornecedor_id is not null
  union
  select distinct usina_id, cliente_id from public.conta_cap_cliente
), deducao_cap as (       -- CAP do cliente consumido = t do cliente × taxa do mês, valorado ao custo médio do CAP
  select s.usina_id, date_trunc('month', s.data)::date as mes,
         sum(s.peso_t) * max(cm.taxa) as cap_cliente_t,
         sum(s.peso_t) * max(cm.taxa) * max(e.custo_medio) as deducao_rs
    from public.vw_saidas_validas s
    join clientes_cap cc on cc.usina_id = s.usina_id and cc.cliente_id = s.cliente_id
    join cap_mes cm on cm.usina_id = s.usina_id and cm.mes = date_trunc('month', s.data)::date
    join public.vw_saldo_estoque e on e.usina_id = s.usina_id and e.codigo = 'CAP5070'
   group by s.usina_id, date_trunc('month', s.data)
), preco_diesel as (
  select usina_id, sum(litros * preco_l) / nullif(sum(litros), 0) as preco_medio_l
    from public.entradas_combustivel where preco_l is not null group by usina_id
), diesel as (
  select a.usina_id, date_trunc('month', a.data)::date as mes, sum(a.litros) as litros
    from public.abastecimentos a
   where a.destino_obra is null or a.destino_obra ilike '%usina%'
   group by a.usina_id, date_trunc('month', a.data)
), inicio as (          -- início da operação da usina (1ª saída válida): custos mensais do 1º mês são proporcionais
  select usina_id, min(data) as inicio from public.vw_saidas_validas group by usina_id
), fator as (
  select m.usina_id, m.mes,
         least(1, greatest(0, ((m.mes + interval '1 month')::date - greatest(m.mes, coalesce(ii.inicio, m.mes)))::numeric
               / ((m.mes + interval '1 month')::date - m.mes))) as fator
    from meses m left join inicio ii on ii.usina_id = m.usina_id
), equip as (
  select usina_id, sum(coalesce(custo_mensal, 0)) as custo_equip_rs
    from public.equipamentos where ativo group by usina_id
), fixos as (
  select m.usina_id, m.mes, sum(f.valor_mensal) as custo_fixo_rs
    from meses m join public.custos_fixos f on f.usina_id = m.usina_id
     and f.vigencia_inicio <= (m.mes + interval '1 month - 1 day')::date
     and (f.vigencia_fim is null or f.vigencia_fim >= m.mes)
   group by m.usina_id, m.mes
)
select m.usina_id, m.mes, m.producao_t,
       round(coalesce(i.custo_insumos_rs, 0) - coalesce(dc.deducao_rs, 0), 2) as custo_insumos_rs,
       round(coalesce(dc.cap_cliente_t, 0), 2) as cap_cliente_t,
       round(coalesce(dc.deducao_rs, 0), 2) as deducao_cap_cliente_rs,
       round(coalesce(d.litros, 0), 0) as diesel_usina_l,
       round(coalesce(d.litros * pd.preco_medio_l, 0), 2) as custo_diesel_rs,
       round(ft.fator, 4) as fator_mes,
       round(coalesce(eq.custo_equip_rs, 0) * ft.fator, 2) as custo_equipamentos_rs,
       round(coalesce(fx.custo_fixo_rs, 0) * ft.fator, 2) as custo_fixos_rs,
       round(coalesce(i.custo_insumos_rs, 0) - coalesce(dc.deducao_rs, 0) + coalesce(d.litros * pd.preco_medio_l, 0)
             + (coalesce(eq.custo_equip_rs, 0) + coalesce(fx.custo_fixo_rs, 0)) * ft.fator, 2) as custo_total_rs,
       round((coalesce(i.custo_insumos_rs, 0) - coalesce(dc.deducao_rs, 0) + coalesce(d.litros * pd.preco_medio_l, 0)
             + (coalesce(eq.custo_equip_rs, 0) + coalesce(fx.custo_fixo_rs, 0)) * ft.fator) / nullif(m.producao_t, 0), 2) as custo_rs_t,
       round((coalesce(i.custo_insumos_rs, 0) - coalesce(dc.deducao_rs, 0)) / nullif(m.producao_t, 0), 2) as custo_insumos_rs_t
  from meses m
  left join insumos i on i.usina_id = m.usina_id and i.mes = m.mes
  left join diesel d on d.usina_id = m.usina_id and d.mes = m.mes
  left join preco_diesel pd on pd.usina_id = m.usina_id
  left join equip eq on eq.usina_id = m.usina_id
  left join fixos fx on fx.usina_id = m.usina_id and fx.mes = m.mes
  left join fator ft on ft.usina_id = m.usina_id and ft.mes = m.mes
  left join deducao_cap dc on dc.usina_id = m.usina_id and dc.mes = m.mes;

create or replace view public.vw_margem_mensal with (security_invoker = true) as
select c.usina_id, c.mes, c.producao_t,
       r.receita_rs, r.t_sem_preco, c.custo_total_rs,
       -- margem só quando todo o mês tem preço; senão fica nula e t_sem_preco mostra o que falta
       case when coalesce(r.t_sem_preco, 0) = 0 then round(r.receita_rs - c.custo_total_rs, 2) end as margem_rs,
       case when coalesce(r.t_sem_preco, 0) = 0 then round(100 * (r.receita_rs - c.custo_total_rs) / nullif(r.receita_rs, 0), 2) end as margem_pct,
       coalesce(r.t_sem_preco, 0) > 0 as receita_incompleta
  from public.vw_custo_usina_mensal c
  left join (select usina_id, mes, sum(receita_rs) as receita_rs, sum(t_sem_preco) as t_sem_preco
               from public.vw_receita_mensal group by usina_id, mes) r
    on r.usina_id = c.usina_id and r.mes = c.mes;

-- CBUQ expedido por obra NIEMAIA (integração com o site de gestão de obras – fase 6)
create or replace view public.vw_cbuq_por_obra with (security_invoker = true) as
select usina_id, data, coalesce(obra_destino, '[a definir]') as obra, cliente_codigo, cliente_nome,
       count(*) as cargas, round(sum(peso_t), 2) as cbuq_t
  from public.vw_saidas_validas
 where e_niemaia
 group by usina_id, data, coalesce(obra_destino, '[a definir]'), cliente_codigo, cliente_nome;

-- Previsto × produzido
create or replace view public.vw_previsto_produzido with (security_invoker = true) as
select p.usina_id, p.data, p.cliente_id, sum(p.previsto_t) as previsto_t,
       coalesce((select sum(s.peso_t) from public.vw_saidas_validas s
                  where s.usina_id = p.usina_id and s.data = p.data
                    and s.cliente_id is not distinct from p.cliente_id), 0) as produzido_t
  from public.planejamento p
 group by p.usina_id, p.data, p.cliente_id;

-- Necessidade de suprimentos (CAP e BPF) por t a usinar
create or replace function public.fn_necessidade_suprimentos(p_usina uuid, p_t_usinar numeric, p_data date default current_date)
returns table (material text, quantidade numeric, unidade text, capacidade_carreta numeric, carretas numeric)
language sql stable security invoker as $$
  select 'CAP 50/70', round(p_t_usinar * tv.teor_cap_pct / 100, 2), 't', cfg.capacidade_carreta_cap_t,
         ceil(p_t_usinar * tv.teor_cap_pct / 100 / nullif(cfg.capacidade_carreta_cap_t, 0))
    from public.configuracoes cfg, public.fn_traco_vigente(p_usina, p_data) tv where cfg.usina_id = p_usina
  union all
  select 'BPF', round(p_t_usinar * tv.bpf_l_t, 0), 'l', cfg.capacidade_carreta_bpf_l,
         ceil(p_t_usinar * tv.bpf_l_t / nullif(cfg.capacidade_carreta_bpf_l, 0))
    from public.configuracoes cfg, public.fn_traco_vigente(p_usina, p_data) tv where cfg.usina_id = p_usina
$$;

-- Validações de saídas (nota repetida/salto, peso fora da faixa) – base para alertas da fase 4
create or replace view public.vw_validacao_saidas with (security_invoker = true) as
select s.id, s.usina_id, s.data, s.numero_nota, s.placa, s.peso_t, s.status,
       (s.peso_t < cfg.peso_min_t or s.peso_t > cfg.peso_max_t) as peso_fora_faixa,
       case when s.numero_nota ~ '^[0-9]+$' then
         s.numero_nota::int - lag(case when s.numero_nota ~ '^[0-9]+$' then s.numero_nota::int end)
           over (partition by s.usina_id order by case when s.numero_nota ~ '^[0-9]+$' then s.numero_nota::int end) end as salto_nota,
       (s.placa is not null and not exists (select 1 from public.veiculos v where replace(v.placa,'-','') = replace(s.placa,'-',''))) as placa_sem_cadastro
  from public.saidas_cbuq s
  left join public.configuracoes cfg on cfg.usina_id = s.usina_id;

grant select on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
