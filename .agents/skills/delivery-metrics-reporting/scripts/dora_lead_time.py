#!/usr/bin/env python3
"""Compute DORA lead-time-for-changes from real git history.

Shared across every provider variant of the delivery-metrics-reporting skill
(base + aziron/claude/copilot/codex) -- none of them duplicate this logic in
prose, they all just invoke this script.

Definition used here (deploy-tag based lead time):
  - A "deploy" is a git tag matching --tag-pattern (default "v*"), ordered by
    the tag's creation date (`git for-each-ref --sort=creatordate`). Adjust
    the pattern to match however this repo marks a deploy (release tags, a
    `deploy-*` tag pushed by CI, etc.) -- pick ONE convention and keep it
    consistent across reporting periods, or the trend line becomes meaningless.
  - For each deploy tag, the "changes" it carries are the non-merge commits
    first introduced since the *previous* matching tag.
  - Lead time for a change = deploy tag timestamp - commit author timestamp.
    This is the merge-to-deploy interval DORA calls "lead time for changes";
    it is not "time to code" or "time in review" on its own -- it starts
    when the change was committed, not when work on it began.

The output is a distribution per deploy (min/median/p90/max), plus an overall
distribution across the reporting window -- report the spread, not just a
mean; lead time is usually long-tailed (most changes ship fast, a few sit for
weeks), and a single average or a single sprint's number hides that.

Usage:
    python3 scripts/dora_lead_time.py [--tag-pattern 'v*'] [--since 2026-01-01]
"""
from __future__ import annotations

import argparse
import fnmatch
import statistics
import subprocess
import sys
from datetime import datetime, timezone


def run(*args: str) -> str:
    return subprocess.run(list(args), capture_output=True, text=True, check=True).stdout


def matching_tags(pattern: str) -> list[tuple[str, datetime]]:
    """Return [(tag, creation_datetime)] for tags matching `pattern`, oldest first."""
    raw = run(
        "git", "for-each-ref", "refs/tags",
        "--sort=creatordate",
        "--format=%(refname:short)\t%(creatordate:iso-strict)",
    )
    tags = []
    for line in raw.splitlines():
        if not line.strip():
            continue
        name, iso = line.split("\t", 1)
        if not fnmatch.fnmatch(name, pattern):
            continue
        tags.append((name, datetime.fromisoformat(iso.strip())))
    return tags


def commit_timestamps(rev_range: str) -> list[tuple[str, datetime]]:
    """[(sha, author_datetime)] for non-merge commits in `rev_range`."""
    raw = run("git", "log", "--no-merges", rev_range, "--pretty=format:%H\t%aI")
    out = []
    for line in raw.splitlines():
        if not line.strip():
            continue
        sha, iso = line.split("\t", 1)
        out.append((sha, datetime.fromisoformat(iso.strip())))
    return out


def format_hours(hours: float) -> str:
    if hours < 48:
        return f"{hours:.1f}h"
    return f"{hours / 24:.1f}d"


def summarize(label: str, hours: list[float]) -> None:
    if not hours:
        print(f"{label}: no changes in range")
        return
    hours_sorted = sorted(hours)
    p90_idx = min(len(hours_sorted) - 1, int(round(0.9 * (len(hours_sorted) - 1))))
    print(
        f"{label}: n={len(hours_sorted)} "
        f"min={format_hours(hours_sorted[0])} "
        f"median={format_hours(statistics.median(hours_sorted))} "
        f"p90={format_hours(hours_sorted[p90_idx])} "
        f"max={format_hours(hours_sorted[-1])}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--tag-pattern", default="v*", help="glob pattern identifying deploy tags (default: v*)")
    parser.add_argument("--since", default=None, help="only include deploys on/after this ISO date, e.g. 2026-01-01")
    args = parser.parse_args()

    tags = matching_tags(args.tag_pattern)
    if len(tags) < 2:
        print(
            f"Found {len(tags)} tag(s) matching {args.tag_pattern!r} -- need at least 2 "
            "(a previous deploy and a current one) to compute a lead-time interval. "
            "If this repo marks deploys differently, pass --tag-pattern to match it.",
            file=sys.stderr,
        )
        sys.exit(1)

    since = None
    if args.since:
        since = datetime.fromisoformat(args.since)
        if since.tzinfo is None:
            since = since.replace(tzinfo=timezone.utc)

    print("# Lead Time for Changes\n")
    print(f"deploy tags matching `{args.tag_pattern}`: {len(tags)} found\n")

    all_hours: list[float] = []
    for (prev_tag, _prev_dt), (curr_tag, curr_dt) in zip(tags, tags[1:]):
        if since and curr_dt.astimezone(timezone.utc) < since:
            continue
        commits = commit_timestamps(f"{prev_tag}..{curr_tag}")
        hours = [(curr_dt - author_dt).total_seconds() / 3600 for _, author_dt in commits]
        summarize(f"- `{prev_tag}..{curr_tag}` (deployed {curr_dt.date()})", hours)
        all_hours.extend(hours)

    print()
    summarize("## Overall (all deploys in range)", all_hours)


if __name__ == "__main__":
    main()
