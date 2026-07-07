---
name: feature-store-data-quality
description: Use when data needs schema or quality validation before it is written to a feature store or used to train/serve a model
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
---

# Feature Store Data Quality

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

Python blocks because the validation script needs it to run at all; `great_expectations` only warns since it's commonly installed per-project into a virtualenv rather than globally.

## Workflow

1. Confirm Python and Great Expectations: `python3 --version`; `python3 -c "import great_expectations"`. Install if missing: `pip install great_expectations`.
2. Define the expectation suite for the batch: which columns must exist, which must never be null, which must be unique (e.g. an entity/primary key), and which numeric columns have a valid range. Base these on the actual feature schema and known business constraints, not guesses.
3. Run the shared validation script against a real batch: `python3 scripts/validate_feature_batch.py --batch features.parquet --required-column user_id --required-column event_ts --not-null user_id --not-null event_ts --unique user_id --in-range price:0:100000`. It builds an in-memory GX validator, runs the suite, prints a pass/fail report per expectation, and exits non-zero if anything fails — see `scripts/validate_feature_batch.py` for the full logic.
4. Wire the same command into the pipeline as a hard gate (a pipeline task, a pre-write hook, or a CI step) that runs before the batch is written to the feature store — a non-zero exit code should stop the write, not just log a warning.
5. When the suite catches a real failure, fix it at the source (upstream job, schema change, transformation bug) rather than loosening the expectation to make the pipeline green again.

## Common Mistakes

- Writing expectations broad enough to always pass (e.g. skipping `--unique` on the entity key) just to unblock the pipeline — the gate becomes decorative instead of protective.
- Running the validation script but only logging its failure instead of making it a hard stop before the write to the feature store — bad data still lands.
- Loosening an expectation's range/null constraint the moment it catches something, instead of investigating whether the upstream data actually changed for a legitimate reason.
- Validating a sample of the batch instead of the batch that's actually about to be written — a passing sample doesn't guarantee the full batch is clean.
