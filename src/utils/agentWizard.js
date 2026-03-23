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
    titleKey: 'wizard.agentDetails.title',
    descriptionKey: 'wizard.agentDetails.description',
    title: 'Agent Details',
    description:
      'Provide the basic information for your agent, including name, description, and purpose.',
    validate: validateGeneral,
    render: AgentDetailsStep,
  },
  {
    id: 'vector',
    titleKey: 'wizard.vectorDatabase.title',
    descriptionKey: 'wizard.vectorDatabase.description',
    title: 'Attach Vector DB',
    description:
      'Connect to a vector database and configure knowledge sources for better grounding.',
    render: VectorDatabaseStep,
    validate: (values) => {
      // Only validate if any vector DBs are selected, otherwise allow skipping
      if (!values?.vectorDbIds || values.vectorDbIds.length === 0) return {};
      return validateVectorDatabase(values);
    },
    optional: true,
  },
  {
    id: 'tools',
    titleKey: 'wizard.toolConfiguration.title',
    descriptionKey: 'wizard.toolConfiguration.description',
    title: 'Tool Configuration',
    description:
      'Select and configure the tools your agent will use, such as integrations and utilities.',
    render: ToolConfigurationStep,
  },
  {
    id: 'parameters',
    titleKey: 'wizard.summary.title',
    descriptionKey: 'wizard.summary.description',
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
export function validateGeneral(values) {
  const errors = {};

  if (!values?.name?.trim()) errors.name = 'Agent name is required.';
  else if (values.name.trim().length < 3) errors.name = 'Use at least three characters.';

  if (!values?.description?.trim())
    errors.description = 'Add a short description of what this agent does.';

  if (!values?.systemPrompt?.trim()) errors.systemPrompt = 'System prompt is required.';

  if (!values?.llmProvider) errors.llmProvider = 'Select an LLM provider.';
  if (!values?.llmModel) errors.llmModel = 'Select an LLM model.';

  const providerNeedsToken = ['anthropic', 'openai'].includes(values.llmProvider);
  if (providerNeedsToken && !values.llmApiToken) errors.llmApiToken = 'Select an API token.';

  // Validate quick prompts - only validate non-empty prompts
  if (values?.quickPrompts && values.quickPrompts.length > 0) {
    for (let i = 0; i < values.quickPrompts.length; i++) {
      const hasLabel = values.quickPrompts[i]?.label?.trim();
      const hasPrompt = values.quickPrompts[i]?.prompt?.trim();
      // If either field has content, both must be filled
      if (!hasLabel || !hasPrompt) {
        errors.quickPrompts = `Quick prompt ${i + 1}: Both label and prompt are required`;
        break;
      }
    }
  }

  return errors;
}

export function validateVectorDatabase(values) {
  const errors = {};

  if (!values?.vectorDbIds || values.vectorDbIds.length === 0) {
    errors.vectorDbIds = 'Please select at least one vector database.';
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

/* ----------------------------------------------
   Map API → Wizard State
---------------------------------------------- */
export function mapApiToWizardState(agent) {
  return {
    'agent-details': {
      name: agent.name || '',
      description: agent.description || '',
      systemPrompt: agent.config?.system_prompt || '',
      llmProvider: agent.provider || '',
      llmModel: agent.model || '',
      llmApiToken:
        agent.api_token || agent.provider !== 'openai' ? 'anthropic-token-1' : 'openai-token-1',
      vectorSearchEnabled: agent.vector_search_enabled ?? false,
      isRag: agent.is_rag ?? false,
      category: agent.category || 'recruitment',
      useCase: agent.use_case || 'cv_processing',
      quickPrompts: agent.config?.quick_prompts || [],
    },
    tools: {
      categoryConfigurations: agent.category_configurations || {},
    },
    vector: {
      enableKnowledge: Boolean(agent.database_ids?.length || agent.database_id),
      primaryDataSource: agent.database_ids?.length || agent.database_id ? 'vector' : 'none',
      knowledgeNotes: agent.knowledgeNotes || '',
      vectorDbIds: agent.database_ids || (agent.database_id ? [agent.database_id] : []),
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
