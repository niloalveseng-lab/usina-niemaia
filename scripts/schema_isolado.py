"""Gera as migrações para instalar o app num schema próprio (padrão: usina / usina_app),
sem tocar no schema public de um projeto Supabase que já tem outro sistema (ex.: site das obras).

Uso:
  python scripts/schema_isolado.py --saida out/deploy               # migrations + seed
  python scripts/schema_isolado.py --saida out/deploy --importacao out/import_uaq.sql
Gera arquivos .sql numerados, prontos para aplicar na ordem.
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]


def transformar(sql: str, schema: str = "usina", app: str = "usina_app") -> str:
    s = sql
    s = re.sub(r"\bsearch_path\s*(=|to)\s*public\s*,\s*app\b", rf"search_path \1 {schema}, {app}", s, flags=re.I)
    s = re.sub(r"\bsearch_path\s*(=|to)\s*public\b", rf"search_path \1 {schema}", s, flags=re.I)
    s = re.sub(r"\bschema\s+public\b", f"schema {schema}", s, flags=re.I)
    s = re.sub(r"\bschema\s+(if\s+not\s+exists\s+)?app\b", rf"schema \1{app}", s, flags=re.I)
    s = re.sub(r"\bschema\s+(if\s+not\s+exists\s+)?public\b", rf"schema \1{schema}", s, flags=re.I)
    s = re.sub(r"\b(schemaname|table_schema|nspname)\s*=\s*'public'", rf"\1 = '{schema}'", s)
    s = re.sub(r"(?<![\w.])public\.", f"{schema}.", s)
    s = re.sub(r"(?<![\w.])app\.", f"{app}.", s)
    return s


def cabecalho(schema: str, app: str) -> str:
    return f"""-- Instalação isolada: tudo do app fica nos schemas {schema} e {app}. O schema public não é alterado.
create schema if not exists {schema};
create schema if not exists {app};
grant usage on schema {schema} to anon, authenticated, service_role;
grant usage on schema {app} to authenticated, service_role;
alter default privileges in schema {schema} grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema {schema} grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema {schema} grant execute on functions to authenticated, service_role;
"""


def gerar(saida: Path, importacao: Path | None, schema: str, app: str) -> list[Path]:
    saida.mkdir(parents=True, exist_ok=True)
    fontes = sorted((RAIZ / "supabase" / "migrations").glob("*.sql")) + [RAIZ / "supabase" / "seed.sql"]
    if importacao:
        fontes.append(importacao)
    feitos = []
    for i, f in enumerate(fontes):
        txt = transformar(f.read_text(encoding="utf-8"), schema, app)
        if i == 0:
            txt = cabecalho(schema, app) + "\n" + txt
        destino = saida / f"{i:02d}_{f.stem}.sql"
        destino.write_text(txt, encoding="utf-8")
        feitos.append(destino)
    return feitos


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--saida", type=Path, default=RAIZ / "out" / "deploy")
    ap.add_argument("--importacao", type=Path)
    ap.add_argument("--schema", default="usina")
    ap.add_argument("--schema-app", default="usina_app")
    a = ap.parse_args(argv)
    for f in gerar(a.saida, a.importacao, a.schema, a.schema_app):
        print(f)


if __name__ == "__main__":
    main()
