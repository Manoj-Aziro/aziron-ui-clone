---
name: data-pipeline-setup
description: Use when standing up a new data ingestion or transformation pipeline and no dbt project or Airflow DAG scaffolding exists yet for the source or workflow being built
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: claude
---

# Data Pipeline Setup (Claude Code)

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

Use the Bash tool for every command below; use Write only to create/edit `.sql`, `.yml`, or DAG `.py` files the workflow calls for.

1. Verify Python and dbt: `python3 --version`; `dbt --version`. If dbt is missing, install the adapter matching the target warehouse: `pip install dbt-core dbt-postgres` (swap the adapter package as needed).
2. Confirm with the user which tool fits: dbt for a SQL-first warehouse transformation, Airflow for a multi-step/cross-system pipeline. This workflow proceeds with dbt as the concrete example.
3. Scaffold the project: `dbt init <project_name>`. This prompts interactively for warehouse credentials — **stop and ask the user** to run this step themselves in their own terminal rather than trying to drive the prompts through Bash's non-interactive execution, since it asks for a password/token.
4. Once the user confirms `~/.dbt/profiles.yml` is written, verify: `dbt debug`.
5. Write a first staging model under `models/staging/stg_<source>.sql` and its `schema.yml` tests using the Write tool, then run `dbt run --select stg_<source>` and `dbt test --select stg_<source>` via Bash.
6. For an Airflow-based pipeline, write the DAG file under `dags/` with Write, then validate with `airflow dags test <dag_id> <execution_date>` via Bash before telling the user it's ready to deploy to the scheduler.
7. Never read, print, or write `~/.dbt/profiles.yml`'s contents back to the user or into a committed file — treat warehouse credentials in it as secrets even if you can technically access the file.

## Common Mistakes

- Attempting to drive `dbt init`'s interactive credential prompts via Bash — it will hang waiting for stdin. Always hand this step to the user.
- Running `dbt run` before `dbt debug` — connection/credential errors surface mid-run instead of immediately.
- Writing generated `.sql`/DAG files without first confirming the project's existing style (staging vs. marts layering, naming conventions) — check `models/` structure before adding new files.
- Committing or echoing back `profiles.yml` contents — warehouse credentials must never appear in chat output or version control.
