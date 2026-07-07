---
name: model-training-experiment-tracking
description: Use when training an ML model and the run's hyperparameters, metrics, or artifacts are not yet being tracked anywhere reproducible
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
---

# Model Training Experiment Tracking

## Overview

Wraps a model training run with MLflow experiment tracking so hyperparameters, metrics, and artifacts are recorded and comparable across runs, instead of living only in console scrollback or an ad hoc spreadsheet.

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

Python blocks because MLflow is a Python library and nothing here runs without it; the `mlflow` CLI only warns since `mlflow ui`/`mlflow server` are typically installed per-project into a virtualenv rather than globally.

## Workflow

1. Confirm Python: `python3 --version`. Install MLflow if missing: `pip install mlflow`.
2. Point the tracking URI at a store: a local file store for solo work (`export MLFLOW_TRACKING_URI=file:./mlruns`) or a shared tracking server for team visibility (`export MLFLOW_TRACKING_URI=http://<host>:5000`).
3. Wrap the training loop in a run so every parameter, metric, and artifact is captured under one ID:

   ```python
   import mlflow

   mlflow.set_experiment("churn-model")
   with mlflow.start_run(run_name="xgboost-baseline"):
       mlflow.log_params({"max_depth": 6, "learning_rate": 0.1})
       model.fit(X_train, y_train)
       mlflow.log_metric("val_auc", auc_score)
       mlflow.sklearn.log_model(model, "model")
   ```

4. Tag the run with whatever is needed to reproduce it later: `mlflow.set_tag("data_version", "2026-06-30")`, `mlflow.log_artifact("requirements.txt")`.
5. Compare runs: `mlflow ui --port 5000` (local) or open the shared tracking server's UI, sort by the metric that matters (e.g. `val_auc`), and inspect params side by side across runs in the same experiment.
6. Once a run is selected for promotion, register it as a named model version: `mlflow.register_model("runs:/<run_id>/model", "churn-model")` so downstream deployment work references a stable name/version instead of a bare run ID.

## Common Mistakes

- Calling `mlflow.log_metric`/`log_param` outside an active `mlflow.start_run()` block — nothing gets attached to a run and the calls silently no-op or error.
- Logging metrics but not the corresponding params (or vice versa) — a run that's comparable later needs both, plus the data/feature version.
- Using the default local `./mlruns` file store for a team project — runs stay on one laptop where nobody else can compare them; point `MLFLOW_TRACKING_URI` at a shared/remote store instead.
- Overwriting a run's tags/params on a re-run of the same script instead of starting a new run — history of what was tried gets destroyed rather than accumulated.
