---
name: model-training-experiment-tracking
description: Use when training an ML model and the run's hyperparameters, metrics, or artifacts are not yet being tracked anywhere reproducible
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: aziron
---

# Model Training Experiment Tracking (Aziron)

## Overview

Wraps a model training run with MLflow experiment tracking so hyperparameters, metrics, and artifacts are recorded and comparable across runs, instead of living only in console scrollback or an ad hoc spreadsheet. `aziron skill install model-training-experiment-tracking` already ran the `binary:python3` and `binary:mlflow` prechecks below before this skill was deployed.

## When to Use

- Training a model where different hyperparameters, feature sets, or data versions need to be compared later.
- Runs currently aren't reproducible because parameters/metrics only exist in terminal output or print statements.
- Handing off a training script to a teammate who needs to see what's already been tried before trying something new.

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
      "id": "mlflow-cli",
      "label": "MLflow available",
      "check": {"kind": "binary", "value": "mlflow"},
      "severity": "warn",
      "install": "https://mlflow.org/docs/latest/getting-started/index.html",
      "docs": "https://mlflow.org/docs/latest/index.html",
      "setup": [
        {"id": "install-mlflow", "label": "Install MLflow", "kind": "command", "argv": ["pip", "install", "mlflow"]}
      ]
    }
  ]
}
```

The `python3` prerequisite blocks install; `mlflow-cli` only warns and offers the `pip install mlflow` setup step interactively through `aziron skill install`'s prompt flow, since a training script may vendor MLflow into a project virtualenv instead of a global install.

## Workflow

1. If the `mlflow-cli` warning fired during install, run the offered setup step (or install MLflow into the project's own virtualenv/requirements file instead), then confirm with `mlflow --version`.
2. Set `MLFLOW_TRACKING_URI` for the environment this was installed into — a local file store for solo experimentation, or the team's shared tracking server URL for CI/shared runs.
3. Wrap the training loop in `with mlflow.start_run():`, logging params, metrics, and the fitted model as an artifact (see the base workflow for the exact snippet).
4. Tag the run with the data/feature version and anything else needed to reproduce it later.
5. For CI runners installing this skill non-interactively, set `MLFLOW_TRACKING_URI` (and any tracking-server auth token) via the runner's secret store rather than exporting it ad hoc in a script.
6. Compare runs via `mlflow ui` or the shared tracking server, then register the chosen run as a named model version before handing off to a deployment skill.

## Common Mistakes

- Treating the `warn`-severity `mlflow-cli` check as "done" — a warning means the skill installed, not that `import mlflow` will succeed inside the project's own virtualenv yet.
- Logging metrics/params outside an active `mlflow.start_run()` block.
- Using the default local `./mlruns` store for a team or CI project instead of a shared tracking server — nobody else can compare runs.
- Omitting the data/feature version tag — the metric numbers become impossible to reproduce or explain later.
