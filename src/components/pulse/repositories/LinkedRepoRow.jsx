import {
  GitBranch,
  ExternalLink,
  Loader2,
  MoreVertical,
  RefreshCcw,
  Unlink2,
  Zap,
  Cpu,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

import BranchSelect from './BranchSelect';
import CapabilityChip from './CapabilityChip';
import FlowModelSelect from './FlowModelSelect';
import RepoSkillsRow from './RepoSkillsRow';
import { FLOW_MODEL_KEYS, STATUS_STYLE } from './flowModelConstants';

export default function LinkedRepoRow({
  repo,
  intel,
  indexEvent,
  busy,
  actions,
  isAdmin,
  globalModels,
  selectMode,
  selected,
  onToggleSelect,
}) {
  const status = busy.indexing === repo.id ? 'indexing' : intel?.status || 'pending';
  const style = STATUS_STYLE[status] || STATUS_STYLE.pending;
  const stats = [
    ['files', intel?.file_count || 0],
    ['symbols', intel?.symbol_count || 0],
    ['links', intel?.link_count || 0],
  ];
  const indexing = busy.indexing === repo.id;
  const unlinking = busy.unlinking === repo.id;
  const syncing = busy.syncing === repo.id;
  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-lg border bg-card transition hover:border-foreground/20">
      <div className="border-b bg-muted/25 px-4 py-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
            <GitBranch className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-start gap-1 text-sm font-semibold leading-5">
              <span className="min-w-0 truncate" title={repo.repo_full_name}>
                {repo.repo_full_name}
              </span>
              {(() => {
                const isGerrit = repo.provider === 'gerrit';
                const href =
                  repo.repo_url || (isGerrit ? null : `https://github.com/${repo.repo_full_name}`);
                if (!href) return null;
                const label = isGerrit ? 'Open on Gerrit' : 'Open on GitHub';
                return (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex shrink-0 rounded-sm p-0.5 text-muted-foreground/60 hover:bg-background hover:text-foreground"
                    title={label}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span className="sr-only">{label}</span>
                  </a>
                );
              })()}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'rounded-md border bg-background px-1.5 py-0.5 text-[10px] font-medium',
                  repo.provider === 'gerrit'
                    ? 'border-sky-500/40 text-sky-600'
                    : 'text-muted-foreground'
                )}
              >
                {repo.provider === 'gerrit' ? 'Gerrit' : 'GitHub'}
              </span>
              <span
                className={cn('inline-flex items-center gap-1.5 text-xs font-medium', style.text)}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
                {indexing && indexEvent?.message ? indexEvent.message : style.label}
              </span>
              <span
                className={cn(
                  'rounded-md border bg-background px-1.5 py-0.5 text-[10px] font-medium',
                  repo.review_enabled ? 'text-emerald-600' : 'text-muted-foreground'
                )}
              >
                review {repo.review_enabled ? 'on' : 'off'}
              </span>
            </div>
          </div>
          {selectMode ? (
            <div className="-mr-2 ml-auto shrink-0">
              <Checkbox
                checked={selected}
                onCheckedChange={() => onToggleSelect?.(repo.id)}
                aria-label={`Select ${repo.repo_full_name}`}
                className="h-5 w-5"
              />
            </div>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="-mr-2 ml-auto h-8 w-8 shrink-0 text-muted-foreground"
                  title="Repository actions"
                >
                  <MoreVertical className="h-4 w-4" />
                  <span className="sr-only">Repository actions</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-36">
                <DropdownMenuItem disabled={syncing} onSelect={() => actions.syncRepo(repo)}>
                  {syncing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCcw className="h-4 w-4" />
                  )}
                  <span>{syncing ? 'Syncing…' : 'Sync'}</span>
                </DropdownMenuItem>
                <DropdownMenuItem disabled={indexing} onSelect={() => actions.triggerIndex(repo)}>
                  {indexing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Zap className="h-4 w-4" />
                  )}
                  <span>{indexing ? 'Re-indexing…' : 'Re-index'}</span>
                </DropdownMenuItem>
                {isAdmin && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={unlinking || indexing}
                      onSelect={() => actions.requestUnlink(repo)}
                      className="text-destructive focus:text-destructive"
                    >
                      {unlinking ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Unlink2 className="h-4 w-4" />
                      )}
                      <span>{unlinking ? 'Unlinking…' : 'Unlink'}</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      <div className="h-24 px-4 py-3">
        <div className="grid grid-cols-3 gap-2">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background px-2 py-1.5">
              <div className="text-sm font-semibold tabular-nums leading-none">{value}</div>
              <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                {label}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-2 border-t bg-muted/15 px-4 py-2.5 text-xs text-muted-foreground">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span>Base branch</span>
          <BranchSelect connection={repo} onChange={actions.updateConnectionBranch} />
          <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
            <CapabilityChip
              connection={repo}
              capKey="review_enabled"
              label="review"
              onToggled={actions.updateConnectionToggle}
            />
            <CapabilityChip
              connection={repo}
              capKey="rca_enabled"
              label="rca"
              onToggled={actions.updateConnectionToggle}
            />
            <CapabilityChip
              connection={repo}
              capKey="fix_enabled"
              label="fix"
              onToggled={actions.updateConnectionToggle}
            />
            <CapabilityChip
              connection={repo}
              capKey="security_enabled"
              label="security"
              onToggled={actions.updateConnectionToggle}
            />
            <CapabilityChip
              connection={repo}
              capKey="risk_autocalibrate_enabled"
              label="auto-cal"
              onToggled={actions.updateConnectionToggle}
            />
          </span>
        </div>
        <div
          className="flex min-w-0 flex-wrap items-center gap-1.5"
          data-testid="repo-flow-models-row"
        >
          <span
            className="inline-flex items-center gap-1"
            title="Which cloud model runs each Pulse flow for this repo — overrides the global default"
          >
            <Cpu className="h-3 w-3" />
            Models
          </span>
          {FLOW_MODEL_KEYS.map((flow) => (
            <FlowModelSelect
              key={flow.key}
              connection={repo}
              flow={flow}
              globalModels={globalModels}
              onSaved={actions.updateConnectionToggle}
            />
          ))}
        </div>
        <RepoSkillsRow repo={repo} />
      </div>
    </div>
  );
}
