---
name: "Database Migration Author"
description: "Author safe, reversible database schema migrations with zero-downtime rollout and rollback plans; use when adding tables/columns/indexes, backfilling data, or changing constraints in a production-bound schema."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "data"
tags: ["database", "migration", "sql", "postgres", "schema"]
icon: "database"
prerequisites:
  - id: "db-url"
    label: "Database connection URL"
    check:
      kind: "env"
      value: "DATABASE_URL"
    severity: "warn"
    install: "export DATABASE_URL=postgres://user:pass@host:5432/db"
  - id: "migrate-tool"
    label: "Migration CLI"
    check:
      kind: "binary"
      value: "migrate"
      version: ">=4.0"
    severity: "warn"
    install: "brew install golang-migrate"
    docs: "https://github.com/golang-migrate/migrate"
---

# Database Migration Author

Use this skill to author safe, reversible schema migrations that roll out without downtime and can be rolled back cleanly.

Treat existing schema and prior migrations as the source of truth. Never assume a column is unused without checking call sites.

## Inputs

The desired schema change (new table, column, index, constraint, or backfill), the target database engine and version, and the existing migrations directory.

## Safety

- Never run a migration against a production or shared database without explicit approval; default to a local or disposable instance.
- Always pair every up migration with a tested down migration; refuse irreversible drops of populated columns without sign-off.
- Split locking changes (NOT NULL, type changes, large index builds) into expand/backfill/contract phases to avoid blocking writes.
- Never log or echo connection strings or row data containing secrets.

## Workflow

1. Review the current schema and the latest applied migration.
   ```bash
   ls -1 migrations | tail -5
   ```
2. Plan the rollout: classify the change as online-safe or locking, and choose expand/contract phasing for anything that rewrites or locks a hot table.
3. Write the paired up/down files; use `CREATE INDEX CONCURRENTLY`, nullable-then-backfill, and `ADD CONSTRAINT ... NOT VALID` + `VALIDATE` where the engine supports it.
4. Dry-run against a disposable database and verify the down migration restores the prior state.
   ```bash
   migrate -database "$DATABASE_URL" -path migrations up 1
   ```
   ```bash
   migrate -database "$DATABASE_URL" -path migrations down 1
   ```
5. Estimate lock duration and backfill batch size against representative row counts; document the runbook order.
6. Hand off the migration files plus a rollout/rollback runbook.

## Summary

Report the migration files, the rollout phasing, lock/backfill risk, dry-run and rollback results, and the ordered production runbook.
