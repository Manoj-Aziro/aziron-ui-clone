#!/usr/bin/env node
/**
 * Cross-reference a PR's changed lines against Istanbul/nyc's coverage-final.json
 * "missing" statements, restricted to lines the PR actually touched.
 *
 * Shared across every provider variant of the playwright-coverage-gap-analysis-plan
 * skill (base + aziron/claude/copilot/codex) -- none of them duplicate this logic in
 * prose, they all just invoke this script. This is a straight port of the sibling
 * pytest-coverage-gap-analysis-plan/scripts/diff_coverage_gaps.py: same diff parsing,
 * same "intersect changed lines with missing lines" principle, same checklist output
 * -- only the coverage source format changes (coverage.py's `missing_lines` list vs.
 * Istanbul's per-statement `s` hit-count map).
 *
 * Usage:
 *   npx c8 --reporter=json npx playwright test
 *   node scripts/diff-coverage-gaps.js <base_ref> coverage/coverage-final.json > coverage-gap-plan.md
 *
 * No external dependencies -- only Node's stdlib (child_process, fs, path), so this
 * runs anywhere Node itself runs, without needing the target project's own
 * node_modules to be installed first.
 */
'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * Return { [repoRelativeFile]: Set<newFileLineNumber> } for every line the PR
 * added or modified, restricted to JS/TS source files.
 *
 * --unified=0 drops all context lines, so every line printed inside a hunk is an
 * actual change (added or removed), never surrounding context -- that's what lets
 * us treat every "+" line as "the PR touched this new-file line number" without
 * separately tracking context. `git diff` paths are always repo-root relative
 * regardless of cwd, so these keys line up with `git rev-parse --show-toplevel`
 * later, not with process.cwd().
 */
function changedLinesByFile(baseRef) {
  const diff = execFileSync(
    'git',
    ['diff', '--unified=0', `${baseRef}...HEAD`, '--', '*.ts', '*.tsx', '*.js', '*.jsx'],
    { encoding: 'utf8', maxBuffer: 1024 * 1024 * 64 }
  );

  const result = {};
  let currentFile = null;
  let newLine = null;

  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ b/')) {
      currentFile = line.slice('+++ b/'.length);
      if (!result[currentFile]) result[currentFile] = new Set();
    } else if (line.startsWith('@@ ')) {
      // Hunk header: "@@ -old_start,old_count +new_start,new_count @@ ...".
      // Take the text after the first "+", up to the next space, then the part
      // before the comma -- mirrors diff_coverage_gaps.py's
      // `line.split("+", 1)[1].split(" ", 1)[0]` exactly (first "+" only, in case
      // an optional trailing hunk context happens to contain one).
      const plusIdx = line.indexOf('+');
      const afterPlus = line.slice(plusIdx + 1);
      const newHunk = afterPlus.split(' ')[0]; // "new_start,new_count"
      newLine = parseInt(newHunk.split(',')[0], 10);
    } else if (line.startsWith('+') && !line.startsWith('+++') && currentFile) {
      result[currentFile].add(newLine);
      newLine += 1;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      // Removed line -- doesn't exist in the new file, so it consumes no
      // new-file line number. Nothing to do.
    }
  }

  const nonEmpty = {};
  for (const [file, lines] of Object.entries(result)) {
    if (lines.size > 0) nonEmpty[file] = lines;
  }
  return nonEmpty;
}

/**
 * Resolve the repo root so relative diff paths can be turned into the absolute
 * paths Istanbul/nyc/c8 normally use as coverage-final.json keys.
 */
function repoRoot() {
  return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
}

/**
 * Find one file's coverage entry in an Istanbul coverage-final.json map.
 *
 * Istanbul/nyc/c8 key coverage-final.json by the absolute path of each
 * instrumented file, while `git diff` reports paths relative to the repo root --
 * so a direct lookup by the git-relative path usually misses. Try, in order: the
 * resolved absolute path (the common case), the bare relative path (some c8
 * configurations emit relative keys), then a suffix match against every key (and
 * each entry's own `.path` field) as a last resort so path-style differences
 * (e.g. a monorepo symlink) don't silently drop a file from the plan.
 */
function resolveCoverageEntry(coverage, root, relFile) {
  const absolute = path.resolve(root, relFile);
  if (coverage[absolute]) return coverage[absolute];
  if (coverage[relFile]) return coverage[relFile];
  for (const [key, entry] of Object.entries(coverage)) {
    if (key.endsWith(relFile) || (entry && entry.path && entry.path.endsWith(relFile))) {
      return entry;
    }
  }
  return null;
}

/**
 * Compute the set of source lines in one file where every statement covering
 * that line has zero hits -- Istanbul's equivalent of coverage.py's
 * `missing_lines`, which pytest-cov reports directly but Istanbul only gives us
 * statement-by-statement.
 *
 * A single line can host more than one statement (e.g. `const a = f(), b = g()`,
 * or a ternary split across a line boundary), so we can't just look at "the"
 * statement for a line -- we gather every statement whose range includes it and
 * only call the line missing if ALL of them are 0-hit. One executed statement on
 * the line is enough to call it covered, even if a sibling statement on the same
 * line never ran.
 */
function missingLinesFor(entry) {
  const statementMap = entry.statementMap || {};
  const hits = entry.s || {};

  const lineStatementIds = new Map(); // line -> [statementId, ...]
  for (const [stmtId, range] of Object.entries(statementMap)) {
    for (let line = range.start.line; line <= range.end.line; line++) {
      if (!lineStatementIds.has(line)) lineStatementIds.set(line, []);
      lineStatementIds.get(line).push(stmtId);
    }
  }

  const missing = new Set();
  for (const [line, stmtIds] of lineStatementIds.entries()) {
    const allZero = stmtIds.every((id) => (hits[id] || 0) === 0);
    if (allZero) missing.add(line);
  }
  return missing;
}

/**
 * Best-effort function/method name enclosing `line`, mirroring
 * diff_coverage_gaps.py's ast-based `enclosing_function()`: scan every function
 * Istanbul recorded (`fnMap`) and pick the narrowest body range (`loc`) that
 * contains the line, so a nested arrow callback wins over its outer function.
 * Falls back to "(module level)" for gaps outside any function (e.g. top-level
 * conditional imports or module-scope logic).
 */
function enclosingFunction(entry, line) {
  const fnMap = entry.fnMap || {};
  let best = null; // [start, end, name]
  for (const fn of Object.values(fnMap)) {
    if (!fn.loc) continue;
    const start = fn.loc.start.line;
    const end = fn.loc.end.line;
    if (start <= line && line <= end) {
      if (!best || end - start < best[1] - best[0]) {
        best = [start, end, fn.name || '(anonymous)'];
      }
    }
  }
  return best ? best[2] : '(module level)';
}

/** Collapse {10,11,12,20} into [[10,12],[20,20]] for a readable checklist. */
function groupRanges(lines) {
  const sorted = Array.from(lines).sort((a, b) => a - b);
  const ranges = [];
  let start = null;
  let prev = null;
  for (const n of sorted) {
    if (start === null) {
      start = n;
      prev = n;
    } else if (n === prev + 1) {
      prev = n;
    } else {
      ranges.push([start, prev]);
      start = n;
      prev = n;
    }
  }
  if (start !== null) ranges.push([start, prev]);
  return ranges;
}

function main() {
  const [baseRef, coveragePath] = process.argv.slice(2);
  if (!baseRef || !coveragePath) {
    process.stderr.write(`usage: node ${path.basename(__filename)} <base_ref> <coverage-final.json>\n`);
    process.exit(1);
  }

  const changed = changedLinesByFile(baseRef);
  const root = repoRoot();

  let coverage;
  try {
    coverage = JSON.parse(fs.readFileSync(coveragePath, 'utf8'));
  } catch (err) {
    process.stderr.write(`could not read/parse ${coveragePath}: ${err.message}\n`);
    process.exit(1);
  }

  const out = ['# Playwright Coverage Gap Plan', ''];
  let totalGaps = 0;

  for (const file of Object.keys(changed).sort()) {
    const entry = resolveCoverageEntry(coverage, root, file);
    if (!entry) continue; // no coverage entry -- not instrumented (e.g. a config or non-JS file)

    const missing = missingLinesFor(entry);
    const changedSet = changed[file];
    const gaps = new Set([...changedSet].filter((line) => missing.has(line)));
    if (gaps.size === 0) continue;

    out.push(`## ${file}`, '');
    for (const [start, end] of groupRanges(gaps)) {
      const fn = enclosingFunction(entry, start);
      const lineRef = start === end ? `${start}` : `${start}-${end}`;
      out.push(`- [ ] \`${file}:${lineRef}\` in \`${fn}\` -- needs a test covering this`);
      totalGaps += 1;
    }
    out.push('');
  }

  if (totalGaps === 0) {
    out.push("No coverage gaps found on this PR's changed lines.");
  }

  console.log(out.join('\n'));
}

main();
