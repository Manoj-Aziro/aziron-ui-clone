import { FolderGit2 } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';
import { SectionCard } from './shared';
import { useMetric } from './overviewDraftData';

export function TableSkeleton({ rows = 15, cols = 5 }) {
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="border-b">
          {Array.from({ length: cols }).map((_, j) => (
            <td key={j} className="py-2">
              <Skeleton className={`h-4 ${j === 0 ? 'w-40' : 'w-12 ml-auto'}`} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

export default function RepositoriesTab() {
  const repositories = useMetric('repositories', '/api/v1/pulse/metrics/repositories');
  const repoRows = repositories.data?.repos || [];
  const isLoading = repositories.isFetching && repoRows.length === 0;

  return (
    <SectionCard
      id="repositories"
      title="Repositories"
      icon={FolderGit2}
      blurb="Where do the org-level numbers come from? (per-repo review activity)"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2">Repository</th>
              <th className="py-2 text-right">Reviews</th>
              <th className="py-2 text-right">PRs reviewed</th>
              <th className="py-2 text-right">Findings / PR</th>
              <th className="py-2 text-right">Blocks</th>
            </tr>
          </thead>
          {isLoading ? (
            <TableSkeleton />
          ) : (
            <tbody data-table="repositories">
              {repoRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-sm text-muted-foreground">
                    No repositories reviewed yet.
                  </td>
                </tr>
              ) : (
                repoRows.map((r) => (
                  <tr key={r.repo} className="border-b">
                    <td className="py-2 font-medium">{r.repo}</td>
                    <td className="py-2 text-right tabular-nums">{r.reviews}</td>
                    <td className="py-2 text-right tabular-nums">{r.prs_reviewed}</td>
                    <td className="py-2 text-right tabular-nums">{r.findings_per_pr ?? '—'}</td>
                    <td className="py-2 text-right tabular-nums">{r.blocks}</td>
                  </tr>
                ))
              )}
            </tbody>
          )}
        </table>
        <p className="mt-3 text-xs text-muted-foreground/70">
          Per-repo review activity across the estate. <code>reviews</code> is the honest signal;{' '}
          <code>prs_reviewed</code> is 0 for local-only repos.
        </p>
      </div>
    </SectionCard>
  );
}
