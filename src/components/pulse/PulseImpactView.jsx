import { useMemo, useState } from 'react';
import { GitFork } from 'lucide-react';

import { EmptyState } from '@/components/pulse/atoms';
import { FileRow, RailKV, SecHeader, StatTile, formatTokens } from '@/components/pulse/RunRail';
import { cn } from '@/lib/utils';

// Honest single-repo impact view — the production replacement for the prototype's
// fabricated 3-lane cross-repo blast-radius SVG. PR #686 (and the pr-review payload in
// general) carries NO repo/edge/call-site graph: repo_full_name + head_repo are a single
// repository, every changed and context file lives in that repo, and dependency_edges is a
// repo-wide symbol-index edge total (index size, NOT a count of cross-repo consumers).
// This view therefore draws NO lanes/seed/trace and never fabricates a second repo.

const FILE_STATUS_TAG = {
  added: {
    label: 'new',
    cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  modified: {
    label: 'mod',
    cls: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  removed: {
    label: 'del',
    cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  renamed: { label: 'ren', cls: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' },
};

function fileStatusTag(status) {
  return FILE_STATUS_TAG[String(status || '').toLowerCase()] || FILE_STATUS_TAG.modified;
}

function ChangedFileRow({ file, overview, churn, rcaMode = false }) {
  const tag = rcaMode
    ? {
        label: 'ref',
        cls: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
      }
    : fileStatusTag(file.status);
  const deletions = Number(file.deletions) || 0;
  return (
    <div className="border-b py-1.5 last:border-b-0">
      <div className="flex items-center gap-2 text-[11px]">
        <span
          className={cn(
            'flex-none rounded border px-1.5 py-0 text-[9px] font-bold uppercase',
            tag.cls
          )}
        >
          {tag.label}
        </span>
        <span
          className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-sky-600 dark:text-sky-400"
          title={file.filename}
        >
          {file.filename}
        </span>
        {churn && typeof file.additions === 'number' ? (
          <span className="flex-none font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
            +{file.additions}
          </span>
        ) : null}
        {churn && deletions > 0 ? (
          <span className="flex-none font-mono text-[10px] text-rose-600 dark:text-rose-400">
            −{deletions}
          </span>
        ) : null}
      </div>
      {overview ? (
        <div className="mt-0.5 pl-7 text-[10.5px] leading-relaxed text-muted-foreground">
          {overview}
        </div>
      ) : null}
    </div>
  );
}

export default function PulseImpactView({ output = null }) {
  const [showAllContext, setShowAllContext] = useState(false);

  const evidence = output?.evidence_refs || {};
  // PR-review payloads also run on the native_pulse runner — a PR reference means this is
  // a review, not RCA citation evidence. Like the repo metadata below, PR markers may live
  // on the output itself or only under evidence_refs.
  const isPrReview = Boolean(
    output?.pr_number ||
    output?.pr_url ||
    output?.review_status ||
    evidence.pr_number ||
    evidence.pr_url
  );
  const rcaMode =
    output?.session_type === 'rca' || (!isPrReview && evidence.runner === 'native_pulse');
  const repoFullName =
    output?.repo_full_name || evidence.repo_full_name || evidence.head_repo || '';
  const [org, repoName] = repoFullName.includes('/') ? repoFullName.split('/') : ['', repoFullName];

  const evidenceFiles = Array.isArray(evidence.files) ? evidence.files : [];
  const findingsFiles = Array.isArray(output?.findings?.files) ? output.findings.files : [];
  const overviewByName = useMemo(() => {
    const list = Array.isArray(output?.findings?.files) ? output.findings.files : [];
    return new Map(list.map((x) => [x.filename, x.overview]));
  }, [output]);

  const citationCount = Array.isArray(evidence.citations) ? evidence.citations.length : 0;
  const changedCount = rcaMode
    ? findingsFiles.length || evidenceFiles.length || citationCount
    : (evidence.changed_files ?? output?.changed_files ?? evidenceFiles.length ?? 0);

  const contextFiles = Array.isArray(evidence.context_files) ? evidence.context_files : [];
  const changedNames = new Set(
    evidenceFiles.length
      ? evidenceFiles.map((f) => f.filename)
      : findingsFiles.map((f) => f.filename)
  );
  const extraContext = contextFiles.filter((p) => !changedNames.has(p));

  const dependencyEdges = Number(evidence.dependency_edges) || 0;
  const indexedFiles = Number(evidence.indexed_files) || 0;
  const indexedSymbols = Number(evidence.indexed_symbols) || 0;

  const hasChanged = evidenceFiles.length > 0;
  const hasFindingsFiles = findingsFiles.length > 0;

  if (!hasChanged && !hasFindingsFiles) {
    return (
      <EmptyState icon={GitFork} title={rcaMode ? 'Single-repo RCA' : 'Single-repo change'}>
        {rcaMode
          ? 'No cross-repo citation evidence was produced for this RCA run.'
          : 'No cross-repo impact detected — this PR changes files in one repository only.'}
      </EmptyState>
    );
  }

  return (
    <div className="pb-1">
      {/* repo identity */}
      <div className="mb-3 flex items-center gap-2.5 rounded-lg border bg-muted/20 p-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
          <GitFork className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="truncate font-mono text-[12px] font-bold">
            {org ? <span className="text-muted-foreground">{org}/</span> : null}
            {repoName || 'this repository'}
          </div>
          <div className="text-[10.5px] text-muted-foreground">
            {rcaMode
              ? 'Single-repo RCA citation evidence'
              : 'Single-repo change — impact contained in this repository'}
          </div>
        </div>
      </div>

      {/* changed files */}
      <SecHeader>
        {changedCount} {rcaMode ? 'cited' : 'changed'} file{changedCount === 1 ? '' : 's'}
      </SecHeader>
      {hasChanged
        ? evidenceFiles.map((file) => (
            <ChangedFileRow
              key={file.filename}
              file={file}
              overview={overviewByName.get(file.filename)}
              churn
              rcaMode={rcaMode}
            />
          ))
        : findingsFiles.map((file) => (
            <ChangedFileRow
              key={file.filename}
              file={{ filename: file.filename }}
              overview={file.overview}
              churn={false}
              rcaMode={rcaMode}
            />
          ))}

      {/* in-repo context files */}
      {extraContext.length ? (
        <div className="mt-3">
          <SecHeader>In-repo files the agent read for context</SecHeader>
          {(showAllContext ? extraContext : extraContext.slice(0, 12)).map((p) => (
            <FileRow key={p} path={p} dotClassName="bg-violet-500" />
          ))}
          {extraContext.length > 12 ? (
            <button
              type="button"
              onClick={() => setShowAllContext((v) => !v)}
              className="mt-1.5 text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              {showAllContext ? 'Show less' : `Show all ${extraContext.length}`}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* truthful raw scalars — index size, NOT impact count */}
      {dependencyEdges > 0 || indexedFiles > 0 || indexedSymbols > 0 ? (
        <div className="mt-3">
          <SecHeader>Code index (repo-wide)</SecHeader>
          {dependencyEdges > 0 ? (
            <RailKV label="symbol-graph edges (repo-wide index)">
              {formatTokens(dependencyEdges)}
            </RailKV>
          ) : null}
          {indexedFiles > 0 || indexedSymbols > 0 ? (
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {indexedFiles > 0 ? (
                <StatTile value={indexedFiles.toLocaleString()} label="files indexed" />
              ) : null}
              {indexedSymbols > 0 ? (
                <StatTile value={indexedSymbols.toLocaleString()} label="symbols indexed" />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
