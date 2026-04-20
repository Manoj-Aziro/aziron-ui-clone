import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ApiKeysTable from '../ApiKeysTable';
import { CreateApiKeyCard } from '../CreateApiKeyCard';
import KeySection from '../KeySection';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  params: { tabName: 'api-keys', tabAction: null, tabSubAction: null },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  getProviderKeys: vi.fn(),
  createProviderKey: vi.fn(),
  updateProviderKey: vi.fn(),
  deleteProviderKey: vi.fn(),
  getAllowedProviders: vi.fn(),
  validateProviderKey: vi.fn(),
  getProviderKey: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => mocks.params,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/services/apiService', () => ({
  getProviderKeys: (...args) => mocks.getProviderKeys(...args),
  createProviderKey: (...args) => mocks.createProviderKey(...args),
  updateProviderKey: (...args) => mocks.updateProviderKey(...args),
  deleteProviderKey: (...args) => mocks.deleteProviderKey(...args),
  getAllowedProviders: (...args) => mocks.getAllowedProviders(...args),
  validateProviderKey: (...args) => mocks.validateProviderKey(...args),
  getProviderKey: (...args) => mocks.getProviderKey(...args),
}));

vi.mock('@tanstack/react-table', () => ({
  flexRender: (renderer, context) =>
    typeof renderer === 'function' ? renderer(context) : renderer,
  getCoreRowModel: () => ({}),
  getSortedRowModel: () => ({}),
  useReactTable: ({ data }) => ({
    getIsAllPageRowsSelected: () => false,
    toggleAllPageRowsSelected: vi.fn(),
    getHeaderGroups: () => [
      {
        id: 'h1',
        headers: [
          {
            id: 'name',
            getSize: () => 1,
            getContext: () => ({}),
            column: {
              columnDef: {
                header: 'Key Name',
                minSize: 120,
                cell: ({ row }) => row.original.key_name,
              },
              getCanSort: () => false,
              getToggleSortingHandler: () => vi.fn(),
              getIsSorted: () => false,
            },
          },
        ],
      },
    ],
    getRowModel: () => ({
      rows: data.map((row, index) => ({
        id: String(index),
        original: row,
        getVisibleCells: () => [
          {
            id: `c-${index}`,
            getContext: () => ({ row: { original: row } }),
            column: {
              getSize: () => 1,
              columnDef: { minSize: 120, cell: () => row.key_name },
            },
          },
        ],
      })),
    }),
  }),
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }) => ({
    getTotalSize: () => count * 53,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
    measureElement: vi.fn(),
  }),
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/textarea', () => ({
  Textarea: (props) => <textarea {...props} />,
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

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ children }) => <div>{children}</div>,
  SelectTrigger: ({ children }) => <button type="button">{children}</button>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectGroup: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children, ...props }) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
  SelectValue: ({ placeholder }) => <span>{placeholder || 'value'}</span>,
}));

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children }) => <span>{children}</span>,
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
  ProviderIcon: () => <span>provider-icon</span>,
}));

vi.mock('@/components/ui/sort-icons', () => ({
  ArrowDownAZIcon: () => <span>asc</span>,
  ArrowDownZAIcon: () => <span>desc</span>,
  ArrowDownUpIcon: () => <span>none</span>,
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm }) =>
    open ? <button onClick={onConfirm}>confirm-bulk</button> : null,
}));

vi.mock('../ViewApiKeyDialog', () => ({
  ViewApiKeyCard: ({ onBack }) => <button onClick={onBack}>back-from-view</button>,
}));

describe('api-key forms and table', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getProviderKeys.mockResolvedValue({
      data: { data: [{ id: 1, key_name: 'Primary', provider: 'openai' }] },
    });
    mocks.getAllowedProviders.mockResolvedValue({ data: ['openai', 'anthropic'] });
    mocks.validateProviderKey.mockResolvedValue({
      data: { success: true, models: ['gpt-4.1-mini'] },
    });
    mocks.createProviderKey.mockResolvedValue({ data: { api_key: 'sk-live-1' } });
    mocks.updateProviderKey.mockResolvedValue({ data: { updated_at: '2026-01-01T00:00:00Z' } });
    mocks.deleteProviderKey.mockResolvedValue({});
  });

  it('renders api keys table rows from provided data', () => {
    render(
      <ApiKeysTable
        apiKeys={[
          {
            id: 1,
            key_name: 'Primary',
            provider: 'openai',
            created_at: '2026-01-01',
            updated_at: '2026-01-02',
          },
        ]}
      />
    );

    expect(screen.getByText('Primary')).toBeInTheDocument();
    expect(screen.getByText('Key Name')).toBeInTheDocument();
  });

  it('validates required provider fields in edit mode submit', async () => {
    const onCreate = vi.fn();
    render(
      <CreateApiKeyCard
        apiKeyName="Existing Key"
        description=""
        provider=""
        providerApiKey=""
        onChange={vi.fn()}
        onCancel={vi.fn()}
        onCreate={onCreate}
        mode="edit"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Update API Key/i }));

    expect(screen.getByText('Provider is required.')).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('renders key section and triggers create route action', async () => {
    render(<KeySection />);

    await waitFor(() => {
      expect(mocks.getProviderKeys).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: /Create API key/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys/create', { replace: true });
  });
});
