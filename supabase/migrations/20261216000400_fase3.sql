-- Fase 3: estoque diário, combustível e equipamentos (views com security_invoker → RLS de quem consulta)

-- Curva de saldo por material e dia (entradas − saídas ± ajustes, acumulado)
create or replace view public.vw_estoque_diario with (security_invoker = true) as
with d as (
  select m.usina_id, m.material_id, m.data,
         sum(m.quantidade) filter (where m.tipo = 'entrada') as entradas,
         sum(m.quantidade) filter (where m.tipo = 'saida')   as saidas,
         sum(m.quantidade) filter (where m.tipo = 'ajuste')  as ajustes
    from public.movimentos_estoque m
   group by m.usina_id, m.material_id, m.data
)
select d.usina_id, d.material_id, mt.codigo, d.data,
       round(coalesce(d.entradas, 0), 3) as entradas,
       round(coalesce(d.saidas, 0), 3)   as saidas,
       round(coalesce(d.ajustes, 0), 3)  as ajustes,
       round(sum(coalesce(d.entradas, 0) - coalesce(d.saidas, 0) + coalesce(d.ajustes, 0))
             over (partition by d.usina_id, d.material_id order by d.data), 3) as saldo
  from d join public.materiais mt on mt.id = d.material_id;

-- Conferência da bomba: (final − inicial) × litros lançados
create or replace view public.vw_abastecimento_conferencia with (security_invoker = true) as
select a.*,
       a.leitura_bomba_final - a.leitura_bomba_inicial as litros_bomba,
       round(a.leitura_bomba_final - a.leitura_bomba_inicial - a.litros, 1) as diferenca_l,
       (a.leitura_bomba_final is not null and a.leitura_bomba_inicial is not null
        and abs(a.leitura_bomba_final - a.leitura_bomba_inicial - a.litros) > 0.5) as divergente
  from public.abastecimentos a;

-- Preço médio ponderado do diesel por usina (NFs de entrada)
create or replace view public.vw_preco_medio_diesel with (security_invoker = true) as
select usina_id,
       round(sum(litros * preco_l) / nullif(sum(litros) filter (where preco_l is not null), 0), 4) as preco_medio_l
  from public.entradas_combustivel group by usina_id;

-- Diesel por equipamento/destino e mês, com custo pelo preço médio
create or replace view public.vw_diesel_mensal with (security_invoker = true) as
select a.usina_id, date_trunc('month', a.data)::date as mes,
       coalesce(e.codigo, a.equipamento_texto, '[sem equipamento]') as equipamento,
       a.destino_obra, count(*) as abastecimentos, round(sum(a.litros), 2) as litros,
       round(sum(a.litros) * p.preco_medio_l, 2) as custo
  from public.abastecimentos a
  left join public.equipamentos e on e.id = a.equipamento_id
  left join public.vw_preco_medio_diesel p on p.usina_id = a.usina_id
 group by a.usina_id, date_trunc('month', a.data), coalesce(e.codigo, a.equipamento_texto, '[sem equipamento]'), a.destino_obra, p.preco_medio_l;

-- Equipamentos por mês: uso (h ou km), diesel, consumo, disponibilidade e custo mensal
create or replace view public.vw_equipamento_mensal with (security_invoker = true) as
select h.usina_id, e.id as equipamento_id, e.codigo, e.descricao, date_trunc('month', h.data)::date as mes,
       count(*) as leituras,
       round(coalesce(sum(h.horas), 0), 1) as uso,
       round(coalesce(sum(h.litros_abastecidos), 0), 2) as litros,
       round(sum(h.litros_abastecidos) / nullif(sum(h.horas), 0), 2) as litros_por_uso,
       count(*) filter (where h.dia_parado or coalesce(h.horas, 0) <= 0) as dias_sem_uso,
       round(100.0 * count(*) filter (where not h.dia_parado and coalesce(h.horas, 0) > 0) / nullif(count(*), 0), 1) as disponibilidade_pct,
       e.custo_mensal
  from public.horimetros h join public.equipamentos e on e.id = h.equipamento_id
 group by h.usina_id, e.id, e.codigo, e.descricao, date_trunc('month', h.data), e.custo_mensal;
