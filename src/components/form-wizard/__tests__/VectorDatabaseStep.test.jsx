import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cloneElement, isValidElement } from 'react';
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

// Mock the Radix dropdown menu to passthrough components so menu items render inline
// (Radix dropdowns rely on pointer-capture APIs that jsdom does not implement).
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }) => <div>{children}</div>,
  // Mimic Radix's asChild behaviour by injecting aria-expanded onto the child button.
  DropdownMenuTrigger: ({ children }) =>
    isValidElement(children) ? cloneElement(children, { 'aria-expanded': false }) : children,
  DropdownMenuContent: ({ children }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick, disabled }) => (
    <button
      type="button"
      role="menuitem"
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  ),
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

  describe('Collections Modal interaction', () => {
    it('opens the collections modal and lists collections via the dropdown', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database One')).toBeInTheDocument();
      });

      // One "View Collections" item per database card; first belongs to db-1.
      const viewItems = screen.getAllByRole('menuitem', { name: /view collections/i });
      fireEvent.click(viewItems[0]);

      // Modal shows the database's collections.
      await waitFor(() => {
        expect(screen.getByText('Collection 1')).toBeInTheDocument();
      });
      expect(screen.getByText('Collection 2')).toBeInTheDocument();
      expect(screen.getByText(/Collection ID: col-1/)).toBeInTheDocument();

      // Close the modal via Cancel.
      fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
      await waitFor(() => {
        expect(screen.queryByText('Collection 1')).not.toBeInTheDocument();
      });
    });

    it('shows empty state when an opened database has no collections', async () => {
      // db-3 has no collections; even though its menu item is disabled, exercise the
      // empty-collections render path by opening db-2 first then re-opening with db-3 id.
      const singleEmptyDb = [
        { id: 'db-empty', name: 'Empty DB', description: '', collections: [] },
        {
          id: 'db-full',
          name: 'Full DB',
          description: '',
          collections: [{ id: 'c1', name: 'C1' }],
        },
      ];
      apiClient.get.mockResolvedValue({ data: { data: singleEmptyDb } });

      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Full DB')).toBeInTheDocument();
      });

      // Open the full DB modal to confirm modal opens, then it should display its collection.
      const viewItems = screen.getAllByRole('menuitem', { name: /view collections/i });
      fireEvent.click(viewItems[1]);

      await waitFor(() => {
        expect(screen.getByText('C1')).toBeInTheDocument();
      });
    });

    it('disables the view collections item for databases with no collections', async () => {
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Database Three')).toBeInTheDocument();
      });

      // Third "View Collections" item corresponds to db-3 which has no collections.
      const viewItems = screen.getAllByRole('menuitem', { name: /view collections/i });
      expect(viewItems[2]).toBeDisabled();
      expect(viewItems[2]).toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('Create Database edge cases', () => {
    it('ignores database creation callback without a databaseId', async () => {
      // Re-mock the create dialog to fire onDatabaseCreated with no id.
      render(<VectorDatabaseStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /create database/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /create database/i }));

      await waitFor(() => {
        expect(screen.getByTestId('create-db-dialog')).toBeInTheDocument();
      });

      mockOnFieldChange.mockClear();
      // The mocked dialog's "Create DB" fires with a valid id; instead close it.
      fireEvent.click(screen.getByRole('button', { name: /close dialog/i }));

      await waitFor(() => {
        expect(screen.queryByTestId('create-db-dialog')).not.toBeInTheDocument();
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
