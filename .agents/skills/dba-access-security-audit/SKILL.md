---
name: "DBA Access and Security Audit"
description: "Audits database access and configuration for least-privilege violations, over-broad grants, weak authentication, missing encryption, and unsafe defaults, producing a prioritized hardening plan; use during a security review, access recertification, compliance prep, or after onboarding/offboarding."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "security"
tags: ["database", "security", "access-control", "postgres", "audit"]
icon: "lock"
prerequisites:
  - id: "psql-client"
    label: "PostgreSQL client (psql) installed"
    check:
      kind: "binary"
      value: "psql"
      version: ">=14"
    severity: "warn"
    install: "brew install libpq && brew link --force libpq"
  - id: "audit-db-url"
    label: "Connection with privilege to read catalogs"
    check:
      kind: "env"
      value: "DATABASE_URL"
    severity: "warn"
    install: "export DATABASE_URL=postgres://auditor:pass@host:5432/db"
---

# DBA Access and Security Audit

Use this skill to find who can do what to the database and where the configuration is unsafe, then prioritize fixes.

This is a read-only audit. Treat role names, configuration, and grants as sensitive; report findings, do not act on them automatically.

## Inputs

The target database and engine version, the access model (roles, groups, app vs. human users), compliance requirements (SOC 2, PCI, HIPAA), and a list of current team members for recertification.

## Safety

- Read-only: do not `REVOKE`, `DROP ROLE`, rotate passwords, or alter `pg_hba.conf` automatically; produce remediation statements for human review.
- Never print password hashes, secrets, or full connection strings; report only role names and grant scope.
- Flag, do not delete, unknown or orphaned roles; account removal requires human confirmation against the team roster.
- Scope all queries to system catalogs; do not read application data rows.

## Workflow

1. Enumerate superusers and roles with elevated attributes — these are the highest-risk accounts.
   ```sql
   SELECT rolname, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls FROM pg_roles WHERE rolsuper OR rolcreaterole OR rolbypassrls;
   ```
2. Find over-broad grants: PUBLIC privileges and write access on sensitive schemas.
   ```sql
   SELECT grantee, table_schema, privilege_type FROM information_schema.role_table_grants WHERE grantee='PUBLIC';
   ```
3. Check authentication and transport security: SSL enforcement and password encryption method.
   ```sql
   SHOW ssl; SHOW password_encryption;
   ```
4. Review `pg_hba.conf` rules for `trust`/`password` (cleartext) entries or wide CIDR ranges, and confirm `scram-sha-256` is in use.
5. Recertify human roles against the team roster, flagging accounts for departed members and shared/app credentials used interactively.
6. Check at-rest protections and audit logging: that `log_connections`, `log_disconnections`, and statement logging meet the compliance bar.
7. Draft least-privilege remediation (group roles, scoped grants, `REVOKE` from PUBLIC) as reviewable statements, ranked by risk.

## Summary

Reports a ranked list of access and configuration findings (superuser sprawl, PUBLIC grants, weak auth, missing SSL/encryption, stale accounts, audit-logging gaps) each with severity, evidence, and a ready-to-review remediation statement.
