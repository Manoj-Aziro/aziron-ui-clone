import { useEffect, useState } from 'react';
import { Github, ListChecks, Loader2, Plus, RefreshCcw, Unlink2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isAdminUser, useAuthUser } from '@/hooks/use-auth';
import { startGitHubConnection } from '@/lib/appConnections';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';
import { usePulseRepos } from '@/components/pulse/usePulseRepos';

import AddRepoTab from './AddRepoTab';
import LinkedTab from './LinkedTab';
import SignalsTab from './SignalsTab';
import { StatCluster, StatClusterSkeleton } from './StatCluster';
import { repoSearchText } from './flowModelConstants';

function buildTabLabel(label, count, singularCountLabel, pluralCountLabel) {
  if (!count) return label;
  return `${label}, ${count} ${count === 1 ? singularCountLabel : pluralCountLabel}`;
}

export default function PulseRepositoriesPanel() {
  const repos = usePulseRepos();
  const [tab, setTab] = useState('linked');
  const [query, setQuery] = useState('');
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedRepoIds, setSelectedRepoIds] = useState(new Set());
  const [bulkUnlinkTarget, setBulkUnlinkTarget] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [globalModels, setGlobalModels] = useState(null);

  useEffect(() => {
    let cancelled = false;
    pulseApi
      .autonomy()
      .then((res) => {
        if (!cancelled) setGlobalModels(res?.llm_models || {});
      })
      .catch(() => {
        if (!cancelled) setGlobalModels({});
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const { actions, busy, counts, githubAccounts, loading, errors } = repos;
  const isAdmin = isAdminUser(useAuthUser());

  const handleTabChange = (nextTab) => {
    setTab(nextTab);
    if (nextTab !== 'linked') {
      setBulkSelectMode(false);
      setSelectedRepoIds(new Set());
    }
  };

  const connectGitHub = async () => {
    setConnecting(true);
    try {
      const url = await startGitHubConnection({ returnPath: '/pulse/settings/repositories' });
      window.location.href = url;
    } catch {
      setConnecting(false);
    }
  };

  const connectedNames = new Set(repos.connections.map((c) => c.repo_full_name?.toLowerCase()));
  const groupedRepos = repos.availableRepos;
  const hasBrowseableRepos = groupedRepos.length > 0;
  const filteredRepos = groupedRepos
    .filter((repo) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return repoSearchText(repo).includes(q);
    })
    .slice(0, 50);

  const showAddRepoSkeletons = loading && groupedRepos.length === 0;

  return (
    <div className="space-y-4">
      {/* identity + counts header */}
      <div className="rounded-lg border bg-card">
        <div className="border-b bg-muted/25 p-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-foreground text-background">
              <Github className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold">GitHub App Connect</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {loading ? (
                  <Skeleton className="h-4 w-40" />
                ) : githubAccounts.length === 0 ? (
                  'No GitHub account connected'
                ) : (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    Connected as
                    {githubAccounts.map((a) => (
                      <span
                        key={a.id}
                        className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 font-medium text-foreground"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        {a.account_email}
                      </span>
                    ))}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
          {loading ? <StatClusterSkeleton /> : <StatCluster counts={counts} />}
          <Button
            variant="outline"
            size="sm"
            onClick={actions.refresh}
            disabled={loading}
            className="h-8 w-full px-2.5 text-xs sm:w-auto"
          >
            <RefreshCcw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {errors.pulse ? (
        <div className="rounded-lg border border-amber-300/50 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          {errors.pulse}
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={handleTabChange}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <TabsList aria-label="Repository views">
            <TabsTrigger
              value="linked"
              aria-label={buildTabLabel('Linked', counts.linked, 'repository', 'repositories')}
              className="data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none"
            >
              Linked
              {counts.linked ? (
                <span
                  aria-hidden="true"
                  className="ml-1.5 rounded-full bg-background px-1.5 text-[11px] tabular-nums"
                >
                  {counts.linked}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger
              value="add"
              aria-label={buildTabLabel(
                'Add repos',
                counts.available,
                'repository available',
                'repositories available'
              )}
              className="data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none"
            >
              Add repos
              {counts.available ? (
                <span
                  aria-hidden="true"
                  className="ml-1.5 rounded-full bg-background px-1.5 text-[11px] tabular-nums"
                >
                  {counts.available}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger
              value="signals"
              aria-label={buildTabLabel(
                'Signals',
                counts.pending,
                'pending signal',
                'pending signals'
              )}
              className="data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none"
            >
              Signals
              {counts.pending ? (
                <span
                  aria-hidden="true"
                  className="ml-1.5 rounded-full bg-background px-1.5 text-[11px] tabular-nums"
                >
                  {counts.pending}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2">
            {tab === 'linked' && isAdmin && repos.connections.length > 0 ? (
              bulkSelectMode ? (
                selectedRepoIds.size > 0 ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setBulkUnlinkTarget([...selectedRepoIds])}
                    className="h-7 px-2.5 text-xs"
                  >
                    <Unlink2 className="h-3.5 w-3.5" />
                    Unlink ({selectedRepoIds.size})
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setBulkSelectMode(false);
                      setSelectedRepoIds(new Set());
                    }}
                    className="h-7 px-2.5 text-xs"
                  >
                    Cancel
                  </Button>
                )
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setBulkSelectMode(true)}
                  className="h-7 px-2.5 text-xs"
                  title="Select repositories to unlink"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  Select
                </Button>
              )
            ) : null}
            {!isAdmin && githubAccounts.length === 0 ? (
              <Button
                size="sm"
                onClick={connectGitHub}
                disabled={connecting}
                className="h-7 px-2.5 text-xs"
              >
                {connecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Connect GitHub
              </Button>
            ) : null}
          </div>
        </div>

        {/* Linked */}
        <TabsContent value="linked" className="space-y-4">
          <LinkedTab
            repos={repos}
            loading={loading}
            busy={busy}
            actions={actions}
            isAdmin={isAdmin}
            globalModels={globalModels}
            setGlobalModels={setGlobalModels}
            bulkSelectMode={bulkSelectMode}
            selectedRepoIds={selectedRepoIds}
            setSelectedRepoIds={setSelectedRepoIds}
            setUnlinkTarget={setUnlinkTarget}
            handleTabChange={handleTabChange}
          />
        </TabsContent>

        {/* Add repos */}
        <TabsContent value="add">
          <AddRepoTab
            query={query}
            setQuery={setQuery}
            groupedRepos={groupedRepos}
            filteredRepos={filteredRepos}
            connectedNames={connectedNames}
            busy={busy}
            isAdmin={isAdmin}
            githubAccounts={githubAccounts}
            githubConnectionRequired={repos.githubConnectionRequired}
            hasBrowseableRepos={hasBrowseableRepos}
            showAddRepoSkeletons={showAddRepoSkeletons}
            connectGitHub={connectGitHub}
            connecting={connecting}
            actions={actions}
          />
        </TabsContent>

        {/* Signals */}
        <TabsContent value="signals">
          <SignalsTab repos={repos} actions={actions} />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        onClose={() => setUnlinkTarget(null)}
        onConfirm={async () => {
          await actions.unlinkRepository(unlinkTarget);
          setUnlinkTarget(null);
        }}
        title="Unlink repository?"
        confirmText="Unlink"
        loading={Boolean(unlinkTarget && busy.unlinking === unlinkTarget.id)}
        icon={Unlink2}
      >
        {unlinkTarget ? (
          unlinkTarget.provider === 'gerrit' ? (
            <span>
              Remove{' '}
              <span className="font-medium text-foreground">{unlinkTarget.repo_full_name}</span>{' '}
              from Pulse. This unlinks it for <span className="font-medium">all users</span> in your
              organization, and it won&apos;t re-link automatically until an admin adds it again.
            </span>
          ) : (
            <span>
              Remove{' '}
              <span className="font-medium text-foreground">{unlinkTarget.repo_full_name}</span>{' '}
              from Pulse. The GitHub account connection stays active.
            </span>
          )
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(bulkUnlinkTarget)}
        onClose={() => setBulkUnlinkTarget(null)}
        onConfirm={async () => {
          await actions.bulkUnlinkRepositories(bulkUnlinkTarget);
          setBulkUnlinkTarget(null);
          setBulkSelectMode(false);
          setSelectedRepoIds(new Set());
        }}
        title={`Unlink ${bulkUnlinkTarget?.length || 0} ${bulkUnlinkTarget?.length === 1 ? 'repository' : 'repositories'}?`}
        confirmText="Unlink"
        loading={busy.bulkUnlinking?.length > 0}
        icon={Unlink2}
      >
        <span>
          Remove{' '}
          <span className="font-medium text-foreground">
            {bulkUnlinkTarget?.length || 0}{' '}
            {bulkUnlinkTarget?.length === 1 ? 'repository' : 'repositories'}
          </span>{' '}
          from Pulse. This unlinks them for <span className="font-medium">all users</span> in your
          organization, and they won&apos;t re-link automatically until an admin adds them again.
        </span>
      </ConfirmDialog>
    </div>
  );
}
