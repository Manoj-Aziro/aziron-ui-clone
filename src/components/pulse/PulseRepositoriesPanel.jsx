import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  Cpu,
  ExternalLink,
  GitBranch,
  Github,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  MoreVertical,
  Package,
  Plus,
  RefreshCcw,
  Search,
  Sparkles,
  Unlink2,
  XCircle,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { isAdminUser, useAuthUser } from '@/hooks/use-auth';
import { startGitHubConnection } from '@/lib/appConnections';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';
import { usePulseRepos } from '@/components/pulse/usePulseRepos';

const STATUS_STYLE = {
  ready: {
    dot: 'bg-emerald-500',
    label: 'indexed',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
  indexing: {
    dot: 'bg-blue-500 animate-pulse',
    label: 'indexing',
    text: 'text-blue-600 dark:text-blue-400',
  },
  failed: { dot: 'bg-red-500', label: 'failed', text: 'text-red-600 dark:text-red-400' },
  pending: { dot: 'bg-muted-foreground/40', label: 'pending', text: 'text-muted-foreground' },
};

// Flow families whose LLM model can be pinned per repo or globally (backend
// models.FlowModelKeys, migration 067). A repo override beats the global default;
// neither set = Pulse's built-in env/default chain.
const FLOW_MODEL_KEYS = [
  { key: 'review', label: 'review', title: 'PR review flow' },
  { key: 'rca', label: 'rca', title: 'RCA flow' },
  { key: 'fix', label: 'fix', title: 'Fix flow (all stages)' },
  { key: 'ut', label: 'ut', title: 'Auto UT fix · coverage fix · flake fix flows' },
];

// Same catalog the Pipeline tab's SignalChain stage pickers offer, so every model picker
// in Settings speaks the same list.
const FLOW_MODEL_OPTIONS = [
  'claude-opus-4-8',
  'claude-sonnet-4-6',
  'claude-haiku-4-5',
  'gpt-5.5',
  'gpt-5.4',
  'gpt-5.4-nano',
];

// Sentinel select values — never valid model ids.
const INHERIT_GLOBAL = '__inherit__';
const PULSE_DEFAULT = '__default__';
const FLOW_MODEL_MAX_LENGTH = 120;

// flowModelValue extracts a repo/global llm_models entry, tolerating a missing map.
function flowModelValue(llmModels, key) {
  const v = llmModels && typeof llmModels[key] === 'string' ? llmModels[key].trim() : '';
  return v;
}

// stringMapFromLLMModels rebuilds a plain {flow: model} object from a connection's stored
// llm_models blob, so the PATCH always sends the FULL map (the backend replaces it).
function stringMapFromLLMModels(llmModels) {
  const out = {};
  for (const { key } of FLOW_MODEL_KEYS) {
    const v = flowModelValue(llmModels, key);
    if (v) out[key] = v;
  }
  return out;
}

function flowModelOptions(...values) {
  const seen = new Set(FLOW_MODEL_OPTIONS);
  const custom = values
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v && !seen.has(v));
  for (const value of custom) seen.add(value);
  return [...FLOW_MODEL_OPTIONS, ...custom];
}

function normalizeCustomFlowModel(value) {
  const model = String(value || '').trim();
  if (!model) return { model: '', error: 'Enter a model id' };
  if (model.length > FLOW_MODEL_MAX_LENGTH) {
    return { model: '', error: `Model id must be ${FLOW_MODEL_MAX_LENGTH} characters or less` };
  }
  return { model, error: '' };
}

function CustomFlowModelEntry({ seed = '', disabled, onSubmit }) {
  const [value, setValue] = useState(seed);

  useEffect(() => {
    setValue(seed);
  }, [seed]);

  const submit = (event) => {
    event.preventDefault();
    const { model, error } = normalizeCustomFlowModel(value);
    if (error) {
      toast.error(error);
      return;
    }
    onSubmit(model);
  };

  return (
    <form onSubmit={submit} className="border-t p-2" onKeyDown={(event) => event.stopPropagation()}>
      <div className="flex items-center gap-1.5">
        <Input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Custom model id"
          disabled={disabled}
          maxLength={FLOW_MODEL_MAX_LENGTH}
          className="h-7 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          disabled={disabled}
          className="h-7 px-2 text-xs"
        >
          Set
        </Button>
      </div>
    </form>
  );
}

// Flow roles a repo agent skill can be auto-mapped to, with the flows each role powers. Mirrors
// the backend catalog (models.SkillRoles): the mapped skill's guidance is injected into those
// flows' stage prompts.
const SKILL_ROLE_META = {
  rca: { label: 'RCA', flows: 'RCA runs · Fix flow (RCA stage)' },
  qa: { label: 'QA / UT', flows: 'UT fix flow (triage + coverage verify) · Fix flow (QA stage)' },
  pr_review: { label: 'PR review', flows: 'PR reviews · flow reviewer stage' },
};

const EMPTY_SKILLS_CATALOG = { skills: [], roles: {}, total: 0 };

const repoSkillsQueryKey = (connectionId) => ['pulse', 'repo-connection-skills', connectionId];

// RepoSkillsRow shows which repo-defined agent skills (.agents/skills, .claude/skills, .codex,
// copilot folders) power which Pulse flows for a linked repo, with an on-demand rescan.
// Exported for unit tests.
export function RepoSkillsRow({ repo }) {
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

// BranchSelect renders a connection's base/default branch as an inline dropdown that auto-saves on
// change. Branch names are fetched lazily on first open (so the linked list does not fan out a GitHub
// call per row) and the current branch is always present so the trigger shows it before the list
// loads. onChange reflects the persisted value back into the hook's local state.
function BranchSelect({ connection, onChange }) {
  const [branches, setBranches] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const current = connection.default_branch || 'main';

  const loadBranches = async () => {
    if (branches || loading) return;
    setLoading(true);
    try {
      const res = await pulseApi.gitConnectionBranches(connection.id);
      setBranches(res?.branches || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load branches');
      setBranches([]);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = async (branch) => {
    setQuery('');
    if (!branch || branch === current) return;
    setSaving(true);
    try {
      await pulseApi.updateGitConnection(connection.id, { default_branch: branch });
      onChange?.(connection.id, branch);
      toast.success(`Base branch set to ${branch}`);
    } catch (error) {
      toast.error(error.message || 'Failed to update base branch');
    } finally {
      setSaving(false);
    }
  };

  const options =
    branches && branches.length ? Array.from(new Set([current, ...branches])) : [current];
  const needle = query.trim().toLowerCase();
  const filtered = needle ? options.filter((b) => b.toLowerCase().includes(needle)) : options;

  return (
    <Select value={current} onValueChange={handleChange} disabled={saving}>
      <SelectTrigger
        onClick={loadBranches}
        title="Base branch — auto-saves on change"
        className="h-6 w-auto justify-start gap-1 rounded border-border/60 bg-transparent px-1.5 py-0 text-xs font-normal text-muted-foreground shadow-none hover:bg-muted hover:text-foreground"
      >
        <GitBranch className="h-3 w-3" />
        <span className="max-w-[160px] truncate">{saving ? 'Saving…' : current}</span>
        {loading ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <ChevronDown className="h-3 w-3 opacity-50" />
        )}
      </SelectTrigger>
      <SelectContent className="w-80 p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="sticky top-0 z-10 border-b bg-popover p-1.5">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Search branches…"
              className="h-7 w-full rounded border border-input bg-background pl-7 pr-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
        </div>
        {loading ? (
          <div className="px-3 py-2 text-xs text-muted-foreground">Loading branches…</div>
        ) : filtered.length ? (
          filtered.map((branch) => (
            <SelectItem key={branch} value={branch}>
              {branch}
            </SelectItem>
          ))
        ) : (
          <div className="px-3 py-2 text-xs text-muted-foreground">No branches match.</div>
        )}
      </SelectContent>
    </Select>
  );
}

// FlowModelSelect is an inline auto-saving model picker for ONE flow family on ONE repo.
// "Global" (no override) inherits the tenant-wide default from the Flow models card; picking
// a model pins this repo's flow to it. PATCHes the git-connection with the FULL llm_models
// map (the backend replaces the map) and reflects the persisted value back into the hook.
function FlowModelSelect({ connection, flow, globalModels, onSaved }) {
  const [saving, setSaving] = useState(false);
  const current = flowModelValue(connection.llm_models, flow.key);
  const globalDefault = flowModelValue(globalModels, flow.key);
  const overridden = current !== '';
  const options = flowModelOptions(current, globalDefault);

  const saveModel = async (nextValue) => {
    if (nextValue === current) return;
    const next = stringMapFromLLMModels(connection.llm_models);
    if (nextValue) next[flow.key] = nextValue;
    else delete next[flow.key];
    setSaving(true);
    try {
      const res = await pulseApi.updateGitConnection(connection.id, { llm_models: next });
      onSaved?.(connection.id, { llm_models: res?.llm_models ?? next });
      toast.success(
        nextValue
          ? `${flow.title} pinned to ${nextValue} for ${connection.repo_full_name}`
          : `${flow.title} back to the global default for ${connection.repo_full_name}`
      );
    } catch (error) {
      toast.error(error.message || `Failed to update ${flow.label} model`);
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (value) => {
    saveModel(value === INHERIT_GLOBAL ? '' : value);
  };

  const inheritLabel = globalDefault ? `Global (${globalDefault})` : 'Global (Pulse default)';
  return (
    <Select
      value={overridden ? current : INHERIT_GLOBAL}
      onValueChange={handleChange}
      disabled={saving}
    >
      <SelectTrigger
        data-testid={`flow-model-${flow.key}`}
        title={`${flow.title} — ${overridden ? `pinned to ${current}` : `using ${inheritLabel.toLowerCase()}`}. Auto-saves on change.`}
        className={cn(
          'h-6 w-auto justify-start gap-1 rounded border px-1.5 py-0 text-xs font-normal shadow-none',
          overridden
            ? 'border-violet-500/40 bg-violet-500/10 text-violet-700 hover:bg-violet-500/15 dark:text-violet-300'
            : 'border-border/60 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
        )}
      >
        <span className="max-w-[180px] truncate">
          {flow.label}: {saving ? 'saving…' : overridden ? current : 'global'}
        </span>
        {saving ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <ChevronDown className="h-3 w-3 opacity-50" />
        )}
      </SelectTrigger>
      <SelectContent className="w-64" onOpenAutoFocus={(e) => e.preventDefault()}>
        <SelectItem value={INHERIT_GLOBAL}>{inheritLabel}</SelectItem>
        {options.map((model) => (
          <SelectItem key={model} value={model}>
            {model}
          </SelectItem>
        ))}
        <CustomFlowModelEntry
          seed={current || globalDefault}
          disabled={saving}
          onSubmit={saveModel}
        />
      </SelectContent>
    </Select>
  );
}

// GlobalFlowModelsCard edits the tenant-wide default model per flow family
// (autonomy_settings.llm_models). Every linked repo without its own override inherits
// these; "Pulse default" leaves the flow on the built-in env/default chain.
function GlobalFlowModelsCard({ globalModels, onSaved }) {
  const [savingKey, setSavingKey] = useState(null);

  const handleChange = async (key, value) => {
    const nextValue = value === PULSE_DEFAULT ? '' : value;
    const currentValue = flowModelValue(globalModels, key);
    if (nextValue === currentValue) return;
    const next = stringMapFromLLMModels(globalModels);
    if (nextValue) next[key] = nextValue;
    else delete next[key];
    setSavingKey(key);
    try {
      const res = await pulseApi.updateAutonomy({ llm_models: next });
      onSaved?.(res?.llm_models ?? next);
      toast.success(
        nextValue
          ? `All repos default to ${nextValue} for ${key}`
          : `${key} back to the Pulse default`
      );
    } catch (error) {
      toast.error(error.message || 'Failed to update global flow models');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="rounded-lg border bg-card px-4 py-3" data-testid="global-flow-models">
      <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <Cpu className="h-4 w-4 text-muted-foreground" />
            Flow models
            <span className="rounded-md border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              global defaults
            </span>
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Every repo inherits these unless it pins its own model on the card below.
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          {FLOW_MODEL_KEYS.map(({ key, label, title }) => {
            const value = flowModelValue(globalModels, key);
            const options = flowModelOptions(value);
            return (
              <label
                key={key}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <span title={title}>{label}</span>
                <Select
                  value={value || PULSE_DEFAULT}
                  onValueChange={(v) => handleChange(key, v)}
                  disabled={savingKey === key || globalModels == null}
                >
                  <SelectTrigger
                    data-testid={`global-flow-model-${key}`}
                    title={`${title} — global default. Auto-saves on change.`}
                    className={cn(
                      'h-7 w-auto justify-start gap-1 rounded border px-2 py-0 text-xs font-normal shadow-none',
                      value
                        ? 'border-violet-500/40 bg-violet-500/10 text-violet-700 hover:bg-violet-500/15 dark:text-violet-300'
                        : 'border-border/60 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <span className="max-w-[170px] truncate">
                      {savingKey === key ? 'saving…' : value || 'Pulse default'}
                    </span>
                    {savingKey === key ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ChevronDown className="h-3 w-3 opacity-50" />
                    )}
                  </SelectTrigger>
                  <SelectContent className="w-56" onOpenAutoFocus={(e) => e.preventDefault()}>
                    <SelectItem value={PULSE_DEFAULT}>Pulse default</SelectItem>
                    {options.map((model) => (
                      <SelectItem key={model} value={model}>
                        {model}
                      </SelectItem>
                    ))}
                    <CustomFlowModelEntry
                      seed={value}
                      disabled={savingKey === key}
                      onSubmit={(model) => handleChange(key, model)}
                    />
                  </SelectContent>
                </Select>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StatCluster({ counts }) {
  const items = [
    ['Linked', counts.linked],
    ['Indexed', counts.indexed],
    ['Available', counts.available],
    ['Signals', counts.pending],
  ];
  return (
    <div className="grid w-full grid-cols-2 divide-x divide-y overflow-hidden rounded-lg border bg-card sm:w-auto sm:grid-cols-4 sm:divide-y-0">
      {items.map(([label, value]) => (
        <div key={label} className="px-3 py-2 text-center sm:py-1.5">
          <div className="text-sm font-semibold tabular-nums leading-none">{value}</div>
          <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
        </div>
      ))}
    </div>
  );
}

function StatClusterSkeleton() {
  return (
    <div className="grid w-full grid-cols-2 divide-x divide-y overflow-hidden rounded-lg border bg-card sm:w-auto sm:grid-cols-4 sm:divide-y-0">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="px-3 py-2 text-center sm:py-1.5">
          <Skeleton className="mx-auto h-4 w-8" />
          <Skeleton className="mx-auto mt-2 h-3 w-14" />
        </div>
      ))}
    </div>
  );
}

function Segmented({ tab, setTab, counts }) {
  const tabs = [
    ['linked', 'Linked', counts.linked],
    ['add', 'Add repos', counts.available],
    ['signals', 'Signals', counts.pending],
  ];
  return (
    <div className="w-full overflow-x-auto rounded-lg border bg-background p-1 shadow-sm [-ms-overflow-style:none] [scrollbar-width:none] sm:w-auto [&::-webkit-scrollbar]:hidden">
      <div className="flex min-w-max items-center gap-1">
        {tabs.map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition',
              tab === id
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            {label}
            {count ? (
              <span className="rounded-full bg-background px-1.5 text-[11px] tabular-nums">
                {count}
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}

const repoSearchText = (repo) =>
  [
    repo.full_name,
    repo.name,
    typeof repo.owner === 'string' ? repo.owner : repo.owner?.login,
    repo.default_branch,
    repo.language,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

function RepositoryCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-card">
      <div className="border-b bg-muted/25 px-4 py-3">
        <div className="flex min-w-0 items-start gap-3">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-44" />
            <div className="flex gap-2">
              <Skeleton className="h-4 w-20 rounded-full" />
              <Skeleton className="h-4 w-16 rounded-md" />
            </div>
          </div>
          <Skeleton className="-mr-2 ml-auto h-8 w-8 rounded-md" />
        </div>
      </div>
      <div className="h-24 px-4 py-3">
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-12 rounded-md" />
          <Skeleton className="h-12 rounded-md" />
          <Skeleton className="h-12 rounded-md" />
        </div>
      </div>
      <div className="border-t bg-muted/15 px-4 py-2.5">
        <Skeleton className="h-7 w-40 rounded-md" />
      </div>
    </div>
  );
}

function AddRepoRowSkeleton() {
  return (
    <div className="flex min-w-0 items-center gap-3 px-4 py-3">
      <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <Skeleton className="h-4 w-56 max-w-full" />
        <div className="mt-2 flex items-center gap-1.5">
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-1 rounded-full" />
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-3 w-1 rounded-full" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
      <Skeleton className="ml-auto h-8 w-16 shrink-0 rounded-md" />
    </div>
  );
}

// CapabilityChip is an inline auto-saving toggle for a per-repo autonomy capability
// (review/rca/fix). Clicking PATCHes the git-connection and reflects the new value back into the
// hook's local state. Applies to every linked repo regardless of auth type (OAuth or GitHub App).
function CapabilityChip({ connection, capKey, label, onToggled }) {
  const [saving, setSaving] = useState(false);
  const enabled = Boolean(connection[capKey]);

  const toggle = async () => {
    const next = !enabled;
    setSaving(true);
    try {
      await pulseApi.updateGitConnection(connection.id, { [capKey]: next });
      onToggled?.(connection.id, { [capKey]: next });
      toast.success(`${label} ${next ? 'enabled' : 'disabled'} for ${connection.repo_full_name}`);
    } catch (error) {
      toast.error(error.message || `Failed to update ${label}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={saving}
      title={`${label.toUpperCase()} — click to ${enabled ? 'disable' : 'enable'} for this repo`}
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium transition disabled:opacity-60',
        enabled
          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'border-border/60 text-muted-foreground hover:text-foreground'
      )}
    >
      {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
      {label} {enabled ? 'on' : 'off'}
    </button>
  );
}

function LinkedRepoRow({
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

export default function PulseRepositoriesPanel() {
  const repos = usePulseRepos();
  const [tab, setTab] = useState('linked');
  const [query, setQuery] = useState('');
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedRepoIds, setSelectedRepoIds] = useState(new Set());
  const [bulkUnlinkTarget, setBulkUnlinkTarget] = useState(null);
  const [connecting, setConnecting] = useState(false);
  // Tenant-wide flow→model defaults (autonomy_settings.llm_models). null until loaded so
  // the pickers can disable rather than flash a wrong "Pulse default".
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
  // Only admins link/unlink by hand; everyone else's repos auto-link (per-user sync). Admins also
  // don't use the per-user GitHub OAuth connect — they see every installation repo already.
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

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Segmented tab={tab} setTab={handleTabChange} counts={counts} />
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
      {tab === 'linked' ? (
        <GlobalFlowModelsCard globalModels={globalModels} onSaved={setGlobalModels} />
      ) : null}
      {tab === 'linked' ? (
        loading ? (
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
        )
      ) : null}

      {/* Add repos */}
      {tab === 'add' ? (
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
              (repos.githubConnectionRequired || githubAccounts.length === 0) && !isAdmin ? (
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
                            {repo.gerrit_server_name
                              ? `Gerrit · ${repo.gerrit_server_name}`
                              : 'Gerrit'}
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
      ) : null}

      {/* Signals */}
      {tab === 'signals' ? (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <Sparkles className="h-4 w-4 text-muted-foreground" />
              <div>
                <h3 className="text-sm font-semibold">Suggested internal repo links</h3>
                <p className="text-xs text-muted-foreground">
                  First-party repos discovered from manifests — approve to extend the cross-repo
                  blast radius.
                </p>
              </div>
            </div>
            <div className="divide-y">
              {repos.suggestions.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  No pending link suggestions.
                </div>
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
      ) : null}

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

function EmptyState({ icon: Icon, title, body, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card/50 p-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <div className="font-medium">{title}</div>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}
