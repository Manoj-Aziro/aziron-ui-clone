---
name: model-evaluation-and-validation
description: Use when a trained model needs offline evaluation on a held-out test set before being considered for promotion to production
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: claude
---

# Model Evaluation and Validation (Claude Code)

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

Use the Bash tool to run the shared script below; use Read only to inspect its printed report or an existing `baseline_metrics.json` — this skill doesn't modify model or test-set files.

1. Verify: `python3 --version`; `python3 -c "import sklearn"`. If missing, `pip install scikit-learn pandas` via Bash.
2. Confirm with the user (or infer from the target column/existing code) the task type and the primary metric that matters — don't default to accuracy without checking the class balance first.
3. Run via Bash: `python3 scripts/evaluate_model.py --model model.pkl --test-csv test.csv --target <target_col> --task classification --train-csv train.csv --id-col <shared_id_col> --baseline baseline_metrics.json`. Don't reimplement its metric/leakage/baseline logic by hand — see `scripts/evaluate_model.py` for what it already does.
4. Read the script's report back and summarize it for the user: the metrics, any leakage warning, and any baseline regression, explicitly flagging a regression or leakage warning as blocking rather than burying it in a wall of numbers.
5. If `baseline_metrics.json` doesn't exist yet, tell the user this is the first recorded baseline rather than silently treating "no comparison" as a pass.
6. Do not edit model, training, or test-set files in this skill — this is evaluation only; a fix belongs to whatever training/data skill produced the issue.

## Common Mistakes

- Running the script without first checking whether the task is genuinely classification vs. regression — passing the wrong `--task` produces a metric that looks plausible but means nothing.
- Summarizing only the headline metric and omitting a leakage warning or baseline regression the script printed — both are blocking findings.
- Silently treating a missing `baseline_metrics.json` as "no regression" instead of telling the user there was nothing to compare against.
- Modifying the model or dataset to "fix" a bad evaluation result within this skill instead of reporting the finding and handing off.
