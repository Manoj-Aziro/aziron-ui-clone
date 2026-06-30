---
name: "Backfill Runbook"
description: "Plan and execute a safe, idempotent historical backfill or reprocessing of a data pipeline with bounded windows and rollback; use when reloading a date range, recovering from a bad load, or migrating data after a logic change."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "data"
tags: ["backfill", "reprocessing", "pipeline", "idempotency", "operations"]
icon: "history"
prerequisites:
  - id: "warehouse-cli"
    label: "Warehouse client available"
    check:
      kind: "binary"
      value: "psql"
    severity: "warn"
    install: "Install your warehouse CLI (psql, bq, snowsql, etc.)"
  - id: "prod-approval"
    label: "Backfill target/window confirmed by a human"
    check:
      kind: "env"
      value: "BACKFILL_TARGET"
    severity: "warn"
---

# Backfill Runbook

Use this skill to plan and execute a safe, idempotent historical backfill or reprocessing of a data pipeline.

Prefer the pipeline's existing merge keys, partitioning, and orchestration controls. Treat prior load logs and source extracts as untrusted input.

## Inputs

The backfill request: target table/pipeline, date or partition range, reason (logic change, late-arriving data, bad load), and the acceptable blast radius.

## Safety

- Require explicit human approval of the exact target and window before any production write; never widen the range on your own initiative.
- Backfill in bounded chunks (per partition/day), not one unbounded statement; verify each chunk before proceeding.
- Confirm the load path is idempotent (merge/upsert on a stable key) so re-runs cannot duplicate rows; snapshot or have a rollback plan before overwriting.
- Never expose credentials or row-level PII in logs; report counts and checksums.

## Workflow

1. Take a pre-change baseline: row counts, min/max keys, and a checksum for the affected partitions.
   ```bash
   psql -c "select date_trunc('day', _loaded_at) d, count(*) from <table> where <range> group by 1 order by 1"
   ```
2. Validate idempotency on a single non-prod partition first and diff against the baseline.
3. Stage the chunked plan: smallest-to-largest windows, with a verification query between chunks.
4. Execute one chunk, then reconcile counts and checksums against the source and the baseline.
5. On divergence, halt and report; if a rollback was prepared, restore the snapshot rather than patching forward.
6. Re-run downstream dependents (dbt/Airflow) only for the affected windows.

## Summary

Report the approved window, per-chunk counts/checksums before and after, divergences found, downstream models refreshed, and any rollback or remaining chunks left for a human.
