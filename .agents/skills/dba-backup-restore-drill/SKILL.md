---
name: "DBA Backup and Restore Drill"
description: "Validates that database backups are complete and actually restorable by running a point-in-time restore into an isolated target and verifying integrity and RPO/RTO; use for scheduled DR drills, before a risky migration, or to prove a backup strategy works."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "data"
tags: ["database", "backup", "restore", "disaster-recovery", "postgres"]
icon: "shield"
prerequisites:
  - id: "pg-tools"
    label: "PostgreSQL backup tools (pg_dump/pg_restore)"
    check:
      kind: "binary"
      value: "pg_restore"
      version: ">=14"
    severity: "warn"
    install: "brew install libpq && brew link --force libpq"
    docs: "https://www.postgresql.org/docs/current/app-pgrestore.html"
  - id: "backup-location"
    label: "Backup storage location configured"
    check:
      kind: "env"
      value: "BACKUP_TARGET"
    severity: "warn"
    install: "export BACKUP_TARGET=s3://bucket/prefix or a local backup directory"
---

# DBA Backup and Restore Drill

Use this skill to prove a backup is restorable, not just present, and to measure recovery objectives.

A backup that has never been restored is unverified. Always restore into an isolated, throwaway target; never restore over a live database.

## Inputs

The backup artifact or PITR window (logical dump, physical base backup + WAL, or snapshot), the stated RPO/RTO targets, and a connection or host for an isolated restore target.

## Safety

- Restore only into a fresh, isolated database or instance; never point a restore at a production or shared connection string.
- Confirm the restore target host and database name with the user before executing, and refuse if it resolves to a known production host.
- Treat dumped data as sensitive; do not copy restored data outside the drill environment and tear down the target afterward.
- Do not delete or rotate existing backups as part of a drill.

## Workflow

1. Locate the most recent backup and confirm its size, timestamp, and checksum.
   ```bash
   ls -lh "$BACKUP_TARGET" 2>/dev/null || aws s3 ls "$BACKUP_TARGET" --recursive | tail -5
   ```
2. Provision an isolated restore target and record the start time for RTO measurement.
3. Restore the backup into the throwaway target.
   ```bash
   pg_restore --no-owner --no-privileges -d "$RESTORE_URL" --jobs=4 backup.dump
   ```
4. For PITR, replay WAL to a target time and verify the recovery reached a consistent point.
   ```sql
   SELECT pg_is_in_recovery(), pg_last_wal_replay_lsn();
   ```
5. Verify integrity: row counts on key tables, a checksum of a known table, and that critical foreign keys and sequences survived.
   ```sql
   SELECT relname, n_live_tup FROM pg_stat_user_tables ORDER BY n_live_tup DESC LIMIT 10;
   ```
6. Compute actual RPO (newest data timestamp lost) and RTO (wall-clock to usable) and compare to targets.
7. Tear down the isolated target and confirm no drill artifacts remain.

## Summary

Reports whether the restore succeeded, integrity-check results (row counts, checksums, constraints), measured RPO and RTO versus targets, and any gaps in the backup strategy with remediation.
