---
name: model-evaluation-and-validation
description: Use when a trained model needs offline evaluation on a held-out test set before being considered for promotion to production
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: copilot
---

# Model Evaluation and Validation (GitHub Copilot)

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

## Workflow

Run the shared script through the VS Code integrated terminal ("Run in Terminal"); use the editor only to open its report or an existing `baseline_metrics.json` — this skill doesn't modify model or test-set files.

1. Verify in the terminal: `python3 --version`; `python3 -c "import sklearn"`. If missing, `pip install scikit-learn pandas`.
2. Confirm the task type and primary metric with the user before running anything — check class balance rather than defaulting to accuracy.
3. Run: `python3 scripts/evaluate_model.py --model model.pkl --test-csv test.csv --target <target_col> --task classification --train-csv train.csv --id-col <shared_id_col> --baseline baseline_metrics.json`.
4. Read the printed report and summarize it in chat: metrics, leakage warnings, and baseline comparison, calling out a regression or leakage warning explicitly rather than only the headline metric.
5. If `baseline_metrics.json` is missing, tell the user this run establishes the first baseline rather than treating "nothing to compare" as a pass.
6. Do not edit model, training, or test-set files in this skill — report the finding and hand off to whatever training/data work needs to change.

## Common Mistakes

- Passing the wrong `--task` for the actual problem — the computed metric looks plausible but is meaningless.
- Reporting only the headline metric and dropping a leakage or baseline-regression warning from the summary.
- Treating a missing baseline file as an automatic pass instead of flagging that no comparison happened.
- Editing the model or dataset from within this skill instead of just reporting findings.
