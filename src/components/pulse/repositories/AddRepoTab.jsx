import { CheckCircle2, GitBranch, Github, Loader2, Plus, Search } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { AddRepoRowSkeleton } from './Skeletons';

export default function AddRepoTab({
  query,
  setQuery,
  groupedRepos,
  filteredRepos,
  connectedNames,
  busy,
  isAdmin,
  githubAccounts,
  githubConnectionRequired,
  hasBrowseableRepos,
  showAddRepoSkeletons,
  connectGitHub,
  connecting,
  actions,
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="border-b p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${groupedRepos.length} repositories…`}
            disabled={!hasBrowseableRepos}
          />
        </div>
      </div>
      <div className="max-h-[520px] divide-y overflow-auto">
        {showAddRepoSkeletons ? (
          Array.from({ length: 5 }).map((_, index) => <AddRepoRowSkeleton key={index} />)
        ) : filteredRepos.length === 0 ? (
          (githubConnectionRequired || githubAccounts.length === 0) && !isAdmin ? (
            <div className="flex flex-col items-center gap-3 p-8 text-center">
              <p className="text-sm text-muted-foreground">
                Connect your GitHub account to see the repositories you have access to.
              </p>
              <Button size="sm" onClick={connectGitHub} disabled={connecting}>
                {connecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Github className="h-4 w-4" />
                )}
                Connect GitHub
              </Button>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No repositories match.
            </div>
          )
        ) : (
          filteredRepos.map((repo) => {
            const connected = connectedNames.has(repo.full_name?.toLowerCase());
            const importing = busy.importing === repo.full_name;
            return (
              <div
                key={`${repo.source || repo.app_connection_id}-${repo.full_name}`}
                className="flex min-w-0 items-center gap-3 px-4 py-3"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                  <GitBranch className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <div
                      className="truncate text-sm font-semibold leading-5"
                      title={repo.full_name}
                    >
                      {repo.full_name}
                    </div>

                    {repo.source === 'gerrit' ? (
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {repo.gerrit_server_name ? `Gerrit · ${repo.gerrit_server_name}` : 'Gerrit'}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>{repo.default_branch || 'main'}</span>
                    <span className="text-muted-foreground/50">·</span>
                    <span>{repo.private ? 'private' : 'public'}</span>

                    {repo.language ? (
                      <>
                        <span className="text-muted-foreground/50">·</span>
                        <span>{repo.language}</span>
                      </>
                    ) : null}
                  </div>
                </div>

                {connected ? (
                  <Badge
                    variant="secondary"
                    className="ml-auto h-8 shrink-0 gap-1 rounded-md px-2.5"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Linked
                  </Badge>
                ) : isAdmin ? (
                  <Button
                    size="sm"
                    disabled={importing}
                    data-loading={importing ? 'true' : 'false'}
                    onClick={() => actions.importRepository(repo)}
                    className="ml-auto h-8 shrink-0 whitespace-nowrap px-2.5 text-xs transition-transform duration-150 active:scale-95 data-[loading=true]:animate-pulse"
                  >
                    {importing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    Add
                  </Button>
                ) : (
                  <span className="ml-auto shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                    Links automatically
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
