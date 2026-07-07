---
name: data-pipeline-setup
description: Use when standing up a new data ingestion or transformation pipeline and no dbt project or Airflow DAG scaffolding exists yet for the source or workflow being built
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
---

# Data Pipeline Setup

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

Python blocks because both dbt and Airflow are Python-based and neither can run without it; the `dbt` binary only warns since it's commonly installed later, per-project, into a virtualenv rather than globally.

## Workflow

1. Confirm Python: `python3 --version` (3.8+).
2. Pick the tool for the job: **dbt** for SQL-first transformation pipelines that live inside a warehouse (Snowflake, BigQuery, Postgres, Redshift); **Airflow** for orchestrating multi-step or cross-system pipelines (hit an API, land raw files in object storage, trigger downstream jobs). This workflow walks through dbt as the concrete example — the Airflow-equivalent steps are summarized in step 8.
3. Install dbt with the adapter for your warehouse: `pip install dbt-core dbt-postgres` (swap `dbt-postgres` for `dbt-snowflake`, `dbt-bigquery`, `dbt-redshift`, etc.).
4. Scaffold the project: `dbt init <project_name>`. This creates `models/`, `dbt_project.yml`, and prompts for the warehouse connection, which it writes to `~/.dbt/profiles.yml` — never commit that file.
5. Verify the connection before writing any models: `dbt debug`. It confirms the profile resolves and the warehouse is reachable.
6. Add a first staging model under `models/staging/stg_<source>.sql`, referencing raw tables via `{{ source('<source_name>', '<table>') }}` (declared in a `models/staging/_sources.yml`), then build it: `dbt run --select stg_<source>`.
7. Add data tests next to the model in a `schema.yml` (`not_null`, `unique`, `relationships`, `accepted_values`), then run them: `dbt test --select stg_<source>`.
8. For an Airflow-based pipeline instead of dbt: `airflow db init` (or use the managed metastore in a hosted Airflow), scaffold a DAG file under `dags/`, define tasks with `PythonOperator`/`BashOperator`/provider operators, set `schedule` and `start_date`, and validate before deploying to the scheduler: `airflow dags test <dag_id> <execution_date>`.

## Common Mistakes

- Running `dbt run` before `dbt debug` — connection/credential errors surface mid-run instead of immediately, wasting a build cycle.
- Skipping `dbt test` after adding a model — an untested transformation silently propagates bad data (nulls, duplicate keys, out-of-range values) downstream to every model that selects from it.
- Committing `~/.dbt/profiles.yml` or hardcoding warehouse credentials into `dbt_project.yml` — credentials belong in `profiles.yml`/environment variables, which stay out of version control.
- Writing heavy computation directly inside an Airflow DAG file instead of inside task callables/operators — DAG files are re-parsed on every scheduler heartbeat, so this silently slows down or destabilizes the whole scheduler.
