---
name: model-evaluation-and-validation
description: Use when a trained model needs offline evaluation on a held-out test set before being considered for promotion to production
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: aziron
---

# Model Evaluation and Validation (Aziron)

## Overview

Runs a trained model against a held-out test set, computes the metric that matches the task type, checks for train/test data leakage, and compares the result against the current production model's baseline before the candidate is considered for promotion. `aziron skill install model-evaluation-and-validation` already ran the `binary:python3` precheck below before this skill was deployed.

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

The `python3` prerequisite blocks install; `sklearn` only warns and offers the `pip install scikit-learn pandas` setup step interactively through `aziron skill install`'s prompt flow, since some projects evaluate with a different metrics stack that this script doesn't need.

## Workflow

1. If the `sklearn` warning fired during install, run the offered setup step, or confirm the project's own metrics library is what the evaluation should use instead (the shared script assumes scikit-learn's metric functions).
2. Identify the task type and single primary metric that matters for the promotion decision before running anything.
3. Run `python3 scripts/evaluate_model.py --model model.pkl --test-csv test.csv --target <target_col> --task classification --train-csv train.csv --id-col <shared_id_col> --baseline baseline_metrics.json` to get metrics, a leakage check, and a baseline comparison in one pass.
4. Treat any flagged leakage or baseline regression as blocking — don't hand off a "pass" to the deployment skill until it's resolved or explicitly accepted with a documented reason.
5. Hand off to `mlops-deployment-pipeline` (or the relevant deployment skill/kit member) only after the candidate clears both the leakage check and the baseline comparison.

## Common Mistakes

- Treating the `warn`-severity `sklearn` check as "done" — a warning means the skill installed, not that the evaluation script's imports will succeed yet.
- Evaluating on data that overlaps the training set via a shared ID or exact-duplicate rows — inflates every metric.
- Picking accuracy as the headline metric for an imbalanced classification problem.
- Comparing against intuition instead of the actual `baseline_metrics.json` for the currently-serving model.
