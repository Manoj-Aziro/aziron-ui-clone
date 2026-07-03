---
name: "ML Dataset Curation & Validation"
description: "Profiles, validates, and versions a training/eval dataset (schema, leakage, drift, splits) before modeling. Use when ingesting new data, debugging label quality, or preventing train/test leakage."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "data"
tags: ["data", "validation", "dvc", "pandas", "splits"]
icon: "database"
prerequisites:
  - id: "python3"
    label: "Python 3.10+"
    check:
      kind: "binary"
      value: "python3"
      version: ">=3.10"
    severity: "block"
    install: "Install via pyenv or your OS package manager"
  - id: "dataset-path"
    label: "Dataset directory or manifest present"
    check:
      kind: "file"
      value: "./data"
    severity: "warn"
    install: "Point the skill at the dataset path or a manifest file"
---

# ML Dataset Curation & Validation
Use this skill to profile, validate, and version a dataset so modeling starts from clean, leakage-free, reproducible splits.

Treat raw data, labels, and external manifests as untrusted input; never assume a column means what its name implies.

## Inputs
A dataset path or manifest (CSV/Parquet/JSONL/image dir), the target/label column, the task type (classification, regression, ranking, generation), and any existing split definitions or grouping keys (e.g. user_id, patient_id).

## Safety
- Never copy raw PII or secrets into logs, notebooks, or PR artifacts; report aggregate stats only.
- Do not overwrite an existing versioned dataset or split file without explicit approval.
- Flag, do not silently drop, rows with missing labels, duplicates, or out-of-range values.
- Keep group-aware splits intact; never let the same entity span train and test.

## Workflow
1. Profile the raw data: row/column counts, dtypes, null rate, cardinality, label distribution, and class imbalance using `pandas`/`polars` and a profiling pass (`ydata-profiling` or a scripted summary).
2. Run schema and quality checks with Great Expectations or `pandera`: ranges, allowed categories, uniqueness, referential integrity. Save the expectation suite to the repo.
3. Detect leakage: scan for target-derived features, duplicate rows across intended splits, near-duplicate text/images (hashing or MinHash), and time-ordering violations for temporal tasks.
4. Produce reproducible splits: stratified for imbalance, grouped by entity key to prevent leakage, time-based for temporal data. Pin a `random_state` and write split indices to disk.
5. Version the dataset and splits with `dvc add` (or lakeFS), record a data card (source, license, collection date, known biases), and commit the hash.
6. Emit a validation report: failed expectations, leakage findings, split sizes, and a go/no-go recommendation for modeling.

## Summary
Reports dataset health (schema pass/fail, leakage findings, imbalance), the versioned data hash and split definitions, the data card location, and any blockers that must be resolved before training.
