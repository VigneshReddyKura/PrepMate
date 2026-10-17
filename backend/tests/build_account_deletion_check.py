"""Build a rollback-only Supabase SQL Editor test; never connects to a database.

Usage from backend:
  python tests/build_account_deletion_check.py --output ../docs/account-deletion-check.sql
Run the entire generated query together. It applies migration 003 twice to check
repeatability, exercises real PostgreSQL cascades, then rolls everything back.
"""
import argparse
from pathlib import Path


def build():
    root = Path(__file__).resolve().parents[1]
    migration = (root / "migrations/003_account_deletion.sql").read_text(encoding="utf-8")
    if migration.count("\nbegin;\n") != 1 or not migration.endswith("commit;\n"):
        raise ValueError("Migration transaction boundaries changed; review the test builder")
    body = migration.replace("\nbegin;\n", "\n", 1).removesuffix("commit;\n")
    fixture = (root / "tests/account_deletion_fixture.sql").read_text(encoding="utf-8")
    return ("-- ROLLBACK-ONLY verification: run this whole query, never a selection.\n"
            "begin;\n" + body + "\n-- Repeat to verify idempotency.\n" + body + "\n" + fixture + "\nrollback;\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.write_text(build(), encoding="utf-8")
    print(f"Created rollback-only verification: {args.output}")
