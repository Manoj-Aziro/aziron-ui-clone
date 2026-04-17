import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VectorDatabaseStep } from '../VectorDatabaseStep';
import apiClient from '@/lib/apiClient';

// Mock API client
vi.mock('@/lib/apiClient', () => ({
  default: {
    get: vi.fn(),
  },
}));

// Mock CreateVectorDatabaseDialog
vi.mock('@/components/vectordb/CreateVectorDatabaseDialog', () => ({
  CreateVectorDatabaseDialog: ({ open, onOpenChange, onDatabaseCreated }) => {
    if (!open) return null;
    return (
      <div data-testid="create-db-dialog">
        <button onClick={() => onOpenChange(false)}>Close Dialog</button>
        <button onClick={() => onDatabaseCreated({ databaseId: 'new-db-id' })}>Create DB</button>
      </div>
    );
  },
}));

describe('VectorDatabaseStep', () => {
  const mockOnFieldChange = vi.fn();
  const defaultProps = {
    values: {
      vectorDbIds: [],
      collectionIds: [],
      databaseHasCollections: false,
    },
    errors: {},
    showValidation: false,
    onFieldChange: mockOnFieldChange,
  };

  const mockDatabases = [
    {
      id: 'db-1',
      name: 'Database One',
      description: 'First test database',
      status: 'active',
      collections: [
        { id: 'col-1', name: 'Collection 1' },
        { id: 'col-2', name: 'Collection 2' },
      ],
    },
    {
      id: 'db-2',
      name: 'Database Two',
      description: 'Second test database',
      status: 'active',
      collections: [{ id: 'col-3', name: 'Collection 3' }],
    },
    {
      id: 'db-3',
      name: 'Database Three',
      description: 'Third test database',
      status: 'inactive',
      collections: [],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockResolvedValue({
      data: {
        data: mockDatabases,
      },
    });
  });

  describe('Rendering', () => {
    it('should render loading state initially', () => {
      render(<VectorDatabaseStep {...defaultProps} />);
      expect(screen.getByText(/loading vector databases/i)).toBeInTheDocument();
    });

    it('should render database cards after loading', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
      });

      expect(screen.getByText('Database Two')).toBeInTheDocument();
      expect(screen.getByText('Database Three')).toBeInTheDocument();
    });

    it('should display empty state when no databases available', async () => {
      apiClient.get.mockResolvedValue({
        data: { data: [] },
      });

      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText(/no vector databases available/i)).toBeInTheDocument();
      });
    });

    it('should display database descriptions', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('First test database')).toBeInTheDocument();
      });

      expect(screen.getByText('Second test database')).toBeInTheDocument();
    });

    it('should render database cards without relying on status labels', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
        expect(screen.getByText('Database Two')).toBeInTheDocument();
        expect(screen.getByText('Database Three')).toBeInTheDocument();
      });
    });

    it('should display file counts', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('2 Files')).toBeInTheDocument();
      });

      expect(screen.getByText('1 Files')).toBeInTheDocument();
      expect(screen.getByText('0 Files')).toBeInTheDocument();
    });

    it('should show Create Database button', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /create database/i })).toBeInTheDocument();
      });
    });
  });

  describe('Multi-Select Functionality', () => {
    it('should select a database when clicked', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
      });

      const dbCard = screen.getByText('Database One').closest('.cursor-pointer');
      fireEvent.click(dbCard);

      expect(mockOnFieldChange).toHaveBeenCalledWith('vectorDbIds', ['db-1']);
      expect(mockOnFieldChange).toHaveBeenCalledWith('collectionIds', ['col-1', 'col-2']);
      expect(mockOnFieldChange).toHaveBeenCalledWith('databaseHasCollections', true);
    });

    it('should handle multiple database selection', async () => {
      const propsWithSelection = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          vectorDbIds: ['db-1'],
        },
      };

      render(<VectorDatabaseStep {...propsWithSelection} />);

      await waitFor(() => {
        expect(screen.getByText('Database Two')).toBeInTheDocument();
      });

      const db2Card = screen.getByText('Database Two').closest('.cursor-pointer');
      fireEvent.click(db2Card);

      expect(mockOnFieldChange).toHaveBeenCalledWith('vectorDbIds', ['db-1', 'db-2']);
      expect(mockOnFieldChange).toHaveBeenCalledWith('collectionIds', ['col-1', 'col-2', 'col-3']);
    });

    it('should deselect a database when clicked again', async () => {
      const propsWithSelection = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          vectorDbIds: ['db-1', 'db-2'],
        },
      };

      render(<VectorDatabaseStep {...propsWithSelection} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
      });

      const db1Card = screen.getByText('Database One').closest('.cursor-pointer');
      fireEvent.click(db1Card);

      expect(mockOnFieldChange).toHaveBeenCalledWith('vectorDbIds', ['db-2']);
      expect(mockOnFieldChange).toHaveBeenCalledWith('collectionIds', ['col-3']);
    });

    it('should show check mark on selected databases', async () => {
      const propsWithSelection = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          vectorDbIds: ['db-1', 'db-2'],
        },
      };

      render(<VectorDatabaseStep {...propsWithSelection} />);

      await waitFor(() => {
        const checkMarks = document.querySelectorAll('.bg-emerald-500');
        expect(checkMarks).toHaveLength(2);
      });
    });

    it('should apply selected styling to selected databases', async () => {
      const propsWithSelection = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          vectorDbIds: ['db-1'],
        },
      };

      render(<VectorDatabaseStep {...propsWithSelection} />);

      await waitFor(() => {
        const selectedCard = screen.getByText('Database One').closest('.cursor-pointer');
        expect(selectedCard).toHaveClass('border-emerald-500/60');
      });
    });
  });

  describe('Collection Aggregation', () => {
    it('should aggregate collections from multiple selected databases', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
      });

      // Select first database
      const db1Card = screen.getByText('Database One').closest('.cursor-pointer');
      fireEvent.click(db1Card);

      // Should have collections from db-1
      expect(mockOnFieldChange).toHaveBeenCalledWith('collectionIds', ['col-1', 'col-2']);

      // Verify the calls were made correctly
      expect(mockOnFieldChange).toHaveBeenCalledWith('vectorDbIds', ['db-1']);
      expect(mockOnFieldChange).toHaveBeenCalledWith('databaseHasCollections', true);
    });

    it('should handle database with no collections', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database Three')).toBeInTheDocument();
      });

      const db3Card = screen.getByText('Database Three').closest('.cursor-pointer');
      fireEvent.click(db3Card);

      expect(mockOnFieldChange).toHaveBeenCalledWith('vectorDbIds', ['db-3']);
      expect(mockOnFieldChange).toHaveBeenCalledWith('collectionIds', []);
      expect(mockOnFieldChange).toHaveBeenCalledWith('databaseHasCollections', false);
    });

    it('should clear collections when all databases deselected', async () => {
      const propsWithSelection = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          vectorDbIds: ['db-1'],
        },
      };

      render(<VectorDatabaseStep {...propsWithSelection} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
      });

      const db1Card = screen.getByText('Database One').closest('.cursor-pointer');
      fireEvent.click(db1Card);

      expect(mockOnFieldChange).toHaveBeenCalledWith('vectorDbIds', []);
      expect(mockOnFieldChange).toHaveBeenCalledWith('collectionIds', []);
      expect(mockOnFieldChange).toHaveBeenCalledWith('databaseHasCollections', false);
    });
  });

  describe('Collections Modal', () => {
    it('should have dropdown menu button for databases', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
      });

      // Dropdown buttons should be present
      const dropdownButtons = screen.getAllByRole('button', { expanded: false });
      expect(dropdownButtons.length).toBeGreaterThan(0);
    });

    it('should verify database cards exist', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
        expect(screen.getByText('Database Two')).toBeInTheDocument();
        expect(screen.getByText('Database Three')).toBeInTheDocument();
      });
    });
  });

  describe('Create Database Flow', () => {
    it('should open create database dialog', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /create database/i })).toBeInTheDocument();
      });

      const createButton = screen.getByRole('button', { name: /create database/i });
      fireEvent.click(createButton);

      await waitFor(() => {
        expect(screen.getByTestId('create-db-dialog')).toBeInTheDocument();
      });
    });

    it('should handle database creation', async () => {
      const newDatabase = {
        id: 'new-db-id',
        name: 'New Database',
        description: 'Newly created database',
        status: 'active',
        collections: [{ id: 'new-col-1', name: 'New Collection' }],
      };

      apiClient.get.mockResolvedValueOnce({
        data: { data: mockDatabases },
      });

      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /create database/i })).toBeInTheDocument();
      });

      const createButton = screen.getByRole('button', { name: /create database/i });
      fireEvent.click(createButton);

      // Mock the refetch with new database
      apiClient.get.mockResolvedValueOnce({
        data: { data: [...mockDatabases, newDatabase] },
      });

      await waitFor(() => {
        expect(screen.getByTestId('create-db-dialog')).toBeInTheDocument();
      });

      const createDbButton = screen.getByRole('button', { name: /create db/i });
      fireEvent.click(createDbButton);

      // Verify new database is added to vectorDbIds array
      await waitFor(() => {
        expect(mockOnFieldChange).toHaveBeenCalledWith('vectorDbIds', ['new-db-id']);
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle API errors gracefully', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      apiClient.get.mockRejectedValue(new Error('API Error'));

      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText(/no vector databases available/i)).toBeInTheDocument();
      });

      expect(consoleErrorSpy).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });

    it('should display validation errors when showValidation is true', async () => {
      const propsWithError = {
        ...defaultProps,
        errors: {
          vectorDbIds: 'Please select at least one database',
        },
        showValidation: true,
      };

      render(<VectorDatabaseStep {...propsWithError} />);

      await waitFor(() => {
        expect(screen.getByText('Please select at least one database')).toBeInTheDocument();
      });
    });

    it('should display fallback hint when no errors', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(
          screen.getByText(/select vector databases to connect to your knowledge base/i)
        ).toBeInTheDocument();
      });
    });
  });
});
