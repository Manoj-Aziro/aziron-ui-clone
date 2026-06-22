import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ApiKeysTable from '../ApiKeysTable';

// These complementary tests use the REAL @tanstack/react-table so that the
// column header/cell render functions, sorting handlers, selection toggles and
// the getCanSort/getIsSorted branches actually execute. Only the virtualizer
// (which needs real layout) and the leaf UI primitives are stubbed so every
// row renders in jsdom.

const mocks = vi.hoisted(() => ({
  deleteProviderKey: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

// Render every row (no real virtualization in jsdom).
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }) => ({
    getTotalSize: () => count * 53,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
    measureElement: vi.fn(),
  }),
}));

// ConfirmDeleteApiKeyDialog imports the apiService; stub the service so the
// real dialog can mount when the Delete action triggers it.
vi.mock('@/services/apiService', () => ({
  deleteProviderKey: (...args) => mocks.deleteProviderKey(...args),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, onCheckedChange, ...props }) => (
    <input
      type="checkbox"
      checked={!!checked}
      aria-label={props['aria-label'] || 'checkbox'}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
    />
  ),
}));

// Real popover from Radix needs a portal/layout; stub it so the content is
// always present and the action buttons are clickable.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children, variant }) => <span data-variant={variant}>{children}</span>,
}));

vi.mock('@/components/ui/table', () => ({
  Table: ({ children, ...props }) => <table {...props}>{children}</table>,
  TableHeader: ({ children, ...props }) => <thead {...props}>{children}</thead>,
  TableBody: ({ children, ...props }) => <tbody {...props}>{children}</tbody>,
  TableRow: ({ children, ...props }) => <tr {...props}>{children}</tr>,
  TableHead: ({ children, ...props }) => <th {...props}>{children}</th>,
  TableCell: ({ children, ...props }) => <td {...props}>{children}</td>,
}));

vi.mock('@/components/icons/provider-icon', () => ({
  ProviderIcon: ({ provider }) => <span data-testid="provider-icon">{provider}</span>,
}));

vi.mock('@/components/ui/sort-icons', () => ({
  ArrowDownAZIcon: () => <span data-testid="sort-asc">asc</span>,
  ArrowDownZAIcon: () => <span data-testid="sort-desc">desc</span>,
  ArrowDownUpIcon: () => <span data-testid="sort-none">none</span>,
}));

vi.mock('lucide-react', () => ({
  MoreHorizontal: () => <span>more</span>,
  Eye: () => <span>eye</span>,
  Users: () => <span>users</span>,
  Edit: () => <span>edit</span>,
  Ban: () => <span>ban</span>,
  Trash2: () => <span>trash</span>,
  AlertTriangle: () => <span>alert</span>,
  Loader2: () => <span>loader</span>,
}));

const sampleKeys = [
  {
    id: 1,
    key_name: 'Alpha Key',
    provider: 'openai',
    masked_api_key: 'sk-***1111',
    created_at: '2026-01-05T00:00:00Z',
    updated_at: '2026-02-10T00:00:00Z',
  },
  {
    id: 2,
    key_name: 'Beta Key',
    provider: 'anthropic',
    // no masked_api_key -> exercises the fallback bullet string
    created_at: '2026-03-01T00:00:00Z',
    updated_at: '2026-01-15T00:00:00Z',
  },
];

describe('ApiKeysTable (coverage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteProviderKey.mockResolvedValue({});
  });

  it('renders headers, rows, provider icons and masked key fallback', () => {
    render(<ApiKeysTable apiKeys={sampleKeys} />);

    expect(screen.getByText('Key Name')).toBeInTheDocument();
    expect(screen.getByText('Created On')).toBeInTheDocument();
    expect(screen.getByText('Updated On')).toBeInTheDocument();
    expect(screen.getByText('Action')).toBeInTheDocument();

    expect(screen.getByText('Alpha Key')).toBeInTheDocument();
    expect(screen.getByText('Beta Key')).toBeInTheDocument();

    // masked key shown for the first row, bullet fallback for the second.
    expect(screen.getByText('sk-***1111')).toBeInTheDocument();
    expect(screen.getByText('••••••••••••••••')).toBeInTheDocument();

    // provider icons rendered per row.
    expect(screen.getAllByTestId('provider-icon')).toHaveLength(2);

    // DateCell formats dates (en-GB: "5 Jan 2026").
    expect(screen.getByText('5 Jan 2026')).toBeInTheDocument();
    expect(screen.getByText('10 Feb 2026')).toBeInTheDocument();
  });

  it('defaults to empty array when apiKeys is not an array (no data rows)', () => {
    render(<ApiKeysTable apiKeys={null} />);
    // Header still renders, no key rows.
    expect(screen.getByText('Key Name')).toBeInTheDocument();
    expect(screen.queryByText('Alpha Key')).not.toBeInTheDocument();
  });

  it('shows the unsorted icon by default and toggles asc/desc on header click', () => {
    render(<ApiKeysTable apiKeys={sampleKeys} />);

    // A sortable column starts with the "none" sort icon visible.
    expect(screen.getAllByTestId('sort-none').length).toBeGreaterThan(0);

    const keyNameHeader = screen.getByText('Key Name');

    // First click -> ascending.
    fireEvent.click(keyNameHeader);
    expect(screen.getByTestId('sort-asc')).toBeInTheDocument();

    // Second click -> descending.
    fireEvent.click(keyNameHeader);
    expect(screen.getByTestId('sort-desc')).toBeInTheDocument();
  });

  it('selects a single row and reports the selection via onSelectionChange', async () => {
    const onSelectionChange = vi.fn();
    render(<ApiKeysTable apiKeys={sampleKeys} onSelectionChange={onSelectionChange} />);

    // Initial effect fires with an empty selection.
    await waitFor(() => expect(onSelectionChange).toHaveBeenCalled());
    onSelectionChange.mockClear();

    const rowCheckboxes = screen.getAllByLabelText('Select row');
    fireEvent.click(rowCheckboxes[0]);

    await waitFor(() => {
      expect(onSelectionChange).toHaveBeenCalled();
      const lastArg = onSelectionChange.mock.calls.at(-1)[0];
      expect(lastArg).toHaveLength(1);
      expect(lastArg[0].key_name).toBe('Alpha Key');
    });
  });

  it('selects all rows via the header checkbox', async () => {
    const onSelectionChange = vi.fn();
    render(<ApiKeysTable apiKeys={sampleKeys} onSelectionChange={onSelectionChange} />);

    onSelectionChange.mockClear();
    fireEvent.click(screen.getByLabelText('Select all'));

    await waitFor(() => {
      const lastArg = onSelectionChange.mock.calls.at(-1)[0];
      expect(lastArg).toHaveLength(2);
    });
  });

  it('does not throw when selection changes without an onSelectionChange handler', () => {
    render(<ApiKeysTable apiKeys={sampleKeys} />);
    const rowCheckboxes = screen.getAllByLabelText('Select row');
    expect(() => fireEvent.click(rowCheckboxes[0])).not.toThrow();
  });

  it('resets the selection when selectionResetKey changes from zero', async () => {
    const onSelectionChange = vi.fn();
    const { rerender } = render(
      <ApiKeysTable
        apiKeys={sampleKeys}
        onSelectionChange={onSelectionChange}
        selectionResetKey={0}
      />
    );

    fireEvent.click(screen.getAllByLabelText('Select row')[0]);
    await waitFor(() => {
      expect(onSelectionChange.mock.calls.at(-1)[0]).toHaveLength(1);
    });

    onSelectionChange.mockClear();
    rerender(
      <ApiKeysTable
        apiKeys={sampleKeys}
        onSelectionChange={onSelectionChange}
        selectionResetKey={1}
      />
    );

    await waitFor(() => {
      expect(onSelectionChange.mock.calls.at(-1)[0]).toHaveLength(0);
    });
    // checkboxes should be unchecked again.
    screen.getAllByLabelText('Select row').forEach((cb) => expect(cb).not.toBeChecked());
  });

  it('renders the action menu and fires view/assign/edit/disable callbacks', () => {
    const onView = vi.fn();
    const onAssignUser = vi.fn();
    const onEdit = vi.fn();
    const onDisable = vi.fn();
    const onDelete = vi.fn();

    render(
      <ApiKeysTable
        apiKeys={[sampleKeys[0]]}
        onView={onView}
        onAssignUser={onAssignUser}
        onEdit={onEdit}
        onDisable={onDisable}
        onDelete={onDelete}
      />
    );

    fireEvent.click(screen.getByText('View'));
    expect(onView).toHaveBeenCalledWith(expect.objectContaining({ key_name: 'Alpha Key' }));

    fireEvent.click(screen.getByText('Assign User'));
    expect(onAssignUser).toHaveBeenCalledWith(expect.objectContaining({ key_name: 'Alpha Key' }));

    fireEvent.click(screen.getByText('Edit'));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ key_name: 'Alpha Key' }));

    fireEvent.click(screen.getByText('Disable'));
    expect(onDisable).toHaveBeenCalledWith(expect.objectContaining({ key_name: 'Alpha Key' }));
  });

  it('hides optional action items when their handlers are not provided', () => {
    render(<ApiKeysTable apiKeys={[sampleKeys[0]]} onView={vi.fn()} />);

    // View and Delete are always present.
    expect(screen.getByText('View')).toBeInTheDocument();
    expect(screen.getByText('Delete')).toBeInTheDocument();

    // Optional items are omitted when no handler is passed.
    expect(screen.queryByText('Assign User')).not.toBeInTheDocument();
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    expect(screen.queryByText('Disable')).not.toBeInTheDocument();
  });

  it('opens the delete confirmation dialog and confirms deletion', async () => {
    const onDelete = vi.fn();
    render(<ApiKeysTable apiKeys={[sampleKeys[0]]} onDelete={onDelete} />);

    // Open the confirm dialog.
    fireEvent.click(screen.getByText('Delete'));

    const dialog = await screen.findByTestId('dialog');
    expect(within(dialog).getByText('Delete Provider API Key?')).toBeInTheDocument();

    // Type DELETE to enable confirmation, then confirm.
    fireEvent.change(within(dialog).getByPlaceholderText('DELETE'), {
      target: { value: 'DELETE' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(mocks.deleteProviderKey).toHaveBeenCalledWith('Alpha Key');
      expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ key_name: 'Alpha Key' }));
    });
  });

  it('closes the delete dialog via cancel without calling onDelete', async () => {
    const onDelete = vi.fn();
    render(<ApiKeysTable apiKeys={[sampleKeys[0]]} onDelete={onDelete} />);

    fireEvent.click(screen.getByText('Delete'));
    const dialog = await screen.findByTestId('dialog');

    fireEvent.click(within(dialog).getByRole('button', { name: /Cancel/i }));

    await waitFor(() => {
      expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });
    expect(onDelete).not.toHaveBeenCalled();
  });
});
