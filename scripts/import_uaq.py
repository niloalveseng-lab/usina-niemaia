#!/usr/bin/env python3
"""Importador da planilha CONTROLE DE USINA - UAQ.002.xlsx para o banco do USINA NIEMAIA.

Gera, sem tocar no banco:
  <saida>/import_uaq.sql     – SQL idempotente (ON CONFLICT DO NOTHING); rodar 2x não duplica
  <saida>/divergencias.md    – relatório de divergências para conferência antes de gravar
  <saida>/divergencias.csv   – mesma lista, para filtrar no Excel
  <saida>/resumo.json        – contagens por aba e totais

Uso:
  python scripts/import_uaq.py "CONTROLE DE USINA - UAQ.002.xlsx" --saida out \
         --ficha data/ficha_2026-12-16.csv
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f out/import_uaq.sql

Regras (seção 7 da spec): ignora linhas com #REF!/#N/A/sem peso, mapeia as abas da seção 2.4 e
lista as divergências antes de gravar.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import difflib
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

try:
    import openpyxl
except ImportError:  # pragma: no cover
    sys.exit("Instale as dependências: pip install -r requirements.txt")

USINA_CODIGO = 2  # UAQ-02 Aparecida/PB
ERROS_EXCEL = {"#REF!", "#N/A", "#DIV/0!", "#VALUE!", "#NAME?", "#NUM!", "#NULL!"}
RE_PLACA = re.compile(r"^[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}$")

# Totais de referência da spec (seção 2.2) – usados no relatório e nos testes
REF_MENSAL = {
    "2026-07": (143, 2542.01), "2026-08": (283, 5303.59), "2026-09": (269, 5043.02),
    "2026-10": (282, 5482.47), "2026-11": (224, 4719.16), "2026-12": (132, 2393.22),
}
REF_TOTAL = (1333, 25483.47)
REF_FICHA_1612 = (20, 365.78)

MAT_BETUMINOSO = {"CAP 50-70": "CAP5070", "BPF": "BPF", "EMULSÃO RR-2C": "RR2C",
                  "EMULSÃO EAI": "EAI", "ECO-DOPE": "ECODOPE", "CM-30": "CM30"}
TOMADOR_CLIENTE = [("CSR", "#02"), ("TEIXEIRA", "#01"), ("IDEAL", "#03")]


# ----------------------------------------------------------------------------- utilidades
def erro_excel(v) -> bool:
    return isinstance(v, str) and v.strip() in ERROS_EXCEL


def limpo(v):
    """None para vazio/erro de fórmula; strip em texto."""
    if v is None or erro_excel(v):
        return None
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def num(v):
    v = limpo(v)
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str):
        try:
            return float(v.replace(".", "").replace(",", ".")) if "," in v else float(v)
        except ValueError:
            return None
    return None


def data(v):
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    return None


def placa_norm(v):
    v = limpo(v)
    if not isinstance(v, str):
        return None
    v = v.upper().replace(" ", "")
    if re.fullmatch(r"[A-Z]{3}[0-9][A-Z0-9][0-9]{2}", v):
        v = v[:3] + "-" + v[3:]
    return v


def nota_norm(v):
    v = limpo(v)
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v).strip()
    return str(int(s)) if s.isdigit() else s


def q(v) -> str:
    """Literal SQL seguro."""
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int,)):
        return str(v)
    if isinstance(v, float):
        return repr(round(v, 6))
    if isinstance(v, (dt.date, dt.time)):
        return "'" + v.isoformat() + "'"
    return "'" + str(v).replace("'", "''") + "'"


def br(v, casas=2) -> str:
    """Número no formato brasileiro 1.234,56."""
    if v is None:
        return "—"
    s = f"{v:,.{casas}f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


# ----------------------------------------------------------------------------- relatório
@dataclass
class Divergencia:
    codigo: str
    severidade: str  # erro | alerta | info
    aba: str
    linha: int | None
    descricao: str


@dataclass
class Resultado:
    saidas: list = field(default_factory=list)
    producao: list = field(default_factory=list)
    consumos: list = field(default_factory=list)
    recebimentos: list = field(default_factory=list)
    entradas_comb: list = field(default_factory=list)
    abastecimentos: list = field(default_factory=list)
    horimetros: list = field(default_factory=list)
    conta_cap: list = field(default_factory=list)
    planejamento: list = field(default_factory=list)
    veiculos: list = field(default_factory=list)
    ficha: list = field(default_factory=list)
    divergencias: list = field(default_factory=list)
    contagens: dict = field(default_factory=dict)
    resumo: dict = field(default_factory=dict)

    def div(self, codigo, sev, aba, linha, texto):
        self.divergencias.append(Divergencia(codigo, sev, aba, linha, texto))


# ----------------------------------------------------------------------------- leitores
def ler_veiculos(wb, r: Resultado):
    ws = wb["CADASTROS"]
    tipos = {"CAÇAMBA": "cacamba", "BITRUCK": "bitruck", "RODOTREM": "rodotrem"}
    vistos = set()
    inicio = None
    for i, row in enumerate(ws.iter_rows(min_row=1, max_col=6, values_only=True), start=1):
        if row[0] == "CADASTRO DE CAÇAMBAS":
            inicio = i
            continue
        if inicio is None or i <= inicio + 1 or not isinstance(row[0], (int, float)):
            continue
        placa = placa_norm(row[3])
        if not placa:
            continue
        if not RE_PLACA.match(placa):
            r.div("PLACA_INVALIDA", "alerta", "CADASTROS", i, f"Placa {placa} fora do padrão Mercosul/antigo – não importada")
            continue
        if placa in vistos:
            r.div("PLACA_DUPLICADA", "alerta", "CADASTROS", i, f"Placa {placa} repetida no cadastro")
            continue
        vistos.add(placa)
        empresa = limpo(row[4])
        r.veiculos.append(dict(placa=placa, tipo=tipos.get(str(row[1]).strip().upper(), "outro"),
                               motorista=limpo(row[2]), empresa=empresa,
                               proprio=(str(empresa or "").upper() == "NIEMAIA"), linha=i))
    r.contagens["CADASTROS (caçambas)"] = len(r.veiculos)


def ler_producao(wb, r: Resultado):
    ws = wb["PRODUÇÃO USINAS"]
    notas = Counter()
    ref_vazias = 0
    sem_cliente = []
    motorista_ref = 0
    peso_transp_dif = 0
    resumo_planilha = {}
    for i, row in enumerate(ws.iter_rows(min_row=4, max_col=12, values_only=True), start=4):
        d = data(row[2])
        peso = num(row[5])
        if row[0] == "ITEM" or (isinstance(row[0], str) and row[0].startswith("#") and len(row) > 9 and isinstance(row[9], (int, float))):
            # bloco RESUMO MENSAL DE PRODUÇÃO no rodapé
            if isinstance(row[0], str) and row[0].startswith("#"):
                resumo_planilha[row[0]] = [num(x) or 0 for x in row[3:10]]
            continue
        if row[0] == "TOTAIS":
            resumo_planilha["TOTAIS"] = [num(x) or 0 for x in row[3:10]]
            continue
        if d is None:
            continue
        if peso is None or peso <= 0:
            if any(erro_excel(x) for x in row) or d is not None:
                ref_vazias += 1
            continue
        nota = nota_norm(row[7])
        cod = limpo(row[8])
        nome = row[9]
        placa = placa_norm(row[3])
        motorista = limpo(row[4])
        if erro_excel(row[4]):
            motorista_ref += 1
        if erro_excel(nome):
            sem_cliente.append((i, cod, peso))
        pt = num(row[6])
        if pt is not None and abs(pt - peso) > 0.005:
            peso_transp_dif += 1
        if nota is None:
            nota = f"SN-{d:%Y%m%d}-L{i}"
            r.div("NOTA_VAZIA", "erro", "PRODUÇÃO USINAS", i,
                  f"Carga de {d:%d/%m/%Y} ({br(peso)} t, placa {placa}) sem nº de nota – importada como {nota}; "
                  f"informar a nota correta")
        notas[nota] += 1
        if notas[nota] > 1:
            r.div("NOTA_REPETIDA", "erro", "PRODUÇÃO USINAS", i, f"Nota {nota} repetida – só a 1ª entra")
            continue
        r.saidas.append(dict(linha=i, data=d, numero_nota=nota, placa=placa, motorista=motorista,
                             peso_t=round(peso, 2), peso_transportado_t=round(pt, 2) if pt else None,
                             cliente_codigo=cod, destino=limpo(row[10]), observacao=limpo(row[11])))
    r.contagens["PRODUÇÃO USINAS"] = len(r.saidas)

    if ref_vazias:
        r.div("LINHAS_REF_VAZIAS", "info", "PRODUÇÃO USINAS", None,
              f"{ref_vazias} linhas com data e sem peso (#REF!/#N/A pré-arrastadas) ignoradas – ex.: 17 linhas de 16/12/2026")
    if sem_cliente:
        tot = sum(p for _, _, p in sem_cliente)
        cods = Counter(c for _, c, _ in sem_cliente)
        r.div("CLIENTE_NA", "alerta", "PRODUÇÃO USINAS", sem_cliente[0][0],
              f"{len(sem_cliente)} cargas ({br(tot)} t) com nome do cliente #N/A; código na planilha: {dict(cods)}. "
              f"Código #07 = CLC no cadastro – importadas como CLC. Confirmar.")
    if motorista_ref:
        r.div("MOTORISTA_REF", "info", "PRODUÇÃO USINAS", None,
              f"{motorista_ref} cargas com motorista #REF! (placa fora do cadastro de caçambas) – motorista fica vazio")
    if peso_transp_dif:
        r.div("PESO_TRANSP_DIF", "info", "PRODUÇÃO USINAS", None,
              f"{peso_transp_dif} cargas com PESO TRANSP. diferente do PESO R. – produção usa PESO R.; o transportado fica guardado")
    r.resumo["resumo_planilha"] = resumo_planilha


def checar_producao(r: Resultado):
    mensal = defaultdict(lambda: [0, 0.0])
    for s in r.saidas:
        k = s["data"].strftime("%Y-%m")
        mensal[k][0] += 1
        mensal[k][1] += s["peso_t"]
    r.resumo["mensal"] = {k: (v[0], round(v[1], 2)) for k, v in sorted(mensal.items())}
    tot_c = sum(v[0] for v in mensal.values())
    tot_t = round(sum(v[1] for v in mensal.values()), 2)
    r.resumo["total"] = (tot_c, tot_t)
    for k, (c, t) in REF_MENSAL.items():
        got = mensal.get(k, [0, 0.0])
        if got[0] != c or abs(got[1] - t) > 0.005:
            r.div("TOTAL_MES_DIF", "erro", "PRODUÇÃO USINAS", None,
                  f"{k}: importado {got[0]} cargas / {br(got[1])} t × spec {c} / {br(t)} t")
    if (tot_c, tot_t) != REF_TOTAL:
        r.div("TOTAL_GERAL_DIF", "erro", "PRODUÇÃO USINAS", None,
              f"Total importado {tot_c} cargas / {br(tot_t)} t × spec {REF_TOTAL[0]} / {br(REF_TOTAL[1])} t")

    # bloco "RESUMO MENSAL DE PRODUÇÃO" da própria planilha × linhas
    rp = r.resumo.get("resumo_planilha", {}).get("TOTAIS")
    if rp:
        meses = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]
        for k, v in zip(meses, rp):
            real = mensal.get(k, [0, 0.0])[1]
            if abs(real - v) > 0.005:
                r.div("RESUMO_PLANILHA_DIF", "alerta", "PRODUÇÃO USINAS", None,
                      f"Resumo da planilha {k} = {br(v)} t × soma das cargas {br(real)} t (dif. {br(real - v)} t – "
                      f"o resumo não soma o cliente #N/A/CLC)")

    # placas fora do cadastro
    cadastro = {v["placa"] for v in r.veiculos}
    fora = Counter(s["placa"] for s in r.saidas if s["placa"] and s["placa"] not in cadastro)
    for placa, n in fora.most_common():
        sug = difflib.get_close_matches(placa, list(cadastro), n=1, cutoff=0.75)
        r.div("PLACA_SEM_CADASTRO", "alerta", "PRODUÇÃO USINAS", None,
              f"Placa {placa} em {n} cargas não está no cadastro de caçambas" + (f" – parecida: {sug[0]}" if sug else ""))

    # sequência de notas
    nums = sorted(int(s["numero_nota"]) for s in r.saidas if s["numero_nota"].isdigit())
    saltos = [(a, b) for a, b in zip(nums, nums[1:]) if b - a > 1]
    if saltos:
        faltam = sum(b - a - 1 for a, b in saltos)
        ex = ", ".join(f"{a}→{b}" for a, b in saltos[:12])
        r.div("NOTA_SALTO", "info", "PRODUÇÃO USINAS", None,
              f"{len(saltos)} saltos na numeração ({faltam} notas não lançadas na planilha). Ex.: {ex}")

    # peso fora da faixa 5–40 t
    for s in r.saidas:
        if not (5 <= s["peso_t"] <= 40):
            r.div("PESO_FORA_FAIXA", "alerta", "PRODUÇÃO USINAS", s["linha"],
                  f"Nota {s['numero_nota']} ({s['data']:%d/%m/%Y}) com {br(s['peso_t'])} t – fora de 5–40 t")

    # dezembro: tudo CSR? cruza com a frota NIEMAIA
    dez = [s for s in r.saidas if s["data"].month == 12]
    cli_dez = Counter(s["cliente_codigo"] for s in dez)
    frota_niemaia = {v["placa"] for v in r.veiculos if v["proprio"]}
    dez_niemaia = [s for s in dez if s["placa"] in frota_niemaia and s["cliente_codigo"] != "#04"]
    if dez_niemaia:
        txt = (f"{len(dez_niemaia)} cargas de dez. ({br(sum(s['peso_t'] for s in dez_niemaia))} t) foram feitas por caçambas "
               f"da frota NIEMAIA e estão como CSR – conferir com as fichas de dez.")
    else:
        txt = ("Nenhuma carga de 01 a 15/12 usou caçamba da frota NIEMAIA (as cargas NIEMAIA da ficha de 16/12 usam "
               "MYW-7176, JON-0H86, NXI-0D11, NFG-0H51, JOQ-8D85) – indício de que 01–15/12 é mesmo CSR. "
               "Confirmar com as fichas de dezembro.")
    r.div("DEZ_CLIENTE", "alerta", "PRODUÇÃO USINAS", None,
          f"Dezembro: clientes na planilha = {dict(cli_dez)}. A ficha de 16/12 mostra cargas NIEMAIA → Pref. Sousa. " + txt)
    for s in dez_niemaia:
        r.div("DEZ_CLIENTE_CARGA", "alerta", "PRODUÇÃO USINAS", s["linha"],
              f"{s['data']:%d/%m} nota {s['numero_nota']} placa {s['placa']} (frota NIEMAIA) lançada como {s['cliente_codigo']} → {s['destino']}")


def ler_insumos(wb, r: Resultado):
    ws = wb["CONTROLE_INSUMOS"]
    mapa = [  # (material, col leitura ini, col leitura fim, col consumo)
        ("CAP5070", 1, 2, 3), ("BPF", 8, 9, 10),
        ("BRITA19", None, None, 12), ("BRITA12", None, None, 13),
        ("PO_PEDRA", None, None, 14), ("FILLER", None, None, 15)]
    for i, row in enumerate(ws.iter_rows(min_row=1, max_col=16, values_only=True), start=1):
        d = data(row[0])
        if d is None:
            continue
        usinado = num(row[4]) or 0
        espurgo = num(row[6]) or 0
        if usinado > 0 or espurgo > 0:
            r.producao.append(dict(data=d, qtd_usinada_t=round(usinado, 2) if usinado else None,
                                   espurgo_t=round(espurgo, 2) if espurgo else None, linha=i))
        for mat, ci, cf, cc in mapa:
            consumo = num(row[cc])
            if consumo is None or abs(consumo) < 1e-9:
                continue
            if consumo < 0:
                r.div("CONSUMO_NEGATIVO", "erro", "CONTROLE_INSUMOS", i,
                      f"{d:%d/%m/%Y} {mat}: consumo {br(consumo, 3)} negativo (troca de tanque/leitura?) – não importado")
                continue
            r.consumos.append(dict(data=d, material=mat, consumo=round(consumo, 4),
                                   ini=num(row[ci]) if ci is not None else None,
                                   fim=num(row[cf]) if cf is not None else None, linha=i))
        if usinado == 0 and (num(row[12]) or 0) > 0:
            r.div("INSUMO_SEM_PRODUCAO", "alerta", "CONTROLE_INSUMOS", i,
                  f"{d:%d/%m/%Y}: consumo de agregado sem quantidade usinada (teste/aquecimento?)")
    r.contagens["CONTROLE_INSUMOS (dias)"] = len(r.producao)
    r.contagens["CONTROLE_INSUMOS (consumos)"] = len(r.consumos)

    # usinado (insumos) × expedido (saídas) por dia
    exp = defaultdict(float)
    for s in r.saidas:
        exp[s["data"]] += s["peso_t"]
    difs = []
    for p in r.producao:
        e = exp.get(p["data"], 0.0)
        u = p["qtd_usinada_t"] or 0
        if abs(u - e) > 0.5:
            difs.append((p["data"], u, e))
    if difs:
        tot = sum(u - e for _, u, e in difs)
        ex = "; ".join(f"{d:%d/%m} usinado {br(u)} × expedido {br(e)}" for d, u, e in difs[:6])
        r.div("USINADO_X_EXPEDIDO", "alerta", "CONTROLE_INSUMOS", None,
              f"{len(difs)} dias com QTD USINADA diferente da soma das saídas (> 0,5 t; saldo {br(tot)} t). Ex.: {ex}")


def ler_recebimentos(wb, r: Resultado):
    ws = wb["REC. BETUMINOSOS"]
    for i, row in enumerate(ws.iter_rows(min_row=14, max_col=15, values_only=True), start=14):
        d = data(row[0])
        if d is None:
            continue
        mat = MAT_BETUMINOSO.get(str(limpo(row[2]) or "").upper())
        qtd = num(row[4])
        if not mat or not qtd:
            r.div("RECEB_INVALIDO", "alerta", "REC. BETUMINOSOS", i, f"Linha sem material reconhecido ou sem quantidade: {row[2]!r}")
            continue
        tomador = limpo(row[12]) or ""
        cliente = next((c for chave, c in TOMADOR_CLIENTE if chave in tomador.upper()), None)
        preco = num(row[5])
        valor = num(row[6])
        if preco is None:
            r.div("RECEB_SEM_PRECO", "alerta", "REC. BETUMINOSOS", i, f"NF {row[1]} {mat} {br(qtd)} sem preço unitário")
        r.recebimentos.append(dict(
            data=d, nf=str(nota_norm(row[1])), fornecedor=limpo(row[7]) or "[a preencher]", material=mat,
            quantidade=qtd, preco_unitario=preco if not cliente else None,
            valor_produto=valor if not cliente else 0.0,
            frete_total=(num(row[9]) or 0.0) if not cliente else 0.0,
            transportador=limpo(row[10]), placa=None, local_carga=None, tomador=tomador or None,
            cliente=cliente, centro_custo=limpo(row[13]),
            observacao=(f"Material do cliente {cliente} (NF R$ {br(valor)}; frete R$ {br(num(row[9]) or 0)}) – sem custo para a NIEMAIA"
                        if cliente else limpo(row[14])),
            aba="REC. BETUMINOSOS", linha=i, cnpj=None))

    ws = wb["REC. AGREGADOS"]
    mat_ag = [("PÓ DE PEDRA", "PO_PEDRA"), ("Nº 12", "BRITA12"), ("Nº 19", "BRITA19"), ("FILEER", "FILLER"), ("FILLER", "FILLER")]
    for i, row in enumerate(ws.iter_rows(min_row=13, max_col=12, values_only=True), start=13):
        d = data(row[0])
        if d is None:
            continue
        desc = str(limpo(row[2]) or "").upper()
        mat = next((m for chave, m in mat_ag if chave in desc), None)
        qtd = num(row[4])
        if not mat or not qtd:
            r.div("RECEB_INVALIDO", "alerta", "REC. AGREGADOS", i, f"Linha sem material reconhecido ou sem quantidade: {row[2]!r}")
            continue
        fornecedor = limpo(row[8]) or "[a preencher]"
        cliente = next((c for chave, c in TOMADOR_CLIENTE if chave in fornecedor.upper()), None)
        r.recebimentos.append(dict(
            data=d, nf=str(nota_norm(row[1]) or "S/N"), fornecedor=fornecedor, material=mat, quantidade=qtd,
            preco_unitario=num(row[5]), valor_produto=num(row[6]), frete_total=0.0,
            transportador=None, placa=placa_norm(row[7]), local_carga=limpo(row[9]), tomador=None,
            cliente=cliente, centro_custo=limpo(row[10]),
            observacao="Agregado fornecido por cliente" if cliente else None,
            aba="REC. AGREGADOS", linha=i, cnpj=limpo(row[11])))
    r.contagens["REC. BETUMINOSOS + REC. AGREGADOS"] = len(r.recebimentos)

    # chave natural duplicada (mesma NF, material, data e quantidade) – entra uma vez só
    chave = Counter((x["fornecedor"], x["nf"], x["material"], x["data"], round(x["quantidade"], 4)) for x in r.recebimentos)
    for k, n in chave.items():
        if n > 1:
            r.div("RECEB_DUPLICADO", "alerta", "REC. AGREGADOS", None,
                  f"{n} linhas idênticas: {k[0]} NF {k[1]} {k[2]} {k[3]:%d/%m/%Y} {br(k[4])} – entra 1 vez. Conferir se são cargas distintas.")


def checar_estoque(r: Resultado):
    """Saldo = entradas (NFs) − consumos. A planilha não tem estoque inicial: saldo negativo indica NF faltando."""
    ent = defaultdict(float)
    sai = defaultdict(float)
    vistos = set()
    for x in r.recebimentos:
        k = (x["fornecedor"], x["nf"], x["material"], x["data"], round(x["quantidade"], 4))
        if k not in vistos:
            vistos.add(k)
            ent[x["material"]] += x["quantidade"]
    for c in r.consumos:
        sai[c["material"]] += c["consumo"]
    unid = {"BPF": "l", "FILLER": "sc"}
    saldos = {}
    for m in sorted(set(ent) | set(sai)):
        saldo = ent[m] - sai[m]
        saldos[m] = dict(entradas=round(ent[m], 3), saidas=round(sai[m], 3), saldo=round(saldo, 3), unidade=unid.get(m, "t"))
        if saldo < -0.01:
            r.div("ESTOQUE_NEGATIVO", "erro", "ESTOQUE", None,
                  f"{m}: entradas {br(ent[m])} − consumos {br(sai[m])} = {br(saldo)} {unid.get(m, 't')}. "
                  f"Falta NF de entrada ou estoque inicial – lançar ajuste após inventário.")
    r.resumo["estoque"] = saldos


def ler_combustivel(wb, r: Resultado):
    ws = wb["ENTRADA COMBUSTIVEL"]
    for i, row in enumerate(ws.iter_rows(min_row=2, max_col=7, values_only=True), start=2):
        d = data(row[0])
        litros = num(row[4])
        if d is None or not litros:
            continue
        r.entradas_comb.append(dict(data=d, fornecedor=limpo(row[2]) or "[a preencher]",
                                    nf=str(nota_norm(row[3])), litros=litros, preco_l=num(row[5]), linha=i))
    r.contagens["ENTRADA COMBUSTIVEL"] = len(r.entradas_comb)

    ws = wb["CONTROLE COMBUSTIVEL"]
    entrada_planilha = saida_planilha = None
    for i, row in enumerate(ws.iter_rows(min_row=1, max_col=13, values_only=True), start=1):
        if row[0] == "ENTRADA:":
            entrada_planilha = num(row[1])
        if row[0] == "SAÍDA:":
            saida_planilha = num(row[1])
        if row[1] == "RESUMO POR CENTRO DE CUSTO":
            break
        d = data(row[0])
        litros = num(row[8])
        if d is None or not litros or i < 11:
            continue
        hora = row[4] if isinstance(row[4], dt.time) else None
        horod = num(row[5])
        r.abastecimentos.append(dict(
            data=d, hora=hora, equipamento=limpo(row[1]), responsavel=limpo(row[2]),
            placa=placa_norm(row[3]) if placa_norm(row[3]) and RE_PLACA.match(placa_norm(row[3]) or "") else None,
            horimetro=horod, ini=num(row[6]), fim=num(row[7]), litros=litros,
            locado=(str(row[9] or "").strip().upper() == "X") if (row[9] or row[10]) else None,
            abasteceu=limpo(row[11]), obra=limpo(row[12]), linha=i))
        ini, fim = num(row[6]), num(row[7])
        if ini is not None and fim is not None and abs((fim - ini) - litros) > 0.5:
            r.div("BOMBA_X_LITROS", "alerta", "CONTROLE COMBUSTIVEL", i,
                  f"{d:%d/%m/%Y} {row[1]}: bomba {br(ini,0)}→{br(fim,0)} = {br(fim-ini,0)} l × lançado {br(litros,0)} l")
    r.contagens["CONTROLE COMBUSTIVEL (abastecimentos)"] = len(r.abastecimentos)

    tot_e = sum(e["litros"] for e in r.entradas_comb)
    tot_s = sum(a["litros"] for a in r.abastecimentos)
    r.resumo["tanque"] = dict(entradas_l=tot_e, saidas_l=tot_s, saldo_l=tot_e - tot_s,
                              planilha_entrada=entrada_planilha, planilha_saida=saida_planilha)
    if entrada_planilha is not None and abs(entrada_planilha - tot_e) > 0.5:
        r.div("TANQUE_ENTRADA_DIF", "alerta", "CONTROLE COMBUSTIVEL", 4,
              f"Entrada do tanque na planilha {br(entrada_planilha,0)} l × NFs {br(tot_e,0)} l")
    if saida_planilha is not None and abs(saida_planilha - tot_s) > 0.5:
        r.div("TANQUE_SAIDA_DIF", "alerta", "CONTROLE COMBUSTIVEL", 5,
              f"Saída do tanque na planilha {br(saida_planilha,0)} l × abastecimentos {br(tot_s,0)} l")


def ler_equipamentos(wb, r: Resultado):
    ws = wb["CONTROLE_EQP"]
    blocos = [("GER-USINA", 1, 2, 4), ("GER-CANTEIRO", 5, 6, 8), ("PA-CARREG", 9, 10, 12),
              ("CALDEIRA", 13, 14, 16), ("BT-SKY2H34", 17, 18, 20), ("BT-QFL5H41", 22, 23, 25)]
    for i, row in enumerate(ws.iter_rows(min_row=9, max_col=27, values_only=True), start=9):
        d = data(row[0])
        if d is None:
            continue
        for cod, ci, cf, cl in blocos:
            ini, fim, lit = num(row[ci]), num(row[cf]), num(row[cl])
            if ini is None and fim is None:
                continue
            if ini is not None and fim is not None and fim < ini:
                r.div("HORIMETRO_REGRESSIVO", "erro", "CONTROLE_EQP", i,
                      f"{d:%d/%m/%Y} {cod}: final {br(fim,1)} < inicial {br(ini,1)} – não importado")
                continue
            if (ini in (None, 0)) and (fim in (None, 0)) and not lit:
                continue
            r.horimetros.append(dict(data=d, equipamento=cod, ini=ini, fim=fim, litros=lit, linha=i))
    r.contagens["CONTROLE_EQP (leituras)"] = len(r.horimetros)


def ler_conta_cap(wb, r: Resultado):
    ws = wb["C.C CSR"]
    resumo = None
    for i, row in enumerate(ws.iter_rows(min_row=1, max_col=8, values_only=True), start=1):
        d = data(row[1])
        if d is not None and num(row[3]):
            r.conta_cap.append(dict(data=d, cliente="#02", cap_t=num(row[3]), credito=num(row[4]),
                                    documento=f"C.C CSR linha {i}", linha=i))
        if row[0] == "Total CBUQ Produzido (t)":
            resumo = i + 1
        if resumo == i:
            r.resumo["cc_csr_planilha"] = dict(cbuq_t=num(row[0]), taxa=num(row[1]), consumo_cap_t=num(row[2]),
                                               fornecido_t=num(row[3]), saldo_t=num(row[4]))
    r.contagens["C.C CSR"] = len(r.conta_cap)

    forn_cc = sum(x["cap_t"] for x in r.conta_cap)
    nfs_csr = [x for x in r.recebimentos if x["material"] == "CAP5070" and x["cliente"] == "#02"]
    tot_nf = sum(x["quantidade"] for x in nfs_csr)
    cbuq_csr = sum(s["peso_t"] for s in r.saidas if s["cliente_codigo"] == "#02")
    taxa = (r.resumo.get("cc_csr_planilha") or {}).get("taxa") or 0.0476
    consumo = cbuq_csr * taxa
    r.resumo["cc_csr"] = dict(cbuq_csr_t=round(cbuq_csr, 2), taxa_pct=round(taxa * 100, 2),
                              cap_consumido_t=round(consumo, 2), fornecido_cc_t=round(forn_cc, 2),
                              saldo_cc_t=round(forn_cc - consumo, 2), cap_nf_tomador_csr_t=round(tot_nf, 2),
                              saldo_pelas_nfs_t=round(tot_nf - consumo, 2), nfs=len(nfs_csr))
    r.div("CC_CSR_INCOMPLETA", "erro", "C.C CSR", None,
          f"Conta corrente CSR soma {br(forn_cc)} t de CAP fornecido (2 lançamentos), mas REC. BETUMINOSOS tem "
          f"{len(nfs_csr)} NFs de CAP com tomador CSR = {br(tot_nf)} t. Saldo pela C.C: {br(forn_cc - consumo)} t; "
          f"saldo pelas NFs: {br(tot_nf - consumo)} t (consumo {br(cbuq_csr)} t × {br(taxa*100)}% = {br(consumo)} t). "
          f"Felipe precisa confirmar quais NFs entram na conta e a regra comercial.")
    cap_total = sum(c["consumo"] for c in r.consumos if c["material"] == "CAP5070")
    usinado = sum(p["qtd_usinada_t"] or 0 for p in r.producao)
    if usinado:
        taxa_real = 100 * cap_total / usinado
        r.resumo["taxa_cap_real_pct"] = round(taxa_real, 2)
        r.div("TAXA_CAP_MEDIA", "alerta", "CONTROLE_INSUMOS", None,
              f"Taxa média real de CAP = {br(cap_total, 3)} t ÷ {br(usinado)} t usinadas = {br(taxa_real)}% "
              f"(C.C CSR usa {br(taxa * 100)}%; traço = 5,10%). Definir qual taxa vale para a conta do cliente.")
    outros = defaultdict(float)
    for x in r.recebimentos:
        if x["material"] == "CAP5070" and x["cliente"] and x["cliente"] != "#02":
            outros[x["cliente"]] += x["quantidade"]
    if outros:
        r.div("CAP_OUTROS_CLIENTES", "alerta", "REC. BETUMINOSOS", None,
              "CAP comprado por outros clientes (sem conta corrente na planilha): "
              + "; ".join(f"{c} {br(t)} t" for c, t in outros.items()) + " – criar conta de CAP para eles?")


def ler_planejamento(wb, r: Resultado):
    """Abas PLANEJ MENSAL: previsto mensal por cliente. Só entra a aba cujo total PRODUZIDO bate com a produção do mês
    (os títulos das abas estão desatualizados); as demais viram divergência."""
    prod_mes = defaultdict(float)
    for s in r.saidas:
        prod_mes[s["data"].strftime("%Y-%m")] += s["peso_t"]
    nomes = {"NIEMAIA (PREF. SOUSA/PB)": "#04", "PREF. SOUSA/PB": "#08", "CSR - CONSTRUTORA": "#02", "IDEAL INFRA. E MONT.": "#03",
             "A L TEIXEIRA": "#01", "NIEMAIA (PJ 035/2026)": "#06", "CLC": "#07", "HARAS CARTAXO": "#05", "FENIX": "#09"}
    vistos = set()
    for nome in [n for n in wb.sheetnames if n.upper().startswith("PLANEJ MENSAL")]:
        ws = wb[nome]
        linhas, produzido = [], None
        for i, row in enumerate(ws.iter_rows(min_row=1, max_row=40, max_col=5, values_only=True), start=1):
            if row[3] == "PREVISTO" and num(row[4]):
                a, b = str(row[0] or "").strip().upper(), str(row[1] or "").strip().upper()
                cod = nomes.get(a) or nomes.get(b) or ("#04" if "NIEMAIA" in a and "SOUSA" in b else None)
                linhas.append(dict(cliente=cod, orgao=limpo(row[1]), cidade=limpo(row[2]), previsto_t=num(row[4]), linha=i, texto=a))
            if isinstance(row[0], str) and row[0].startswith("QUANT. TOTAL (TON) PRODUZIDA"):
                produzido = num(row[4])
        mes = next((m for m, t in prod_mes.items() if produzido is not None and abs(t - produzido) < 0.5), None)
        if mes is None:
            itens = "; ".join(f"{l['texto']} {br(l['previsto_t'])} t" for l in linhas)
            r.div("PLANEJ_MES_INDEFINIDO", "alerta", nome, None,
                  f"Total produzido da aba ({br(produzido)} t) não bate com nenhum mês – previsto não importado ({itens}).")
            continue
        for l in linhas:
            k = (mes, l["cliente"] or l["texto"])
            if k in vistos:
                continue
            vistos.add(k)
            if not l["cliente"]:
                r.div("PLANEJ_CLIENTE", "alerta", nome, l["linha"], f"Cliente {l['texto']!r} sem código – entra sem cliente")
            r.planejamento.append(dict(mes=mes, **l))
    r.contagens["PLANEJ MENSAL (previsto)"] = len(r.planejamento)


def ler_precos(wb, r: Resultado):
    ws = wb["CADASTROS"]
    refs = 0
    for row in ws.iter_rows(min_row=6, max_row=21, max_col=10, values_only=True):
        refs += sum(1 for v in row[4:10] if erro_excel(v))
    r.div("PRECO_REF", "erro", "CADASTROS", None,
          f"{refs} preços/t de cliente/usina com #REF! – receita não é calculável na planilha. "
          f"Preços legíveis: CSR 224,25 (jul–set), A L Teixeira 200,00 (ago–set), Ideal 200,00 (ago–set). "
          f"Demais = [a preencher].")
    ws = wb["PREÇO"]
    refs = sum(1 for row in ws.iter_rows(min_row=5, max_row=12, max_col=5, values_only=True) if erro_excel(row[4]))
    if refs:
        r.div("PRECO_SERVICO_REF", "erro", "PREÇO", None,
              f"{refs} itens da tabela de preços (usinagem c/ e s/ CAP, aplicação, transporte) com #REF!")


def ler_ficha(caminho: Path, r: Resultado):
    with open(caminho, encoding="utf-8") as fh:
        linhas = list(csv.DictReader(fh, delimiter=";"))
    apelido_cli = {"SOUZA-REIS": "#02", "NIEMAIA": "#04"}
    destino = {"MARTINS": "MARTINS/RN", "SOUSA": "SOUSA/PB"}
    cadastro = {v["placa"] for v in r.veiculos}
    notas_planilha = {s["numero_nota"] for s in r.saidas}
    for x in linhas:
        placa = placa_norm(x["placa_sugerida"])
        cli = apelido_cli.get(x["cliente_lido"].strip().upper())
        dest = next((v for k, v in destino.items() if k in x["destino_lido"].upper()), x["destino_lido"])
        r.ficha.append(dict(numero_nota=nota_norm(x["numero_nota"]), placa=placa, hora_inicial=x["hora_inicial"],
                            hora_final=x["hora_final"], peso_t=float(x["peso_t"]), cliente_codigo=cli,
                            cliente_lido=x["cliente_lido"], destino=dest, confianca=x["confianca"],
                            obs=x["observacao_leitura"]))
        if placa not in cadastro:
            r.div("FICHA_PLACA", "alerta", "FICHA 16/12", int(x["n"]),
                  f"Nota {x['numero_nota']}: placa {placa} sem cadastro (lida {x['placa_lida']})")
        if x["confianca"] != "alta":
            r.div("FICHA_LEITURA", "alerta", "FICHA 16/12", int(x["n"]),
                  f"Nota {x['numero_nota']} – confiança {x['confianca']}: {x['observacao_leitura']}")
        if x["numero_nota"] in notas_planilha:
            r.div("FICHA_NOTA_JA_LANCADA", "erro", "FICHA 16/12", int(x["n"]), f"Nota {x['numero_nota']} já existe na planilha")
    tot = round(sum(f["peso_t"] for f in r.ficha), 2)
    por_cli = defaultdict(lambda: [0, 0.0])
    for f in r.ficha:
        por_cli[f["cliente_lido"]][0] += 1
        por_cli[f["cliente_lido"]][1] += f["peso_t"]
    r.resumo["ficha_1612"] = dict(cargas=len(r.ficha), total_t=tot,
                                  por_cliente={k: (v[0], round(v[1], 2)) for k, v in por_cli.items()})
    if (len(r.ficha), tot) != REF_FICHA_1612:
        r.div("FICHA_TOTAL_DIF", "alerta", "FICHA 16/12", None,
              f"Leitura da foto: {len(r.ficha)} cargas / {br(tot)} t × spec {REF_FICHA_1612[0]} / {br(REF_FICHA_1612[1])} t "
              f"(dif. {br(tot - REF_FICHA_1612[1])} t). Por cliente: "
              + "; ".join(f"{k} {v[0]} cargas {br(v[1])} t" for k, v in por_cli.items())
              + ". Conferir com os tickets de balança antes de aprovar.")


# ----------------------------------------------------------------------------- SQL
def gerar_sql(r: Resultado, arquivo: str, sha: str) -> str:
    IMP = "(select id from _importacao)"
    U = f"(select id from public.usinas where codigo = {USINA_CODIGO})"
    out = ["-- Gerado por scripts/import_uaq.py – idempotente (ON CONFLICT DO NOTHING)",
           f"-- Arquivo: {arquivo}  sha256: {sha}", "begin;", "set local search_path = public, app;",
           "create temp table _importacao on commit drop as select gen_random_uuid() as id;"]

    def lote(cab: str, linhas: list[str], conflito: str):
        for k in range(0, len(linhas), 500):
            out.append(cab + "\n" + ",\n".join(linhas[k:k + 500]) + f"\n{conflito};")

    n_div = len(r.divergencias)
    out.append(
        "insert into public.importacoes (id, usina_id, arquivo, hash_sha256, tipo, registros_lidos, aprovados, rejeitados, relatorio) values "
        f"({IMP}, {U}, {q(arquivo)}, {q(sha)}, 'planilha_uaq', {sum(r.contagens.values())}, "
        f"{sum(r.contagens.values())}, {sum(1 for d in r.divergencias if d.severidade == 'erro')}, "
        f"{q(json.dumps(r.contagens, ensure_ascii=False))}::jsonb);")

    # veículos
    lote("insert into public.veiculos (placa, tipo, motorista, empresa, proprio) values",
         [f"({q(v['placa'])}, {q(v['tipo'])}::app.tipo_veiculo, {q(v['motorista'])}, {q(v['empresa'])}, {q(v['proprio'])})"
          for v in r.veiculos], "on conflict (placa) do nothing")

    # saídas
    lote("insert into public.saidas_cbuq (usina_id, data, numero_nota, placa, motorista, peso_t, peso_transportado_t, "
         "cliente_id, destino, observacao, origem, status, importacao_id, linha_origem) values",
         [f"({U}, {q(s['data'])}, {q(s['numero_nota'])}, {q(s['placa'])}, {q(s['motorista'])}, {q(s['peso_t'])}, "
          f"{q(s['peso_transportado_t'])}, (select id from public.clientes where codigo = {q(s['cliente_codigo'])}), "
          f"{q(s['destino'])}, {q(s['observacao'])}, 'planilha', 'aprovado', {IMP}, {s['linha']})"
          for s in r.saidas], "on conflict (usina_id, numero_nota) do nothing")

    # ficha 16/12 como rascunho (aguarda conferência com tickets)
    if r.ficha:
        lote("insert into public.saidas_cbuq (usina_id, data, numero_nota, placa, hora_inicial, hora_final, peso_t, "
             "cliente_id, destino, observacao, origem, status, importacao_id) values",
             [f"({U}, '2026-12-16', {q(f['numero_nota'])}, {q(f['placa'])}, {q(f['hora_inicial'])}, {q(f['hora_final'])}, "
              f"{q(f['peso_t'])}, (select id from public.clientes where codigo = {q(f['cliente_codigo'])}), {q(f['destino'])}, "
              f"{q(('Leitura da foto – confiança ' + f['confianca'] + ('. ' + f['obs'] if f['obs'] else '') + '. Cliente lido: ' + f['cliente_lido']))}, "
              f"'foto', 'rascunho', {IMP})" for f in r.ficha], "on conflict (usina_id, numero_nota) do nothing")

    # produção diária (usinado e espurgo do controle de insumos)
    lote("insert into public.producao_diaria (usina_id, data, qtd_usinada_t, espurgo_t, origem, importacao_id) values",
         [f"({U}, {q(p['data'])}, {q(p['qtd_usinada_t'])}, {q(p['espurgo_t'])}, 'planilha', {IMP})" for p in r.producao],
         "on conflict (usina_id, data) do nothing")

    # consumos (trigger gera a saída de estoque)
    lote("insert into public.consumo_insumos (usina_id, data, material_id, leitura_inicial, leitura_final, consumo, origem, importacao_id) values",
         [f"({U}, {q(c['data'])}, (select id from public.materiais where codigo = {q(c['material'])}), {q(c['ini'])}, {q(c['fim'])}, "
          f"{q(c['consumo'])}, 'planilha', {IMP})" for c in r.consumos],
         "on conflict (usina_id, data, material_id) do nothing")

    # recebimentos (trigger gera a entrada de estoque)
    vistos = set()
    linhas = []
    for x in r.recebimentos:
        k = (x["fornecedor"], x["nf"], x["material"], x["data"], round(x["quantidade"], 4))
        if k in vistos:
            continue
        vistos.add(k)
        linhas.append(
            f"({U}, {q(x['data'])}, {q(x['nf'])}, {q(x['fornecedor'])}, {q(x['cnpj'])}, "
            f"(select id from public.materiais where codigo = {q(x['material'])}), {q(round(x['quantidade'], 4))}, "
            f"{q(x['preco_unitario'])}, {q(x['valor_produto'])}, {q(x['frete_total'])}, {q(x['transportador'])}, "
            f"{q(x['placa'])}, {q(x['local_carga'])}, {q(x['tomador'])}, "
            f"(select id from public.clientes where codigo = {q(x['cliente'])}), {q(x['centro_custo'])}, "
            f"{q(x['observacao'])}, 'planilha', {IMP}, {x['linha']})")
    lote("insert into public.recebimentos (usina_id, data, nf, fornecedor, cnpj_fornecedor, material_id, quantidade, "
         "preco_unitario, valor_produto, frete_total, transportador, placa, local_carga, tomador, cliente_fornecedor_id, "
         "centro_custo, observacao, origem, importacao_id, linha_origem) values", linhas,
         "on conflict (usina_id, fornecedor, nf, material_id, data, quantidade) do nothing")

    # combustível
    T = f"(select id from public.tanques where usina_id = {U} and nome = 'Tanque diesel – usina')"
    lote("insert into public.entradas_combustivel (usina_id, tanque_id, data, fornecedor, nf, litros, preco_l, origem, importacao_id) values",
         [f"({U}, {T}, {q(e['data'])}, {q(e['fornecedor'])}, {q(e['nf'])}, {q(e['litros'])}, {q(e['preco_l'])}, 'planilha', {IMP})"
          for e in r.entradas_comb], "on conflict (usina_id, fornecedor, nf) do nothing")
    lote("insert into public.abastecimentos (usina_id, tanque_id, data, hora, equipamento_texto, placa, responsavel, "
         "horimetro_hodometro, leitura_bomba_inicial, leitura_bomba_final, litros, locado, abasteceu_acompanhou, destino_obra, "
         "origem, importacao_id, linha_origem) values",
         [f"({U}, {T}, {q(a['data'])}, {q(a['hora'])}, {q(a['equipamento'])}, {q(a['placa'])}, {q(a['responsavel'])}, "
          f"{q(a['horimetro'])}, {q(a['ini'])}, {q(a['fim'])}, {q(a['litros'])}, {q(a['locado'])}, {q(a['abasteceu'])}, "
          f"{q(a['obra'])}, 'planilha', {IMP}, {a['linha']})" for a in r.abastecimentos],
         "on conflict do nothing")

    # horímetros
    lote("insert into public.horimetros (usina_id, data, equipamento_id, inicial, final, litros_abastecidos, origem, importacao_id) values",
         [f"({U}, {q(h['data'])}, (select id from public.equipamentos where usina_id = {U} and codigo = {q(h['equipamento'])}), "
          f"{q(h['ini'])}, {q(h['fim'])}, {q(h['litros'])}, 'planilha', {IMP})" for h in r.horimetros],
         "on conflict (usina_id, data, equipamento_id) do nothing")

    # conta de CAP do cliente (como está na planilha)
    lote("insert into public.conta_cap_cliente (usina_id, cliente_id, data, cap_fornecido_t, credito_rs_t, documento) values",
         [f"({U}, (select id from public.clientes where codigo = {q(c['cliente'])}), {q(c['data'])}, {q(c['cap_t'])}, "
          f"{q(c['credito'])}, {q(c['documento'])})" for c in r.conta_cap],
         "on conflict (usina_id, cliente_id, data, documento) do nothing")

    # planejamento mensal (previsto no 1º dia do mês)
    lote("insert into public.planejamento (usina_id, cliente_id, orgao, cidade, data, previsto_t) values",
         [f"({U}, (select id from public.clientes where codigo = {q(p['cliente'])}), {q(p['orgao'])}, {q(p['cidade'])}, "
          f"{q(p['mes'] + '-01')}, {q(p['previsto_t'])})" for p in r.planejamento], "on conflict do nothing")

    # divergências desta importação
    if n_div:
        lote("insert into public.divergencias_importacao (usina_id, importacao_id, codigo, severidade, aba, linha, descricao) values",
             [f"({U}, {IMP}, {q(d.codigo)}, {q(d.severidade)}, {q(d.aba)}, {q(d.linha)}, {q(d.descricao)})"
              for d in r.divergencias], "on conflict do nothing")
    out.append("commit;")
    return "\n".join(out) + "\n"


def gerar_md(r: Resultado, arquivo: str) -> str:
    sev_ord = {"erro": 0, "alerta": 1, "info": 2}
    L = [f"# Relatório de divergências – importação UAQ.002", "",
         f"Arquivo: `{arquivo}`  ", f"Gerado em: {dt.datetime.now():%d/%m/%Y %H:%M}", "",
         "## 1. Totais de produção (PRODUÇÃO USINAS × spec seção 2.2)", "",
         "| Mês | Cargas importadas (un) | CBUQ importado (t) | Cargas spec (un) | CBUQ spec (t) | Situação |",
         "|---|---:|---:|---:|---:|---|"]
    for k, (c, t) in r.resumo["mensal"].items():
        rc, rt = REF_MENSAL.get(k, (None, None))
        ok = "OK" if (c, round(t, 2)) == (rc, rt) else "DIVERGE"
        L.append(f"| {k} | {c} | {br(t)} | {rc} | {br(rt)} | {ok} |")
    tc, tt = r.resumo["total"]
    L += [f"| **Total** | **{tc}** | **{br(tt)}** | **{REF_TOTAL[0]}** | **{br(REF_TOTAL[1])}** | "
          f"{'OK' if (tc, tt) == REF_TOTAL else 'DIVERGE'} |", "",
          "## 2. Registros por aba", "", "| Aba | Registros válidos (un) |", "|---|---:|"]
    for k, v in r.contagens.items():
        L.append(f"| {k} | {v} |")
    cc = r.resumo.get("cc_csr")
    if cc:
        L += ["", "## 3. Conta corrente de CAP – CSR", "",
              "| Item | Valor | Unidade |", "|---|---:|---|",
              f"| CBUQ CSR (planilha) | {br(cc['cbuq_csr_t'])} | t |",
              f"| Taxa média usada na C.C CSR | {br(cc['taxa_pct'])} | % |",
              f"| CAP consumido = CBUQ × taxa | {br(cc['cap_consumido_t'])} | t |",
              f"| CAP fornecido na aba C.C CSR | {br(cc['fornecido_cc_t'])} | t |",
              f"| **Saldo pela C.C CSR** | **{br(cc['saldo_cc_t'])}** | t |",
              f"| CAP com tomador CSR em REC. BETUMINOSOS ({cc['nfs']} NFs) | {br(cc['cap_nf_tomador_csr_t'])} | t |",
              f"| **Saldo considerando as NFs** | **{br(cc['saldo_pelas_nfs_t'])}** | t |", "",
              "Fórmula: saldo = CAP fornecido − (t do cliente × taxa média). Regra comercial a confirmar pelo Eng. Felipe."]
    tq = r.resumo.get("tanque")
    if tq:
        L += ["", "## 4. Tanque de diesel", "", "| Item | Importado (l) | Planilha (l) |", "|---|---:|---:|",
              f"| Entradas (NFs) | {br(tq['entradas_l'],0)} | {br(tq['planilha_entrada'],0)} |",
              f"| Saídas (abastecimentos) | {br(tq['saidas_l'],0)} | {br(tq['planilha_saida'],0)} |",
              f"| Saldo | {br(tq['saldo_l'],0)} | {br((tq['planilha_entrada'] or 0) - (tq['planilha_saida'] or 0),0)} |"]
    fi = r.resumo.get("ficha_1612")
    if fi:
        L += ["", "## 5. Ficha de saída 16/12/2026 (leitura da foto)", "",
              "| Cliente lido | Cargas (un) | Peso (t) |", "|---|---:|---:|"]
        for k, (c, t) in fi["por_cliente"].items():
            L.append(f"| {k} | {c} | {br(t)} |")
        L += [f"| **Total lido** | **{fi['cargas']}** | **{br(fi['total_t'])}** |",
              f"| Total na spec | {REF_FICHA_1612[0]} | {br(REF_FICHA_1612[1])} |", "",
              "Entra como **rascunho** (origem foto). Só conta na produção depois de aprovada."]
    L += ["", "## 6. Divergências", "", "| # | Severidade | Código | Aba | Linha | Descrição |", "|---:|---|---|---|---:|---|"]
    ordenadas = sorted(r.divergencias, key=lambda d: (sev_ord[d.severidade], d.codigo, d.linha or 0))
    for n, d in enumerate(ordenadas, 1):
        L.append(f"| {n} | {d.severidade} | {d.codigo} | {d.aba} | {d.linha or ''} | {d.descricao.replace('|', '/')} |")
    cont = Counter(d.severidade for d in r.divergencias)
    L += ["", f"Total: {cont.get('erro',0)} erros, {cont.get('alerta',0)} alertas, {cont.get('info',0)} informativos."]
    return "\n".join(L) + "\n"


def processar(planilha: Path, ficha: Path | None) -> Resultado:
    wb = openpyxl.load_workbook(planilha, data_only=True, read_only=True)
    r = Resultado()
    ler_veiculos(wb, r)
    ler_producao(wb, r)
    checar_producao(r)
    ler_insumos(wb, r)
    ler_recebimentos(wb, r)
    checar_estoque(r)
    ler_combustivel(wb, r)
    ler_equipamentos(wb, r)
    ler_conta_cap(wb, r)
    ler_precos(wb, r)
    ler_planejamento(wb, r)
    if ficha:
        ler_ficha(ficha, r)
    return r


def main(argv=None):
    ap = argparse.ArgumentParser(description="Importa a planilha UAQ.002 e gera SQL + relatório de divergências")
    ap.add_argument("planilha", type=Path)
    ap.add_argument("--saida", type=Path, default=Path("out"))
    ap.add_argument("--ficha", type=Path, help="CSV da ficha de saída lida da foto (opcional)")
    a = ap.parse_args(argv)
    if not a.planilha.exists():
        sys.exit(f"Planilha não encontrada: {a.planilha}")
    a.saida.mkdir(parents=True, exist_ok=True)
    sha = hashlib.sha256(a.planilha.read_bytes()).hexdigest()
    try:
        r = processar(a.planilha, a.ficha)
    except KeyError as e:
        sys.exit(f"Aba esperada não encontrada na planilha: {e}")
    nome = a.planilha.name
    (a.saida / "import_uaq.sql").write_text(gerar_sql(r, nome, sha), encoding="utf-8")
    (a.saida / "divergencias.md").write_text(gerar_md(r, nome), encoding="utf-8")
    with open(a.saida / "divergencias.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["severidade", "codigo", "aba", "linha", "descricao"])
        for d in r.divergencias:
            w.writerow([d.severidade, d.codigo, d.aba, d.linha or "", d.descricao])
    (a.saida / "resumo.json").write_text(json.dumps(
        {"contagens": r.contagens, **{k: v for k, v in r.resumo.items() if k != "resumo_planilha"}},
        ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    cont = Counter(d.severidade for d in r.divergencias)
    print(f"Produção: {r.resumo['total'][0]} cargas / {br(r.resumo['total'][1])} t")
    print(f"Divergências: {cont.get('erro',0)} erros, {cont.get('alerta',0)} alertas, {cont.get('info',0)} info")
    print(f"Arquivos em {a.saida.resolve()}")


if __name__ == "__main__":
    main()
