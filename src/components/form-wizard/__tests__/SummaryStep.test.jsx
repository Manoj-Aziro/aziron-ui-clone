import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SummaryStep } from '../SummaryStep';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      const dictionary = {
        reviewConfiguration: 'Review configuration',
        confirmSection: 'Confirm every section looks right before launching this agent.',
        cardAgentDetailsTitle: 'Agent details',
        cardAgentName: 'Agent name',
        cardDescription: 'Description',
        cardModel: 'Model',
        cardSystemInstructions: 'System instructions',
        fallbackAddName: 'Add a name in Agent Details.',
        fallbackNoDescription: 'No description yet.',
        fallbackLlmNotConfigured: 'LLM not configured.',
        fallbackSystemPromptMissing: 'System prompt missing.',
        cardKnowledgeTitle: 'Knowledge & vectors',
        cardKnowledgeAccess: 'Knowledge access',
        cardPrimaryDataSource: 'Primary data source',
        cardVectorDatabase: 'Vector database',
        cardCollections: 'Collections',
        cardKnowledgeNotes: 'Knowledge notes',
        fallbackNoDatabaseConnected: 'No database connected',
        fallbackDatabaseConnected: '{{count}} database connected',
        fallbackDatabaseConnectedPlural: '{{count}} databases connected',
        fallbackCollectionsSelected: '{{count}} collection selected',
        fallbackCollectionsSelectedPlural: '{{count}} collections selected',
        fallbackCollectionsAvailable: 'Collections available but none selected',
        fallbackNoCollections: 'Database has no collections',
        fallbackNoGuardrails: 'No guardrails captured.',
        dataSourceKnowledgeBase: 'Knowledge Base',
        dataSourceNone: 'None',
        cardToolsTitle: 'Tools',
        cardToolsNoTools: 'No tool categories configured. Add tools to unlock agent actions.',
        cardToolEnabled: 'tool enabled',
        cardToolsEnabled: 'tools enabled',
        cardNoConfiguration: 'No configuration details provided.',
        booleanEnabled: 'Enabled',
        booleanDisabled: 'Disabled',
        fallbackNotConfigured: 'Not configured',
        fallbackEnableKnowledge: 'Enable knowledge once Agent Details are complete.',
        fallbackNotProvided: 'Not provided',
        cardSelectedTools: 'Selected tools',
      };

      if (key === 'fallbackDatabaseConnected' && options?.count === 1) {
        return '1 database connected';
      }
      if (key === 'fallbackDatabaseConnectedPlural') {
        return `${options?.count ?? 0} databases connected`;
      }
      if (key === 'fallbackCollectionsSelected' && options?.count === 1) {
        return '1 collection selected';
      }
      if (key === 'fallbackCollectionsSelectedPlural') {
        return `${options?.count ?? 0} collections selected`;
      }

      return dictionary[key] ?? options.defaultValue ?? key;
    },
  }),
}));

describe('SummaryStep', () => {
  const defaultWizardState = {
    'agent-details': {
      name: '',
      description: '',
      systemPrompt: '',
      llmProvider: '',
      llmModel: '',
    },
    vector: {
      enableKnowledge: false,
      primaryDataSource: 'none',
      knowledgeNotes: '',
      vectorDbIds: [],
      collectionIds: [],
      databaseHasCollections: false,
    },
    tools: {
      categoryConfigurations: {},
    },
  };

  it('renders section heading and description', () => {
    render(<SummaryStep wizardState={defaultWizardState} />);

    expect(screen.getByText('Review configuration')).toBeInTheDocument();
    expect(
      screen.getByText('Confirm every section looks right before launching this agent.')
    ).toBeInTheDocument();
  });

  it('shows agent details fallbacks when values are missing', () => {
    render(<SummaryStep wizardState={defaultWizardState} />);

    expect(screen.getByText('Add a name in Agent Details.')).toBeInTheDocument();
    expect(screen.getByText('No description yet.')).toBeInTheDocument();
    expect(screen.getByText('LLM not configured.')).toBeInTheDocument();
    expect(screen.getByText('System prompt missing.')).toBeInTheDocument();
  });

  it('renders model string when provider and model are present', () => {
    const wizardState = {
      ...defaultWizardState,
      'agent-details': {
        ...defaultWizardState['agent-details'],
        name: 'Test Agent',
        llmProvider: 'openai',
        llmModel: 'gpt-4',
      },
    };

    render(<SummaryStep wizardState={wizardState} />);

    expect(screen.getByText('Test Agent')).toBeInTheDocument();
    expect(screen.getByText('openai • gpt-4')).toBeInTheDocument();
  });

  it('renders vector database and collection summaries for multi-select state', () => {
    const wizardState = {
      ...defaultWizardState,
      vector: {
        ...defaultWizardState.vector,
        vectorDbIds: ['db-1', 'db-2', 'db-3'],
        collectionIds: ['c-1', 'c-2'],
        databaseHasCollections: true,
      },
    };

    render(<SummaryStep wizardState={wizardState} />);

    expect(screen.getByText('3 databases connected')).toBeInTheDocument();
    expect(screen.getByText('2 collections selected')).toBeInTheDocument();
  });

  it('renders no-database and no-collections messages correctly', () => {
    const { rerender } = render(<SummaryStep wizardState={defaultWizardState} />);

    expect(screen.getByText('No database connected')).toBeInTheDocument();

    rerender(
      <SummaryStep
        wizardState={{
          ...defaultWizardState,
          vector: {
            ...defaultWizardState.vector,
            vectorDbIds: ['db-1'],
            collectionIds: [],
            databaseHasCollections: false,
          },
        }}
      />
    );

    expect(screen.getByText('Database has no collections')).toBeInTheDocument();
  });

  it('renders tools fallback when no categories are configured', () => {
    render(<SummaryStep wizardState={defaultWizardState} />);

    expect(
      screen.getByText('No tool categories configured. Add tools to unlock agent actions.')
    ).toBeInTheDocument();
  });

  it('renders a single collection selected and single database connected', () => {
    const wizardState = {
      ...defaultWizardState,
      vector: {
        ...defaultWizardState.vector,
        vectorDbIds: ['db-1'],
        collectionIds: ['c-1'],
        databaseHasCollections: true,
      },
    };

    render(<SummaryStep wizardState={wizardState} />);

    expect(screen.getByText('1 database connected')).toBeInTheDocument();
    expect(screen.getByText('1 collection selected')).toBeInTheDocument();
  });

  it('shows "collections available" when database has collections but none selected', () => {
    const wizardState = {
      ...defaultWizardState,
      vector: {
        ...defaultWizardState.vector,
        vectorDbIds: ['db-1'],
        collectionIds: [],
        databaseHasCollections: true,
      },
    };

    render(<SummaryStep wizardState={wizardState} />);

    expect(screen.getByText('Collections available but none selected')).toBeInTheDocument();
  });

  it('shows no-database collections fallback when no vector database selected', () => {
    render(<SummaryStep wizardState={defaultWizardState} />);

    // getVectorCollectionsSummary returns fallbackNoDatabase when no vectorDbIds.
    // Both cardVectorDatabase and cardCollections use a no-DB message; assert collections fallback text.
    expect(
      screen.getByText('Enable knowledge once Agent Details are complete.')
    ).toBeInTheDocument();
  });

  it('renders knowledge-access boolean when an agent name is present', () => {
    const wizardState = {
      ...defaultWizardState,
      'agent-details': { ...defaultWizardState['agent-details'], name: 'Named Agent' },
      vector: { ...defaultWizardState.vector, enableKnowledge: true },
    };

    render(<SummaryStep wizardState={wizardState} />);

    // formatDetailValue(true) => booleanEnabled
    expect(screen.getByText('Enabled')).toBeInTheDocument();
  });

  it('renders a populated tools category with selected tools and config values', () => {
    const wizardState = {
      ...defaultWizardState,
      tools: {
        categoryConfigurations: {
          web_scraping: {
            categoryLabel: 'Web Scraping',
            selectedToolIds: ['scrape_site', 'extract_data'],
            configValues: {
              max_depth: 3,
              allowed_domains: ['a.com', 'b.com'],
              proxy: null,
              empty_list: [],
              meta: { region: 'us' },
              blank: '   ',
            },
          },
        },
      },
    };

    render(<SummaryStep wizardState={wizardState} />);

    expect(screen.getByText('Web Scraping')).toBeInTheDocument();
    // plural tools enabled
    expect(screen.getByText(/tools enabled/)).toBeInTheDocument();
    // selectedToolIds humanized + joined
    expect(screen.getByText('Scrape Site, Extract Data')).toBeInTheDocument();
    // array joined
    expect(screen.getByText('a.com, b.com')).toBeInTheDocument();
    // number rendered
    expect(screen.getByText('3')).toBeInTheDocument();
    // object stringified
    expect(screen.getByText(/"region": "us"/)).toBeInTheDocument();
    // null and empty-array and blank-string fall back to "Not provided" (multiple)
    expect(screen.getAllByText('Not provided').length).toBeGreaterThanOrEqual(1);
  });

  it('renders a category using humanizeKey fallback and singular tool label with no config', () => {
    const wizardState = {
      ...defaultWizardState,
      tools: {
        categoryConfigurations: {
          'data-sync': {
            selectedToolIds: ['sync_all'],
            configValues: {},
          },
        },
      },
    };

    render(<SummaryStep wizardState={wizardState} />);

    // categoryLabel missing => humanizeKey('data-sync') => 'Data Sync'
    expect(screen.getByText('Data Sync')).toBeInTheDocument();
    // single selected tool => singular label
    expect(screen.getByText(/1\s+tool enabled/)).toBeInTheDocument();
    // empty configValues => no-configuration message
    expect(screen.getByText('No configuration details provided.')).toBeInTheDocument();
  });

  it('renders a category with no selected tools and zero count', () => {
    const wizardState = {
      ...defaultWizardState,
      tools: {
        categoryConfigurations: {
          empty_cat: {
            categoryLabel: 'Empty Cat',
            selectedToolIds: [],
            configValues: {},
          },
        },
      },
    };

    render(<SummaryStep wizardState={wizardState} />);

    expect(screen.getByText('Empty Cat')).toBeInTheDocument();
    expect(screen.getByText('No configuration details provided.')).toBeInTheDocument();
  });
});
