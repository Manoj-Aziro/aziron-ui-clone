---
name: "Query Performance Optimization"
description: "Diagnose and fix slow database queries and N+1 access patterns using EXPLAIN plans, indexing, and batching; use when an endpoint is slow, a query times out, or load profiles reveal a hot path."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "backend"
tags: ["performance", "database", "sql", "indexing", "profiling"]
icon: "gauge"
prerequisites:
  - id: "db-url"
    label: "Database connection URL"
    check:
      kind: "env"
      value: "DATABASE_URL"
    severity: "warn"
    install: "export DATABASE_URL=postgres://user:pass@host:5432/db"
---

# Query Performance Optimization

Use this skill to diagnose and fix slow queries, N+1 access patterns, and missing indexes on a hot backend path, grounded in real execution plans rather than guesses.

Measure before changing. Treat query logs and timing data as the source of truth, not intuition.

## Inputs

The slow endpoint or query, an EXPLAIN/profiler output or slow-query log if available, the relevant ORM/query code, and the schema with current indexes.

## Safety

- Run EXPLAIN and profiling against a read replica or representative copy; never run experimental DDL on production without approval.
- Add indexes with `CONCURRENTLY` (or the engine's online equivalent) and assess write-amplification before committing.
- Never paste real row data containing PII into reports; summarize shapes and counts instead.
- Keep changes scoped to the hot path; do not rewrite unrelated queries opportunistically.

## Workflow

1. Reproduce and measure the slow path with the actual plan.
   ```bash
   psql "$DATABASE_URL" -c 'EXPLAIN (ANALYZE, BUFFERS) <query>;'
   ```
2. Classify the bottleneck: sequential scan, N+1 loop in the ORM, missing/unused index, sort spill, or over-fetching columns.
3. For N+1, batch with a join, `IN (...)`, or a dataloader; for scans, design a covering or partial index matching the predicate and ordering.
4. Apply the fix, then re-measure the same query and confirm a real plan change (index used, rows examined down).
   ```bash
   psql "$DATABASE_URL" -c 'EXPLAIN (ANALYZE, BUFFERS) <query>;'
   ```
5. Check the change does not regress write throughput or other queries that share the table.
6. Hand off with before/after timings and the plan diff.

## Summary

Report the diagnosed bottleneck, the fix applied, before/after latency and plan changes, write-amplification impact, and any remaining hot paths.
