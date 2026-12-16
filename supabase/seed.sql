-- USINA NIEMAIA – Seed dos cadastros (seção 2 da spec + aba CADASTROS da planilha UAQ.002)
-- Idempotente: pode rodar mais de uma vez. Valores desconhecidos ficam NULL e aparecem como "[a preencher]" no app.

-- ------------------------------------------------------------ usinas
insert into public.usinas (codigo, sigla, nome, cidade, uf, modelo, capacidade_th, status, em_operacao_desde) values
  (1, null,     'USINA PATOS',          'PATOS',          'PB', '[a preencher]', null, 'cadastrada', null),
  (2, 'UAQ-02', 'USINA APARECIDA',      'APARECIDA',      'PB', 'MAGNUM 120 MAX [fabricante a confirmar: imagens mostram MARINI/Fayat; spec diz BOMAG]', 120, 'operacao', '2026-07-18'),
  (3, null,     'USINA CAMPINA GRANDE', 'CAMPINA GRANDE', 'PB', '[a preencher]', null, 'cadastrada', null)
on conflict (codigo) do nothing;

insert into public.configuracoes (usina_id)
select id from public.usinas on conflict (usina_id) do nothing;

-- ------------------------------------------------------------ clientes (códigos da aba CADASTROS)
insert into public.clientes (codigo, razao_social, nome_curto, e_niemaia, cidade, observacao) values
  ('#01', 'A L TEIXEIRA',             'A L TEIXEIRA', false, null, null),
  ('#02', 'CSR - CONSTRUTORA',        'CSR',          false, null, 'Fornece CAP próprio (conta corrente C.C CSR). CNPJ [a preencher]'),
  ('#03', 'IDEAL INFRA. E MONT.',     'IDEAL',        false, null, null),
  ('#04', 'NIEMAIA (PREF. SOUSA/PB)', 'NIEMAIA',      true,  'SOUSA/PB', 'Obra própria – obra_destino: RUAS, ALÇA, POLO ou outra'),
  ('#05', 'HARAS CARTAXO',            'HARAS CARTAXO',false, 'SOUSA/PB', null),
  ('#06', 'NIEMAIA (PJ 035/2026)',    'NIEMAIA PJ 035', true, null, null),
  ('#07', 'CLC',                      'CLC',          false, null, 'Na planilha aparece como #N/A (falha de PROCV), código #07'),
  ('#08', 'PREF. SOUSA/PB',           'PREF. SOUSA',  false, 'SOUSA/PB', null),
  ('#09', 'FENIX',                    'FENIX',        false, null, null)
on conflict (codigo) do nothing;

-- dicionário inicial para a leitura das fichas (confirmar = false até o Felipe validar)
insert into public.apelidos (tipo, texto_lido, valor, confirmado) values
  ('cliente', 'SOUZA-REIS', '#02', false),          -- spec: "possivelmente CSR"; destino Martins/RN
  ('cliente', 'NIEMAIA', '#04', false),
  ('cliente', 'NIEMAIA / PREF. SOUSA-PB', '#04', false),
  ('destino', 'MARTINS-RN', 'MARTINS/RN', true),
  ('destino', 'PREF. SOUSA.PB', 'SOUSA/PB', true),
  ('destino', 'PREF. SOUSA-PB', 'SOUSA/PB', true),
  ('placa', 'MUW-7D25', 'NUW-7D25', false),         -- cadastro x produção divergentes
  ('placa', 'NQP-6677', 'NQP-6E77', false)
on conflict (tipo, texto_lido) do nothing;

-- ------------------------------------------------------------ preços por cliente (UAQ-02)
-- Únicos preços legíveis na aba CADASTROS; o resto está #REF! ou vazio => NULL = [a preencher]
with u as (select id from public.usinas where codigo = 2)
insert into public.precos_cliente (usina_id, cliente_id, tipo, vigencia_inicio, vigencia_fim, preco_t, observacao)
select u.id, c.id, 'usinagem'::app.tipo_preco, v.ini::date, v.fim::date, v.preco, v.obs
  from u, (values
    ('#02', '2026-07-01', '2026-09-30', 224.25, 'Aba CADASTROS jul–set. Confirmar se é usinagem sem CAP (CSR fornece CAP)'),
    ('#02', '2026-10-01', null,         null,   '[a preencher] out/26 em diante'),
    ('#01', '2026-08-01', '2026-09-30', 200.00, 'Aba CADASTROS ago–set'),
    ('#03', '2026-08-01', '2026-09-30', 200.00, 'Aba CADASTROS ago–set'),
    ('#03', '2026-07-01', '2026-07-31', null,   '[a preencher] – jul/26 está #REF!'),
    ('#03', '2026-10-01', null,         null,   '[a preencher]'),
    ('#01', '2026-10-01', null,         null,   '[a preencher]'),
    ('#04', '2026-07-01', null,         null,   '[a preencher] – #REF! na planilha (cliente interno: definir preço de transferência)'),
    ('#05', '2026-07-01', null,         null,   '[a preencher] – #REF! na planilha'),
    ('#06', '2026-07-01', null,         null,   '[a preencher] – #REF! na planilha'),
    ('#07', '2026-07-01', null,         null,   '[a preencher] – #REF! na planilha'),
    ('#08', '2026-07-01', null,         null,   '[a preencher]'),
    ('#09', '2026-07-01', null,         null,   '[a preencher] – #REF! na planilha')
  ) as v(cod, ini, fim, preco, obs)
  join public.clientes c on c.codigo = v.cod
on conflict (usina_id, cliente_id, tipo, vigencia_inicio) do nothing;

-- ------------------------------------------------------------ materiais
insert into public.materiais (codigo, nome, unidade, densidade, grupo) values
  ('CAP5070',  'CAP 50/70',              't',     null,  'betuminoso'),
  ('ECODOPE',  'ECO-DOPE',               'balde', null,  'aditivo'),
  ('BPF',      'BPF (óleo combustível)', 'l',     null,  'combustivel'),
  ('CM30',     'CM-30',                  't',     null,  'betuminoso'),
  ('RR2C',     'Emulsão RR-2C',          't',     null,  'betuminoso'),
  ('EAI',      'Emulsão EAI',            't',     null,  'betuminoso'),
  ('BRITA19',  'Brita nº 19 (3/4")',     't',     1.437, 'agregado'),
  ('BRITA12',  'Brita nº 12 (1/2") / cascalhinho 3/8"', 't', 1.406, 'agregado'),
  ('PO_PEDRA', 'Pó de pedra',            't',     1.549, 'agregado'),
  ('FILLER',   'Filler – cal hidratada CH-1 (sc 25 kg)', 'sc', 0.968, 'agregado'),
  ('ESPURGO',  'Espurgo',                't',     null,  'outro'),
  ('DIESEL',   'Diesel S-10',            'l',     null,  'combustivel'),
  ('GASOLINA', 'Gasolina',               'l',     null,  'combustivel'),
  ('ARLA',     'ARLA 32',                'l',     null,  'combustivel')
on conflict (codigo) do nothing;

-- preços de material jul/26 (aba CADASTROS) – UAQ-02
with u as (select id from public.usinas where codigo = 2)
insert into public.precos_material (usina_id, material_id, fornecedor, vigencia_inicio, preco_un)
select u.id, m.id, v.forn, v.ini::date, v.preco
  from u, (values
    ('CAP5070',  'CBAA - FORTALEZA',     '2026-07-01', 5710.00),
    ('ECODOPE',  'CBAA - FORTALEZA',     '2026-07-01', 950.00),
    ('BPF',      '[a preencher]',        '2026-07-01', 3.59),
    ('RR2C',     '[a preencher]',        '2026-07-01', 4107.00),
    ('EAI',      '[a preencher]',        '2026-07-01', 3331.00),
    ('DIESEL',   'POSTO PAPA-LEGUAS-AP', '2026-07-01', 6.89),
    ('BRITA19',  'JÁ BRITA/BRITA JÁ',    '2026-07-01', 80.29),
    ('BRITA12',  'JÁ BRITA/BRITA JÁ',    '2026-07-01', 82.71),
    ('PO_PEDRA', 'JÁ BRITA/BRITA JÁ',    '2026-07-01', 27.05),
    ('ESPURGO',  'NIEMAIA',              '2026-07-01', 9.5025)
  ) as v(cod, forn, ini, preco)
  join public.materiais m on m.codigo = v.cod
on conflict (usina_id, material_id, vigencia_inicio, fornecedor) do nothing;

-- estoque mínimo: [a preencher] pelo Felipe
insert into public.estoque_minimo (usina_id, material_id, minimo)
select u.id, m.id, null from public.usinas u cross join public.materiais m
 where u.codigo = 2 and m.codigo in ('CAP5070','BPF','BRITA19','BRITA12','PO_PEDRA','FILLER','DIESEL')
on conflict do nothing;

-- ------------------------------------------------------------ equipamentos UAQ-02 (custo mensal da aba CADASTROS)
with u as (select id from public.usinas where codigo = 2)
insert into public.equipamentos (usina_id, codigo, descricao, proprio, fornecedor, custo_mensal)
select u.id, v.cod, v.descr, v.proprio, v.forn, v.custo
  from u, (values
    ('UAQ-02',       'USINA DE ASFALTO (UAQ-02)',  true,  'NIEMAIA',         120000.00),
    ('GER-USINA',    'GERADOR (USINA)',            true,  'NIEMAIA',          12000.00),
    ('GER-CANTEIRO', 'GERADOR (CANTEIRO)',         false, 'SOUSA LOCAÇÕES',    3500.00),
    ('PA-CARREG',    'PÁ CARREGADEIRA',            true,  'NIEMAIA',          20000.00),
    ('CALDEIRA',     'CALDEIRA',                   true,  'NIEMAIA',          null),
    ('LAB',          'LABORATÓRIO',                true,  'NIEMAIA',           3000.00),
    ('VEIC-LEVE',    'VEÍCULO LEVE (ENGENHARIA)',  true,  'NIEMAIA',           2800.00),
    ('COMBOIO',      'COMBOIO (PGC-8J74)',         true,  'NIEMAIA',          null),
    ('BT-SKY2H34',   'CAÇAMBA BITRUCK SKY-2H34',   true,  'NIEMAIA',          null),
    ('BT-QFL5H41',   'CAÇAMBA BITRUCK QFL-5H41',   true,  'NIEMAIA',          null)
  ) as v(cod, descr, proprio, forn, custo)
on conflict (usina_id, codigo) do nothing;

-- ------------------------------------------------------------ traço Faixa C – DNIT (aba TRAÇO APARECIDA JULHO)
with u as (select id from public.usinas where codigo = 2)
insert into public.tracos (usina_id, nome, faixa, vigencia_inicio, teor_cap_pct, bpf_l_t, diesel_l_t, densidade_massa)
select u.id, 'CBUQ Faixa C – UAQ-02', 'C (DNIT)', '2026-07-01', 5.10, 7.06, 4.15, 2.374 from u
on conflict (usina_id, nome, vigencia_inicio) do nothing;

insert into public.tracos_componentes (usina_id, traco_id, material_id, componente, pct, densidade, consumo_t_t)
select t.usina_id, t.id, m.id, v.comp, v.pct, v.dens, v.cons
  from public.tracos t
  join (values
    ('BRITA19',  'Brita 19',          11.40, 1.437, 0.108),
    ('BRITA12',  'Cascalhinho 3/8"',  34.10, 1.406, 0.324),
    ('PO_PEDRA', 'Pó de pedra',       48.45, 1.549, 0.460),
    ('FILLER',   'Filler',             0.95, 0.968, 0.009),
    ('CAP5070',  'CAP 50/70',          5.10, null,  0.051)
  ) as v(cod, comp, pct, dens, cons) on true
  join public.materiais m on m.codigo = v.cod
 where t.nome = 'CBUQ Faixa C – UAQ-02'
on conflict (traco_id, componente) do nothing;

-- ------------------------------------------------------------ tanque de diesel (aba CONTROLE COMBUSTIVEL)
insert into public.tanques (usina_id, nome, material_id, capacidade_l, saldo_inicial_l, data_saldo_inicial)
select u.id, 'Tanque diesel – usina', m.id, null, 0, '2026-07-01'
  from public.usinas u, public.materiais m
 where u.codigo = 2 and m.codigo = 'DIESEL'
on conflict (usina_id, nome) do nothing;

-- ------------------------------------------------------------ Fase 4
-- capacidade das carretas: aba SUPRIMENTOS ("CARRETA DE CAP C/ 37 TON", BPF 15 t = 15.000 l) – confirmar com o Felipe
update public.configuracoes set capacidade_carreta_cap_t = 37, capacidade_carreta_bpf_l = 15000
 where usina_id = (select id from public.usinas where codigo = 2) and capacidade_carreta_cap_t is null;

-- custos fixos mensais (aba CUSTOS): equipe operacional (folha total, sem nomes) e alimentação/alojamento
with u as (select id from public.usinas where codigo = 2)
insert into public.custos_fixos (usina_id, descricao, valor_mensal, vigencia_inicio)
select u.id, v.descr, v.valor, '2026-07-01'::date
  from u, (values ('EQUIPE OPERACIONAL (folha)', 24563.00), ('ALIMENTAÇÃO', 9800.00), ('ALOJAMENTO (água, luz e internet)', 1075.00)) as v(descr, valor)
on conflict (usina_id, descricao, vigencia_inicio) do nothing;
