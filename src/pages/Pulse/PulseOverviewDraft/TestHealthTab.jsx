// import { useState } from 'react';
import { FlaskRound } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
// import { Skeleton } from '@/components/ui/skeleton';
// import { cn } from '@/lib/utils';
// import { ClusterGraph } from '@/components/pulse/dashboard/DraftCharts';
import { SectionCard, TileGrid, Tile } from './shared';
import { fmt, useMetric } from './overviewDraftData';
import { TableSkeleton } from './RepositoriesTab';

// function ClusterGraphSkeleton() {
//   return (
//     <figure className="relative">
//       <div className="mb-1 flex items-baseline gap-2">
//         <Skeleton className="h-4 w-32" />
//         <Skeleton className="h-3 w-40" />
//         <div className="ml-auto flex gap-2">
//           <Skeleton className="h-6 w-20 rounded border" />
//         </div>
//       </div>
//       <div className="mb-1 flex gap-3 text-xs">
//         {Array.from({ length: 5 }).map((_, i) => (
//           <span key={i} className="inline-flex items-center gap-1.5">
//             <Skeleton className="h-2.5 w-2.5 rounded-sm" />
//             <Skeleton className="h-3 w-12" />
//           </span>
//         ))}
//       </div>
//       <Skeleton className="rounded-lg" style={{ height: 360 }} />
//     </figure>
//   );
// }

export default function TestHealthTab() {
  // const [moduleLevel, setModuleLevel] = useState('repo');

  const testHealth = useMetric('test-health', '/api/v1/pulse/metrics/test-health');
  // const modules = useMetric(
  //   'modules',
  //   `/api/v1/pulse/metrics/test-health/modules?level=${moduleLevel}`
  // );
  const testHealthRepos = useMetric('test-health-repos', '/api/v1/pulse/metrics/test-health/repos');

  const th = testHealth.data || {};
  const trepoRows = testHealthRepos.data?.repos || [];

  return (
    <SectionCard
      id="test-health"
      title="Test Health"
      icon={FlaskRound}
      blurb="Are the suites trustworthy and efficient? (metrics/test-health)"
    >
      <TileGrid>
        <Tile
          metric="quality_index"
          label="Quality Index"
          value={fmt(th.quality_index)}
          hint="pending: test_run.completed"
        />
        <Tile
          metric="flaky_rate_pct"
          label="Flaky test rate"
          value={fmt(th.flaky_rate_pct, '%')}
          hint="no retry data (runner must report retries)"
        />
        <Tile
          metric="optimization_score"
          label="Run optimization"
          value={fmt(th.optimization_score)}
          hint="pending: test_run.completed"
        />
        <Tile
          metric="ut_duration_p50_minutes"
          label="UT duration p50"
          value={fmt(th.ut_duration_p50_minutes, ' min')}
          loading={testHealth.isFetching}
          hint={`p50 of ${th.test_runs ?? 0} recorded run(s)`}
        />
        <Tile
          metric="e2e_duration_p50_minutes"
          label="E2E duration p50"
          value={fmt(th.e2e_duration_p50_minutes, ' min')}
          hint="pending: e2e test_run.completed"
        />
        <Tile
          metric="ut_pass_rate_pct"
          label="UT pass rate"
          value={fmt(th.ut_pass_rate_pct, '%')}
          loading={testHealth.isFetching}
          hint="passed ÷ total (recorded runs)"
        />
        <Tile
          metric="test_runs"
          label="Test runs"
          value={fmt(th.test_runs)}
          loading={testHealth.isFetching}
          hint="completed UT/E2E runs"
        />
        <Tile
          metric="job_success_rate_pct"
          label="Job success"
          value={fmt(th.job_success_rate_pct, '%')}
          loading={testHealth.isFetching}
          hint="completed ÷ attempts"
        />
      </TileGrid>

      {/* TODO: : proper api needed for this chart. flaky test chart */}
      {/*<div data-graph="module-map" className="mt-4">
        <div className="mb-2 inline-flex overflow-hidden rounded-md border text-xs">
          {['repo', 'package'].map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => setModuleLevel(lv)}
              aria-pressed={moduleLevel === lv}
              className={cn(
                'px-3 py-1',
                moduleLevel === lv ? 'bg-muted font-semibold' : 'text-muted-foreground'
              )}
            >
              {lv === 'repo' ? 'Repositories' : 'Packages'}
            </button>
          ))}
        </div>

        {modules.isFetching && !modules.data ? (
          <ClusterGraphSkeleton />
        ) : (
          <ClusterGraph data={modules.data} />
        )}
      </div>*/}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2">Repository</th>
              <th className="py-2 text-right">Runs</th>
              <th className="py-2 text-right">Tests</th>
              <th className="py-2 text-right">Pass rate</th>
              <th className="py-2 text-right">Latest</th>
            </tr>
          </thead>
          {testHealthRepos.isFetching && <TableSkeleton />}
          {!testHealthRepos.isFetching && (
            <tbody data-table="test-health-repos">
              {trepoRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-sm text-muted-foreground">
                    No test runs recorded yet.
                  </td>
                </tr>
              ) : (
                trepoRows.map((r) => (
                  <tr key={r.repo} className="border-b">
                    <td className="py-2 font-medium">{r.repo}</td>
                    <td className="py-2 text-right tabular-nums">{r.runs}</td>
                    <td className="py-2 text-right tabular-nums">{r.tests_total}</td>
                    <td className="py-2 text-right tabular-nums">
                      {r.pass_rate_pct != null ? `${r.pass_rate_pct}%` : '—'}
                    </td>
                    <td className="py-2 text-right">
                      {r.latest_verdict ? (
                        <Badge
                          variant="outline"
                          className={
                            r.latest_verdict === 'pass'
                              ? 'border-emerald-500/40 text-emerald-600'
                              : r.latest_verdict.startsWith('fail')
                                ? 'border-red-500/40 text-red-600'
                                : 'border-muted-foreground/30 text-muted-foreground'
                          }
                        >
                          {r.latest_verdict}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground/60">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          )}
        </table>
      </div>
    </SectionCard>
  );
}
