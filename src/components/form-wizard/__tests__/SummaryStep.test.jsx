import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SummaryStep } from '../SummaryStep';

describe('SummaryStep', () => {
  const defaultProps = {
    values: {},
    errors: {},
    showValidation: false,
    onFieldChange: () => {},
    wizardState: {
      'agent-details': {
        name: '',
        description: '',
        systemPrompt: '',
        llmProvider: '',
        llmModel: '',
        vectorSearchEnabled: false,
        isRag: false,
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
    },
  };

  describe('Agent Details Section', () => {
    it('should display agent name', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          'agent-details': {
            ...defaultProps.wizardState['agent-details'],
            name: 'Test Agent',
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Test Agent')).toBeInTheDocument();
    });

    it('should display fallback for empty agent name', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(screen.getByText('Add a name in Agent Details.')).toBeInTheDocument();
    });

    it('should display agent description', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          'agent-details': {
            ...defaultProps.wizardState['agent-details'],
            description: 'This is a test agent for recruitment',
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('This is a test agent for recruitment')).toBeInTheDocument();
    });

    it('should display fallback for empty description', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(screen.getByText('No description yet.')).toBeInTheDocument();
    });

    it('should format and display model information', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          'agent-details': {
            ...defaultProps.wizardState['agent-details'],
            llmProvider: 'openai',
            llmModel: 'gpt-4',
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('openai • gpt-4')).toBeInTheDocument();
    });

    it('should display fallback for missing model', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(screen.getByText('LLM not configured.')).toBeInTheDocument();
    });

    it('should display system prompt', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          'agent-details': {
            ...defaultProps.wizardState['agent-details'],
            systemPrompt: 'You are a helpful assistant',
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('You are a helpful assistant')).toBeInTheDocument();
    });

    it('should display fallback for empty system prompt', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(screen.getByText('System prompt missing.')).toBeInTheDocument();
    });
  });

  describe('Knowledge & Vectors Section', () => {
    it('should display "No database connected" when no databases selected', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(screen.getAllByText('No database connected')).toHaveLength(2); // Label and Collections
    });

    it('should display single database connected', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: ['db-1'],
            collectionIds: [],
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('1 database connected')).toBeInTheDocument();
    });

    it('should display multiple databases connected', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: ['db-1', 'db-2', 'db-3'],
            collectionIds: [],
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('3 databases connected')).toBeInTheDocument();
    });

    it('should display collections count when collections selected', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: ['db-1', 'db-2'],
            collectionIds: ['col-1', 'col-2', 'col-3'],
            databaseHasCollections: true,
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('3 collections selected')).toBeInTheDocument();
    });

    it('should display single collection correctly', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: ['db-1'],
            collectionIds: ['col-1'],
            databaseHasCollections: true,
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('1 collection selected')).toBeInTheDocument();
    });

    it('should display message when database has no collections', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: ['db-1'],
            collectionIds: [],
            databaseHasCollections: false,
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Database has no collections')).toBeInTheDocument();
    });

    it('should display message when collections available but none selected', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: ['db-1'],
            collectionIds: [],
            databaseHasCollections: true,
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Collections available but none selected')).toBeInTheDocument();
    });

    it('should display primary data source', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            primaryDataSource: 'knowledge-base',
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Knowledge Base')).toBeInTheDocument();
    });

    it('should display knowledge notes', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            knowledgeNotes: 'These are important knowledge notes',
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('These are important knowledge notes')).toBeInTheDocument();
    });

    it('should display fallback for empty knowledge notes', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(screen.getByText('No guardrails captured.')).toBeInTheDocument();
    });
  });

  describe('Tool Configurations Section', () => {
    it('should display message when no tools configured', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(
        screen.getByText('No tool categories configured. Add tools to unlock agent actions.')
      ).toBeInTheDocument();
    });

    it('should display tool category with selected tools', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              'web-scraping': {
                categoryLabel: 'Web Scraping',
                selectedToolIds: ['scrape-website', 'scrape-api'],
                configValues: {},
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      expect(screen.getByText('2 tools enabled')).toBeInTheDocument();
    });

    it('should display single tool correctly', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              'web-scraping': {
                categoryLabel: 'Web Scraping',
                selectedToolIds: ['scrape-website'],
                configValues: {},
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('1 tool enabled')).toBeInTheDocument();
    });

    it('should display humanized tool names', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              'web-scraping': {
                categoryLabel: 'Web Scraping',
                selectedToolIds: ['scrape-website', 'scrape-api'],
                configValues: {},
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Scrape Website, Scrape Api')).toBeInTheDocument();
    });

    it('should display configuration values', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              postgres: {
                categoryLabel: 'PostgreSQL',
                selectedToolIds: ['query-db'],
                configValues: {
                  host: 'localhost',
                  port: 5432,
                  database: 'testdb',
                },
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('localhost')).toBeInTheDocument();
      expect(screen.getByText('5432')).toBeInTheDocument();
      expect(screen.getByText('testdb')).toBeInTheDocument();
    });

    it('should display fallback for missing configuration values', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              'web-scraping': {
                categoryLabel: 'Web Scraping',
                selectedToolIds: ['scrape-website'],
                configValues: {},
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('No configuration details provided.')).toBeInTheDocument();
    });

    it('should display multiple tool categories', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              'web-scraping': {
                categoryLabel: 'Web Scraping',
                selectedToolIds: ['scrape-website'],
                configValues: {},
              },
              'data-processing': {
                categoryLabel: 'Data Processing',
                selectedToolIds: ['process-csv', 'process-json'],
                configValues: {},
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      expect(screen.getByText('Data Processing')).toBeInTheDocument();
      expect(screen.getByText('1 tool enabled')).toBeInTheDocument();
      expect(screen.getByText('2 tools enabled')).toBeInTheDocument();
    });

    it('should humanize category names when categoryLabel not provided', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              'web-scraping': {
                selectedToolIds: ['scrape-website'],
                configValues: {},
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Web Scraping')).toBeInTheDocument();
    });
  });

  describe('Multi-Select Vector Database Display', () => {
    it('should correctly display multiple databases and aggregated collections', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: ['db-1', 'db-2'],
            collectionIds: ['col-1', 'col-2', 'col-3', 'col-4'],
            databaseHasCollections: true,
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('2 databases connected')).toBeInTheDocument();
      expect(screen.getByText('4 collections selected')).toBeInTheDocument();
    });

    it('should handle empty vectorDbIds array correctly', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: [],
            collectionIds: [],
            databaseHasCollections: false,
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getAllByText('No database connected')).toHaveLength(2);
    });

    it('should handle multiple databases with mixed collection states', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          vector: {
            ...defaultProps.wizardState.vector,
            vectorDbIds: ['db-1', 'db-2', 'db-3'],
            collectionIds: ['col-1'], // Some collections from multiple DBs
            databaseHasCollections: true,
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('3 databases connected')).toBeInTheDocument();
      expect(screen.getByText('1 collection selected')).toBeInTheDocument();
    });
  });

  describe('Formatting Utilities', () => {
    it('should format boolean values', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              postgres: {
                categoryLabel: 'PostgreSQL',
                selectedToolIds: ['query-db'],
                configValues: {
                  ssl_enabled: true,
                },
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('Enabled')).toBeInTheDocument();
    });

    it('should handle empty arrays', () => {
      const props = {
        ...defaultProps,
        wizardState: {
          ...defaultProps.wizardState,
          tools: {
            categoryConfigurations: {
              'web-scraping': {
                categoryLabel: 'Web Scraping',
                selectedToolIds: [],
                configValues: {},
              },
            },
          },
        },
      };

      render(<SummaryStep {...props} />);
      expect(screen.getByText('0 tools enabled')).toBeInTheDocument();
    });
  });

  describe('Section Headings', () => {
    it('should display all section titles', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(screen.getByText('Review configuration')).toBeInTheDocument();
      expect(screen.getByText('Agent Details')).toBeInTheDocument();
      expect(screen.getByText('Knowledge & Vectors')).toBeInTheDocument();
      expect(screen.getByText('Tool Configurations')).toBeInTheDocument();
    });

    it('should display section description', () => {
      render(<SummaryStep {...defaultProps} />);
      expect(
        screen.getByText('Confirm every section looks right before launching this agent.')
      ).toBeInTheDocument();
    });
  });
});
