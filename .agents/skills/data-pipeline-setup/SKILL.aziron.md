---
name: data-pipeline-setup
description: Use when standing up a new data ingestion or transformation pipeline and no dbt project or Airflow DAG scaffolding exists yet for the source or workflow being built
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: aziron
---

# Data Pipeline Setup (Aziron)

## Overview

Bootstraps a new data ingestion or transformation pipeline (a dbt project or an Airflow DAG) with working scaffolding, a verified connection to the warehouse/source, and a first successful run — so the pipeline is ready for iterative model/report development instead of starting from a blank script. `aziron skill install data-pipeline-setup` already ran the `binary:python3` and `binary:dbt` prechecks below before this skill was deployed.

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

The `python3` prerequisite blocks install; `dbt-cli` only warns and offers the `pip install dbt-core dbt-postgres` setup step interactively through `aziron skill install`'s prompt flow — swap the adapter package if the target warehouse isn't Postgres.

## Workflow

1. If the `dbt-cli` warning fired during install, run the offered setup step (or install the adapter matching your warehouse) before continuing, then confirm with `dbt --version`.
2. Pick the tool for the job: **dbt** for SQL-first transformation pipelines inside a warehouse; **Airflow** for orchestrating multi-step or cross-system pipelines. This workflow walks through dbt as the concrete example — step 6 covers the Airflow equivalent.
3. Scaffold the project: `dbt init <project_name>`, which prompts for the warehouse connection and writes it to `~/.dbt/profiles.yml` (never commit this file; for CI runners installing this skill non-interactively, write the profile from secret-store values instead of running the interactive prompt).
4. Verify the connection before writing any models: `dbt debug`.
5. Add a first staging model under `models/staging/stg_<source>.sql` referencing `{{ source(...) }}`, build it with `dbt run --select stg_<source>`, then add and run data tests: `dbt test --select stg_<source>`.
6. For an Airflow-based pipeline instead: `airflow db init`, scaffold a DAG under `dags/` with `PythonOperator`/`BashOperator`/provider operators, then validate with `airflow dags test <dag_id> <execution_date>` before deploying to the scheduler.
7. Hand off to the specific downstream skill/kit member you actually need (a specific source connector, a transformation-testing skill, etc.) — this skill only establishes the base pipeline scaffolding and connection.

## Common Mistakes

- Treating the `warn`-severity `dbt-cli` check as "done" — a warning means the skill installed, not that `dbt run` will succeed yet.
- Running `dbt run` before `dbt debug` — connection/credential errors surface mid-run instead of immediately.
- Committing `~/.dbt/profiles.yml` or hardcoding warehouse credentials into `dbt_project.yml` instead of environment variables or a secret store.
- Writing heavy computation directly inside an Airflow DAG file instead of inside task callables/operators — DAG files are re-parsed on every scheduler heartbeat.
