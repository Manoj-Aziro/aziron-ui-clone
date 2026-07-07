---
name: data-pipeline-setup
description: Use when standing up a new data ingestion or transformation pipeline and no dbt project or Airflow DAG scaffolding exists yet for the source or workflow being built
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: codex
---

# Data Pipeline Setup (Codex CLI)

## Overview

Bootstraps a new data ingestion or transformation pipeline (a dbt project or an Airflow DAG) with working scaffolding, a verified connection to the warehouse/source, and a first successful run — so the pipeline is ready for iterative model/report development instead of starting from a blank script.

## When to Use

- A new data source or transformation needs a repeatable, version-controlled pipeline instead of an ad hoc script.
- Standing up the first dbt project (or Airflow DAG) for a warehouse/team that doesn't have one yet.
- Adding a new environment (dev/staging/prod) that needs its own pipeline scaffolding and connection profile.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "python3",
      "label": "Python 3 installed",
      "check": {"kind": "binary", "value": "python3"},
      "severity": "block",
      "docs": "https://www.python.org/downloads/"
    },
    {
      "id": "dbt-cli",
      "label": "dbt CLI available",
      "check": {"kind": "binary", "value": "dbt"},
      "severity": "warn",
      "install": "https://docs.getdbt.com/docs/core/installation-overview",
      "docs": "https://docs.getdbt.com/docs/introduction",
      "setup": [
        {"id": "install-dbt", "label": "Install dbt-core with the Postgres adapter", "kind": "command", "argv": ["pip", "install", "dbt-core", "dbt-postgres"]}
      ]
    }
  ]
}
```

## Workflow

Run commands through Codex's sandboxed shell exec tool; use `apply_patch` only for `.sql`/`.yml`/DAG `.py` files. `dbt init` prompts interactively for warehouse credentials, which will not work inside a non-interactive sandbox.

1. Verify Python and dbt: `python3 --version`; `dbt --version`. If dbt is missing, install the adapter matching the target warehouse: `pip install dbt-core dbt-postgres`.
2. Decide the tool with the user: dbt for a SQL-first warehouse transformation, Airflow for a multi-step/cross-system pipeline. This workflow proceeds with dbt as the concrete example.
3. Tell the user to run `dbt init <project_name>` themselves outside the sandbox (it needs an interactive prompt for warehouse credentials), then wait for confirmation that `~/.dbt/profiles.yml` exists.
4. Once confirmed, verify the connection: `dbt debug`.
5. Add a first staging model under `models/staging/stg_<source>.sql` and its `schema.yml` tests via `apply_patch`, then run `dbt run --select stg_<source>` and `dbt test --select stg_<source>` via exec.
6. For an Airflow-based pipeline, scaffold the DAG file under `dags/` via `apply_patch`, then validate with `airflow dags test <dag_id> <execution_date>` before telling the user it's ready for the scheduler.
7. Never write, echo, or capture `profiles.yml` contents in output you return — treat warehouse credentials in it as secrets even if the sandbox can read the file.

## Common Mistakes

- Attempting to run `dbt init` inside the sandboxed exec tool — it will hang or fail waiting for interactive credential input.
- Running `dbt run` before `dbt debug` — connection/credential errors surface mid-run instead of immediately.
- Adding model files that don't match the project's existing staging/marts layering and naming conventions.
- Letting warehouse credentials from `profiles.yml` leak into captured command output or a file written by `apply_patch`.
