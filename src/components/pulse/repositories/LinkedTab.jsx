import { Layers, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';

import EmptyState from './EmptyState';
import GlobalFlowModelsCard from './GlobalFlowModelsCard';
import LinkedRepoRow from './LinkedRepoRow';
import { RepositoryCardSkeleton } from './Skeletons';

export default function LinkedTab({
  repos,
  loading,
  busy,
  actions,
  isAdmin,
  globalModels,
  setGlobalModels,
  bulkSelectMode,
  selectedRepoIds,
  setSelectedRepoIds,
  setUnlinkTarget,
  handleTabChange,
}) {
  return (
    <>
      <GlobalFlowModelsCard globalModels={globalModels} onSaved={setGlobalModels} />
      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <RepositoryCardSkeleton key={index} />
          ))}
        </div>
      ) : repos.connections.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No repositories linked yet"
          body="Open Add repos to connect a repository for review, RCA, test selection, and the cross-repo blast radius."
          action={
            <Button size="sm" variant="outline" onClick={() => handleTabChange('add')}>
              <Plus className="h-4 w-4" />
              Add repos
            </Button>
          }
        />
      ) : (
        <>
          {bulkSelectMode && repos.connections.length > 0 ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <Checkbox
                checked={selectedRepoIds.size === repos.connections.length}
                onCheckedChange={(checked) => {
                  if (checked) {
                    setSelectedRepoIds(new Set(repos.connections.map((c) => c.id)));
                  } else {
                    setSelectedRepoIds(new Set());
                  }
                }}
                aria-label="Select all repositories"
                className="h-4 w-4"
              />
              <span>
                {selectedRepoIds.size === repos.connections.length
                  ? 'All selected'
                  : `${selectedRepoIds.size} of ${repos.connections.length} selected`}
              </span>
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {repos.connections.map((connection) => (
              <LinkedRepoRow
                key={connection.id}
                repo={connection}
                intel={repos.intelligenceByRepo.get(connection.repo_full_name?.toLowerCase())}
                indexEvent={repos.indexLog[connection.id]}
                busy={busy}
                actions={{ ...actions, requestUnlink: setUnlinkTarget }}
                isAdmin={isAdmin}
                globalModels={globalModels}
                selectMode={bulkSelectMode}
                selected={selectedRepoIds.has(connection.id)}
                onToggleSelect={(id) => {
                  setSelectedRepoIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  });
                }}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}
