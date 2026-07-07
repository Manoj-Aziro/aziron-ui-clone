---
name: feature-store-data-quality
description: Use when data needs schema or quality validation before it is written to a feature store or used to train/serve a model
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: claude
---

# Feature Store Data Quality (Claude Code)

## Overview

Defines a Great Expectations suite for a feature batch, validates it before the batch reaches the feature store, and wires that validation in as a checkpoint so bad data fails the pipeline fast instead of silently corrupting downstream features or training data.

## When to Use

- A new feature table/batch is being written to a feature store and there's no schema/quality gate on it yet.
- An upstream source changed shape (renamed column, new nulls, out-of-range values) and it needs to be caught before it reaches training or serving.
- A pipeline has silently shipped bad features before and needs a hard fail-fast gate instead of relying on someone noticing downstream.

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
      "id": "great-expectations",
      "label": "great_expectations importable in the project environment",
      "check": {"kind": "command", "argv": ["python3", "-c", "import great_expectations"]},
      "severity": "warn",
      "install": "https://docs.greatexpectations.io/docs/core/installation_and_setup/install_gx",
      "docs": "https://docs.greatexpectations.io/",
      "setup": [
        {"id": "install-gx", "label": "Install great_expectations", "kind": "command", "argv": ["pip", "install", "great_expectations"]}
      ]
    }
  ]
}
```

## Workflow

Use the Bash tool to install/verify Great Expectations and run the shared script; use Read to inspect the actual feature schema/sample data before choosing expectations, and Edit/Write only to wire the validation command into the pipeline's own orchestration files (e.g. a DAG task, a CI step) — never hand-roll the GX validator logic inline when the script already does it.

1. Verify: `python3 --version`; `python3 -c "import great_expectations"`. If missing, `pip install great_expectations` via Bash.
2. Read the actual feature batch (or its schema) with the Read tool / a quick `python3 -c "import pandas as pd; print(pd.read_csv(...).dtypes)"` via Bash before deciding which columns are required/not-null/unique/range-bound — don't guess the schema.
3. Run via Bash: `python3 scripts/validate_feature_batch.py --batch features.parquet --required-column ... --not-null ... --unique ... --in-range ...`, tuned to the real schema from step 2.
4. If the run fails, read the printed report and tell the user exactly which expectation failed and on what data — don't just say "validation failed."
5. Use Edit to wire the same command into the pipeline's existing orchestration (a DAG task, a pre-write hook, a CI job step) as a hard gate — check its non-zero exit code actually stops the write rather than only logging.
6. Never loosen an expectation to "fix" a failing run without first confirming with the user whether the underlying data change is expected or a real regression.

## Common Mistakes

- Guessing at column names/constraints instead of reading the actual batch/schema first.
- Wiring the validation in as a step that logs failures instead of one whose non-zero exit code stops the pipeline.
- Loosening an expectation the moment it fails, without checking whether the run change is a genuine, exit-worthy upstream problem.
- Reimplementing GX validator setup inline instead of invoking `scripts/validate_feature_batch.py`, which already handles it consistently across every occurrence of this skill.
