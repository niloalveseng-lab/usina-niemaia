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
