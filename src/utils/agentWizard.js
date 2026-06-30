// utils/agentWizard.js

import { AgentDetailsStep } from '@/components/form-wizard/AgentDetailsStep';
import { ToolConfigurationStep } from '@/components/form-wizard/ToolConfigurationStep';
import { VectorDatabaseStep } from '@/components/form-wizard/VectorDatabaseStep';
import { SummaryStep } from '@/components/form-wizard/SummaryStep';

/* ----------------------------------------------
   Shared Constants
---------------------------------------------- */
export const DEFAULT_TEMPERATURE = 0.7;

export const initialWizardState = {
  'agent-details': {
    name: '',
    description: '',
    systemPrompt: '',
    llmProvider: '',
    llmModel: '',
    temperature: DEFAULT_TEMPERATURE,
    vectorSearchEnabled: false,
    isRag: false,
    category: 'recruitment',
    useCase: 'cv_processing',
    quickPrompts: [],
    // Phase 3 auto-routing inputs.
    skills: [],
    reasoningEnabled: false,
    modelMode: 'explicit', // 'explicit' | 'auto'
  },
  tools: {
    categoryConfigurations: {},
    rawToolCategories: [],
    rawAllowedTools: [],
  },
  vector: {
    enableKnowledge: false,
    primaryDataSource: 'none',
    knowledgeNotes: '',
    vectorDbIds: [],
    collectionIds: [],
    databaseHasCollections: false,
  },
  configurations: {
    enableTools: true,
    goal: '',
    handoff: '',
    escalationContact: '',
  },
  parameters: {
    notifyTeam: true,
    requireHumanReview: false,
    confirmLaunch: false,
    launchNotes: '',
  },
};

export const WIZARD_STEPS = [
  {
    id: 'agent-details',
    titleKey: 'agent-wizard:detailsTitle',
    descriptionKey: 'agent-wizard:detailsDescription',
    title: 'Agent Details',
    description:
      'Provide the basic information for your agent, including name, description, and purpose.',
    validate: (values, t) => validateGeneral(values, t),
    render: AgentDetailsStep,
  },
  {
    id: 'vector',
    titleKey: 'agent-wizard:vectorTitle',
    descriptionKey: 'agent-wizard:vectorDescription',
    title: 'Attach Vector DB',
    description:
      'Connect to a vector database and configure knowledge sources for better grounding.',
    render: VectorDatabaseStep,
    validate: (values, t) => {
      // Only validate if any vector DBs are selected, otherwise allow skipping
      if (!values?.vectorDbIds || values.vectorDbIds.length === 0) return {};
      return validateVectorDatabase(values, t);
    },
    optional: true,
  },
  {
    id: 'tools',
    titleKey: 'agent-wizard:toolsTitle',
    descriptionKey: 'agent-wizard:toolsDescription',
    title: 'Tool Configuration',
    description:
      'Select and configure the tools your agent will use, such as integrations and utilities.',
    render: ToolConfigurationStep,
  },
  {
    id: 'parameters',
    titleKey: 'agent-wizard:summaryTitle',
    descriptionKey: 'agent-wizard:summaryDescription',
    title: 'Summary',
    description: 'Review and finalize launch preferences before creating your agent.',
    render: SummaryStep,
  },
];

export const DEFAULT_AGENT_STATUS = 'active';
export const DEFAULT_AGENT_VISIBILITY = 'private';
export const DEFAULT_AGENT_METADATA_VERSION = '2.0.0';

/* ----------------------------------------------
   Utils
---------------------------------------------- */
export const uniqueStrings = (values = []) =>
  Array.from(new Set(values.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean)));

const getCategoryConfigurations = (state) => state?.tools?.categoryConfigurations || {};

const buildToolingPayload = (categoryConfigurations = {}) => {
  const toolCategories = Object.entries(categoryConfigurations)
    .filter(
      ([, config]) => Array.isArray(config?.selectedToolIds) && config.selectedToolIds.length > 0
    )
    .map(([category]) => category);
  const allowedTools = uniqueStrings(
    Object.values(categoryConfigurations).flatMap((config) => config?.selectedToolIds || [])
  );

  return {
    toolCategories,
    allowedTools,
    mcpToolsEnabled: toolCategories.length > 0 || allowedTools.length > 0,
  };
};

const buildAgentMetadata = (agentDetails = {}) => ({
  category: agentDetails.category || 'recruitment',
  use_case: agentDetails.useCase || 'cv_processing',
  version: DEFAULT_AGENT_METADATA_VERSION,
});

/* ----------------------------------------------
   Validation Logic
---------------------------------------------- */
export function validateGeneral(values, t = (key) => key) {
  const errors = {};

  if (!values?.name?.trim()) errors.name = t('agent-validation:agentNameRequired');
  else if (values.name.trim().length < 3) errors.name = t('agent-validation:agentNameMinLength');

  if (!values?.description?.trim()) {
    errors.description = t('agent-validation:descriptionRequired');
  }

  if (!values?.systemPrompt?.trim()) {
    errors.systemPrompt = t('agent-validation:systemPromptRequired');
  }

  if (!values?.llmProvider) errors.llmProvider = t('agent-validation:llmProviderRequired');
  if (!values?.llmModel) errors.llmModel = t('agent-validation:llmModelRequired');

  const temp = parseFloat(values?.temperature);
  if (
    values?.temperature === '' ||
    values?.temperature === null ||
    values?.temperature === undefined
  ) {
    errors.temperature = t('agent-validation:temperatureRequired');
  } else if (isNaN(temp) || temp < 0 || temp > 1) {
    errors.temperature = t('agent-validation:temperatureRange');
  }

  // Validate quick prompts - only validate non-empty prompts
  if (values?.quickPrompts && values.quickPrompts.length > 0) {
    for (let i = 0; i < values.quickPrompts.length; i++) {
      const hasLabel = values.quickPrompts[i]?.label?.trim();
      const hasPrompt = values.quickPrompts[i]?.prompt?.trim();
      // If either field has content, both must be filled
      if (!hasLabel || !hasPrompt) {
        errors.quickPrompts = t('agent-validation:quickPromptsBothRequired', { index: i + 1 });
        break;
      }
    }
  }

  return errors;
}

export function validateVectorDatabase(values, t = (key) => key) {
  const errors = {};

  if (!values?.vectorDbIds || values.vectorDbIds.length === 0) {
    errors.vectorDbIds = t('agent-validation:vectorDbRequired');
  }

  return errors;
}

/* ----------------------------------------------
   Payload Builders
---------------------------------------------- */
export function buildAgentPayload(state) {
  const { 'agent-details': agentDetails, vector } = state;
  const categoryConfigurations = getCategoryConfigurations(state);
  const { toolCategories, allowedTools, mcpToolsEnabled } =
    buildToolingPayload(categoryConfigurations);

  const payload = {
    name: agentDetails.name?.trim(),
    description: agentDetails.description?.trim(),
    provider: agentDetails.llmProvider,
    model: agentDetails.llmModel,
    config: {
      system_prompt: agentDetails.systemPrompt,
      mcp_tools_enabled: mcpToolsEnabled,
      tool_categories: toolCategories,
      quick_prompts: agentDetails.quickPrompts || [],
      temperature:
        agentDetails.temperature !== undefined && agentDetails.temperature !== ''
          ? parseFloat(agentDetails.temperature)
          : DEFAULT_TEMPERATURE,
      vector_search_enabled: agentDetails.vectorSearchEnabled ?? false,
      is_rag: agentDetails.isRag ?? false,
      goal: state?.configurations?.goal || '',
      handoff: state?.configurations?.handoff || '',
      escalationContact: state?.configurations?.escalationContact || '',
      max_tokens: 4096,
      tool_invocation_mode: 'auto',
      max_tool_calls: 10,
      // Phase 3: auto-routing inputs. skills + reasoning feed the deterministic
      // auto-router; model_mode 'auto' lets it pick the model from config.
      skills: Array.isArray(agentDetails.skills) ? agentDetails.skills : [],
      reasoning_enabled: Boolean(agentDetails.reasoningEnabled),
      model_mode: agentDetails.modelMode || 'explicit',
    },
    status: DEFAULT_AGENT_STATUS,
    visibility: DEFAULT_AGENT_VISIBILITY,
    metadata: buildAgentMetadata(agentDetails),
  };

  if (allowedTools.length > 0) payload.config.allowed_tools = allowedTools;
  if (vector.vectorDbIds?.length > 0) payload.database_ids = vector.vectorDbIds;
  if (vector.collectionIds?.length) payload.vectordb_collections = vector.collectionIds;
  if (Object.keys(categoryConfigurations).length)
    payload.category_configurations = categoryConfigurations;

  return payload;
}

export function buildAgentUpdatePayload(state) {
  const agentDetails = state?.['agent-details'] || {};
  const vector = state?.vector || {};
  const categoryConfigurations = getCategoryConfigurations(state);
  const { toolCategories, allowedTools, mcpToolsEnabled } =
    buildToolingPayload(categoryConfigurations);

  const payload = {
    name: agentDetails.name?.trim() || '',
    description: agentDetails.description?.trim() || '',
    provider: agentDetails.llmProvider || '',
    model: agentDetails.llmModel || '',
    // The config block IS sent: the edit form repopulates every field from the
    // saved agent (mapApiToWizardState), so these are current values, not blanks.
    // The backend always-applies the boolean config fields, so omitting the block
    // would silently disable mcp_tools_enabled / reasoning_enabled on every edit.
    config: {
      system_prompt: agentDetails.systemPrompt || '',
      mcp_tools_enabled: mcpToolsEnabled,
      tool_categories: toolCategories,
      quick_prompts: agentDetails.quickPrompts || [],
      temperature:
        agentDetails.temperature !== undefined && agentDetails.temperature !== ''
          ? parseFloat(agentDetails.temperature)
          : DEFAULT_TEMPERATURE,
      vector_search_enabled: agentDetails.vectorSearchEnabled ?? false,
      is_rag: agentDetails.isRag ?? false,
      goal: state?.configurations?.goal || '',
      handoff: state?.configurations?.handoff || '',
      escalationContact: state?.configurations?.escalationContact || '',
      allowed_tools: allowedTools,
      // Phase 3 auto-routing inputs — without these, editing skills/reasoning/auto
      // mode has no effect (the previous values persist).
      skills: Array.isArray(agentDetails.skills) ? agentDetails.skills : [],
      reasoning_enabled: Boolean(agentDetails.reasoningEnabled),
      model_mode: agentDetails.modelMode || 'explicit',
    },
    database_ids: vector.vectorDbIds || [],
    vectordb_collections: vector.collectionIds || [],
    category_configurations: categoryConfigurations,
    metadata: buildAgentMetadata(agentDetails),
  };

  return payload;
}

/* ----------------------------------------------
   Map API → Wizard State
---------------------------------------------- */
export function mapApiToWizardState(agent) {
  const provider = agent.provider || '';
  const config = agent.config || {};
  const vectorDbIds = agent.database_ids || (agent.database_id ? [agent.database_id] : []);

  return {
    'agent-details': {
      name: agent.name || '',
      description: agent.description || '',
      systemPrompt: config.system_prompt || '',
      llmProvider: provider,
      llmModel: agent.model || '',
      temperature: config.temperature !== undefined ? config.temperature : DEFAULT_TEMPERATURE,
      vectorSearchEnabled: config.vector_search_enabled ?? agent.vector_search_enabled ?? false,
      isRag: config.is_rag ?? agent.is_rag ?? false,
      category: agent.category || 'recruitment',
      useCase: agent.use_case || 'cv_processing',
      quickPrompts: config.quick_prompts || [],
      // Phase 3 auto-routing inputs (read from config or top-level for display).
      skills: config.skills || agent.skills || [],
      reasoningEnabled: config.reasoning_enabled ?? agent.reasoning_enabled ?? false,
      modelMode: config.model_mode || 'explicit',
    },
    tools: {
      categoryConfigurations: agent.category_configurations || config.category_configurations || {},
      rawToolCategories: config.tool_categories || [],
      rawAllowedTools: config.allowed_tools || [],
    },
    vector: {
      enableKnowledge: Boolean(vectorDbIds.length),
      primaryDataSource: vectorDbIds.length ? 'vector' : 'none',
      knowledgeNotes: agent.knowledgeNotes || '',
      vectorDbIds,
      collectionIds: agent.vectordb_collections || [],
      databaseHasCollections: Boolean(agent.vectordb_collections?.length),
    },
    configurations: {
      enableTools: agent.config?.mcp_tools_enabled ?? true,
      goal: agent.config?.goal || '',
      handoff: agent.config?.handoff || '',
      escalationContact: agent.config?.escalationContact || '',
    },
    parameters: {
      notifyTeam: true,
      requireHumanReview: false,
      confirmLaunch: false,
      launchNotes: '',
    },
  };
}

/* ----------------------------------------------
   Shared Reducer
---------------------------------------------- */
export function wizardReducer(state, action) {
  switch (action.type) {
    case 'UPDATE_FIELD':
      return {
        ...state,
        [action.payload.stepId]: {
          ...state[action.payload.stepId],
          [action.payload.field]: action.payload.value,
        },
      };

    case 'SET_INITIAL_DATA':
      return { ...state, ...action.payload };

    case 'RESET':
      return initialWizardState;

    default:
      return state;
  }
}
