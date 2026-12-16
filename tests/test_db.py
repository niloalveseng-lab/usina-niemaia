"""Testes de banco: reimportação sem duplicar, fórmulas (views) e RLS."""
import uuid

import pytest

U2 = "(select id from public.usinas where codigo = 2)"
U1 = "(select id from public.usinas where codigo = 1)"


def test_reimportacao_nao_duplica(pg):
    tabelas = ["saidas_cbuq", "recebimentos", "movimentos_estoque", "consumo_insumos", "abastecimentos",
               "horimetros", "entradas_combustivel", "conta_cap_cliente", "veiculos", "producao_diaria"]
    antes = {t: pg.val(f"select count(*) from public.{t}") for t in tabelas}
    pg.run(file=pg.sql_import)
    depois = {t: pg.val(f"select count(*) from public.{t}") for t in tabelas}
    assert antes == depois


def test_totais_views(pg):
    assert pg.val("select sum(cargas)||'|'||sum(producao_t) from public.vw_producao_mensal") == "1333|25483.47"
    assert pg.val("select producao_t from public.vw_producao_mensal where mes = '2026-11-01'") == "4719.16"
    # ficha 16/12 entra como rascunho e não conta
    assert pg.val("select count(*) from public.vw_saidas_validas where data = '2026-12-16'") == "0"
    assert pg.val("select count(*)||'|'||sum(peso_t) from public.saidas_cbuq where data = '2026-12-16'") == "20|366.05"


def test_saldo_tanque(pg):
    assert pg.val("select saldo_l from public.vw_saldo_tanque") == "233.00"


def test_estoque_por_movimentos(pg):
    # saldo nunca digitado: sai de entradas (recebimentos) − saídas (consumos)
    linha = pg.val("select entradas||'|'||saidas from public.vw_saldo_estoque where codigo = 'BPF'")
    assert linha == "141000.000|133334.486"


def test_necessidade_suprimentos(pg):
    assert pg.val(f"select quantidade from public.fn_necessidade_suprimentos({U2}, 1000) where material = 'CAP 50/70'") == "51.00"
    pg.run(f"update public.configuracoes set capacidade_carreta_cap_t = 30 where usina_id = {U2}")
    assert pg.val(f"select carretas from public.fn_necessidade_suprimentos({U2}, 1000) where material = 'CAP 50/70'") == "2"
    pg.run(f"update public.configuracoes set capacidade_carreta_cap_t = null where usina_id = {U2}")


def test_receita_sem_ref(pg):
    # CSR set/26: 224,25 R$/t × t do mês
    t = float(pg.val("select producao_t from public.vw_receita_mensal where mes='2026-09-01' and cliente_codigo='#02'"))
    rec = float(pg.val("select receita_rs from public.vw_receita_mensal where mes='2026-09-01' and cliente_codigo='#02'"))
    assert abs(rec - round(t * 224.25, 2)) < 0.05
    # mês sem preço => receita nula e t sem preço exposta (não vira #REF!)
    assert pg.val("select t_sem_preco > 0 from public.vw_receita_mensal where mes='2026-12-01' and cliente_codigo='#02'") == "t"


# ------------------------------------------------------------------------ RLS
@pytest.fixture(scope="module")
def usuarios(pg):
    ids = {k: str(uuid.uuid4()) for k in ["admin2", "apont2", "fin2", "lab2", "admin1", "semvinculo"]}
    vals = ", ".join(f"('{v}', '{k}@teste.local')" for k, v in ids.items())
    pg.run(f"insert into auth.users (id, email) values {vals}")
    vinc = [("admin2", U2, "admin_usina"), ("apont2", U2, "apontador"), ("fin2", U2, "financeiro"),
            ("lab2", U2, "laboratorio"), ("admin1", U1, "admin_usina")]
    for k, u, p in vinc:
        pg.run(f"insert into public.usuarios_usina (user_id, usina_id, perfil, nome) values ('{ids[k]}', {u}, '{p}', '{k}')")
    return ids


def test_apontador_nao_ve_financeiro(pg, usuarios):
    for t in ["precos_cliente", "recebimentos", "conta_cap_cliente", "entradas_combustivel", "precos_material"]:
        assert pg.como(usuarios["apont2"], f"select count(*) from public.{t}").stdout.strip() == "0", t
        assert pg.como(usuarios["lab2"], f"select count(*) from public.{t}").stdout.strip() == "0", t
    assert int(pg.como(usuarios["fin2"], "select count(*) from public.precos_cliente").stdout.strip()) > 0


def test_apontador_janela_7_dias(pg, usuarios):
    esperado = pg.val("select count(*) from public.saidas_cbuq where data >= current_date - 7")
    assert pg.como(usuarios["apont2"], "select count(*) from public.saidas_cbuq").stdout.strip() == esperado
    total = pg.val("select count(*) from public.saidas_cbuq")
    assert pg.como(usuarios["admin2"], "select count(*) from public.saidas_cbuq").stdout.strip() == total


def test_usina_a_nao_ve_usina_b(pg, usuarios):
    assert pg.como(usuarios["admin1"], "select count(*) from public.saidas_cbuq").stdout.strip() == "0"
    assert pg.como(usuarios["admin1"], "select count(*) from public.vw_producao_mensal").stdout.strip() == "0"
    assert pg.como(usuarios["semvinculo"], "select count(*) from public.clientes").stdout.strip() == "0"


def test_apontador_lanca_mas_nao_aprova(pg, usuarios):
    ins = (f"insert into public.saidas_cbuq (usina_id, data, numero_nota, peso_t, status) "
           f"values ({U2}, current_date, '{{n}}', 18.2, '{{s}}')")
    assert pg.como(usuarios["apont2"], ins.format(n="T-1", s="rascunho"), check=False).returncode == 0
    r = pg.como(usuarios["apont2"], ins.format(n="T-2", s="aprovado"), check=False)
    assert r.returncode != 0 and "row-level security" in r.stderr
    r = pg.como(usuarios["apont2"], f"update public.saidas_cbuq set status='aprovado' where numero_nota='T-1'", check=False)
    assert r.returncode != 0
    assert pg.como(usuarios["admin2"], "update public.saidas_cbuq set status='aprovado' where numero_nota='T-1'").returncode == 0
    # nota repetida não entra
    r = pg.como(usuarios["apont2"], ins.format(n="T-1", s="rascunho"), check=False)
    assert r.returncode != 0 and "duplicate key" in r.stderr
    # auditoria registrou quem lançou
    assert int(pg.val("select count(*) from public.auditoria where tabela='saidas_cbuq' and dados_depois->>'numero_nota'='T-1'")) >= 2
    pg.run("delete from public.saidas_cbuq where numero_nota like 'T-%'")


def test_apontador_nao_grava_recebimento(pg, usuarios):
    r = pg.como(usuarios["apont2"],
                f"insert into public.recebimentos (usina_id, data, nf, fornecedor, material_id, quantidade) values "
                f"({U2}, current_date, '1', 'X', (select id from public.materiais where codigo='CAP5070'), 1)", check=False)
    assert r.returncode != 0


def test_anon_sem_acesso(pg):
    r = pg.run("begin; set local role anon; select count(*) from public.saidas_cbuq; commit;", check=False)
    assert r.returncode != 0 and "permission denied" in r.stderr


def test_peso_e_hora_validos_no_banco(pg):
    r = pg.run(f"insert into public.saidas_cbuq (usina_id, data, numero_nota, peso_t) values ({U2}, current_date, 'X1', 0)", check=False)
    assert r.returncode != 0
    r = pg.run(f"insert into public.saidas_cbuq (usina_id, data, numero_nota, peso_t, hora_inicial, hora_final) "
               f"values ({U2}, current_date, 'X2', 18, '08:00', '07:00')", check=False)
    assert r.returncode != 0


# ------------------------------------------------------------------ Fase 3
def test_estoque_diario_fecha_com_saldo(pg):
    ult = pg.val("select saldo from public.vw_estoque_diario where codigo = 'BPF' order by data desc limit 1")
    assert ult == pg.val("select saldo from public.vw_saldo_estoque where codigo = 'BPF'") == "7665.514"


def test_nf_de_cap_atualiza_custo_medio(pg):
    """Critério de aceite 3: NF de CAP entra no estoque com custo atualizado (produto + frete) ÷ quantidade."""
    antes = pg.val("select saldo||'|'||coalesce(custo_medio::text,'') from public.vw_saldo_estoque where codigo = 'CAP5070'")
    pg.run(f"""insert into public.recebimentos (usina_id, data, nf, fornecedor, material_id, quantidade, preco_unitario, valor_produto, frete_total, origem)
               values ({U2}, '2026-12-16', '99999', 'FORNECEDOR TESTE', (select id from public.materiais where codigo = 'CAP5070'),
                       30, 4000, 120000, 3000, 'pdf')""")
    try:
        assert pg.val("select custo_unitario from public.movimentos_estoque where documento = 'NF 99999'") == "4100.0000"
        saldo, custo = pg.val("select saldo||'|'||custo_medio from public.vw_saldo_estoque where codigo = 'CAP5070'").split("|")
        assert float(saldo) == pytest.approx(float(antes.split("|")[0]) + 30)
        assert custo != antes.split("|")[1]
    finally:
        pg.run("delete from public.recebimentos where nf = '99999' and fornecedor = 'FORNECEDOR TESTE'")


def test_conferencia_bomba_e_diesel(pg):
    assert pg.val("select round(sum(litros)) from public.vw_diesel_mensal") == "59767"
    assert pg.val("select count(*) from public.vw_abastecimento_conferencia where divergente") == \
        pg.val("select count(*) from public.abastecimentos where abs(leitura_bomba_final - leitura_bomba_inicial - litros) > 0.5")


def test_equipamento_mensal(pg):
    linha = pg.val("select sum(uso)||'|'||sum(litros) from public.vw_equipamento_mensal where codigo = 'GER-USINA'")
    assert linha == "165.4|5543.00"
