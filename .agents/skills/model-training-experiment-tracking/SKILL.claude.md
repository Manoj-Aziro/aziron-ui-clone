---
name: model-training-experiment-tracking
description: Use when training an ML model and the run's hyperparameters, metrics, or artifacts are not yet being tracked anywhere reproducible
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: claude
---

# Model Training Experiment Tracking (Claude Code)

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

Use the Bash tool to install/verify MLflow and run training scripts; use Edit/Write to add the `mlflow.start_run()` wrapper into the existing training script rather than rewriting it from scratch.

1. Verify: `python3 --version`; `python3 -c "import mlflow"`. If missing, `pip install mlflow` via Bash.
2. Read the existing training script with the Read tool before editing it — find where the model is fit and where metrics are currently computed/printed, so the `mlflow.start_run()` block wraps exactly that region rather than the whole file.
3. Edit the script to add `mlflow.set_experiment(...)`, wrap the fit/eval region in `with mlflow.start_run():`, and replace `print()` metric statements with `mlflow.log_metric(...)`/`log_params(...)`/`log_model(...)` calls.
4. Set `MLFLOW_TRACKING_URI` via Bash (`export MLFLOW_TRACKING_URI=...`) matching what the user already has configured for this project — check for an existing `.env`/config file before assuming a local file store.
5. Run the script via Bash and confirm the run appears: `mlflow ui --port 5000` runs a blocking server — **do not** run it in the foreground and wait; either background it with `run_in_background` or tell the user the command to run themselves, then report the run's metrics from `mlflow.log_metric` output or by querying the tracking store instead of tailing a UI you can't see.
6. Never hardcode or print tracking-server credentials/tokens; read them from the environment the user already has configured.

## Common Mistakes

- Rewriting the whole training script instead of adding the tracking wrapper around the existing fit/eval logic — read the file first.
- Running `mlflow ui` in the foreground and blocking the conversation waiting for it to exit — background it or hand the command to the user.
- Logging metrics/params outside an active `mlflow.start_run()` block.
- Assuming a local `./mlruns` store when the project already has `MLFLOW_TRACKING_URI` configured elsewhere (env file, CI config) — check for it first.
