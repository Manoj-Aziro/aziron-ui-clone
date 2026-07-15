import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCcw, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { pulseApi } from '@/services/pulseApiService';

import { EMPTY_SKILLS_CATALOG, SKILL_ROLE_META, repoSkillsQueryKey } from './flowModelConstants';

// RepoSkillsRow shows which repo-defined agent skills (.agents/skills, .claude/skills, .codex,
// copilot folders) power which Pulse flows for a linked repo, with an on-demand rescan.
// Exported for unit tests.
export default function RepoSkillsRow({ repo }) {
  const queryClient = useQueryClient();
  const [scanning, setScanning] = useState(false);

  const catalogQuery = useQuery({
    queryKey: repoSkillsQueryKey(repo.id),
    queryFn: () => pulseApi.gitConnectionSkills(repo.id).catch(() => EMPTY_SKILLS_CATALOG),
    // The only thing that changes this data is the explicit rescan below, which already writes
    // the fresh result straight into the cache — there's nothing for time-based staleness to
    // catch. Without this, the default staleTime:0 makes every remount (e.g. switching Settings
    // tabs away from "Linked" and back unmounts this row) refetch instead of using the cache.
    staleTime: Infinity,
    retry: 0,
  });
  const catalog = catalogQuery.data;

  const rescan = async () => {
    setScanning(true);
    try {
      const res = await pulseApi.refreshGitConnectionSkills(repo.id);
      queryClient.setQueryData(repoSkillsQueryKey(repo.id), res);
      toast.success(
        res?.total
          ? `Found ${res.total} agent skill${res.total === 1 ? '' : 's'}`
          : 'No agent skills found'
      );
    } catch (error) {
      toast.error(error.message || 'Skill scan failed');
    } finally {
      setScanning(false);
    }
  };

  const roles = catalog?.roles || {};
  const mapped = Object.entries(SKILL_ROLE_META).filter(([role]) => roles[role]);
  const total = catalog?.total || 0;

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid="repo-skills-row">
      <span className="inline-flex items-center gap-1">
        <Sparkles className="h-3 w-3" />
        Agent skills
      </span>
      {catalog == null ? (
        <span className="text-muted-foreground/60">loading…</span>
      ) : mapped.length ? (
        mapped.map(([role, meta]) => {
          const skill = roles[role];
          return (
            <span
              key={role}
              data-testid={`repo-skill-${role}`}
              title={`${skill.name} — ${skill.description || 'no description'}\nSource: ${skill.path}\nUsed by: ${meta.flows}`}
              className="inline-flex max-w-full items-center gap-1 rounded-md border bg-background px-1.5 py-0.5 text-[10px] font-medium"
            >
              <span className="text-primary">{meta.label}</span>
              <span className="max-w-[140px] truncate text-muted-foreground">{skill.slug}</span>
            </span>
          );
        })
      ) : (
        <span className="text-muted-foreground/60">none detected</span>
      )}
      {total > mapped.length ? (
        <span
          className="text-[10px] text-muted-foreground/70"
          title="Skills discovered in the repo's agent folders that are not mapped to a flow role"
        >
          +{total - mapped.length} more
        </span>
      ) : null}
      <button
        type="button"
        onClick={rescan}
        disabled={scanning}
        title="Rescan the repo's .agents/.claude/.codex/copilot skill folders"
        className="inline-flex items-center rounded-sm p-0.5 text-muted-foreground/60 hover:bg-background hover:text-foreground disabled:opacity-50"
      >
        {scanning ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <RefreshCcw className="h-3 w-3" />
        )}
        <span className="sr-only">Rescan agent skills</span>
      </button>
    </div>
  );
}
