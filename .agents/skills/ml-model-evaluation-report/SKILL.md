---
name: "ML Model Evaluation & Slice Analysis"
description: "Evaluates a trained model with task-appropriate metrics, slice/subgroup analysis, calibration, and a candidate-vs-baseline gate. Use before promoting a model or comparing two candidates."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["ml", "evaluation", "metrics", "fairness", "calibration"]
icon: "gauge"
prerequisites:
  - id: "python3"
    label: "Python 3.10+"
    check:
      kind: "binary"
      value: "python3"
      version: ">=3.10"
    severity: "block"
    install: "Install via pyenv or your OS package manager"
  - id: "eval-set"
    label: "Held-out evaluation set available"
    check:
      kind: "file"
      value: "./data"
    severity: "warn"
    install: "Provide a held-out eval split never seen during training"
---

# ML Model Evaluation & Slice Analysis
Use this skill to evaluate a trained model rigorously and produce a defensible promote/reject decision against a baseline.

Evaluate only on data the model never trained on; a metric on training data is not evidence.

## Inputs
The candidate model/checkpoint, the held-out eval set with the same schema as training, the task type, the current production or baseline model, the primary metric and its promotion threshold, and any subgroup keys for slice analysis.

## Safety
- Never evaluate on training or validation data used for tuning; confirm the eval split is truly held out.
- Do not cherry-pick a favorable metric; report the pre-registered primary metric plus the full set.
- Report subgroup performance even when it is worse; do not hide fairness regressions.
- Do not promote a model automatically; surface the gate result and require human sign-off.

## Workflow
1. Compute task-appropriate metrics: classification (precision/recall/F1, ROC-AUC, PR-AUC, confusion matrix), regression (RMSE/MAE/R2), ranking (NDCG/MRR), with bootstrapped confidence intervals.
2. Run slice analysis: break metrics down by subgroup (segment, region, class, time bucket) to find hidden regressions; flag any slice below threshold.
3. Check calibration and errors: reliability curve / Brier score for probabilistic models, residual plots for regression, and a sample of the worst errors for qualitative review.
4. Compare against the baseline on the identical eval set; compute the metric delta with significance and check for regressions on any slice.
5. Apply the promotion gate: pass only if the primary metric clears the threshold, no critical slice regresses, and calibration is acceptable.
6. Generate the evaluation report with metrics tables, slice breakdown, calibration plot, error examples, and the explicit go/no-go recommendation.

## Summary
Reports primary and secondary metrics with confidence intervals, per-slice performance, calibration, candidate-vs-baseline deltas, and a clear promote/reject recommendation requiring human approval.
