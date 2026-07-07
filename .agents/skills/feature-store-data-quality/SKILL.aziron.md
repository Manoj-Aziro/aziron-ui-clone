---
name: feature-store-data-quality
description: Use when data needs schema or quality validation before it is written to a feature store or used to train/serve a model
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: aziron
---

# Feature Store Data Quality (Aziron)

## Overview

Defines a Great Expectations suite for a feature batch, validates it before the batch reaches the feature store, and wires that validation in as a checkpoint so bad data fails the pipeline fast instead of silently corrupting downstream features or training data. `aziron skill install feature-store-data-quality` already ran the `binary:python3` precheck and the `command:python3 -c "import great_expectations"` check below before this skill was deployed.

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

The `python3` prerequisite blocks install; `great-expectations` only warns and offers the `pip install great_expectations` setup step interactively through `aziron skill install`'s prompt flow, since it's typically installed into a project virtualenv rather than globally.

## Workflow

1. If the `great-expectations` warning fired during install, run the offered setup step (into the project's own virtualenv/requirements file if that's where the pipeline expects it), then confirm with `python3 -c "import great_expectations"`.
2. Define the expectation suite from the actual feature schema and known business constraints (required columns, not-null keys, unique entity IDs, valid numeric ranges).
3. Run `python3 scripts/validate_feature_batch.py --batch features.parquet ...` (see base workflow for the full flag set) against a real batch to confirm the suite behaves as expected before wiring it in.
4. Wire the same command into the pipeline as a hard gate that runs before the write to the feature store — for a pipeline installed non-interactively (CI), make sure the gate's non-zero exit actually fails the job rather than only being logged.
5. Hand off to the pipeline-specific skill (e.g. `data-pipeline-setup`) for how to insert this as a task/step in that pipeline's orchestration — this skill only defines and runs the validation itself.

## Common Mistakes

- Treating the `warn`-severity `great-expectations` check as "done" — a warning means the skill installed, not that the validation script's imports will succeed inside the pipeline's own environment yet.
- Writing expectations broad enough to always pass just to unblock the pipeline.
- Logging a validation failure instead of making it a hard stop before the feature-store write.
- Loosening an expectation the moment it catches something instead of investigating the upstream cause.
