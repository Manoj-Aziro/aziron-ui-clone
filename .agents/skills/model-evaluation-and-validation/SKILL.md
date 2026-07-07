---
name: model-evaluation-and-validation
description: Use when a trained model needs offline evaluation on a held-out test set before being considered for promotion to production
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
---

# Model Evaluation and Validation

## Overview

Runs a trained model against a held-out test set, computes the metric that matches the task type, checks for train/test data leakage, and compares the result against the current production model's baseline before the candidate is considered for promotion.

## When to Use

- A newly trained model needs an objective go/no-go before replacing (or sitting alongside) the production model.
- Someone needs to confirm a reported metric wasn't inflated by data leakage or an unrepresentative test set.
- Comparing two or more candidate models head-to-head under the same evaluation protocol.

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
      "id": "sklearn",
      "label": "scikit-learn available for metric computations",
      "check": {"kind": "command", "argv": ["python3", "-c", "import sklearn"]},
      "severity": "warn",
      "docs": "https://scikit-learn.org/stable/install.html",
      "setup": [
        {"id": "install-sklearn", "label": "Install scikit-learn and pandas", "kind": "command", "argv": ["pip", "install", "scikit-learn", "pandas"]}
      ]
    }
  ]
}
```

Python blocks because the evaluation script requires it to run at all; scikit-learn only warns since some projects evaluate with a different metrics library (e.g. hand-rolled metrics, `torchmetrics`) that the script doesn't need.

## Workflow

1. Confirm Python and scikit-learn: `python3 --version`; `python3 -c "import sklearn"`. Install if missing: `pip install scikit-learn pandas`.
2. Identify the task type (classification or regression) and the single primary metric that matters for the decision (e.g. F1 for imbalanced classification, AUC for ranking/threshold-free classification, RMSE for a regression predicting a continuous quantity) — don't let a vanity metric like raw accuracy stand in for it on imbalanced data.
3. Run the shared evaluation script against the model and held-out test set: `python3 scripts/evaluate_model.py --model model.pkl --test-csv test.csv --target <target_col> --task classification --train-csv train.csv --id-col <shared_id_col> --baseline baseline_metrics.json`. It computes the task-appropriate metrics, checks for train/test leakage (shared IDs and exact-duplicate rows), and compares against the production baseline in one pass — see `scripts/evaluate_model.py` for the full logic.
4. If the leakage check flags shared IDs between train and test, stop — re-split the data before trusting any metric from this run.
5. Read the metrics and baseline comparison in the script's report. A metric regression against the production baseline is a blocking finding, not just a note — the candidate should not be promoted until it's explained or fixed.
6. Record the baseline metrics for the currently-serving model (`baseline_metrics.json`) once a new model is promoted, so the next candidate has something concrete to beat.

## Common Mistakes

- Evaluating on data the model (or a similar model) was trained/tuned on, directly or via a shared ID/timestamp overlap with the training set — inflates every metric and hides the true generalization gap.
- Picking accuracy as the headline metric for an imbalanced classification problem — a model that always predicts the majority class can score high accuracy while being useless.
- Comparing a candidate's metric only against "good enough" intuition instead of the actual current production baseline — a candidate can look fine in isolation and still be a regression.
- Treating a single evaluation run as final — re-run with a different random test split or a fresh time-based holdout when the result is close, since a single split can be noisy.
