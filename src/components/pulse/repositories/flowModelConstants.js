export const STATUS_STYLE = {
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
export const FLOW_MODEL_KEYS = [
  { key: 'review', label: 'review', title: 'PR review flow' },
  { key: 'rca', label: 'rca', title: 'RCA flow' },
  { key: 'fix', label: 'fix', title: 'Fix flow (all stages)' },
  { key: 'ut', label: 'ut', title: 'Auto UT fix · coverage fix · flake fix flows' },
];

// Same catalog the Pipeline tab's SignalChain stage pickers offer, so every model picker
// in Settings speaks the same list.
export const FLOW_MODEL_OPTIONS = [
  'claude-opus-4-8',
  'claude-sonnet-4-6',
  'claude-haiku-4-5',
  'gpt-5.5',
  'gpt-5.4',
  'gpt-5.4-nano',
];

// Sentinel select values — never valid model ids.
export const INHERIT_GLOBAL = '__inherit__';
export const PULSE_DEFAULT = '__default__';
export const FLOW_MODEL_MAX_LENGTH = 120;

// flowModelValue extracts a repo/global llm_models entry, tolerating a missing map.
export function flowModelValue(llmModels, key) {
  const v = llmModels && typeof llmModels[key] === 'string' ? llmModels[key].trim() : '';
  return v;
}

// stringMapFromLLMModels rebuilds a plain {flow: model} object from a connection's stored
// llm_models blob, so the PATCH always sends the FULL map (the backend replaces it).
export function stringMapFromLLMModels(llmModels) {
  const out = {};
  for (const { key } of FLOW_MODEL_KEYS) {
    const v = flowModelValue(llmModels, key);
    if (v) out[key] = v;
  }
  return out;
}

export function flowModelOptions(...values) {
  const seen = new Set(FLOW_MODEL_OPTIONS);
  const custom = values
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v && !seen.has(v));
  for (const value of custom) seen.add(value);
  return [...FLOW_MODEL_OPTIONS, ...custom];
}

export function normalizeCustomFlowModel(value) {
  const model = String(value || '').trim();
  if (!model) return { model: '', error: 'Enter a model id' };
  if (model.length > FLOW_MODEL_MAX_LENGTH) {
    return { model: '', error: `Model id must be ${FLOW_MODEL_MAX_LENGTH} characters or less` };
  }
  return { model, error: '' };
}

// Flow roles a repo agent skill can be auto-mapped to, with the flows each role powers. Mirrors
// the backend catalog (models.SkillRoles): the mapped skill's guidance is injected into those
// flows' stage prompts.
export const SKILL_ROLE_META = {
  rca: { label: 'RCA', flows: 'RCA runs · Fix flow (RCA stage)' },
  qa: { label: 'QA / UT', flows: 'UT fix flow (triage + coverage verify) · Fix flow (QA stage)' },
  pr_review: { label: 'PR review', flows: 'PR reviews · flow reviewer stage' },
};

export const EMPTY_SKILLS_CATALOG = { skills: [], roles: {}, total: 0 };

export const repoSkillsQueryKey = (connectionId) => [
  'pulse',
  'repo-connection-skills',
  connectionId,
];

export const repoSearchText = (repo) =>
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
