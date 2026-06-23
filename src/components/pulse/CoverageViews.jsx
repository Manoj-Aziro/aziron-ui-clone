import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  FileDiff,
  FlaskConical,
  Info,
  Search,
  SearchX,
  ShieldAlert,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// ─────────────────────────────────────────────────────────────────────────────
// Coverage with-run views — Option A "Diff-first / risk-led"
// Replaces the old endless-scroll CoverageLive. Every number here is projected from the REAL coverage
// lens payload (GET /api/v1/pulse/test-runs/<id>/lens/coverage):
//   { diff_coverage, diff_coverage_source, changed_files, changed_files_measured,
//     changed_files_covered, files_covered, coverage_rows,
//     areas:[{area, lines_pct, branch_pct, changed_line_pct, changed, framework}],
//     symbols:[{symbol_ref, test_count, tests:[{test_id,test_file,confidence,coverage_type}],
//               changed, tests_truncated}],
//     symbols_total, symbols_truncated, symbol_test_cap }
// The backend does NOT (yet — plan item B2) emit `distribution`/`changed_areas`; these views compute
// both client-side from `areas[]` and consume the server block verbatim if it ever ships. Nothing is
// fabricated: when a field is absent we degrade to an honest empty/partial state.
//
// All long lists (per-file table, symbol→test map) are BOUNDED-height with their OWN scroll + a
// load-more cap — never page-level infinite scroll. That is the whole point of Option A.
// ─────────────────────────────────────────────────────────────────────────────

// covTone maps a line-coverage percent to the shared rose→amber→emerald scale used across every bar,
// chip, and bucket here. `null` (file not measured) reads as a neutral slate. Kept as raw hex so inline
// SVG/bar fills and Tailwind text utilities agree pixel-for-pixel.
function covTone(p) {
  if (p == null) return { fg: '#64748b', bg: '#f1f5f9', line: '#e2e8f0', name: 'n/a' };
  if (p <= 0) return { fg: '#e11d48', bg: '#fff1f2', line: '#fecdd3', name: '0%' };
  if (p < 50) return { fg: '#d97706', bg: '#fffbeb', line: '#fde68a', name: 'low' };
  if (p < 80) return { fg: '#ca8a04', bg: '#fefce8', line: '#fef08a', name: 'mid' };
  return { fg: '#059669', bg: '#ecfdf5', line: '#a7f3d0', name: 'high' };
}

const fileName = (p) => {
  const s = String(p || '');
  const i = s.lastIndexOf('/');
  return i < 0 ? s : s.slice(i + 1);
};
const dirName = (p) => {
  const s = String(p || '');
  const i = s.lastIndexOf('/');
  return i < 0 ? '' : s.slice(0, i + 1);
};
const pct1 = (n) => (Math.round((Number(n) || 0) * 10) / 10).toString();
const fmtInt = (n) => (Number(n) || 0).toLocaleString('en-US');

// normalizeAreas projects the raw areas[] into the compact, guarded shape the table/distribution use.
// `changed` floats a file into the diff-focused panels; `pct` is the file's line coverage (the gate
// metric); `branch` is the branch percent when measured. Pure + null-safe.
//
// RETAINED coverage (with-run Option A): when THIS run did not re-measure a changed file, the backend
// may carry the file's last-known coverage forward as `retained:true` with `retained_from_run` /
// `retained_at` and the historical `lines_pct` / `branch_pct`. We surface those numbers so the diff
// panels aren't blank, but flag them so they are NEVER read as freshly measured this run.
export function normalizeAreas(areas) {
  return (Array.isArray(areas) ? areas : []).map((a) => ({
    area: a.area || '',
    pct: Number(a.lines_pct || 0),
    branch: Number(a.branch_pct || 0),
    changedLine: Number(a.changed_line_pct || 0),
    // coverable-changed-line denominator (runner-emitted). null = pre-denom run (unknown): the UI then
    // treats a 0% changed_line conservatively. 0 = the diff had no instrumentable changed lines (vacuously
    // covered — e.g. import-only / JSX-prop-brace edits). >0 = a real denominator, so 0% is a genuine gap.
    changedLineTotal: a.changed_line_total == null ? null : Number(a.changed_line_total),
    framework: a.framework || 'coverage',
    changed: !!a.changed,
    retained: !!a.retained,
    retainedFromRun: a.retained ? a.retained_from_run || '' : '',
    retainedAt: a.retained ? a.retained_at || '' : '',
  }));
}

// shortRun trims a run id to the short SHA-like prefix used in "from run <short>" chips. Guarded so a
// missing/odd id degrades to an empty string rather than throwing.
const shortRun = (id) => {
  const s = String(id || '');
  return s.length > 8 ? s.slice(0, 8) : s;
};

// computeBuckets derives the 0% / 1–50% / 50–80% / 80–100% distribution from the normalized areas.
// If the lens ever ships a server-side `distribution` block (plan B2: {z,low,mid,high}) we trust it
// verbatim; otherwise we fold it client-side over the same rows the table renders, so the viz and the
// table can never disagree.
function computeBuckets(rows, serverDistribution) {
  if (
    serverDistribution &&
    ['z', 'low', 'mid', 'high'].every((k) => Number.isFinite(Number(serverDistribution[k])))
  ) {
    return {
      z: Number(serverDistribution.z),
      low: Number(serverDistribution.low),
      mid: Number(serverDistribution.mid),
      high: Number(serverDistribution.high),
    };
  }
  const b = { z: 0, low: 0, mid: 0, high: 0 };
  rows.forEach((r) => {
    const p = r.pct || 0;
    if (p <= 0) b.z += 1;
    else if (p < 50) b.low += 1;
    else if (p < 80) b.mid += 1;
    else b.high += 1;
  });
  return b;
}

// CovBar is the thin line-coverage bar shared by the changed-files panel and the per-file table. A null
// percent (file not measured) paints a hatched danger track instead of a fill, so "no data" never reads
// as "0% covered". Width floors at 2% for any non-zero value so a sliver of coverage stays visible.
function CovBar({ pct, width = 64 }) {
  const tone = covTone(pct);
  if (pct == null) {
    return (
      <span
        className="relative block h-1.5 overflow-hidden rounded-full"
        style={{ width, border: `1px solid ${tone.line}` }}
      >
        <span
          className="absolute inset-0 rounded-full opacity-60"
          style={{
            backgroundImage: 'repeating-linear-gradient(45deg,#fff5f6 0 9px,#ffeaed 9px 18px)',
          }}
        />
      </span>
    );
  }
  const w = Math.max(pct <= 0 ? 0 : 2, Math.min(100, pct));
  return (
    <span
      className="relative block h-1.5 overflow-hidden rounded-full"
      style={{ width, background: '#eef1f6' }}
    >
      <span
        className="absolute inset-y-0 left-0 rounded-full"
        style={{ width: `${w}%`, background: tone.fg }}
      />
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1) CoverageRiskBanner — lead with the diff-coverage risk
// ─────────────────────────────────────────────────────────────────────────────

// CoverageRiskBanner is the hero. It states the gate-relevant truth in one line — "diff coverage X% ·
// N changed files · M with no covering test" — and turns rose when diff coverage is below the safe bar.
// `M` (uncovered changed files) is derived honestly: measured changed `areas` whose line coverage is
// <= 0 (i.e. zero covering test exercised the file). The changed-file chips flag each 0% file in rose.
// When the diff is genuinely covered the band relaxes to a neutral/emerald reading rather than crying
// wolf. No mutation score / retained-delta — those aren't computed for a run.
export function CoverageRiskBanner({ data, changedAreas }) {
  const diff = Number(data?.diff_coverage ?? 0);
  const hasMeasured = (data?.changed_files_measured ?? 0) > 0;
  const changedTotal = data?.changed_files ?? 0;
  const measured = data?.changed_files_measured ?? 0;
  // Retained rows have a historical number, but are still not current-run measurements. The banner
  // separates "measured this run" from "retained historical" and only calls the remainder not measured.
  const retainedChanged = (changedAreas || []).filter((a) => a.retained);
  const retainedCount = retainedChanged.length;
  const notMeasured = Math.max(0, changedTotal - measured - retainedCount);
  // M = measured changed files with no covering test (line coverage <= 0). Retained rows carry a real
  // (historical) percent so they are not counted here.
  const uncovered = (changedAreas || []).filter((a) => !a.retained && (a.pct || 0) <= 0).length;
  const sourceLabel =
    data?.diff_coverage_source === 'changed_line_pct'
      ? 'changed lines'
      : data?.diff_coverage_source === 'lines_pct'
        ? 'whole-file (changed set)'
        : 'no coverage rows';

  // RETAINED fallback — retained rows are historical context only. They stay visible in the changed-file
  // list, but they must not create a top-line percentage or measured/covered count while the pod has not
  // posted this run's coverage rows yet.
  const hasRetainedContext = !!data?.has_retained && retainedCount > 0;

  // The band is "at risk" when there is measured changed code that no test covers. A fully-covered diff
  // (or a diff with nothing measured) relaxes to a calm reading.
  const atRisk = hasMeasured && (uncovered > 0 || diff < 80);
  const tone = !hasMeasured
    ? { line: '#e2e8f0', bg: 'linear-gradient(180deg,#fafbfc,#ffffff 62%)', accent: '#64748b' }
    : diff <= 0
      ? { line: '#fecdd3', bg: 'linear-gradient(180deg,#fff7f8,#ffffff 62%)', accent: '#e11d48' }
      : diff < 50
        ? { line: '#fde68a', bg: 'linear-gradient(180deg,#fffdf5,#ffffff 62%)', accent: '#d97706' }
        : diff < 80
          ? {
              line: '#fef08a',
              bg: 'linear-gradient(180deg,#fffef7,#ffffff 62%)',
              accent: '#ca8a04',
            }
          : {
              line: '#a7f3d0',
              bg: 'linear-gradient(180deg,#f6fffb,#ffffff 62%)',
              accent: '#059669',
            };

  return (
    <section
      className="overflow-hidden rounded-xl border"
      style={{ borderColor: tone.line, background: tone.bg }}
    >
      <div className="grid grid-cols-12">
        {/* LEFT — the risk statement */}
        <div className="col-span-12 p-5 lg:col-span-8 lg:p-6">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span
              className="inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-[11px] font-semibold text-white"
              style={{ background: tone.accent }}
            >
              {atRisk ? <AlertTriangle className="h-3.5 w-3.5" /> : null}
              {atRisk ? 'DIFF COVERAGE AT RISK' : 'DIFF COVERAGE'}
            </span>
            {!hasMeasured ? (
              <Badge variant="secondary" className="text-[11px]">
                populates after pod execution
              </Badge>
            ) : null}
          </div>

          <h1 className="text-[22px] font-extrabold leading-tight tracking-tight text-slate-900 lg:text-[26px]">
            {!hasMeasured ? (
              <>Coverage pending — changed files have not been re-measured yet.</>
            ) : uncovered > 0 ? (
              <>
                Changed code is <span style={{ color: tone.accent }}>under-covered</span> — diff
                coverage is <span className="tabular-nums">{pct1(diff)}%</span>.
              </>
            ) : (
              <>
                Diff coverage is{' '}
                <span className="tabular-nums" style={{ color: tone.accent }}>
                  {pct1(diff)}%
                </span>{' '}
                across the changed files.
              </>
            )}
          </h1>

          <p className="mt-2 max-w-[60ch] text-[13px] leading-relaxed text-slate-600">
            <b className="text-slate-800">
              diff coverage {hasMeasured ? `${pct1(diff)}%` : 'n/a this run'}
            </b>
            {' · '}
            <b className="text-slate-800">{fmtInt(changedTotal)}</b> changed{' '}
            {changedTotal === 1 ? 'file' : 'files'}
            {hasMeasured ? (
              <>
                {' · '}
                <b className={cn(uncovered > 0 ? 'text-rose-600' : 'text-slate-800')}>
                  {fmtInt(uncovered)}
                </b>{' '}
                with no covering test
              </>
            ) : null}
            {!hasMeasured ? (
              <>
                {' · '}
                <b className="text-slate-800">{fmtInt(measured)}</b> measured this run
              </>
            ) : null}
            {!hasMeasured && hasRetainedContext ? (
              <>
                {' · '}
                <b className="text-amber-700">{fmtInt(retainedCount)} retained historical</b>
              </>
            ) : null}
            {notMeasured > 0 ? (
              <>
                {' · '}
                <span className="text-slate-500">{fmtInt(notMeasured)} not measured</span>
              </>
            ) : null}
            {hasMeasured ? (
              <span className="text-slate-400"> — gated on {sourceLabel}.</span>
            ) : hasRetainedContext ? (
              <span className="text-slate-400"> — historical rows are context only.</span>
            ) : null}
          </p>
        </div>

        {/* RIGHT — gauge + the covered ratio */}
        <div
          className="col-span-12 flex items-center gap-5 border-t p-5 lg:col-span-4 lg:border-l lg:border-t-0 lg:p-6"
          style={{ borderColor: tone.line }}
        >
          <DiffGauge pct={hasMeasured ? diff : null} accent={tone.accent} retained={false} />
          <div className="flex-1">
            <RatioRow big={fmtInt(changedTotal)} label="files changed" />
            <RatioRow big={fmtInt(measured)} label="measured" color="#0f172a" />
            <div className="my-2 border-t" style={{ borderColor: '#eef1f6' }} />
            {!hasMeasured && hasRetainedContext ? (
              <RatioRow big={fmtInt(retainedCount)} label="retained" color="#b45309" />
            ) : (
              <RatioRow
                big={fmtInt(data?.changed_files_covered ?? 0)}
                label="covered"
                color={(data?.changed_files_covered ?? 0) > 0 ? '#059669' : '#e11d48'}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function RatioRow({ big, label, color = '#0f172a' }) {
  return (
    <div className="flex items-baseline gap-2 py-0.5">
      <span className="text-[20px] font-extrabold leading-none tabular-nums" style={{ color }}>
        {big}
      </span>
      <span className="text-[12px] text-slate-500">{label}</span>
    </div>
  );
}

// DiffGauge is the compact diff-coverage donut for the banner. `null` pct (nothing measured) renders an
// 'n/a' face on a neutral track rather than a misleading 0%. Pure inline SVG — no chart dependency.
function DiffGauge({ pct, accent, retained = false }) {
  const has = pct != null && Number.isFinite(Number(pct));
  const value = has ? Math.min(100, Math.max(0, Number(pct))) : 0;
  const size = 104;
  const sw = 9;
  const r = (size - sw) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - value / 100);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        role="img"
        aria-label={
          has
            ? retained
              ? `Retained coverage ${pct1(value)} percent, not re-measured this run`
              : `Diff coverage ${pct1(value)} percent`
            : 'No diff coverage measured'
        }
      >
        <circle cx={c} cy={c} r={r} fill="none" stroke="#eef1f6" strokeWidth={sw} />
        {has ? (
          <circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={accent}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div
            className="text-[24px] font-extrabold leading-none tabular-nums"
            style={{ color: has ? accent : '#94a3b8' }}
          >
            {has ? pct1(value) : 'n/a'}
            {has ? <span className="align-top text-[13px]">%</span> : null}
          </div>
          <div className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-400">
            {retained ? 'retained' : 'diff cov'}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2) ChangedFilesFocus — the diff that must be covered
// ─────────────────────────────────────────────────────────────────────────────

// ChangedFilesFocus lists the changed files the gate cares about, each with its line bar + line / branch
// / changed-line readouts. Measured changed files show fresh coverage; files this run did NOT re-measure
// but for which the backend carried forward RETAINED coverage show that historical figure under a clear
// 'retained · from run <short> · not re-measured this run' chip (amber, never as fresh). The count of
// changed files with no data at all is surfaced honestly in the footer rather than faked into rows.
// `onShowChangedOnly` lets the banner/this panel pivot the per-file table to the changed subset.
export function ChangedFilesFocus({ data, changedAreas, onShowChangedOnly }) {
  const rows = changedAreas || [];
  const measured = data?.changed_files_measured ?? rows.length;
  // This panel is "the diff that must be covered", so when the run gates on changed-line coverage a file
  // counts as covered only when its CHANGED lines are covered. But a 0% changed_line is a GENUINE gap only
  // when there were coverable changed lines to begin with (changedLineTotal > 0); when the diff had nothing
  // instrumentable (changedLineTotal === 0 — import/comment/JSX-brace edits, e.g. CellOutput.jsx) it is
  // vacuously covered, and when the denominator is unknown (null, pre-denom runs) we stay conservative and
  // do NOT brand it uncovered. isDiffGap captures exactly the genuine-uncovered case.
  const changedLineGate = data?.diff_coverage_source === 'changed_line_pct';
  const isDiffGap = (r) =>
    changedLineGate && !r.retained && (r.changedLineTotal || 0) > 0 && (r.changedLine || 0) <= 0;
  const covered = changedLineGate
    ? rows.filter((r) => !r.retained && !isDiffGap(r)).length
    : (data?.changed_files_covered ?? rows.filter((r) => (r.pct || 0) > 0).length);
  const changedTotal = data?.changed_files ?? rows.length;
  // Rows carrying retained coverage are NOT counted as "measured this run"; the no-data remainder is the
  // changed total minus both measured-this-run and retained rows so the footer never double-counts.
  const retainedCount = rows.filter((r) => r.retained).length;
  const notMeasured = Math.max(0, changedTotal - measured - retainedCount);

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex h-11 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2">
          <FileDiff className="h-4 w-4 text-muted-foreground" />
          <span className="font-semibold text-slate-800">Changed files</span>
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            — the diff that must be covered
          </span>
        </div>
        {measured === 0 && retainedCount > 0 ? (
          <span
            className="inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-medium"
            style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}
          >
            <ShieldAlert className="h-3 w-3" />
            {fmtInt(retainedCount)} retained
          </span>
        ) : (
          <span
            className="inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-medium"
            style={
              covered >= measured && measured > 0
                ? { background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }
                : { background: '#fff1f2', color: '#be123c', border: '1px solid #fecdd3' }
            }
          >
            <ShieldAlert className="h-3 w-3" />
            {fmtInt(covered)} / {fmtInt(measured)} covered
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-8 text-center text-[12px] text-muted-foreground">
          {changedTotal > 0
            ? data?.has_retained
              ? 'Changed files were not re-measured this run; no retained coverage was carried forward for them either.'
              : 'Changed files in this PR were not measured by the coverage run.'
            : 'No changed files reported for this run.'}
        </div>
      ) : (
        <div className="divide-y" style={{ borderColor: '#eef1f6' }}>
          {rows.map((f) => {
            // A 0% changed_line is a GENUINE gap only when there were coverable changed lines to cover
            // (denominator > 0). A denom of 0 means the diff had nothing instrumentable — vacuously
            // covered (CellOutput.jsx: 94.9% file, changed lines are an import + a JSX-prop brace) — and a
            // null denom (pre-denom runs) is unknown; neither is branded uncovered.
            const diffGap = isDiffGap(f);
            const noCoverableDiff = changedLineGate && !f.retained && f.changedLineTotal === 0;
            const uncovered = (f.pct || 0) <= 0 || diffGap;
            const tone = diffGap ? covTone(0) : covTone(f.pct);
            // Retained rows read in amber and carry a "from run <short> · not re-measured this run"
            // chip; their dot/status never claim fresh covered/uncovered.
            const dotColor = f.retained ? '#b45309' : uncovered ? '#e11d48' : '#059669';
            return (
              <div key={f.area} className="flex items-center gap-3 px-4 py-2.5">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: dotColor }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-[12px] text-slate-800" title={f.area}>
                    <span className="text-slate-400">{dirName(f.area)}</span>
                    {fileName(f.area)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {f.framework}
                    {f.branch > 0 ? ` · branch ${pct1(f.branch)}%` : ''}
                    {!f.retained && changedLineGate && noCoverableDiff ? (
                      <span className="text-slate-400"> · no coverable changed lines</span>
                    ) : diffGap ? (
                      <span className="font-semibold text-rose-600">
                        {' · '}changed lines {pct1(f.changedLine || 0)}%
                      </span>
                    ) : f.changedLine > 0 ? (
                      ` · changed lines ${pct1(f.changedLine)}%`
                    ) : (
                      ''
                    )}
                    {f.retained ? (
                      <>
                        {' · '}
                        <span className="text-amber-700">
                          retained
                          {f.retainedFromRun ? ` · from run ${shortRun(f.retainedFromRun)}` : ''} ·
                          not re-measured this run
                        </span>
                      </>
                    ) : (
                      ''
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <CovBar pct={f.pct} width={88} />
                  <span
                    className="w-12 text-right text-[12px] font-semibold tabular-nums"
                    style={{ color: f.retained ? '#b45309' : tone.fg }}
                  >
                    {pct1(f.pct)}%
                  </span>
                </div>
                {f.retained ? (
                  <span
                    className="shrink-0 rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide"
                    style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}
                    title={
                      f.retainedAt
                        ? `Retained from run ${shortRun(f.retainedFromRun)} at ${f.retainedAt}`
                        : 'Retained from a prior run'
                    }
                  >
                    retained
                  </span>
                ) : (
                  <span
                    className="shrink-0 rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide"
                    style={{
                      background: tone.bg,
                      color: tone.fg,
                      border: `1px solid ${tone.line}`,
                    }}
                  >
                    {diffGap
                      ? 'diff uncovered'
                      : noCoverableDiff
                        ? 'no coverable diff'
                        : uncovered
                          ? 'uncovered'
                          : 'covered'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t bg-[#fcfdff] px-4 py-2.5 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 text-slate-400" />
          Diff coverage gates on these files only.
          {retainedCount > 0 ? (
            <span className="text-amber-700">
              {` ${fmtInt(retainedCount)} retained (carried forward).`}
            </span>
          ) : (
            ''
          )}
          {notMeasured > 0
            ? ` ${fmtInt(notMeasured)} changed file${notMeasured === 1 ? '' : 's'} not measured.`
            : ''}
        </span>
        {onShowChangedOnly ? (
          <button
            type="button"
            onClick={onShowChangedOnly}
            className="font-medium text-[#4468AE] hover:underline"
          >
            Show changed only ↓
          </button>
        ) : null}
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3) CoverageDistribution — whole-repo coverage shape from this run
// ─────────────────────────────────────────────────────────────────────────────

// CoverageDistribution renders the 0% / 1–50% / 50–80% / 80–100% bucket split as a stacked proportional
// bar + a labelled legend. Buckets come from the server `distribution` block if present (plan B2), else
// they're folded client-side from the same rows the table shows. Gives the "how cold is the estate"
// read without iterating 210 rows in the banner.
export function CoverageDistribution({ rows, coverageRows, distribution }) {
  const measuredRows = useMemo(() => (rows || []).filter((r) => !r.retained), [rows]);
  const measuredCount = coverageRows ?? measuredRows.length;
  const buckets = useMemo(
    () => computeBuckets(measuredRows, measuredCount > 0 ? distribution : null),
    [measuredRows, measuredCount, distribution]
  );
  const legend = [
    { k: '0%', n: buckets.z, fg: '#e11d48' },
    { k: '1–50%', n: buckets.low, fg: '#d97706' },
    { k: '50–80%', n: buckets.mid, fg: '#ca8a04' },
    { k: '80–100%', n: buckets.high, fg: '#059669' },
  ];
  const total = buckets.z + buckets.low + buckets.mid + buckets.high;
  const max = Math.max(1, ...legend.map((r) => r.n));
  const top = useMemo(
    () => measuredRows.reduce((best, r) => (r.pct > (best?.pct ?? -1) ? r : best), null),
    [measuredRows]
  );

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-semibold text-slate-800">Coverage distribution</span>
        <span className="text-[11px] text-slate-400">{fmtInt(measuredCount)} measured files</span>
      </div>
      <p className="mb-3 text-[11px] text-slate-500">
        Whole-repo line coverage measured by this run.
      </p>

      {total === 0 ? (
        <div className="py-6 text-center text-[12px] text-muted-foreground">
          No measured files in this run yet.
        </div>
      ) : (
        <>
          <div className="mb-3 flex h-3 w-full overflow-hidden rounded-full border">
            {legend.map((r) =>
              r.n > 0 ? (
                <span
                  key={r.k}
                  className="h-full"
                  style={{ width: `${(r.n / total) * 100}%`, background: r.fg }}
                  title={`${r.k} · ${fmtInt(r.n)} files`}
                />
              ) : null
            )}
          </div>
          {legend.map((r) => (
            <div key={r.k} className="flex items-center gap-2.5 py-1">
              <span
                className="h-2 w-2 shrink-0 rounded-sm"
                style={{ background: r.fg, opacity: r.n ? 1 : 0.35 }}
              />
              <span className="w-16 shrink-0 text-[12px] text-slate-600">{r.k}</span>
              <span className="h-2 flex-1 rounded-full" style={{ background: '#f1f5f9' }}>
                <span
                  className="block h-2 rounded-full"
                  style={{
                    width: `${r.n ? Math.max(3, (r.n / max) * 100) : 0}%`,
                    background: r.fg,
                    opacity: r.n ? 1 : 0.3,
                  }}
                />
              </span>
              <span
                className={cn(
                  'w-10 text-right text-[12px] font-semibold tabular-nums',
                  r.n ? 'text-slate-800' : 'text-slate-300'
                )}
              >
                {fmtInt(r.n)}
              </span>
            </div>
          ))}
          {top && top.pct > 0 ? (
            <div
              className="mt-3 flex items-center justify-between border-t pt-3 text-[11px] text-slate-500"
              style={{ borderColor: '#eef1f6' }}
            >
              <span>
                {Math.round((buckets.z / total) * 100)}% of files at{' '}
                <b className="text-rose-600">0%</b>
              </span>
              <span title={top.area}>
                Top: <span className="font-mono text-slate-700">{fileName(top.area)}</span> ·{' '}
                {pct1(top.pct)}%
              </span>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4) CoverageFileTable — bounded, searchable, sortable per-file coverage
// ─────────────────────────────────────────────────────────────────────────────

const FILE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'changed', label: 'Changed' },
  { key: 'uncovered', label: 'Uncovered' },
  { key: 'low', label: '1–50%' },
  { key: 'mid', label: '50–80%' },
  { key: 'high', label: '80–100%' },
];

function bucketOf(p) {
  if (p <= 0) return 'uncovered';
  if (p < 50) return 'low';
  if (p < 80) return 'mid';
  return 'high';
}

// CoverageFileTable is the per-file estate, bounded so it never becomes the old page-level scroll. The
// list filters (All / Changed / Uncovered / coverage buckets) + a free-text path search + a "changed
// only" toggle, sorts by lowest-coverage-first (risk), file name, or coverage desc, and pages with a
// load-more cap. Changed files always float to the top within any sort. The scroll lives INSIDE the
// table body (max-h + overflow-y-auto) — the page itself does not grow with the row count.
export function CoverageFileTable({ rows, filter: controlledFilter, onFilterChange }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('risk'); // risk | file | file_desc | cov_desc
  const [changedOnly, setChangedOnly] = useState(false);
  const [cap, setCap] = useState(60);
  const [uncontrolledFilter, setUncontrolledFilter] = useState('all');
  const filter = controlledFilter ?? uncontrolledFilter;
  const setFilter = (next) => {
    setCap(60);
    if (onFilterChange) onFilterChange(next);
    else setUncontrolledFilter(next);
  };

  const filtered = useMemo(() => {
    let list = rows.slice();
    if (changedOnly) list = list.filter((r) => r.changed);
    if (filter === 'changed') list = list.filter((r) => r.changed);
    else if (filter !== 'all') list = list.filter((r) => bucketOf(r.pct) === filter);
    if (q) {
      const needle = q.toLowerCase();
      list = list.filter((r) => r.area.toLowerCase().includes(needle));
    }
    list.sort((a, b) => {
      if (a.changed !== b.changed) return a.changed ? -1 : 1; // changed floats first
      if (sort === 'file') return a.area < b.area ? -1 : a.area > b.area ? 1 : 0;
      if (sort === 'file_desc') return a.area > b.area ? -1 : a.area < b.area ? 1 : 0;
      if (sort === 'cov_desc') return b.pct - a.pct || (a.area < b.area ? -1 : 1);
      return a.pct - b.pct || (a.area < b.area ? -1 : 1); // risk: lowest coverage first
    });
    return list;
  }, [rows, changedOnly, filter, q, sort]);

  const shown = filtered.slice(0, cap);
  const changedCount = useMemo(() => rows.filter((r) => r.changed).length, [rows]);

  const toggleFileSort = () => setSort((s) => (s === 'file' ? 'file_desc' : 'file'));
  const toggleLinesSort = () => setSort((s) => (s === 'risk' ? 'cov_desc' : 'risk'));

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="border-b px-4 pb-3 pt-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-800">Per-file coverage</span>
          <span className="text-[11px] text-slate-400">
            · {fmtInt(filtered.length)} of {fmtInt(rows.length)} files
            {changedOnly ? ' (changed)' : ''}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setCap(60);
                }}
                placeholder="Filter files…"
                className="h-8 w-[200px] rounded-lg border bg-white pl-8 pr-2 font-mono text-[12px] text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4468AE]/30"
              />
            </div>
            <label className="inline-flex h-8 cursor-pointer select-none items-center gap-1.5 rounded-lg border bg-white px-2.5 text-[12px] text-slate-600">
              <input
                type="checkbox"
                checked={changedOnly}
                onChange={(e) => {
                  setChangedOnly(e.target.checked);
                  setCap(60);
                }}
                className="h-3.5 w-3.5 accent-[#4468AE]"
              />
              Changed only
            </label>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {FILE_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                'h-6 rounded-md px-2 text-[11px] font-medium transition-colors',
                filter === f.key
                  ? 'bg-[#eef2f9] text-[#34508c]'
                  : 'text-slate-500 hover:bg-slate-100'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* column header */}
      <div
        className="grid items-center border-b bg-[#fbfcfe] px-4 text-[11px] uppercase tracking-wide text-slate-400"
        style={{ gridTemplateColumns: '1fr 120px 92px 84px', height: 32 }}
      >
        <button
          type="button"
          onClick={toggleFileSort}
          className="inline-flex items-center gap-1 text-left hover:text-slate-700"
        >
          File
          <ChevronDown
            className={cn('h-3 w-3 transition-transform', sort === 'file_desc' && 'rotate-180')}
          />
        </button>
        <div className="text-right">Branch</div>
        <div className="text-right">
          <button
            type="button"
            onClick={toggleLinesSort}
            className="inline-flex items-center gap-1 hover:text-slate-700"
          >
            Lines
            <ChevronDown
              className={cn('h-3 w-3 transition-transform', sort === 'cov_desc' && 'rotate-180')}
            />
          </button>
        </div>
        <div className="text-right">Status</div>
      </div>

      {/* BOUNDED scroll body — never page-level infinite scroll */}
      <div className="max-h-[440px] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center text-[12px] text-slate-400">
            <SearchX className="mx-auto mb-2 h-5 w-5 text-slate-300" />
            No files match your filter.
          </div>
        ) : (
          shown.map((r) => {
            const tone = covTone(r.pct);
            return (
              <div
                key={r.area}
                className="grid items-center border-b px-4 text-[12px] hover:bg-[#f8faff]"
                style={{
                  gridTemplateColumns: '1fr 120px 92px 84px',
                  height: 36,
                  borderColor: '#eef1f6',
                }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {r.changed ? (
                    <span
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] text-[9px] font-bold"
                      style={{
                        background: '#fff1f2',
                        color: '#e11d48',
                        border: '1px solid #fecdd3',
                      }}
                    >
                      Δ
                    </span>
                  ) : (
                    <span className="h-4 w-4 shrink-0" />
                  )}
                  <span
                    className={cn(
                      'truncate font-mono',
                      r.changed ? 'text-slate-900' : 'text-slate-600'
                    )}
                    title={r.area}
                  >
                    <span className="text-slate-400">{dirName(r.area)}</span>
                    {fileName(r.area)}
                  </span>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <CovBar pct={r.pct} width={56} />
                  <span className="w-9 text-right tabular-nums text-slate-400">
                    {r.branch ? `${pct1(r.branch)}%` : '—'}
                  </span>
                </div>
                <div className="text-right font-semibold tabular-nums" style={{ color: tone.fg }}>
                  {pct1(r.pct)}%
                </div>
                <div className="text-right">
                  <span
                    className="inline-block rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide"
                    style={{
                      background: tone.bg,
                      color: tone.fg,
                      border: `1px solid ${tone.line}`,
                    }}
                  >
                    {tone.name}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t bg-[#fcfdff] px-4 py-2.5 text-[11px] text-slate-500">
        {filtered.length > shown.length ? (
          <>
            <span>
              Showing {fmtInt(shown.length)} of {fmtInt(filtered.length)} — capped for speed
            </span>
            <button
              type="button"
              onClick={() => setCap((c) => c + 60)}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border bg-white px-3 text-[12px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              Load 60 more
            </button>
          </>
        ) : (
          <>
            <span>Showing all {fmtInt(filtered.length)} matching files</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: '#e11d48' }} />
              {fmtInt(changedCount)} changed · sorted by {sortLabel(sort)}
            </span>
          </>
        )}
      </div>
    </section>
  );
}

function sortLabel(sort) {
  if (sort === 'file') return 'name ↑';
  if (sort === 'file_desc') return 'name ↓';
  if (sort === 'cov_desc') return 'coverage ↓';
  return 'lowest coverage';
}

// ─────────────────────────────────────────────────────────────────────────────
// 5) CoverageSymbolMap — collapsed symbol → test accordion
// ─────────────────────────────────────────────────────────────────────────────

const COVERAGE_TYPE_BADGE = {
  ut: { label: 'UT', bg: '#eef2f9', fg: '#34508c', line: '#dbe3f2' },
  integration: { label: 'INT', bg: '#f5f3ff', fg: '#6d28d9', line: '#e9e3fb' },
  e2e: { label: 'E2E', bg: '#ecfdf5', fg: '#047857', line: '#bbf7d0' },
};
function coverageTypeBadge(k) {
  return COVERAGE_TYPE_BADGE[k] || { label: 'UT', bg: '#f1f5f9', fg: '#475569', line: '#e2e8f0' };
}

// CoverageSymbolMap is the symbol → covering-test map, collapsed by default. Each row shows the symbol +
// its TRUE test_count; the test list stays hidden until the row is expanded, so the panel renders ~40
// summaries instead of thousands of badges. It's searchable across symbol path AND test id, sorts
// changed-symbols-then-most-tested, pages with a load-more cap, and honors BOTH the estate-level
// `symbols_truncated` (sampled subset of symbols_total) and the per-symbol `tests_truncated` /
// `test_count` (tests capped at symbol_test_cap). Scroll is bounded inside the body.
export function CoverageSymbolMap({ data }) {
  const [q, setQ] = useState('');
  const [cap, setCap] = useState(40);
  const symbolCount = Array.isArray(data?.symbols) ? data.symbols.length : 0;
  const total = data?.symbols_total ?? symbolCount;
  const testCap = data?.symbol_test_cap;

  // Sort + filter the symbol list once per (data, query). Deriving the array inside the memo (rather
  // than from a conditional intermediate) keeps the dependency a plain `data`, which the React Compiler
  // can preserve — a separate `const symbols = …?…:[]` would either re-create the array every render or
  // trip the compiler's manual-memoization check.
  const filtered = useMemo(() => {
    const all = Array.isArray(data?.symbols) ? data.symbols : [];
    let list = all;
    if (q) {
      const needle = q.toLowerCase();
      list = all.filter((s) => {
        if ((s.symbol_ref || '').toLowerCase().includes(needle)) return true;
        return (s.tests || []).some((t) =>
          ((t.test_id || t.test_file || '') + '').toLowerCase().includes(needle)
        );
      });
    }
    return list.slice().sort((a, b) => {
      if (!!a.changed !== !!b.changed) return a.changed ? -1 : 1;
      return (b.test_count || 0) - (a.test_count || 0);
    });
  }, [data, q]);

  const shown = filtered.slice(0, cap);

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="border-b px-4 pb-3 pt-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <FlaskConical className="h-4 w-4 text-muted-foreground" />
          <span className="font-semibold text-slate-800">Symbol → test map</span>
          <span className="text-[11px] text-slate-400">
            · {fmtInt(filtered.length)} of {fmtInt(total)} symbols
          </span>
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            — tests collapsed; expand a row to reveal
          </span>
          <div className="relative ml-auto">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setCap(40);
              }}
              placeholder="Filter symbols…"
              className="h-8 w-[200px] rounded-lg border bg-white pl-8 pr-2 font-mono text-[12px] text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4468AE]/30"
            />
          </div>
        </div>
      </div>

      {/* BOUNDED scroll body */}
      <div className="max-h-[460px] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center text-[12px] text-slate-400">
            <SearchX className="mx-auto mb-2 h-5 w-5 text-slate-300" />
            {symbolCount === 0
              ? 'No symbol → test links projected by this run yet.'
              : 'No symbols match your filter.'}
          </div>
        ) : (
          shown.map((s) => <SymbolRow key={s.symbol_ref} symbol={s} testCap={testCap} />)
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t bg-[#fcfdff] px-4 py-2.5 text-[11px] text-slate-500">
        {filtered.length > shown.length ? (
          <>
            <span>
              Showing {fmtInt(shown.length)} of {fmtInt(filtered.length)} symbols
            </span>
            <button
              type="button"
              onClick={() => setCap((c) => c + 40)}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border bg-white px-3 text-[12px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              Load 40 more
            </button>
          </>
        ) : (
          <>
            <span>
              Showing all {fmtInt(filtered.length)} symbols
              {data?.symbols_truncated && total > symbolCount
                ? ` · ${fmtInt(total - symbolCount)} beyond sample`
                : ''}
            </span>
            <span>Sorted by linked tests ↓</span>
          </>
        )}
      </div>
    </section>
  );
}

// groupTestsByFile collapses the per-it()-block test list to one row per test FILE. A symbol's covering
// tests arrive as one entry per `it()` block (test_id = "file::case name"), so the same test_file repeats
// dozens of times — useless noise. We dedupe to the file, count its cases, keep the strongest confidence
// and (first) coverage_type, and stash up to a few case names for the row tooltip.
function groupTestsByFile(tests) {
  const confRank = { high: 3, medium: 2, low: 1 };
  const order = [];
  const map = new Map();
  for (const t of tests || []) {
    const file = t.test_file || t.test_id || '';
    if (!file) continue;
    let g = map.get(file);
    if (!g) {
      g = { file, count: 0, coverage_type: t.coverage_type, confidence: t.confidence, cases: [] };
      map.set(file, g);
      order.push(g);
    }
    g.count += 1;
    if (
      (confRank[(t.confidence || '').toLowerCase()] || 0) >
      (confRank[(g.confidence || '').toLowerCase()] || 0)
    ) {
      g.confidence = t.confidence;
    }
    const caseName = (t.test_id || '').split('::').slice(1).join('::').trim();
    if (caseName && g.cases.length < 12) g.cases.push(caseName);
  }
  for (const g of order) g.titleText = g.cases.length ? g.cases.join('\n') : g.file;
  return order;
}

// SymbolRow is a single collapsible symbol entry. The test list is mounted only when expanded so a
// 317-test symbol costs nothing until opened. `test_count` is the TRUE total; when the rendered tests
// array is shorter (per-symbol cap / tests_truncated) we summarize the remainder honestly instead of
// implying the symbol only has the few we show. The expanded list is grouped by test FILE so a file
// that covers the symbol through many cases shows once (with its case count), not once per case.
function SymbolRow({ symbol, testCap }) {
  const [open, setOpen] = useState(false);
  const tests = symbol.tests || [];
  const trueCount = symbol.test_count ?? tests.length;
  const hidden = Math.max(0, trueCount - tests.length);
  const groups = useMemo(() => groupTestsByFile(tests), [tests]);

  return (
    <div className="border-b" style={{ borderColor: '#eef1f6' }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-10 w-full items-center gap-2.5 px-4 text-left hover:bg-[#f8faff]"
      >
        <ChevronRight
          className={cn(
            'h-4 w-4 shrink-0 text-slate-300 transition-transform',
            open && 'rotate-90'
          )}
        />
        <span
          className={cn(
            'flex-1 truncate font-mono text-[12px]',
            symbol.changed ? 'text-slate-900' : 'text-slate-700'
          )}
          title={symbol.symbol_ref}
        >
          <span className="text-slate-400">{dirName(symbol.symbol_ref)}</span>
          {fileName(symbol.symbol_ref)}
        </span>
        {symbol.changed ? (
          <span
            className="shrink-0 rounded px-1.5 py-px font-mono text-[9px] font-bold"
            style={{ background: '#fff1f2', color: '#e11d48', border: '1px solid #fecdd3' }}
          >
            CHANGED
          </span>
        ) : null}
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500">
          <FlaskConical className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-semibold tabular-nums text-slate-700">{fmtInt(trueCount)}</span>
          {trueCount === 1 ? 'test' : 'tests'}
        </span>
      </button>

      {open ? (
        <div className="bg-[#fcfdff] px-4 pb-3 pt-1">
          {tests.length === 0 ? (
            <div className="rounded-lg border bg-white px-3 py-2 text-[11px] text-slate-400">
              No covering tests linked for this symbol.
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border bg-white">
              {groups.map((g, i) => {
                const badge = coverageTypeBadge(g.coverage_type);
                return (
                  <div
                    key={`${symbol.symbol_ref}-${g.file}`}
                    className={cn('flex items-center gap-2 px-3 py-1.5', i ? 'border-t' : '')}
                    style={i ? { borderColor: '#eef1f6' } : undefined}
                  >
                    <span
                      className="shrink-0 rounded px-1 py-px font-mono text-[9px] font-bold tracking-wide"
                      style={{
                        background: badge.bg,
                        color: badge.fg,
                        border: `1px solid ${badge.line}`,
                      }}
                    >
                      {badge.label}
                    </span>
                    <span
                      className="flex-1 truncate font-mono text-[11px] text-slate-600"
                      title={g.titleText}
                    >
                      <span className="text-slate-400">{dirName(g.file)}</span>
                      {fileName(g.file)}
                    </span>
                    {g.count > 1 ? (
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-px text-[10px] font-medium tabular-nums text-slate-500">
                        {fmtInt(g.count)} cases
                      </span>
                    ) : null}
                    {g.confidence ? (
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {g.confidence} conf
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
          {hidden > 0 ? (
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
              <span className="text-slate-300">⋯</span>
              {fmtInt(groups.length)} file{groups.length === 1 ? '' : 's'} shown · {fmtInt(hidden)}{' '}
              more linked case{hidden === 1 ? '' : 's'}
              {testCap ? ` · capped at ${fmtInt(testCap)} per symbol` : ''}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
