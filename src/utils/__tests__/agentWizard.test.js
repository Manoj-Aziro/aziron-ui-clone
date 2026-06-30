import { describe, it, expect } from 'vitest';
import {
  initialWizardState,
  WIZARD_STEPS,
  DEFAULT_AGENT_STATUS,
  DEFAULT_AGENT_VISIBILITY,
  DEFAULT_TEMPERATURE,
  uniqueStrings,
  validateGeneral,
  validateVectorDatabase,
  buildAgentPayload,
  buildAgentUpdatePayload,
  mapApiToWizardState,
  wizardReducer,
} from '../agentWizard';

const translate = (key, params = {}) => {
  const messages = {
    'agent-validation:agentNameRequired': 'Agent name is required.',
    'agent-validation:agentNameMinLength': 'Use at least three characters.',
    'agent-validation:descriptionRequired': 'Add a short description of what this agent does.',
    'agent-validation:systemPromptRequired': 'System prompt is required.',
    'agent-validation:llmProviderRequired': 'Select an LLM provider.',
    'agent-validation:llmModelRequired': 'Select an LLM model.',
    'agent-validation:quickPromptsBothRequired':
      `Both label and prompt are required for quick prompt ${params.index ?? ''}`.trim(),
    'agent-validation:vectorDbRequired': 'Please select at least one vector database.',
  };

  return messages[key] || key;
};

describe('agentWizard', () => {
  describe('Constants', () => {
    it('should have correct initial wizard state structure', () => {
      expect(initialWizardState).toHaveProperty('agent-details');
      expect(initialWizardState).toHaveProperty('tools');
      expect(initialWizardState).toHaveProperty('vector');
      expect(initialWizardState).toHaveProperty('configurations');
      expect(initialWizardState).toHaveProperty('parameters');
    });

    it('should initialize vectorDbIds as empty array', () => {
      expect(initialWizardState.vector.vectorDbIds).toEqual([]);
    });

    it('should initialize collectionIds as empty array', () => {
      expect(initialWizardState.vector.collectionIds).toEqual([]);
    });

    it('should have vectorSearchEnabled as false by default', () => {
      expect(initialWizardState['agent-details'].vectorSearchEnabled).toBe(false);
    });

    it('should have correct default constants', () => {
      expect(DEFAULT_AGENT_STATUS).toBe('active');
      expect(DEFAULT_AGENT_VISIBILITY).toBe('private');
      expect(DEFAULT_TEMPERATURE).toBe(0.7);
    });

    it('should have correct wizard steps', () => {
      expect(WIZARD_STEPS).toHaveLength(4);
      expect(WIZARD_STEPS[0].id).toBe('agent-details');
      expect(WIZARD_STEPS[1].id).toBe('vector');
      expect(WIZARD_STEPS[2].id).toBe('tools');
      expect(WIZARD_STEPS[3].id).toBe('parameters');
    });

    it('should mark vector step as optional', () => {
      const vectorStep = WIZARD_STEPS.find((step) => step.id === 'vector');
      expect(vectorStep.optional).toBe(true);
    });
  });

  describe('uniqueStrings utility', () => {
    it('should remove duplicates', () => {
      const result = uniqueStrings(['a', 'b', 'a', 'c', 'b']);
      expect(result).toEqual(['a', 'b', 'c']);
    });

    it('should trim whitespace', () => {
      const result = uniqueStrings(['  a  ', 'b', '  a']);
      expect(result).toEqual(['a', 'b']);
    });

    it('should filter empty strings', () => {
      const result = uniqueStrings(['a', '', 'b', '   ', 'c']);
      expect(result).toEqual(['a', 'b', 'c']);
    });

    it('should handle empty array', () => {
      const result = uniqueStrings([]);
      expect(result).toEqual([]);
    });

    it('should handle undefined', () => {
      const result = uniqueStrings();
      expect(result).toEqual([]);
    });
  });

  describe('validateGeneral', () => {
    const validValues = {
      name: 'Test Agent',
      description: 'Test description',
      systemPrompt: 'You are a helpful assistant',
      llmProvider: 'openai',
      llmModel: 'gpt-4',
      temperature: 0.7,
      quickPrompts: [],
    };

    it('should validate successfully with valid data', () => {
      const errors = validateGeneral(validValues, translate);
      expect(errors).toEqual({});
    });

    it('should require agent name', () => {
      const errors = validateGeneral({ ...validValues, name: '' }, translate);
      expect(errors.name).toBe('Agent name is required.');
    });

    it('should require name to be at least 3 characters', () => {
      const errors = validateGeneral({ ...validValues, name: 'ab' }, translate);
      expect(errors.name).toBe('Use at least three characters.');
    });

    it('should require description', () => {
      const errors = validateGeneral({ ...validValues, description: '' }, translate);
      expect(errors.description).toBe('Add a short description of what this agent does.');
    });

    it('should require system prompt', () => {
      const errors = validateGeneral({ ...validValues, systemPrompt: '' }, translate);
      expect(errors.systemPrompt).toBe('System prompt is required.');
    });

    it('should require LLM provider', () => {
      const errors = validateGeneral({ ...validValues, llmProvider: '' }, translate);
      expect(errors.llmProvider).toBe('Select an LLM provider.');
    });

    it('should require LLM model', () => {
      const errors = validateGeneral({ ...validValues, llmModel: '' }, translate);
      expect(errors.llmModel).toBe('Select an LLM model.');
    });

    it('should validate quick prompts - both fields required', () => {
      const errors = validateGeneral(
        {
          ...validValues,
          quickPrompts: [{ label: 'Test', prompt: '' }],
        },
        translate
      );
      expect(errors.quickPrompts).toContain('Both label and prompt are required');
    });

    it('should validate quick prompts - label required if prompt exists', () => {
      const errors = validateGeneral(
        {
          ...validValues,
          quickPrompts: [{ label: '', prompt: 'Test prompt' }],
        },
        translate
      );
      expect(errors.quickPrompts).toContain('Both label and prompt are required');
    });

    it('should allow empty quick prompts', () => {
      const errors = validateGeneral(
        {
          ...validValues,
          quickPrompts: [],
        },
        translate
      );
      expect(errors.quickPrompts).toBeUndefined();
    });

    it('should allow valid quick prompts', () => {
      const errors = validateGeneral(
        {
          ...validValues,
          quickPrompts: [
            { label: 'Test 1', prompt: 'Prompt 1' },
            { label: 'Test 2', prompt: 'Prompt 2' },
          ],
        },
        translate
      );
      expect(errors.quickPrompts).toBeUndefined();
    });
  });

  describe('validateVectorDatabase', () => {
    it('should return no errors if vector databases selected', () => {
      const errors = validateVectorDatabase(
        {
          vectorDbIds: ['db-1', 'db-2'],
        },
        translate
      );
      expect(errors).toEqual({});
    });

    it('should return error if no databases selected', () => {
      const errors = validateVectorDatabase(
        {
          vectorDbIds: [],
        },
        translate
      );
      expect(errors.vectorDbIds).toBe('Please select at least one vector database.');
    });

    it('should return error if vectorDbIds is undefined', () => {
      const errors = validateVectorDatabase({}, translate);
      expect(errors.vectorDbIds).toBe('Please select at least one vector database.');
    });
  });

  describe('buildAgentPayload', () => {
    const baseState = {
      'agent-details': {
        name: 'Test Agent',
        description: 'Test description',
        systemPrompt: 'You are a helpful assistant',
        llmProvider: 'openai',
        llmModel: 'gpt-4',
        vectorSearchEnabled: true,
        isRag: false,
        category: 'recruitment',
        useCase: 'cv_processing',
        quickPrompts: [{ label: 'Test', prompt: 'Test prompt' }],
      },
      tools: {
        categoryConfigurations: {
          'web-scraping': {
            selectedToolIds: ['tool-1', 'tool-2'],
          },
        },
      },
      vector: {
        vectorDbIds: ['db-1', 'db-2'],
        collectionIds: ['col-1', 'col-2', 'col-3'],
        databaseHasCollections: true,
      },
    };

    it('should build complete payload with all fields', () => {
      const payload = buildAgentPayload(baseState);

      expect(payload.name).toBe('Test Agent');
      expect(payload.description).toBe('Test description');
      expect(payload.provider).toBe('openai');
      expect(payload.model).toBe('gpt-4');
      expect(payload.status).toBe('active');
      expect(payload.visibility).toBe('private');
    });

    it('should include system config', () => {
      const payload = buildAgentPayload(baseState);

      expect(payload.config.system_prompt).toBe('You are a helpful assistant');
      expect(payload.config.temperature).toBe(0.7);
      expect(payload.config.vector_search_enabled).toBe(true);
      expect(payload.config.is_rag).toBe(false);
      expect(payload.config.quick_prompts).toEqual([{ label: 'Test', prompt: 'Test prompt' }]);
    });

    it('should include database_ids as array', () => {
      const payload = buildAgentPayload(baseState);

      expect(payload.database_ids).toEqual(['db-1', 'db-2']);
    });

    it('should include vectordb_collections', () => {
      const payload = buildAgentPayload(baseState);

      expect(payload.vectordb_collections).toEqual(['col-1', 'col-2', 'col-3']);
    });

    it('should omit database_ids when empty', () => {
      const stateWithoutDbs = {
        ...baseState,
        vector: {
          ...baseState.vector,
          vectorDbIds: [],
        },
      };

      const payload = buildAgentPayload(stateWithoutDbs);
      expect(payload.database_ids).toBeUndefined();
    });

    it('should omit vectordb_collections when empty', () => {
      const stateWithoutCollections = {
        ...baseState,
        vector: {
          ...baseState.vector,
          collectionIds: [],
        },
      };

      const payload = buildAgentPayload(stateWithoutCollections);
      expect(payload.vectordb_collections).toBeUndefined();
    });

    it('should include tool categories', () => {
      const payload = buildAgentPayload(baseState);

      expect(payload.config.tool_categories).toEqual(['web-scraping']);
      expect(payload.config.mcp_tools_enabled).toBe(true);
    });

    it('should include allowed tools', () => {
      const payload = buildAgentPayload(baseState);

      expect(payload.config.allowed_tools).toEqual(['tool-1', 'tool-2']);
    });

    it('should handle multiple tool categories', () => {
      const stateWithMultipleTools = {
        ...baseState,
        tools: {
          categoryConfigurations: {
            'web-scraping': {
              selectedToolIds: ['tool-1'],
            },
            'data-processing': {
              selectedToolIds: ['tool-2', 'tool-3'],
            },
          },
        },
      };

      const payload = buildAgentPayload(stateWithMultipleTools);

      expect(payload.config.tool_categories).toHaveLength(2);
      expect(payload.config.tool_categories).toContain('web-scraping');
      expect(payload.config.tool_categories).toContain('data-processing');
      expect(payload.config.allowed_tools).toEqual(['tool-1', 'tool-2', 'tool-3']);
    });

    it('should include category_configurations', () => {
      const payload = buildAgentPayload(baseState);

      expect(payload.category_configurations).toEqual({
        'web-scraping': {
          selectedToolIds: ['tool-1', 'tool-2'],
        },
      });
    });

    it('should include metadata', () => {
      const payload = buildAgentPayload(baseState);

      expect(payload.metadata).toEqual({
        category: 'recruitment',
        use_case: 'cv_processing',
        version: '2.0.0',
      });
    });

    it('should handle minimal state', () => {
      const minimalState = {
        'agent-details': {
          name: 'Minimal Agent',
          description: 'Description',
          systemPrompt: 'System prompt',
          llmProvider: 'openai',
          llmModel: 'gpt-4',
          vectorSearchEnabled: false,
          isRag: false,
          category: 'recruitment',
          useCase: 'cv_processing',
          quickPrompts: [],
        },
        tools: {
          categoryConfigurations: {},
        },
        vector: {
          vectorDbIds: [],
          collectionIds: [],
        },
      };

      const payload = buildAgentPayload(minimalState);

      expect(payload.name).toBe('Minimal Agent');
      expect(payload.database_ids).toBeUndefined();
      expect(payload.vectordb_collections).toBeUndefined();
      expect(payload.config.allowed_tools).toBeUndefined();
    });
  });

  describe('buildAgentUpdatePayload', () => {
    const initialState = {
      'agent-details': {
        name: 'Existing Agent',
        description: 'Existing description',
        systemPrompt: 'Existing system prompt',
        llmProvider: 'openai',
        llmModel: 'gpt-4',
        vectorSearchEnabled: true,
        isRag: true,
        category: 'recruitment',
        useCase: 'cv_processing',
        quickPrompts: [{ label: 'Before', prompt: 'Before prompt' }],
      },
      tools: {
        categoryConfigurations: {
          'web-scraping': {
            selectedToolIds: ['scrape-site'],
          },
        },
      },
      vector: {
        vectorDbIds: ['db-1'],
        collectionIds: ['col-1'],
      },
      configurations: {
        goal: 'Assist users',
        handoff: 'Escalate to ops',
        escalationContact: 'ops@example.com',
      },
    };

    it('should build an update payload with editable wizard state', () => {
      const payload = buildAgentUpdatePayload(initialState, initialState);

      expect(payload).toEqual({
        name: 'Existing Agent',
        description: 'Existing description',
        provider: 'openai',
        model: 'gpt-4',
        config: {
          system_prompt: 'Existing system prompt',
          temperature: 0.7,
          vector_search_enabled: true,
          is_rag: true,
          quick_prompts: [{ label: 'Before', prompt: 'Before prompt' }],
          mcp_tools_enabled: true,
          tool_categories: ['web-scraping'],
          allowed_tools: ['scrape-site'],
          goal: 'Assist users',
          handoff: 'Escalate to ops',
          escalationContact: 'ops@example.com',
          skills: [],
          reasoning_enabled: false,
          model_mode: 'explicit',
        },
        database_ids: ['db-1'],
        vectordb_collections: ['col-1'],
        category_configurations: {
          'web-scraping': {
            selectedToolIds: ['scrape-site'],
          },
        },
        metadata: {
          category: 'recruitment',
          use_case: 'cv_processing',
          version: '2.0.0',
        },
      });
    });
  });

  describe('mapApiToWizardState', () => {
    const apiAgent = {
      name: 'API Agent',
      description: 'API description',
      provider: 'openai',
      model: 'gpt-4',
      database_id: 'db-1',
      vectordb_collections: ['col-1', 'col-2'],
      vector_search_enabled: true,
      is_rag: false,
      category: 'recruitment',
      use_case: 'cv_processing',
      config: {
        system_prompt: 'System prompt',
        mcp_tools_enabled: true,
        quick_prompts: [{ label: 'Q1', prompt: 'Prompt 1' }],
      },
      category_configurations: {
        'web-scraping': {
          selectedToolIds: ['tool-1'],
        },
      },
    };

    it('should map API response to wizard state', () => {
      const wizardState = mapApiToWizardState(apiAgent);

      expect(wizardState['agent-details'].name).toBe('API Agent');
      expect(wizardState['agent-details'].description).toBe('API description');
      expect(wizardState['agent-details'].llmProvider).toBe('openai');
      expect(wizardState['agent-details'].llmModel).toBe('gpt-4');
      expect(wizardState['agent-details'].vectorSearchEnabled).toBe(true);
      expect(wizardState['agent-details'].isRag).toBe(false);
      expect(wizardState['agent-details'].quickPrompts).toEqual([
        { label: 'Q1', prompt: 'Prompt 1' },
      ]);
    });

    it('should map vector database configuration', () => {
      const wizardState = mapApiToWizardState(apiAgent);

      expect(wizardState.vector.vectorDbIds).toEqual(['db-1']);
      expect(wizardState.vector.collectionIds).toEqual(['col-1', 'col-2']);
      expect(wizardState.vector.databaseHasCollections).toBe(true);
    });

    it('should map tool configurations', () => {
      const wizardState = mapApiToWizardState(apiAgent);

      expect(wizardState.tools.categoryConfigurations).toEqual({
        'web-scraping': {
          selectedToolIds: ['tool-1'],
        },
      });
    });

    it('should handle missing optional fields', () => {
      const minimalAgent = {
        name: 'Minimal',
        description: 'Desc',
        provider: 'openai',
        model: 'gpt-4',
      };

      const wizardState = mapApiToWizardState(minimalAgent);

      expect(wizardState['agent-details'].systemPrompt).toBe('');
      expect(wizardState['agent-details'].quickPrompts).toEqual([]);
      expect(wizardState.vector.vectorDbIds).toEqual([]);
      expect(wizardState.vector.collectionIds).toEqual([]);
      expect(wizardState.tools.categoryConfigurations).toEqual({});
    });
  });

  describe('wizardReducer', () => {
    it('should update field value', () => {
      const newState = wizardReducer(initialWizardState, {
        type: 'UPDATE_FIELD',
        payload: {
          stepId: 'agent-details',
          field: 'name',
          value: 'New Agent',
        },
      });

      expect(newState['agent-details'].name).toBe('New Agent');
    });

    it('should update vector database IDs array', () => {
      const newState = wizardReducer(initialWizardState, {
        type: 'UPDATE_FIELD',
        payload: {
          stepId: 'vector',
          field: 'vectorDbIds',
          value: ['db-1', 'db-2'],
        },
      });

      expect(newState.vector.vectorDbIds).toEqual(['db-1', 'db-2']);
    });

    it('should update collection IDs array', () => {
      const newState = wizardReducer(initialWizardState, {
        type: 'UPDATE_FIELD',
        payload: {
          stepId: 'vector',
          field: 'collectionIds',
          value: ['col-1', 'col-2', 'col-3'],
        },
      });

      expect(newState.vector.collectionIds).toEqual(['col-1', 'col-2', 'col-3']);
    });

    it('should set initial data', () => {
      const initialData = {
        'agent-details': {
          name: 'Preset Agent',
          description: 'Preset description',
        },
      };

      const newState = wizardReducer(initialWizardState, {
        type: 'SET_INITIAL_DATA',
        payload: initialData,
      });

      expect(newState['agent-details'].name).toBe('Preset Agent');
    });

    it('should reset to initial state', () => {
      const modifiedState = {
        ...initialWizardState,
        'agent-details': {
          ...initialWizardState['agent-details'],
          name: 'Modified',
        },
      };

      const newState = wizardReducer(modifiedState, {
        type: 'RESET',
      });

      expect(newState).toEqual(initialWizardState);
    });

    it('should return current state for unknown action', () => {
      const newState = wizardReducer(initialWizardState, {
        type: 'UNKNOWN_ACTION',
      });

      expect(newState).toBe(initialWizardState);
    });

    it('should preserve other fields when updating one field', () => {
      const stateWithData = {
        ...initialWizardState,
        'agent-details': {
          ...initialWizardState['agent-details'],
          name: 'Existing Name',
          description: 'Existing Description',
        },
      };

      const newState = wizardReducer(stateWithData, {
        type: 'UPDATE_FIELD',
        payload: {
          stepId: 'agent-details',
          field: 'name',
          value: 'New Name',
        },
      });

      expect(newState['agent-details'].name).toBe('New Name');
      expect(newState['agent-details'].description).toBe('Existing Description');
    });
  });

  describe('validateGeneral temperature branches', () => {
    const base = {
      name: 'Valid',
      description: 'Desc',
      systemPrompt: 'Prompt',
      llmProvider: 'openai',
      llmModel: 'gpt-4',
      quickPrompts: [],
    };

    it('requires temperature when empty string', () => {
      const errors = validateGeneral({ ...base, temperature: '' });
      expect(errors.temperature).toBe('agent-validation:temperatureRequired');
    });

    it('requires temperature when null', () => {
      const errors = validateGeneral({ ...base, temperature: null });
      expect(errors.temperature).toBe('agent-validation:temperatureRequired');
    });

    it('requires temperature when undefined', () => {
      const errors = validateGeneral({ ...base, temperature: undefined });
      expect(errors.temperature).toBe('agent-validation:temperatureRequired');
    });

    it('rejects temperature out of [0,1] range', () => {
      expect(validateGeneral({ ...base, temperature: 2 }).temperature).toBe(
        'agent-validation:temperatureRange'
      );
      expect(validateGeneral({ ...base, temperature: -1 }).temperature).toBe(
        'agent-validation:temperatureRange'
      );
      expect(validateGeneral({ ...base, temperature: 'abc' }).temperature).toBe(
        'agent-validation:temperatureRange'
      );
    });

    it('accepts boundary temperatures', () => {
      expect(validateGeneral({ ...base, temperature: 0 }).temperature).toBeUndefined();
      expect(validateGeneral({ ...base, temperature: 1 }).temperature).toBeUndefined();
    });

    it('uses default translate fallback (identity) when t omitted', () => {
      const errors = validateGeneral({});
      expect(errors.name).toBe('agent-validation:agentNameRequired');
    });

    it('uses default translate for validateVectorDatabase', () => {
      expect(validateVectorDatabase({}).vectorDbIds).toBe('agent-validation:vectorDbRequired');
    });
  });

  describe('buildAgentPayload coverage branches', () => {
    it('defaults temperature when undefined', () => {
      const payload = buildAgentPayload({
        'agent-details': {
          name: 'A',
          description: 'D',
          systemPrompt: 'S',
          llmProvider: 'p',
          llmModel: 'm',
          quickPrompts: [],
        },
        tools: { categoryConfigurations: {} },
        vector: { vectorDbIds: [], collectionIds: [] },
      });
      expect(payload.config.temperature).toBe(DEFAULT_TEMPERATURE);
      expect(payload.config.vector_search_enabled).toBe(false);
      expect(payload.config.is_rag).toBe(false);
      expect(payload.config.goal).toBe('');
      expect(payload.config.handoff).toBe('');
    });

    it('parses string temperature and reads configurations', () => {
      const payload = buildAgentPayload({
        'agent-details': {
          name: 'A',
          description: 'D',
          systemPrompt: 'S',
          llmProvider: 'p',
          llmModel: 'm',
          temperature: '0.4',
          quickPrompts: [],
        },
        tools: { categoryConfigurations: {} },
        vector: { vectorDbIds: ['db'], collectionIds: [] },
        configurations: { goal: 'g', handoff: 'h', escalationContact: 'e' },
      });
      expect(payload.config.temperature).toBe(0.4);
      expect(payload.config.goal).toBe('g');
      expect(payload.config.handoff).toBe('h');
      expect(payload.config.escalationContact).toBe('e');
      expect(payload.database_ids).toEqual(['db']);
    });
  });

  describe('buildAgentUpdatePayload coverage branches', () => {
    it('produces empty defaults from an empty state object', () => {
      const payload = buildAgentUpdatePayload({});
      expect(payload.name).toBe('');
      expect(payload.description).toBe('');
      expect(payload.provider).toBe('');
      expect(payload.model).toBe('');
      expect(payload.config.system_prompt).toBe('');
      expect(payload.config.temperature).toBe(DEFAULT_TEMPERATURE);
      expect(payload.config.allowed_tools).toEqual([]);
      expect(payload.database_ids).toEqual([]);
      expect(payload.vectordb_collections).toEqual([]);
      expect(payload.category_configurations).toEqual({});
    });

    it('parses string temperature on update', () => {
      const payload = buildAgentUpdatePayload({
        'agent-details': { temperature: '0.9' },
      });
      expect(payload.config.temperature).toBe(0.9);
    });
  });

  describe('mapApiToWizardState coverage branches', () => {
    it('reads database_ids array directly', () => {
      const ws = mapApiToWizardState({ database_ids: ['x', 'y'] });
      expect(ws.vector.vectorDbIds).toEqual(['x', 'y']);
      expect(ws.vector.enableKnowledge).toBe(true);
      expect(ws.vector.primaryDataSource).toBe('vector');
    });

    it('falls back to agent-level vector_search_enabled and is_rag', () => {
      const ws = mapApiToWizardState({
        vector_search_enabled: true,
        is_rag: true,
        config: {},
      });
      expect(ws['agent-details'].vectorSearchEnabled).toBe(true);
      expect(ws['agent-details'].isRag).toBe(true);
    });

    it('reads category_configurations from config fallback', () => {
      const ws = mapApiToWizardState({
        config: { category_configurations: { c: { selectedToolIds: ['t'] } } },
      });
      expect(ws.tools.categoryConfigurations).toEqual({ c: { selectedToolIds: ['t'] } });
    });

    it('defaults enableTools/category/useCase when missing', () => {
      const ws = mapApiToWizardState({});
      expect(ws.configurations.enableTools).toBe(true);
      expect(ws['agent-details'].category).toBe('recruitment');
      expect(ws['agent-details'].useCase).toBe('cv_processing');
      expect(ws.vector.enableKnowledge).toBe(false);
      expect(ws.vector.primaryDataSource).toBe('none');
    });

    it('respects explicit config temperature of zero', () => {
      const ws = mapApiToWizardState({ config: { temperature: 0 } });
      expect(ws['agent-details'].temperature).toBe(0);
    });
  });

  describe('WIZARD_STEPS validators', () => {
    it('agent-details step validate proxies to validateGeneral', () => {
      const step = WIZARD_STEPS.find((s) => s.id === 'agent-details');
      const errors = step.validate({}, (k) => k);
      expect(errors.name).toBe('agent-validation:agentNameRequired');
    });

    it('vector step validate runs validateVectorDatabase when ids present', () => {
      const step = WIZARD_STEPS.find((s) => s.id === 'vector');
      expect(step.validate({ vectorDbIds: ['db'] }, (k) => k)).toEqual({});
    });
  });

  describe('Vector Database Step Validation', () => {
    it('should allow empty vectorDbIds in optional step', () => {
      const vectorStep = WIZARD_STEPS.find((step) => step.id === 'vector');
      const errors = vectorStep.validate({ vectorDbIds: [] });

      expect(errors).toEqual({});
    });

    it('should validate when vectorDbIds has values', () => {
      const vectorStep = WIZARD_STEPS.find((step) => step.id === 'vector');
      const errors = vectorStep.validate({ vectorDbIds: ['db-1'] });

      expect(errors).toEqual({});
    });

    it('should handle undefined vectorDbIds', () => {
      const vectorStep = WIZARD_STEPS.find((step) => step.id === 'vector');
      const errors = vectorStep.validate({});

      expect(errors).toEqual({});
    });
  });
});
