#!/usr/bin/env python3
"""Gera public/demo/dados.json a partir da planilha UAQ.002 para o MODO DEMONSTRAÇÃO do front.

O modo demonstração roda sem Supabase (só no seu computador), com os dados reais da planilha.
public/demo/ está no .gitignore: dados da empresa não vão para o repositório.

Uso: python scripts/export_demo.py "data/raw/CONTROLE DE USINA - UAQ.002.xlsx"
"""
import json
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import import_uaq as iu  # noqa: E402

CLIENTES = [
    ("#01", "A L TEIXEIRA", False), ("#02", "CSR - CONSTRUTORA", False), ("#03", "IDEAL INFRA. E MONT.", False),
    ("#04", "NIEMAIA (PREF. SOUSA/PB)", True), ("#05", "HARAS CARTAXO", False), ("#06", "NIEMAIA (PJ 035/2026)", True),
    ("#07", "CLC", False), ("#08", "PREF. SOUSA/PB", False), ("#09", "FENIX", False),
]
PRECOS = [  # (cliente, início, fim, R$/t) – só os legíveis na planilha
    ("#02", "2026-07-01", "2026-09-30", 224.25), ("#01", "2026-08-01", "2026-09-30", 200.0),
    ("#03", "2026-08-01", "2026-09-30", 200.0),
]

MATERIAIS = [  # mesmo cadastro do seed.sql
    ("CAP5070", "CAP 50/70", "t", "betuminoso"), ("BPF", "BPF (óleo combustível)", "l", "combustivel"),
    ("RR2C", "Emulsão RR-2C", "t", "betuminoso"), ("ECODOPE", "ECO-DOPE", "balde", "aditivo"),
    ("BRITA19", "Brita nº 19", "t", "agregado"), ("BRITA12", "Brita nº 12 / cascalhinho 3/8\"", "t", "agregado"),
    ("PO_PEDRA", "Pó de pedra", "t", "agregado"), ("FILLER", "Filler – cal CH-1 (sc 25 kg)", "sc", "agregado"),
]
EQUIPAMENTOS = [  # custo mensal da aba CADASTROS (seed.sql); medidor: h = horímetro, km = hodômetro
    ("GER-USINA", "Gerador (usina)", True, 12000.0, "h"), ("GER-CANTEIRO", "Gerador (canteiro)", False, 3500.0, "h"),
    ("PA-CARREG", "Pá carregadeira", True, 20000.0, "h"), ("CALDEIRA", "Caldeira", True, None, "h"),
    ("BT-SKY2H34", "Caçamba bitruck SKY-2H34", True, None, "km"), ("BT-QFL5H41", "Caçamba bitruck QFL-5H41", True, None, "km"),
]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    planilha = Path(sys.argv[1])
    if not planilha.exists():
        sys.exit(f"Planilha não encontrada: {planilha}")
    r = iu.processar(planilha, RAIZ / "data" / "ficha_2026-12-16.csv")
    out = RAIZ / "public" / "demo"
    out.mkdir(parents=True, exist_ok=True)

    saidas = [dict(id=f"p{s['linha']}", data=s["data"].isoformat(), numero_nota=s["numero_nota"], placa=s["placa"],
                   motorista=s["motorista"], peso_t=s["peso_t"], cliente_codigo=s["cliente_codigo"], destino=s["destino"],
                   obra_destino=None, hora_inicial=None, hora_final=None, origem="planilha", status="aprovado")
              for s in r.saidas]
    ficha = [dict(n=i + 1, numero_nota=f["numero_nota"], placa=f["placa"], hora_inicial=f["hora_inicial"],
                  hora_final=f["hora_final"], peso_t=f["peso_t"], cliente_lido=f["cliente_lido"],
                  cliente_codigo=f["cliente_codigo"], destino=f["destino"], confianca=f["confianca"], observacao=f["obs"])
             for i, f in enumerate(r.ficha)]
    insumos = {}
    for p in r.producao:
        insumos[p["data"].isoformat()] = dict(data=p["data"].isoformat(), usinado_t=p["qtd_usinada_t"], espurgo_t=p["espurgo_t"])
    for c in r.consumos:
        d = insumos.setdefault(c["data"].isoformat(), dict(data=c["data"].isoformat(), usinado_t=None, espurgo_t=None))
        d[c["material"]] = c["consumo"]
    vistos, receb = set(), []
    for x in r.recebimentos:
        k = (x["fornecedor"], x["nf"], x["material"], x["data"], round(x["quantidade"], 4))
        if k in vistos:
            continue
        vistos.add(k)
        receb.append(dict(id=f"r{x['aba'][5]}{x['linha']}", data=x["data"].isoformat(), nf=x["nf"], fornecedor=x["fornecedor"],
                          cnpj=x["cnpj"], material=x["material"], quantidade=x["quantidade"], preco_unitario=x["preco_unitario"],
                          valor_produto=x["valor_produto"], frete_total=x["frete_total"], transportador=x["transportador"],
                          placa=x["placa"], tomador=x["tomador"], cliente_codigo=x["cliente"], centro_custo=x["centro_custo"],
                          observacao=x["observacao"], origem="planilha"))
    abast = [dict(id=f"a{a['linha']}", data=a["data"].isoformat(), hora=a["hora"].strftime("%H:%M") if a["hora"] else None,
                  equipamento=a["equipamento"], placa=a["placa"], responsavel=a["responsavel"], horimetro=a["horimetro"],
                  bomba_ini=a["ini"], bomba_fim=a["fim"], litros=a["litros"], locado=a["locado"], obra=a["obra"], origem="planilha")
             for a in r.abastecimentos]
    entradas = [dict(id=f"e{e['linha']}", data=e["data"].isoformat(), fornecedor=e["fornecedor"], nf=e["nf"], litros=e["litros"],
                     preco_l=e["preco_l"], origem="planilha") for e in r.entradas_comb]
    horim = [dict(data=h["data"].isoformat(), equipamento=h["equipamento"], inicial=h["ini"], final=h["fim"], litros=h["litros"])
             for h in r.horimetros]
    dados = dict(
        gerado_de=planilha.name,
        usinas=[dict(codigo=1, nome="PATOS/PB", capacidade_th=None, status="cadastrada"),
                dict(codigo=2, nome="APARECIDA/PB (UAQ-02)", capacidade_th=120, status="operacao"),
                dict(codigo=3, nome="CAMPINA GRANDE/PB", capacidade_th=None, status="cadastrada")],
        clientes=[dict(codigo=c, nome=n, e_niemaia=e) for c, n, e in CLIENTES],
        precos=[dict(cliente_codigo=c, inicio=i, fim=f, preco_t=p) for c, i, f, p in PRECOS],
        veiculos=[dict(placa=v["placa"], motorista=v["motorista"], empresa=v["empresa"]) for v in r.veiculos],
        traco=dict(nome="CBUQ Faixa C – UAQ-02", teor_cap_pct=5.10, bpf_l_t=7.06, tolerancia_pp=0.30),
        tanque=r.resumo["tanque"],
        saidas=saidas,
        insumos=sorted(insumos.values(), key=lambda x: x["data"]),
        materiais=[dict(codigo=c, nome=n, unidade=u, grupo=g) for c, n, u, g in MATERIAIS],
        equipamentos=[dict(codigo=c, descricao=d, proprio=p, custo_mensal=v, medidor=m) for c, d, p, v, m in EQUIPAMENTOS],
        recebimentos=receb,
        entradas_combustivel=entradas,
        abastecimentos=abast,
        horimetros=horim,
        ficha_exemplo=dict(data="2026-12-16", imagem="/demo/ficha-2026-12-16.jpg", linhas=ficha),
    )
    (out / "dados.json").write_text(json.dumps(dados, ensure_ascii=False), encoding="utf-8")
    foto = next((RAIZ / "data" / "raw").glob("*ficha*16*12*.jp*g"), None)
    if foto:
        shutil.copy(foto, out / "ficha-2026-12-16.jpg")
    print(f"{len(saidas)} saídas, {len(insumos)} dias de insumos -> {out / 'dados.json'}"
          + ("" if foto else " (sem foto da ficha em data/raw/)"))


if __name__ == "__main__":
    main()
