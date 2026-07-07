---
name: model-training-experiment-tracking
description: Use when training an ML model and the run's hyperparameters, metrics, or artifacts are not yet being tracked anywhere reproducible
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: codex
---

# Model Training Experiment Tracking (Codex CLI)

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

## Workflow

Run install/verification/training commands through Codex's sandboxed shell exec tool; use `apply_patch` to add the tracking wrapper into the existing training script. `mlflow ui`/`mlflow server` are long-running processes and must not be launched as a blocking foreground exec call.

1. Verify: `python3 --version`; `python3 -c "import mlflow"`. If missing, `pip install mlflow` via exec.
2. Read the existing training script before editing — locate where the model is fit and metrics are currently computed/printed, then wrap only that region with `apply_patch` rather than rewriting the file.
3. Add `mlflow.set_experiment(...)`, wrap the fit/eval region in `with mlflow.start_run():`, and replace ad hoc print statements with `mlflow.log_params(...)`, `log_metric(...)`, `log_model(...)`.
4. Set `MLFLOW_TRACKING_URI` for the exec call matching what the project already uses — check for an existing `.env`/config file before assuming a local file store.
5. Run the training script via exec. Do not start `mlflow ui` inside the sandboxed exec call to "check" the result — report metrics from the run's logged values instead, or tell the user the exact command to run themselves outside the sandbox to view the UI.
6. Never write, echo, or capture tracking-server credentials/tokens in output you return.

## Common Mistakes

- Rewriting the whole training script instead of adding the tracking wrapper around the existing fit/eval logic.
- Attempting to launch `mlflow ui` as a foreground sandboxed exec call — it never returns and blocks the session.
- Logging metrics/params outside an active `mlflow.start_run()` block.
- Assuming a local `./mlruns` store when the project already has `MLFLOW_TRACKING_URI` configured elsewhere.
