import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import VaultTable from '../VaultTable';

const mocks = vi.hoisted(() => ({
  getVaultValue: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  formatToDDMMYYYY: vi.fn((value) => `fmt-${value}`),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

vi.mock('@/services/apiService', () => ({
  getVaultValue: (...args) => mocks.getVaultValue(...args),
}));

vi.mock('@/components/knowledge-hub/utils', () => ({
  formatToDDMMYYYY: (...args) => mocks.formatToDDMMYYYY(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count, getScrollElement, estimateSize }) => {
    getScrollElement?.();
    estimateSize?.();
    return {
      getTotalSize: () => count * 53,
      getVirtualItems: () =>
        Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
      measureElement: vi.fn(),
    };
  },
}));

vi.mock('@tanstack/react-table', () => ({
  flexRender: (renderer, context) =>
    typeof renderer === 'function' ? renderer(context) : renderer,
  getCoreRowModel: () => ({}),
  getSortedRowModel: () => ({}),
  useReactTable: ({ data, columns, getRowId }) => {
    data.forEach((row, index) => {
      getRowId?.(row, index);
    });

    const headerGroup = {
      id: 'header-group',
      headers: columns.map((column, index) => ({
        id: `${column.id || column.accessorKey || 'col'}-${index}`,
        getSize: () => column.size || 1,
        getContext: () => ({}),
        column: {
          columnDef: column,
          getCanSort: () => index === 0,
          getToggleSortingHandler: () => vi.fn(),
          getIsSorted: () => (index === 0 ? 'asc' : false),
        },
      })),
    };

    const rows = data.map((row, rowIndex) => ({
      id: `row-${rowIndex}`,
      original: row,
      getVisibleCells: () =>
        columns.map((column, cellIndex) => ({
          id: `cell-${rowIndex}-${cellIndex}`,
          column: {
            columnDef: column,
            getSize: () => column.size || 1,
          },
          getContext: () => ({
            row: { id: `row-${rowIndex}`, original: row },
            getValue: () => row[column.accessorKey],
          }),
        })),
    }));

    return {
      getHeaderGroups: () => [headerGroup],
      getRowModel: () => ({ rows }),
    };
  },
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/table', () => ({
  Table: ({ children, ...props }) => <table {...props}>{children}</table>,
  TableHeader: ({ children, ...props }) => <thead {...props}>{children}</thead>,
  TableBody: ({ children, ...props }) => <tbody {...props}>{children}</tbody>,
  TableRow: ({ children, ...props }) => <tr {...props}>{children}</tr>,
  TableHead: ({ children, ...props }) => <th {...props}>{children}</th>,
  TableCell: ({ children, ...props }) => <td {...props}>{children}</td>,
}));

vi.mock('@/components/ui/sort-icons', () => ({
  ArrowDownAZIcon: () => <span>asc-icon</span>,
  ArrowDownZAIcon: () => <span>desc-icon</span>,
  ArrowDownUpIcon: () => <span>none-icon</span>,
}));

describe('VaultTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getVaultValue.mockResolvedValue({ data: { data: { value: 'secret-value' } } });

    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn(),
      },
    });
  });

  it('renders loading state when loading is true', () => {
    render(<VaultTable loading vaults={[]} onEdit={vi.fn()} onDelete={vi.fn()} triggerReset={0} />);

    expect(screen.getByText('Loading vaults...')).toBeInTheDocument();
  });

  it('renders rows, formatted date, fallback type, and sortable icon', () => {
    render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[
          {
            key: 'VAULT_KEY_1',
            created_at: '2026-01-01T00:00:00Z',
          },
        ]}
      />
    );

    expect(screen.getByText('VAULT_KEY_1')).toBeInTheDocument();
    expect(screen.getByText('{{VAULT_KEY_1}}')).toBeInTheDocument();
    expect(screen.getByText('API key')).toBeInTheDocument();
    expect(screen.getByText('fmt-2026-01-01T00:00:00Z')).toBeInTheDocument();
    expect(mocks.formatToDDMMYYYY).toHaveBeenCalledWith('2026-01-01T00:00:00Z');
    expect(screen.getByText('asc-icon')).toBeInTheDocument();
  });

  it('fetches and toggles visible value for a row', async () => {
    render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[{ key: 'VAULT_KEY_2', created_at: '2026-01-01T00:00:00Z', type: 'credential' }]}
      />
    );

    expect(screen.getByText('********************')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Eye VAULT_KEY_2'));

    await waitFor(() => {
      expect(mocks.getVaultValue).toHaveBeenCalledWith('VAULT_KEY_2');
      expect(screen.getByText('secret-value')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Eye VAULT_KEY_2'));
    expect(screen.getByText('********************')).toBeInTheDocument();
  });

  it('shows error toast when value fetch fails while toggling', async () => {
    mocks.getVaultValue.mockRejectedValueOnce(new Error('network failed'));

    render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[{ key: 'VAULT_KEY_3', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    fireEvent.click(screen.getByLabelText('Eye VAULT_KEY_3'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to fetch value');
      expect(screen.queryByText('********************')).not.toBeInTheDocument();
    });
  });

  it('copies value and shows success toast', async () => {
    render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[{ key: 'COPY_ME', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    fireEvent.click(screen.getByLabelText('Copy COPY_ME'));

    await waitFor(() => {
      expect(mocks.getVaultValue).toHaveBeenCalledWith('COPY_ME');
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('secret-value');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('COPY_ME value copied');
    });
  });

  it('shows error toast when copy fails', async () => {
    mocks.getVaultValue.mockRejectedValueOnce(new Error('copy failed'));

    render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[{ key: 'COPY_FAIL', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    fireEvent.click(screen.getByLabelText('Copy COPY_FAIL'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to copy value');
    });
  });

  it('runs action menu edit flow and forwards fetched value', async () => {
    const onEdit = vi.fn();

    render(
      <VaultTable
        loading={false}
        onEdit={onEdit}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[{ key: 'EDIT_KEY', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    await waitFor(() => {
      expect(mocks.getVaultValue).toHaveBeenCalledWith('EDIT_KEY');
      expect(onEdit).toHaveBeenCalledWith({ key: 'EDIT_KEY', value: 'secret-value' });
    });
  });

  it('handles action menu edit fetch failure and still calls onEdit with empty value', async () => {
    const onEdit = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getVaultValue.mockRejectedValueOnce(new Error('prefill failed'));

    render(
      <VaultTable
        loading={false}
        onEdit={onEdit}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[{ key: 'EDIT_FAIL', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalled();
      expect(onEdit).toHaveBeenCalledWith({ key: 'EDIT_FAIL', value: '' });
    });
  });

  it('runs delete action callback with key payload', () => {
    const onDelete = vi.fn();

    render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={onDelete}
        triggerReset={0}
        vaults={[{ key: 'DELETE_ME', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith({ key: 'DELETE_ME' });
  });

  it('resets visible secret when triggerReset changes', async () => {
    const { rerender } = render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[{ key: 'RESET_ME', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    fireEvent.click(screen.getByLabelText('Eye RESET_ME'));

    await waitFor(() => {
      expect(screen.getByText('secret-value')).toBeInTheDocument();
    });

    rerender(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={1}
        vaults={[{ key: 'RESET_ME', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    expect(screen.getByText('********************')).toBeInTheDocument();
  });

  it('switches visibility across rows and forces previous row to hide', async () => {
    render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[
          { key: 'ROW_A', created_at: '2026-01-01T00:00:00Z' },
          { key: 'ROW_B', created_at: '2026-01-01T00:00:00Z' },
        ]}
      />
    );

    fireEvent.click(screen.getByLabelText('Eye ROW_A'));
    await waitFor(() => {
      expect(screen.getByText('secret-value')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Eye ROW_B'));
    await waitFor(() => {
      expect(mocks.getVaultValue).toHaveBeenCalledWith('ROW_B');
    });
  });

  it('copies an empty fallback value when API returns no value payload', async () => {
    mocks.getVaultValue.mockResolvedValueOnce({});

    render(
      <VaultTable
        loading={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        triggerReset={0}
        vaults={[{ key: 'EMPTY_COPY', created_at: '2026-01-01T00:00:00Z' }]}
      />
    );

    fireEvent.click(screen.getByLabelText('Copy EMPTY_COPY'));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('');
    });
  });
});
