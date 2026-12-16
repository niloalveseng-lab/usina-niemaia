"""Testes do importador (sem banco): totais da seção 2 e regras de limpeza."""
import pytest

import import_uaq as iu


def test_total_geral_bate_com_spec(resultado):
    assert resultado.resumo["total"] == (1333, 25483.47)


@pytest.mark.parametrize("mes,esperado", list(iu.REF_MENSAL.items()))
def test_total_mensal(resultado, mes, esperado):
    assert tuple(resultado.resumo["mensal"][mes]) == esperado


def test_clientes_acumulados(resultado):
    tot = {}
    for s in resultado.saidas:
        tot[s["cliente_codigo"]] = round(tot.get(s["cliente_codigo"], 0) + s["peso_t"], 2)
    assert tot["#02"] == 15174.98
    assert tot["#04"] == 4870.28
    assert tot["#03"] == 4003.09
    assert tot["#07"] == 96.12  # #N/A na planilha => CLC


def test_ignora_linhas_ref_sem_peso(resultado):
    assert all(s["peso_t"] > 0 for s in resultado.saidas)
    assert not any(s["data"].isoformat() == "2026-12-16" for s in resultado.saidas)
    assert any(d.codigo == "LINHAS_REF_VAZIAS" for d in resultado.divergencias)


def test_notas_unicas(resultado):
    notas = [s["numero_nota"] for s in resultado.saidas]
    assert len(notas) == len(set(notas))


def test_ficha_1612(resultado):
    f = resultado.resumo["ficha_1612"]
    assert f["cargas"] == 20
    assert [x["numero_nota"] for x in resultado.ficha] == [str(n) for n in range(1409, 1429)]
    assert f["por_cliente"]["SOUZA-REIS"][0] == 12 and f["por_cliente"]["NIEMAIA"][0] == 8
    # leitura própria da foto: 366,05 t (spec diz 365,78) – divergência registrada para conferir com os tickets
    assert f["total_t"] == 366.05
    assert any(d.codigo == "FICHA_TOTAL_DIF" for d in resultado.divergencias)


def test_conta_cap_csr(resultado):
    cc = resultado.resumo["cc_csr_planilha"]
    assert round(cc["saldo_t"], 2) == -661.84
    assert any(d.codigo == "CC_CSR_INCOMPLETA" for d in resultado.divergencias)


def test_tanque(resultado):
    t = resultado.resumo["tanque"]
    assert (t["entradas_l"], t["saidas_l"], t["saldo_l"]) == (60000, 59767, 233)


def test_formatos():
    assert iu.br(25483.47) == "25.483,47"
    assert iu.placa_norm("rgm1h19") == "RGM-1H19"
    assert iu.nota_norm("0002") == "2"
    assert iu.q("O'Neil") == "'O''Neil'"
