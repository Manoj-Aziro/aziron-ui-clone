#!/usr/bin/env python3
"""Cross-reference a PR's changed lines against pytest-cov's missing-lines report.

Shared across every provider variant of the pytest-coverage-gap-analysis-plan
skill (base + aziron/claude/copilot/codex) -- none of them duplicate this
logic in prose, they all just invoke this script.

Usage:
    python3 -m pytest --cov=<package> --cov-branch \
        --cov-report=term-missing --cov-report=json:coverage.json
    python3 scripts/diff_coverage_gaps.py <base_ref> coverage.json > coverage-gap-plan.md
"""
from __future__ import annotations

import ast
import json
import subprocess
import sys


def changed_lines_by_file(base_ref: str) -> dict[str, set[int]]:
    """Return {filepath: {new-file line numbers touched by this PR}}.

    --unified=0 means every printed line inside a hunk is an actual change
    (no surrounding context), so every "+" line in a hunk is a line the PR
    added or modified in the new file -- no need to track "-" lines at all.
    """
    diff = subprocess.run(
        ["git", "diff", "--unified=0", f"{base_ref}...HEAD", "--", "*.py"],
        capture_output=True, text=True, check=True,
    ).stdout

    result: dict[str, set[int]] = {}
    current_file = None
    new_line = None
    for line in diff.splitlines():
        if line.startswith("+++ b/"):
            current_file = line[len("+++ b/"):]
            result.setdefault(current_file, set())
        elif line.startswith("@@ "):
            # "@@ -old_start,old_count +new_start,new_count @@"
            new_hunk = line.split("+", 1)[1].split(" ", 1)[0]
            new_line = int(new_hunk.split(",")[0])
        elif line.startswith("+") and not line.startswith("+++") and current_file:
            result[current_file].add(new_line)
            new_line += 1
        elif line.startswith("-") and not line.startswith("---"):
            continue  # removed lines don't consume a new-file line number
    return {f: lines for f, lines in result.items() if lines}


def enclosing_function(filepath: str, lineno: int) -> str:
    """Best-effort function/method name containing `lineno`, else "(module level)"."""
    try:
        tree = ast.parse(open(filepath).read(), filename=filepath)
    except (OSError, SyntaxError):
        return "(unknown)"

    best = None
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            end = getattr(node, "end_lineno", node.lineno)
            if node.lineno <= lineno <= end:
                # prefer the innermost (last-matching, since ast.walk is breadth-first
                # over nesting, narrowest range wins)
                if best is None or (end - node.lineno) < (best[1] - best[0]):
                    best = (node.lineno, end, node.name)
    return best[2] if best else "(module level)"


def group_ranges(lines: set[int]) -> list[tuple[int, int]]:
    """Collapse {10,11,12,20} into [(10,12),(20,20)] for a readable checklist."""
    ranges, start, prev = [], None, None
    for n in sorted(lines):
        if start is None:
            start = prev = n
        elif n == prev + 1:
            prev = n
        else:
            ranges.append((start, prev))
            start = prev = n
    if start is not None:
        ranges.append((start, prev))
    return ranges


def main() -> None:
    if len(sys.argv) != 3:
        print(f"usage: {sys.argv[0]} <base_ref> <coverage.json>", file=sys.stderr)
        sys.exit(1)

    base_ref, coverage_path = sys.argv[1], sys.argv[2]
    changed = changed_lines_by_file(base_ref)
    coverage = json.load(open(coverage_path))["files"]

    print("# Pytest Coverage Gap Plan\n")
    total_gaps = 0
    for filepath, changed_set in sorted(changed.items()):
        cov = coverage.get(filepath)
        if not cov:
            continue  # file has no coverage entry (e.g. non-code file, or excluded)
        missing = set(cov.get("missing_lines", []))
        gaps = changed_set & missing
        if not gaps:
            continue

        print(f"## {filepath}\n")
        for start, end in group_ranges(gaps):
            fn = enclosing_function(filepath, start)
            line_ref = f"{start}" if start == end else f"{start}-{end}"
            print(f"- [ ] `{filepath}:{line_ref}` in `{fn}` -- needs a test covering this")
            total_gaps += 1
        print()

    if total_gaps == 0:
        print("No coverage gaps found on this PR's changed lines.")


if __name__ == "__main__":
    main()
