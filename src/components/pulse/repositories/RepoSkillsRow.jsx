import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, FileText, Loader2, RefreshCcw, Search, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';

import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { pulseApi } from '@/services/pulseApiService';

import { EMPTY_SKILLS_CATALOG, SKILL_ROLE_META, repoSkillsQueryKey } from './flowModelConstants';

const RULEBOOK_DIRECTORY = '.pulse/.rulebook/';
const DEFAULT_RULEBOOK_FILE = `${RULEBOOK_DIRECTORY}rules.md`;
const CLEAR_RULEBOOK_FILE = '__clear_pr_review_rulebook__';
const PROJECT_RULEBOOK_FILES = Object.keys(
  import.meta.glob('/.pulse/.rulebook/*.md', { query: '?raw', import: 'default' })
).map((path) => path.replace(/^\//, ''));

const prReviewRulebookStorageKey = (connectionId) => `pulse:pr-review-rulebook:${connectionId}`;

function normalizeRulebookFile(candidate) {
  const path = typeof candidate === 'string' ? candidate : candidate?.path;
  if (typeof path !== 'string') return '';

  const normalized = path.trim().replaceAll('\\', '/').replace(/^\.\//, '');
  if (!normalized.startsWith(RULEBOOK_DIRECTORY)) return '';

  const fileName = normalized.slice(RULEBOOK_DIRECTORY.length);
  return fileName && !fileName.includes('/') && fileName.endsWith('.md') ? normalized : '';
}

function rulebookFilesFor(catalog) {
  // A future read-only catalog may provide per-linked-repo files. Until then, this frontend-only
  // demo uses the Markdown files available in this project's rulebook folder at build time.
  const candidates = Array.isArray(catalog?.rulebook_files)
    ? catalog.rulebook_files
    : PROJECT_RULEBOOK_FILES;
  const files = [...new Set(candidates.map(normalizeRulebookFile).filter(Boolean))];

  return (files.length ? files : [DEFAULT_RULEBOOK_FILE]).sort((left, right) => {
    if (left === DEFAULT_RULEBOOK_FILE) return -1;
    if (right === DEFAULT_RULEBOOK_FILE) return 1;
    return left.localeCompare(right);
  });
}

function rulebookFileName(path) {
  return path.slice(path.lastIndexOf('/') + 1);
}

function readPrReviewRulebookSelection(connectionId) {
  if (typeof window === 'undefined') return '';

  try {
    return window.localStorage.getItem(prReviewRulebookStorageKey(connectionId)) || '';
  } catch {
    return '';
  }
}

function savePrReviewRulebookSelection(connectionId, value) {
  if (typeof window === 'undefined') return;

  try {
    const key = prReviewRulebookStorageKey(connectionId);
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in privacy-restricted browser sessions. The picker still works
    // for the current render in that case.
  }
}

// This picker is intentionally client-only for the demo. It does not call an API or alter the
// existing backend PR-review flow; it only records the user's visual selection in this browser.
function PrReviewRulebookSelect({ connectionId, files }) {
  const [selectedRulebook, setSelectedRulebook] = useState(() =>
    readPrReviewRulebookSelection(connectionId)
  );
  const [rulebookQuery, setRulebookQuery] = useState('');
  const rulebookSearchInputRef = useRef(null);
  const activeSelection = files.includes(selectedRulebook) ? selectedRulebook : '';
  const availableFiles = files.filter((file) => file !== activeSelection);
  const normalizedQuery = rulebookQuery.trim().toLowerCase();
  const filteredAvailableFiles = normalizedQuery
    ? availableFiles.filter((file) =>
        rulebookFileName(file).toLowerCase().includes(normalizedQuery)
      )
    : availableFiles;
  const hasRulebookSearch = files.length > 1;

  const onValueChange = (value) => {
    const nextValue = value === CLEAR_RULEBOOK_FILE ? '' : files.includes(value) ? value : '';
    setSelectedRulebook(nextValue);
    setRulebookQuery('');
    savePrReviewRulebookSelection(connectionId, nextValue);
  };

  return (
    <Select value={activeSelection} onValueChange={onValueChange}>
      <SelectTrigger
        data-testid="pr-review-rulebook-select"
        aria-label="PR review rulebook"
        title="Demo-only selection. PR review behavior is unchanged."
        className="group h-6 w-auto max-w-[17rem] gap-1 rounded-md border-border/70 bg-background px-1.5 py-0 text-[10px] font-medium shadow-none hover:bg-muted"
      >
        <span className="shrink-0 text-primary">PR review</span>
        <span className="truncate text-muted-foreground" title={activeSelection || undefined}>
          {activeSelection ? rulebookFileName(activeSelection) : 'select rules'}
        </span>
        <ChevronDown
          className="h-3 w-3 shrink-0 text-muted-foreground/70 transition-transform duration-150 ease-out group-data-[state=open]:rotate-180"
          aria-hidden="true"
        />
      </SelectTrigger>
      <SelectContent
        className="w-56 max-w-[calc(100vw-2rem)]"
        onOpenAutoFocus={
          hasRulebookSearch
            ? (event) => {
                event.preventDefault();
                setRulebookQuery('');
                rulebookSearchInputRef.current?.focus();
              }
            : undefined
        }
        fixedContent={
          <>
            {hasRulebookSearch ? (
              <div className="border-b border-border/60 bg-popover p-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    ref={rulebookSearchInputRef}
                    value={rulebookQuery}
                    onChange={(event) => setRulebookQuery(event.target.value)}
                    aria-label="Search rulebooks"
                    placeholder="Search rulebooks"
                    className="h-8 border-0 bg-transparent pl-8 text-xs shadow-none focus-visible:ring-1"
                  />
                </div>
              </div>
            ) : null}
            {activeSelection ? (
              <div
                data-testid="selected-rulebook-option"
                className="flex min-h-9 items-start gap-2 border-b border-border/60 bg-muted/70 px-3 py-2"
              >
                <FileText
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span
                  className="min-w-0 flex-1 break-words text-xs leading-4 text-foreground"
                  title={activeSelection}
                >
                  {rulebookFileName(activeSelection)}
                </span>
                <SelectItem
                  value={CLEAR_RULEBOOK_FILE}
                  aria-label="Clear selected rulebook"
                  title="Clear selected rulebook"
                  className="h-5 w-5 shrink-0 justify-center gap-0 rounded-md p-0 text-muted-foreground hover:bg-background hover:text-foreground"
                  contentClassName="flex items-center overflow-visible whitespace-normal"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </SelectItem>
              </div>
            ) : null}
          </>
        }
      >
        {filteredAvailableFiles.map((file) => (
          <SelectItem
            key={file}
            value={file}
            className="min-h-9 items-start gap-0 px-3 py-2 text-left text-xs"
            contentClassName="block overflow-visible whitespace-normal break-words leading-4"
          >
            <span className="flex items-start gap-2" title={file}>
              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 break-words">{rulebookFileName(file)}</span>
            </span>
          </SelectItem>
        ))}
        {filteredAvailableFiles.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            No rulebooks found
          </div>
        ) : null}
      </SelectContent>
    </Select>
  );
}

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
  // PR-review skills remain backend-discovered, but the demo rulebook picker deliberately starts
  // unselected. Do not render that backend mapping as a default UI choice.
  const mapped = Object.entries(SKILL_ROLE_META).filter(
    ([role]) => role !== 'pr_review' && roles[role]
  );
  const mappedRoleCount = Object.keys(SKILL_ROLE_META).filter((role) => roles[role]).length;
  const rulebookFiles = rulebookFilesFor(catalog);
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
      ) : total === 0 && mappedRoleCount === 0 ? (
        <span className="text-muted-foreground/60">none detected</span>
      ) : null}
      {catalog != null ? (
        <PrReviewRulebookSelect key={repo.id} connectionId={repo.id} files={rulebookFiles} />
      ) : null}
      {total > mappedRoleCount ? (
        <span
          className="text-[10px] text-muted-foreground/70"
          title="Skills discovered in the repo's agent folders that are not mapped to a flow role"
        >
          +{total - mappedRoleCount} more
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
