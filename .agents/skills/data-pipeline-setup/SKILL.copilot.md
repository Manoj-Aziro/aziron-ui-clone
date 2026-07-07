---
name: data-pipeline-setup
description: Use when standing up a new data ingestion or transformation pipeline and no dbt project or Airflow DAG scaffolding exists yet for the source or workflow being built
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: copilot
---

# Data Pipeline Setup (GitHub Copilot)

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

Run commands through the VS Code integrated terminal ("Run in Terminal"), confirming each command with the user before execution; use Copilot's file-editing tools only for `.sql`/`.yml`/DAG `.py` files.

1. Verify Python and dbt in the terminal: `python3 --version`; `dbt --version`. If dbt is missing, install the adapter matching the target warehouse: `pip install dbt-core dbt-postgres`.
2. Confirm with the user which tool fits the task: dbt for a SQL-first warehouse transformation, Airflow for a multi-step/cross-system pipeline. This workflow proceeds with dbt as the concrete example.
3. Ask the user to run `dbt init <project_name>` directly in the terminal panel — it prompts for warehouse credentials interactively and Copilot cannot complete that prompt on the user's behalf.
4. Once the user confirms `~/.dbt/profiles.yml` is written, verify: `dbt debug` in the terminal.
5. Scaffold a first staging model under `models/staging/stg_<source>.sql` plus its `schema.yml` tests using the editor, then run `dbt run --select stg_<source>` and `dbt test --select stg_<source>` in the terminal.
6. For an Airflow-based pipeline, scaffold the DAG file under `dags/`, then validate with `airflow dags test <dag_id> <execution_date>` in the terminal before telling the user it's ready for the scheduler.
7. Never surface `profiles.yml`'s contents in chat, suggestions, or committed files — treat warehouse credentials in it as secrets.

## Common Mistakes

- Trying to script `dbt init`'s interactive credential prompts instead of asking the user to run it themselves — it will hang.
- Running `dbt run` before `dbt debug` — connection/credential errors surface mid-run instead of immediately.
- Adding new model files without matching the project's existing staging/marts layering and naming conventions.
- Letting warehouse credentials from `profiles.yml` appear in a chat response, suggestion, or committed file.
