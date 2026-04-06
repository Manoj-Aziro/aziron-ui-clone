// utils/agentWizard.js

import { AgentDetailsStep } from '@/components/form-wizard/AgentDetailsStep';
import { ToolConfigurationStep } from '@/components/form-wizard/ToolConfigurationStep';
import { VectorDatabaseStep } from '@/components/form-wizard/VectorDatabaseStep';
import { SummaryStep } from '@/components/form-wizard/SummaryStep';

/* ----------------------------------------------
   Shared Constants
---------------------------------------------- */
export const initialWizardState = {
  'agent-details': {
    name: '',
    description: '',
    systemPrompt: '',
    llmProvider: '',
    llmModel: '',
    llmApiToken: '',
    vectorSearchEnabled: true,
    isRag: false,
    category: 'recruitment',
    useCase: 'cv_processing',
    quickPrompts: [],
  },
  tools: {
    categoryConfigurations: {},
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
export const DEFAULT_MAX_ITERATIONS = 5;
export const DEFAULT_TIMEOUT_SECONDS = 300;
export const DEFAULT_RETRY_COUNT = 3;
export const DEFAULT_TEMPERATURE = 0.7;

/* ----------------------------------------------
   Utils
---------------------------------------------- */
export const uniqueStrings = (values = []) =>
  Array.from(new Set(values.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean)));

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

  const providerNeedsToken = ['anthropic', 'openai'].includes(values.llmProvider);
  if (providerNeedsToken && !values.llmApiToken) {
    errors.llmApiToken = t('agent-validation:llmApiTokenRequired');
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
export function buildAgentPayload(state, toolsCat = {}) {
  const { 'agent-details': agentDetails, vector, tools } = state;

  const categoryConfigurations = tools.categoryConfigurations || {};

  let toolCategories = [];
  let allowedTools = [];
  let metadata = {};

  for (const [cat, val] of Object.entries(toolsCat)) {
    toolCategories.push(cat);

    for (const tool of val) {
      allowedTools.push(tool.name);

      metadata = {
        ...metadata,
        ...tool.schema,
      };
    }
  }

  const payload = {
    name: agentDetails.name?.trim(),
    description: agentDetails.description?.trim(),
    provider: agentDetails.llmProvider,
    model: agentDetails.llmModel,
    config: {
      system_prompt: agentDetails.systemPrompt,
      mcp_tools_enabled: toolCategories.length > 0 || allowedTools.length > 0,
      tool_categories: toolCategories,
      quick_prompts: agentDetails.quickPrompts || [],
      temperature: DEFAULT_TEMPERATURE,
      vector_search_enabled: agentDetails.vectorSearchEnabled ?? false,
      is_rag: agentDetails.isRag ?? false,
      max_tokens: 4096,
      tool_invocation_mode: 'auto',
      max_tool_calls: 10,
      allowed_tools: allowedTools,
    },
    status: DEFAULT_AGENT_STATUS,
    visibility: DEFAULT_AGENT_VISIBILITY,
    max_iterations: DEFAULT_MAX_ITERATIONS,
    timeout: DEFAULT_TIMEOUT_SECONDS,
    retry_count: DEFAULT_RETRY_COUNT,
    metadata: metadata,
  };

  if (allowedTools.length > 0) payload.config.allowed_tools = allowedTools;
  if (vector.vectorDbIds?.length > 0) payload.database_ids = vector.vectorDbIds;
  if (vector.collectionIds?.length) payload.vectordb_collections = vector.collectionIds;
  if (Object.keys(categoryConfigurations).length)
    payload.category_configurations = categoryConfigurations;
  if (agentDetails.llmApiToken) payload.api_token = agentDetails.llmApiToken;

  return payload;
}

export function buildAgentUpdatePayload(state, initialState = null) {
  const agentDetails = state?.['agent-details'] || {};
  const initialAgentDetails = initialState?.['agent-details'] || {};

  const payload = {
    name: agentDetails.name?.trim() || '',
    description: agentDetails.description?.trim() || '',
    provider: agentDetails.llmProvider || '',
    model: agentDetails.llmModel || '',
    config: {
      system_prompt: agentDetails.systemPrompt || '',
      vector_search_enabled: agentDetails.vectorSearchEnabled ?? false,
      is_rag: agentDetails.isRag ?? false,
      quick_prompts: agentDetails.quickPrompts || [],
    },
  };

  if (agentDetails.llmApiToken && agentDetails.llmApiToken !== initialAgentDetails.llmApiToken) {
    payload.api_token = agentDetails.llmApiToken;
  }

  return payload;
}

/* ----------------------------------------------
   Map API → Wizard State
---------------------------------------------- */
export function mapApiToWizardState(agent) {
  const provider = agent.provider || '';
  const config = agent.config || {};
  const providerNeedsToken = ['anthropic', 'openai'].includes(provider);
  const vectorDbIds = agent.database_ids || (agent.database_id ? [agent.database_id] : []);

  return {
    'agent-details': {
      name: agent.name || '',
      description: agent.description || '',
      systemPrompt: config.system_prompt || '',
      llmProvider: provider,
      llmModel: agent.model || '',
      llmApiToken: agent.api_token || (providerNeedsToken ? `${provider}-token-1` : ''),
      vectorSearchEnabled: config.vector_search_enabled ?? agent.vector_search_enabled ?? false,
      isRag: config.is_rag ?? agent.is_rag ?? false,
      category: agent.category || 'recruitment',
      useCase: agent.use_case || 'cv_processing',
      quickPrompts: config.quick_prompts || [],
    },
    tools: {
      categoryConfigurations: agent.category_configurations || {},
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
