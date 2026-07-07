---
name: feature-store-data-quality
description: Use when data needs schema or quality validation before it is written to a feature store or used to train/serve a model
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: codex
---

# Feature Store Data Quality (Codex CLI)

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

Run install/verification and the shared script through Codex's sandboxed shell exec tool; use `apply_patch` only to wire the validation command into the pipeline's own orchestration files (a DAG task, CI step) — never hand-roll the GX validator logic inline.

1. Verify: `python3 --version`; `python3 -c "import great_expectations"`. If missing, `pip install great_expectations` via exec.
2. Inspect the actual feature batch/schema via exec (e.g. a quick pandas dtypes check) before deciding which columns are required/not-null/unique/range-bound — don't guess.
3. Run via exec: `python3 scripts/validate_feature_batch.py --batch features.parquet --required-column ... --not-null ... --unique ... --in-range ...`, tuned to the real schema.
4. If it fails, read the printed report and report exactly which expectation failed and on what data.
5. Use `apply_patch` to wire the same command into the pipeline's existing orchestration as a hard gate, confirming its non-zero exit actually stops the write rather than only being logged.
6. Never loosen an expectation to make a failing run pass without flagging it to the user as a decision, not a fix.

## Common Mistakes

- Guessing at column names/constraints instead of inspecting the actual batch/schema first.
- Wiring validation in as a step that only logs failures instead of one that stops the pipeline on failure.
- Loosening an expectation the moment it fails instead of investigating the upstream cause.
- Reimplementing the GX validator setup inline instead of invoking `scripts/validate_feature_batch.py`.
