#!/usr/bin/env python3
"""Evaluate a trained model against a held-out test set and compare to a baseline.

Shared across every provider variant of the model-evaluation-and-validation
skill (base + aziron/claude/copilot/codex) -- none of them duplicate this
logic in prose, they all just invoke this script.

Loads a fitted, pickled scikit-learn-compatible estimator (anything with
.predict / .predict_proba), computes the metric that matches the task type,
checks for train/test leakage via an optional shared ID column and exact-row
duplication, and compares the result to a baseline metrics JSON so a
regression against the current production model is caught before promotion.

Usage:
    python3 scripts/evaluate_model.py \
        --model model.pkl \
        --test-csv test.csv \
        --target churned \
        --task classification \
        --train-csv train.csv \
        --id-col customer_id \
        --baseline baseline_metrics.json
"""
from __future__ import annotations

import argparse
import json
import pickle
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    r2_score,
    roc_auc_score,
)

# Metrics where a *lower* value is better; everything else is "higher is better".
LOWER_IS_BETTER = {"rmse", "mae"}


def load_model(path: str):
    with open(path, "rb") as f:
        return pickle.load(f)


def compute_classification_metrics(y_true, y_pred, y_score) -> dict[str, float]:
    average = "binary" if len(set(y_true)) == 2 else "macro"
    metrics = {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "f1": float(f1_score(y_true, y_pred, average=average)),
    }
    if y_score is not None:
        try:
            metrics["auc"] = float(roc_auc_score(y_true, y_score))
        except ValueError:
            pass  # e.g. only one class present in y_true -- AUC is undefined
    return metrics


def compute_regression_metrics(y_true, y_pred) -> dict[str, float]:
    return {
        "rmse": float(np.sqrt(mean_squared_error(y_true, y_pred))),
        "mae": float(mean_absolute_error(y_true, y_pred)),
        "r2": float(r2_score(y_true, y_pred)),
    }


def check_leakage(train_csv: str | None, test_csv: str, id_col: str | None) -> list[str]:
    """Return leakage warnings; an empty list means nothing suspicious was found."""
    warnings: list[str] = []
    if not train_csv:
        return warnings

    train = pd.read_csv(train_csv)
    test = pd.read_csv(test_csv)

    if id_col and id_col in train.columns and id_col in test.columns:
        overlap = set(train[id_col]) & set(test[id_col])
        if overlap:
            warnings.append(
                f"{len(overlap)} id(s) in --id-col '{id_col}' appear in both train and test sets"
            )

    shared_cols = [c for c in train.columns if c in test.columns]
    if shared_cols:
        dup_count = train[shared_cols].merge(test[shared_cols], how="inner").shape[0]
        if dup_count:
            warnings.append(
                f"{dup_count} row(s) in the test set are exact duplicates of a training row"
            )
    return warnings


def compare_to_baseline(metrics: dict[str, float], baseline_path: str | None) -> list[str]:
    """Return regressions where a metric got worse than the recorded production baseline."""
    if not baseline_path or not Path(baseline_path).exists():
        return []
    baseline = json.loads(Path(baseline_path).read_text())
    regressions = []
    for name, value in metrics.items():
        if name not in baseline:
            continue
        base_value = baseline[name]
        worse = value > base_value if name in LOWER_IS_BETTER else value < base_value
        if worse:
            regressions.append(
                f"{name}: candidate {value:.4f} vs. production baseline {base_value:.4f}"
            )
    return regressions


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, help="Path to a pickled fitted estimator")
    parser.add_argument("--test-csv", required=True, help="Held-out test set CSV")
    parser.add_argument("--target", required=True, help="Target column name in the test CSV")
    parser.add_argument("--task", choices=["classification", "regression"], required=True)
    parser.add_argument("--train-csv", help="Training CSV, used only for the leakage check")
    parser.add_argument("--id-col", help="Shared ID column used to check train/test overlap")
    parser.add_argument("--baseline", help="Path to a baseline_metrics.json to compare against")
    args = parser.parse_args()

    model = load_model(args.model)
    test = pd.read_csv(args.test_csv)
    y_true = test[args.target]
    X_test = test.drop(columns=[args.target])

    y_pred = model.predict(X_test)
    if args.task == "classification":
        y_score = None
        if hasattr(model, "predict_proba"):
            proba = model.predict_proba(X_test)
            if proba.shape[1] == 2:
                y_score = proba[:, 1]
        metrics = compute_classification_metrics(y_true, y_pred, y_score)
    else:
        metrics = compute_regression_metrics(y_true, y_pred)

    print("# Model Evaluation Report\n")
    print("## Metrics\n")
    for name, value in metrics.items():
        print(f"- {name}: {value:.4f}")

    leakage_warnings = check_leakage(args.train_csv, args.test_csv, args.id_col)
    print("\n## Leakage Check\n")
    if leakage_warnings:
        for w in leakage_warnings:
            print(f"- WARNING: {w}")
    else:
        print("- No leakage detected by the checks run.")

    print("\n## Baseline Comparison\n")
    if not args.baseline:
        print("- No --baseline supplied; skipping comparison.")
        regressions: list[str] = []
    elif not Path(args.baseline).exists():
        print(f"- No baseline file found at {args.baseline}; skipping comparison.")
        regressions = []
    else:
        regressions = compare_to_baseline(metrics, args.baseline)
        if regressions:
            for r in regressions:
                print(f"- REGRESSION: {r}")
        else:
            print("- Candidate is at or above the production baseline on all shared metrics.")

    id_overlap_found = any("appear in both" in w for w in leakage_warnings)
    if regressions or id_overlap_found:
        sys.exit(1)


if __name__ == "__main__":
    main()
