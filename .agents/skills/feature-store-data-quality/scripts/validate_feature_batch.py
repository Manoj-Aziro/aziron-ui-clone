#!/usr/bin/env python3
"""Validate a feature batch against a Great Expectations suite before it reaches
the feature store or a model.

Shared across every provider variant of the feature-store-data-quality skill
(base + aziron/claude/copilot/codex) -- none of them duplicate this logic in
prose, they all just invoke this script.

Builds a lightweight in-memory GX validator (no `great_expectations init`
project scaffolding required), runs a small starter suite of schema/quality
expectations against a batch loaded from CSV/Parquet, prints a pass/fail
report, and exits non-zero on failure so a CI or pipeline step can gate on it
-- this is the "checkpoint" referenced in the skill's workflow, expressed as
a script instead of a YAML checkpoint config so it stays copy-paste portable.

Usage:
    python3 scripts/validate_feature_batch.py --batch features.parquet \
        --required-column user_id --required-column event_ts \
        --not-null user_id --not-null event_ts \
        --unique user_id \
        --in-range price:0:100000
"""
from __future__ import annotations

import argparse
import sys

import great_expectations as gx
import pandas as pd


def load_batch(path: str) -> pd.DataFrame:
    if path.endswith(".parquet"):
        return pd.read_parquet(path)
    return pd.read_csv(path)


def build_validator(df: pd.DataFrame):
    context = gx.get_context(mode="ephemeral")
    return context.sources.pandas_default.read_dataframe(df)


def parse_range(spec: str) -> tuple[str, float, float]:
    """Parse 'column:min:max' into (column, min, max)."""
    column, min_str, max_str = spec.split(":")
    return column, float(min_str), float(max_str)


def run_suite(
    validator,
    required_columns: list[str],
    not_null_columns: list[str],
    unique_columns: list[str],
    range_specs: list[str],
) -> list[dict]:
    results = []
    for col in required_columns:
        results.append(validator.expect_column_to_exist(col).to_json_dict())
    for col in not_null_columns:
        results.append(validator.expect_column_values_to_not_be_null(col).to_json_dict())
    for col in unique_columns:
        results.append(validator.expect_column_values_to_be_unique(col).to_json_dict())
    for spec in range_specs:
        column, low, high = parse_range(spec)
        results.append(
            validator.expect_column_values_to_be_between(column, min_value=low, max_value=high).to_json_dict()
        )
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--batch", required=True, help="CSV or Parquet file to validate")
    parser.add_argument("--required-column", action="append", default=[], dest="required_columns")
    parser.add_argument("--not-null", action="append", default=[], dest="not_null_columns")
    parser.add_argument("--unique", action="append", default=[], dest="unique_columns")
    parser.add_argument(
        "--in-range",
        action="append",
        default=[],
        dest="range_specs",
        metavar="COLUMN:MIN:MAX",
        help="Repeatable; e.g. --in-range price:0:100000",
    )
    args = parser.parse_args()

    df = load_batch(args.batch)
    validator = build_validator(df)
    results = run_suite(
        validator,
        args.required_columns,
        args.not_null_columns,
        args.unique_columns,
        args.range_specs,
    )

    if not results:
        print("No expectations were specified -- nothing was validated.", file=sys.stderr)
        sys.exit(2)

    failed = [r for r in results if not r["success"]]
    print(f"# Feature Batch Validation: {args.batch}\n")
    for r in results:
        status = "PASS" if r["success"] else "FAIL"
        expectation = r["expectation_config"]["expectation_type"]
        kwargs = r["expectation_config"]["kwargs"]
        print(f"- [{status}] {expectation} {kwargs}")

    if failed:
        print(
            f"\n{len(failed)} of {len(results)} expectations failed "
            "-- this batch should not reach the feature store."
        )
        sys.exit(1)
    print(f"\nAll {len(results)} expectations passed.")


if __name__ == "__main__":
    main()
