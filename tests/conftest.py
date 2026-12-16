"""Fixtures dos testes.

Variáveis de ambiente:
  UAQ_XLSX   caminho da planilha (padrão: data/raw/CONTROLE DE USINA - UAQ.002.xlsx)
  TEST_PG    conninfo de um Postgres 15+ descartável, ex.: "host=localhost port=54322 user=postgres password=postgres"
             (o teste cria e apaga o banco usina_pytest). Sem TEST_PG, os testes de banco são pulados.
"""
import os
import subprocess
import sys
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))

XLSX = Path(os.environ.get("UAQ_XLSX", RAIZ / "data" / "raw" / "CONTROLE DE USINA - UAQ.002.xlsx"))
FICHA = RAIZ / "data" / "ficha_2026-12-16.csv"
TEST_PG = os.environ.get("TEST_PG")
# USINA_SCHEMA=usina roda tudo na instalação isolada (schemas usina/usina_app) ao lado de um "public" de outro sistema
SCHEMA = os.environ.get("USINA_SCHEMA")
DB = "usina_pytest"


@pytest.fixture(scope="session")
def planilha():
    if not XLSX.exists():
        pytest.skip(f"planilha não encontrada em {XLSX} (defina UAQ_XLSX)")
    return XLSX


@pytest.fixture(scope="session")
def resultado(planilha):
    import import_uaq
    return import_uaq.processar(planilha, FICHA)


class Pg:
    def __init__(self, conninfo):
        self.conninfo = conninfo

    def run(self, sql=None, file=None, db=DB, check=True, transformar=True):
        cmd = ["psql", f"{self.conninfo} dbname={db}", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-F", "|"]
        if SCHEMA and transformar and db == DB:
            from schema_isolado import transformar as tr
            import tempfile
            txt = tr(Path(file).read_text(encoding="utf-8") if file else sql, SCHEMA, f"{SCHEMA}_app")
            with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False, encoding="utf-8") as t:
                t.write(txt)
            file = t.name
        cmd += ["-f", str(file)] if file else ["-c", sql]
        p = subprocess.run(cmd, capture_output=True, text=True)
        if check and p.returncode != 0:
            raise AssertionError(p.stderr)
        return p

    def val(self, sql, **kw):
        return self.run(sql, **kw).stdout.strip()

    def como(self, user_id, sql, check=True):
        """Executa como usuário autenticado (RLS ativa)."""
        claims = '{"sub":"%s","role":"authenticated"}' % user_id
        return self.run(f"begin; set local role authenticated; set local request.jwt.claims = '{claims}'; {sql}; commit;",
                        check=check)


@pytest.fixture(scope="session")
def pg(tmp_path_factory, planilha):
    if not TEST_PG:
        pytest.skip("defina TEST_PG para rodar os testes de banco")
    import import_uaq
    pg = Pg(TEST_PG)
    pg.run(f"drop database if exists {DB}", db="postgres")
    pg.run(f"create database {DB}", db="postgres")
    pg.run(file=RAIZ / "tests" / "sql" / "00_supabase_stub.sql", transformar=False)
    if SCHEMA:
        from schema_isolado import cabecalho
        pg.run(file=RAIZ / "tests" / "sql" / "01_outro_sistema_public.sql", transformar=False)
        pg.run(cabecalho(SCHEMA, f"{SCHEMA}_app"), transformar=False)
    for f in sorted((RAIZ / "supabase" / "migrations").glob("*.sql")):
        pg.run(file=f)
    pg.run(file=RAIZ / "supabase" / "seed.sql")
    pg.run(file=RAIZ / "supabase" / "seed.sql")  # seed idempotente
    out = tmp_path_factory.mktemp("import")
    import_uaq.main([str(planilha), "--saida", str(out), "--ficha", str(FICHA)])
    pg.sql_import = out / "import_uaq.sql"
    pg.run(file=pg.sql_import)
    yield pg
    if not os.environ.get("KEEP_DB"):
        pg.run(f"drop database if exists {DB} with (force)", db="postgres")
