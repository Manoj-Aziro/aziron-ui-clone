import { CheckCircle2, Link2, Package, Sparkles, XCircle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function SignalsTab({ repos, actions }) {
  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <Sparkles className="h-4 w-4 text-muted-foreground" />
          <div>
            <h3 className="text-sm font-semibold">Suggested internal repo links</h3>
            <p className="text-xs text-muted-foreground">
              First-party repos discovered from manifests — approve to extend the cross-repo blast
              radius.
            </p>
          </div>
        </div>
        <div className="divide-y">
          {repos.suggestions.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">No pending link suggestions.</div>
          ) : (
            repos.suggestions.map((s) => (
              <div key={s.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate text-sm font-medium">
                    {s.source_repo_full_name}
                    <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
                    {s.target_repo_full_name || s.discovered_ref}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {s.manifest_path} · confidence {s.confidence}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => actions.decideSuggestion(s, 'approve')}>
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => actions.decideSuggestion(s, 'reject')}
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold">External dependencies</h3>
          </div>
          <Badge variant="secondary">{repos.packageDependencies.length}</Badge>
        </div>
        <div className="max-h-[40vh] divide-y overflow-auto">
          {repos.packageDependencies.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              Index a repository to extract manifest dependencies.
            </div>
          ) : (
            repos.packageDependencies.slice(0, 50).map((d) => (
              <div
                key={`${d.repo_snapshot_id}-${d.manifest_path}-${d.package_name}-${d.scope}`}
                className="flex items-center gap-2 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{d.package_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {d.manifest_path} · {d.ecosystem} · {d.scope}
                    {d.version_spec ? ` · ${d.version_spec}` : ''}
                  </div>
                </div>
                <Badge variant="outline">risk signal</Badge>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
