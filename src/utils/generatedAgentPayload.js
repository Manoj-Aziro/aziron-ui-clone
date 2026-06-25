const DEFAULT_AGENT_METADATA_VERSION = '2.0.0';
const DEFAULT_AGENT_STATUS = 'active';
const DEFAULT_AGENT_VISIBILITY = 'private';
const DEFAULT_TEMPERATURE = 0.7;

const AGENT_PAYLOAD_KEYS = [
  'agent',
  'payload',
  'agent_payload',
  'agentPayload',
  'create_agent',
  'createAgent',
  'skill_agent',
  'skillAgent',
];

const firstString = (...values) =>
  values.find((value) => typeof value === 'string' && value.trim())?.trim() || '';

const asArray = (value) => (Array.isArray(value) ? value : []);

const uniqueStrings = (values = []) =>
  Array.from(new Set(values.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean)));

const toNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseJsonCandidate = (value) => {
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = fenced ? [fenced[1].trim(), trimmed] : [trimmed];

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next candidate.
    }
  }

  return null;
};

const unwrapAgentPayload = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  for (const key of AGENT_PAYLOAD_KEYS) {
    if (value[key] && typeof value[key] === 'object' && !Array.isArray(value[key])) {
      return value[key];
    }
  }

  return value;
};

const buildCategoryConfigurations = (source = {}) => {
  if (source.category_configurations && typeof source.category_configurations === 'object') {
    return source.category_configurations;
  }
  if (source.categoryConfigurations && typeof source.categoryConfigurations === 'object') {
    return source.categoryConfigurations;
  }
  return {};
};

const buildToolPayload = (source = {}, config = {}) => {
  const categoryConfigurations = buildCategoryConfigurations(source);
  const configuredToolCategories = Object.entries(categoryConfigurations)
    .filter(
      ([, categoryConfig]) =>
        Array.isArray(categoryConfig?.selectedToolIds) && categoryConfig.selectedToolIds.length > 0
    )
    .map(([category]) => category);

  const toolCategories = uniqueStrings([
    ...asArray(config.tool_categories),
    ...asArray(source.tool_categories),
    ...asArray(source.toolCategories),
    ...configuredToolCategories,
  ]);
  const allowedTools = uniqueStrings([
    ...asArray(config.allowed_tools),
    ...asArray(source.allowed_tools),
    ...asArray(source.allowedTools),
    ...Object.values(categoryConfigurations).flatMap((categoryConfig) =>
      asArray(categoryConfig?.selectedToolIds)
    ),
  ]);

  return {
    allowedTools,
    categoryConfigurations,
    mcpToolsEnabled:
      config.mcp_tools_enabled ?? source.mcp_tools_enabled ?? toolCategories.length > 0,
    toolCategories,
  };
};

const fromWizardState = (source, overrides) => {
  const details = source?.['agent-details'];
  if (!details || typeof details !== 'object') return null;

  const vector = source.vector || {};
  return normalizeGeneratedAgentPayload(
    {
      name: details.name,
      description: details.description,
      provider: details.llmProvider,
      model: details.llmModel,
      system_prompt: details.systemPrompt,
      temperature: details.temperature,
      vector_search_enabled: details.vectorSearchEnabled,
      is_rag: details.isRag,
      quick_prompts: details.quickPrompts,
      tool_categories: source.tools?.rawToolCategories,
      allowed_tools: source.tools?.rawAllowedTools,
      category_configurations: source.tools?.categoryConfigurations,
      database_ids: vector.vectorDbIds,
      vectordb_collections: vector.collectionIds,
      metadata: {
        category: details.category,
        use_case: details.useCase,
      },
      config: source.configurations,
    },
    overrides
  );
};

export function normalizeGeneratedAgentPayload(candidate, overrides = {}) {
  const source = unwrapAgentPayload(candidate);
  if (!source) return null;

  const wizardPayload = fromWizardState(source, overrides);
  if (wizardPayload) return wizardPayload;

  const config = source.config && typeof source.config === 'object' ? source.config : {};
  const name = firstString(source.name, source.agent_name, source.agentName);
  const description = firstString(source.description, source.summary);
  const provider = firstString(source.provider, source.llmProvider, config.provider);
  const model = firstString(source.model, source.llmModel, config.model);
  const systemPrompt = firstString(
    config.system_prompt,
    config.systemPrompt,
    source.system_prompt,
    source.systemPrompt,
    source.instructions,
    source.prompt
  );

  if (!name || !description || !provider || !model || !systemPrompt) {
    return null;
  }

  const { allowedTools, categoryConfigurations, mcpToolsEnabled, toolCategories } =
    buildToolPayload(source, config);
  const databaseIds = uniqueStrings([
    ...asArray(source.database_ids),
    ...asArray(source.databaseIds),
    ...asArray(overrides.databaseIds),
  ]);
  const vectordbCollections = uniqueStrings([
    ...asArray(source.vectordb_collections),
    ...asArray(source.vectordbCollections),
    ...asArray(overrides.vectordbCollections),
  ]);

  const payload = {
    name,
    description,
    provider,
    model,
    config: {
      ...config,
      system_prompt: systemPrompt,
      mcp_tools_enabled: Boolean(mcpToolsEnabled || allowedTools.length || toolCategories.length),
      tool_categories: toolCategories,
      quick_prompts: asArray(config.quick_prompts).length
        ? config.quick_prompts
        : asArray(source.quick_prompts).length
          ? source.quick_prompts
          : asArray(source.quickPrompts),
      temperature: toNumber(config.temperature ?? source.temperature, DEFAULT_TEMPERATURE),
      vector_search_enabled:
        config.vector_search_enabled ?? source.vector_search_enabled ?? databaseIds.length > 0,
      is_rag: config.is_rag ?? source.is_rag ?? databaseIds.length > 0,
      goal: firstString(config.goal, source.goal),
      handoff: firstString(config.handoff, source.handoff),
      escalationContact: firstString(config.escalationContact, source.escalationContact),
      max_tokens: toNumber(config.max_tokens ?? source.max_tokens, 4096),
      tool_invocation_mode: config.tool_invocation_mode || source.tool_invocation_mode || 'auto',
      max_tool_calls: toNumber(config.max_tool_calls ?? source.max_tool_calls, 10),
    },
    status: source.status || DEFAULT_AGENT_STATUS,
    visibility: source.visibility || DEFAULT_AGENT_VISIBILITY,
    metadata: {
      category: source.metadata?.category || source.category || 'recruitment',
      use_case: source.metadata?.use_case || source.use_case || source.useCase || 'cv_processing',
      version: source.metadata?.version || DEFAULT_AGENT_METADATA_VERSION,
      ...source.metadata,
    },
  };

  if (allowedTools.length > 0) payload.config.allowed_tools = allowedTools;
  if (databaseIds.length > 0) payload.database_ids = databaseIds;
  if (vectordbCollections.length > 0) payload.vectordb_collections = vectordbCollections;
  if (Object.keys(categoryConfigurations).length > 0) {
    payload.category_configurations = categoryConfigurations;
  }

  return payload;
}

export function buildGeneratedAgentPayloadFromText(content, overrides = {}) {
  const parsed = parseJsonCandidate(content);
  return normalizeGeneratedAgentPayload(parsed, overrides);
}
