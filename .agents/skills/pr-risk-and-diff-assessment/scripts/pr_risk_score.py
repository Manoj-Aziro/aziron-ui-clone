#!/usr/bin/env python3
"""Score a PR's blast radius / merge risk from its git diff against a base ref.

Shared across every provider variant of the pr-risk-and-diff-assessment skill
(base + aziron/claude/copilot/codex) -- none of them duplicate this scoring
logic in prose, they all just invoke this script.

Usage:
    python3 scripts/pr_risk_score.py <base_ref> [--head REF] [--critical-paths FILE]

Prints a markdown risk report to stdout. This is a prioritization signal for
reviewers, not a merge gate -- read the "Common Mistakes" section of the skill
before treating the score as a pass/fail check.
"""
from __future__ import annotations

import argparse
import fnmatch
import subprocess
import sys
from dataclasses import dataclass, field

# Fallback critical-path globs used when no --critical-paths file is supplied
# or the file can't be read. Matched against the repo-relative posix path with
# fnmatch (so "**/auth/**" matches at any depth). Generic starting point only
# -- teams should pass their own file via --critical-paths for anything beyond
# this.
DEFAULT_CRITICAL_GLOBS = [
    "**/auth/**", "**/authz/**", "**/security/**",
    "**/payment*/**", "**/billing/**",
    "**/migrations/**", "**/schema*/**",
    "**/*.tf", "**/*.tfvars",
    "**/Dockerfile*", "**/docker-compose*.yml",
    "**/.github/workflows/**", "**/ci/**",
    "**/iam*/**", "**/secrets*/**",
]

# Path fragments/suffixes that mark a file as a test rather than production
# source. Matched against the repo-relative posix path (case-insensitive).
TEST_MARKER_DIRS = ("/test/", "/tests/", "/__tests__/", "/spec/")
TEST_MARKER_PREFIXES = ("test_",)
TEST_MARKER_SUFFIXES = (
    "_test.go", "_test.py", "_spec.rb",
    ".test.js", ".test.jsx", ".test.ts", ".test.tsx",
    ".spec.js", ".spec.jsx", ".spec.ts", ".spec.tsx",
)


@dataclass
class FileChange:
    path: str
    added: int
    deleted: int
    binary: bool = False

    @property
    def total_lines(self) -> int:
        return self.added + self.deleted


def is_test_file(path: str) -> bool:
    lower = "/" + path.lower()
    if any(marker in lower for marker in TEST_MARKER_DIRS):
        return True
    base = path.rsplit("/", 1)[-1].lower()
    if base.startswith(TEST_MARKER_PREFIXES):
        return True
    return base.endswith(TEST_MARKER_SUFFIXES)


def load_critical_globs(path: str | None) -> list[str]:
    if not path:
        return DEFAULT_CRITICAL_GLOBS
    try:
        with open(path) as f:
            lines = [ln.strip() for ln in f]
    except OSError:
        return DEFAULT_CRITICAL_GLOBS
    patterns = [ln for ln in lines if ln and not ln.startswith("#")]
    return patterns or DEFAULT_CRITICAL_GLOBS


def matches_critical_path(path: str, globs: list[str]) -> str | None:
    for pattern in globs:
        if fnmatch.fnmatch(path, pattern):
            return pattern
    return None


def diff_files(base_ref: str, head_ref: str) -> list[FileChange]:
    """Return one FileChange per file touched between base_ref and head_ref.

    --no-renames keeps parsing simple (a rename shows as a delete of the old
    path plus an add of the new one) at the cost of not recognizing pure
    renames as low-risk. That trade-off is fine here: what this script scores
    is the *content* risk of what changed, not whether a path moved.
    """
    diff = subprocess.run(
        ["git", "diff", "--numstat", "--no-renames", f"{base_ref}...{head_ref}"],
        capture_output=True, text=True, check=True,
    ).stdout

    changes = []
    for line in diff.splitlines():
        if not line.strip():
            continue
        added_s, deleted_s, path = line.split("\t", 2)
        binary = added_s == "-" or deleted_s == "-"
        added = 0 if binary else int(added_s)
        deleted = 0 if binary else int(deleted_s)
        changes.append(FileChange(path=path, added=added, deleted=deleted, binary=binary))
    return changes


@dataclass
class RiskBreakdown:
    file_count_score: int = 0
    line_volume_score: int = 0
    critical_path_score: int = 0
    missing_tests_penalty: int = 0
    tests_present_credit: int = 0
    critical_hits: list[tuple[str, str]] = field(default_factory=list)  # (path, matched glob)
    test_files: list[str] = field(default_factory=list)
    source_files: list[str] = field(default_factory=list)

    @property
    def raw_total(self) -> int:
        return (
            self.file_count_score
            + self.line_volume_score
            + self.critical_path_score
            + self.missing_tests_penalty
            - self.tests_present_credit
        )

    @property
    def total(self) -> int:
        return max(0, min(100, self.raw_total))


def label_for(score: int) -> str:
    if score >= 75:
        return "Critical"
    if score >= 50:
        return "High"
    if score >= 25:
        return "Medium"
    return "Low"


def score_changes(changes: list[FileChange], critical_globs: list[str]) -> RiskBreakdown:
    b = RiskBreakdown()
    for c in changes:
        if is_test_file(c.path):
            b.test_files.append(c.path)
        else:
            b.source_files.append(c.path)
        hit = matches_critical_path(c.path, critical_globs)
        if hit:
            b.critical_hits.append((c.path, hit))

    # 1. Breadth: more distinct files touched -> more surface area to review.
    #    3 pts/file, capped at 30 so a huge but mechanical rename/reformat PR
    #    doesn't dominate the score on file count alone.
    b.file_count_score = min(30, 3 * len(changes))

    # 2. Volume: total added+deleted lines, bucketed rather than linear so a
    #    40-line fix and a 60-line fix don't score wildly differently, but a
    #    1000+ line diff clearly stands out.
    total_lines = sum(c.total_lines for c in changes)
    if total_lines >= 1000:
        b.line_volume_score = 25
    elif total_lines >= 300:
        b.line_volume_score = 18
    elif total_lines >= 100:
        b.line_volume_score = 10
    elif total_lines >= 30:
        b.line_volume_score = 5

    # 3. Critical paths: every distinct critical-path file is a flat +12,
    #    capped at 48 (4 files) -- touching auth/payments/migrations/CI
    #    carries risk independent of how many lines changed.
    b.critical_path_score = min(48, 12 * len(b.critical_hits))

    # 4. Missing tests: source (non-test) files changed with zero test files
    #    touched in the same diff is the strongest cheap risk signal available
    #    here -- flat penalty.
    if b.source_files and not b.test_files:
        b.missing_tests_penalty = 20

    # 5. Tests present: partially offsets #4 when tests *were* touched
    #    alongside source changes. Does not cancel critical-path or volume
    #    risk -- it only rewards the mitigating behavior.
    if b.test_files and b.source_files:
        b.tests_present_credit = 8

    return b


def render_report(base_ref: str, head_ref: str, changes: list[FileChange], b: RiskBreakdown) -> str:
    score = b.total
    lines = [
        f"# PR Risk Assessment ({base_ref}...{head_ref})",
        "",
        f"**Risk score: {score}/100 -- {label_for(score)}**",
        "",
        "| Factor | Points |",
        "| --- | --- |",
        f"| Files touched ({len(changes)}) | +{b.file_count_score} |",
        f"| Diff volume | +{b.line_volume_score} |",
        f"| Critical-path files ({len(b.critical_hits)}) | +{b.critical_path_score} |",
        f"| Source changed with no tests touched | +{b.missing_tests_penalty} |",
        f"| Tests touched alongside source | -{b.tests_present_credit} |",
        "",
    ]

    if b.critical_hits:
        lines.append("## Critical-path files touched")
        lines.append("")
        for path, pattern in b.critical_hits:
            lines.append(f"- `{path}` (matches `{pattern}`)")
        lines.append("")

    if b.source_files and not b.test_files:
        lines.append("## Flag: no test files touched")
        lines.append("")
        lines.append(
            "Source files changed but no file matching the test-file patterns "
            "was touched in this diff. Confirm this is intentional (e.g. a "
            "docs/config-only change) before merging."
        )
        lines.append("")

    critical_set = {p for p, _ in b.critical_hits}
    lines.append("## All files touched")
    lines.append("")
    for c in sorted(changes, key=lambda c: c.path):
        if c.path in critical_set:
            marker = "critical"
        elif c.path in b.test_files:
            marker = "test"
        else:
            marker = "source"
        size = "binary" if c.binary else f"+{c.added}/-{c.deleted}"
        lines.append(f"- `{c.path}` ({marker}, {size})")

    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("base_ref", help="Base ref/branch the PR merges into, e.g. origin/main")
    parser.add_argument("--head", default="HEAD", help="Head ref to diff (default: HEAD)")
    parser.add_argument(
        "--critical-paths", default=None,
        help="Path to a file of glob patterns (one per line, # comments allowed). "
             "Falls back to a built-in generic list if omitted or unreadable.",
    )
    args = parser.parse_args()

    try:
        changes = diff_files(args.base_ref, args.head)
    except subprocess.CalledProcessError as e:
        print(f"git diff failed: {e}", file=sys.stderr)
        sys.exit(1)

    if not changes:
        print(f"# PR Risk Assessment ({args.base_ref}...{args.head})\n\nNo changed files found.")
        return

    globs = load_critical_globs(args.critical_paths)
    breakdown = score_changes(changes, globs)
    print(render_report(args.base_ref, args.head, changes, breakdown))


if __name__ == "__main__":
    main()
