import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ViewApiKeyCard } from '../ViewApiKeyDialog';

// ---- shared mocks ----
const mocks = vi.hoisted(() => ({
  getProviderKey: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  getProviderKey: (...args) => mocks.getProviderKey(...args),
}));

// Light-weight UI stubs so we can interact with the component directly.
vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

// Render all tab content inline so the children-receiving props are exercised.
vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children, ...props }) => <div {...props}>{children}</div>,
  TabsContent: ({ children, value, ...props }) => (
    <div data-testid={`tab-${value}`} {...props}>
      {children}
    </div>
  ),
}));

// Capture props handed to the child tab components.
const usersGroupsProps = vi.fn();
const activityLogsProps = vi.fn();

vi.mock('../UsersGroupsTab', () => ({
  UsersGroupsTab: (props) => {
    usersGroupsProps(props);
    return (
      <div data-testid="users-groups-tab">
        <span data-testid="ug-api-key-name">{props.apiKeyName ?? 'none'}</span>
        <button
          data-testid="ug-format-date"
          onClick={() => {
            // exercise the formatDate callback that ViewApiKeyCard passes down
            const result = props.formatDate('2024-01-03T23:03:00');
            screen.getByTestId('ug-format-date').setAttribute('data-result', result);
          }}
        >
          format
        </button>
        <span data-testid="ug-available-count">{props.availableUsers.length}</span>
      </div>
    );
  },
}));

vi.mock('../ActivityLogsTab', () => ({
  ActivityLogsTab: (props) => {
    activityLogsProps(props);
    return (
      <div data-testid="activity-logs-tab">
        <span data-testid="al-api-key-name">{props.apiKeyName ?? 'none'}</span>
        <span data-testid="al-logs-count">{props.activityLogs.length}</span>
        <button
          data-testid="al-sort"
          onClick={() => props.handleActivitySort('action')}
        >
          sort
        </button>
        <button
          data-testid="al-format-datetime"
          onClick={() => {
            const result = props.formatDateTime('2024-01-03T23:03:00');
            screen.getByTestId('al-format-datetime').setAttribute('data-result', result);
          }}
        >
          fmt
        </button>
      </div>
    );
  },
}));

vi.mock('lucide-react', () => ({
  ArrowLeft: (props) => <svg data-testid="arrow-left" {...props} />,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('ViewApiKeyCard', () => {
  it('renders provided apiKey details without fetching', () => {
    const apiKey = {
      key_name: 'My Production Key',
      description: 'Used for prod',
      masked_api_key: 'sk-****abcd',
      updated_at: '2024-01-03T23:03:00',
      allow_all_models: true,
    };

    render(<ViewApiKeyCard apiKey={apiKey} apiKeyName="ignored" onBack={vi.fn()} />);

    // No fetch when initialApiKey is provided
    expect(mocks.getProviderKey).not.toHaveBeenCalled();

    expect(screen.getByText('Integration Key')).toBeInTheDocument();
    // key name appears in overview section + threaded to child tab stubs
    expect(screen.getAllByText('My Production Key').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Used for prod')).toBeInTheDocument();
    expect(screen.getByText('sk-****abcd')).toBeInTheDocument();
    // allow_all_models => 'All models'
    expect(screen.getByText('All models')).toBeInTheDocument();
    // updated_at present => formatted, not 'Never'
    expect(screen.queryByText('Never')).not.toBeInTheDocument();
  });

  it('renders the Back button and invokes onBack when clicked', () => {
    const onBack = vi.fn();
    render(<ViewApiKeyCard apiKey={{ name: 'k' }} onBack={onBack} />);

    const backBtn = screen.getByRole('button', { name: /Back to API Keys/i });
    fireEvent.click(backBtn);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('omits the Back button when onBack is not provided', () => {
    render(<ViewApiKeyCard apiKey={{ name: 'k' }} />);
    expect(screen.queryByRole('button', { name: /Back to API Keys/i })).not.toBeInTheDocument();
  });

  it('falls back to placeholders when fields are missing', () => {
    render(<ViewApiKeyCard apiKey={{}} />);

    // key name placeholder
    expect(screen.getByText('—')).toBeInTheDocument();
    // masked key placeholder
    expect(screen.getByText('••••••••••••••')).toBeInTheDocument();
    // updated_at missing => 'Never'
    expect(screen.getByText('Never')).toBeInTheDocument();
    // default description (appears in CardDescription and overview section)
    expect(screen.getAllByText(/Integration Key/).length).toBeGreaterThan(0);
  });

  it('shows restricted access with allowed_models length', () => {
    render(
      <ViewApiKeyCard
        apiKey={{ name: 'k', allow_all_models: false, allowed_models: ['m1', 'm2', 'm3'] }}
      />
    );
    expect(screen.getByText('Restricted to 3 models')).toBeInTheDocument();
  });

  it('shows restricted access with "selected" when allowed_models is not an array', () => {
    render(<ViewApiKeyCard apiKey={{ name: 'k', allow_all: false }} />);
    expect(screen.getByText('Restricted to selected models')).toBeInTheDocument();
  });

  it('treats allow_all (alias) as All models', () => {
    render(<ViewApiKeyCard apiKey={{ name: 'k', allow_all: true }} />);
    expect(screen.getByText('All models')).toBeInTheDocument();
  });

  it('uses name fallback for key name when key_name is absent', () => {
    render(<ViewApiKeyCard apiKey={{ name: 'NamedKey' }} />);
    // overview section shows it; child tab stubs also receive it
    expect(screen.getAllByText('NamedKey').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('ug-api-key-name')).toHaveTextContent('NamedKey');
  });

  it('passes correct props (formatDate/formatDateTime/handlers) to child tabs', () => {
    render(<ViewApiKeyCard apiKey={{ key_name: 'KName' }} />);

    // apiKeyName threaded to both children
    expect(screen.getByTestId('ug-api-key-name')).toHaveTextContent('KName');
    expect(screen.getByTestId('al-api-key-name')).toHaveTextContent('KName');

    // MOCK_ACTIVITY_LOGS has 30 entries
    expect(screen.getByTestId('al-logs-count')).toHaveTextContent('30');

    // availableUsers = all 5 mock users (none assigned, empty search)
    expect(screen.getByTestId('ug-available-count')).toHaveTextContent('5');

    // exercise formatDate callback
    const fmtDateBtn = screen.getByTestId('ug-format-date');
    fireEvent.click(fmtDateBtn);
    expect(fmtDateBtn.getAttribute('data-result')).toMatch(/2024/);

    // exercise formatDateTime callback (returns "DD Mon YYYY HH:MM")
    const fmtDtBtn = screen.getByTestId('al-format-datetime');
    fireEvent.click(fmtDtBtn);
    expect(fmtDtBtn.getAttribute('data-result')).toMatch(/^\d{2} \w{3} \d{4} \d{2}:\d{2}$/);

    // exercise handleActivitySort (toggles sort config) - should not throw
    fireEvent.click(screen.getByTestId('al-sort'));
    fireEvent.click(screen.getByTestId('al-sort'));
  });

  it('fetches the key when no initialApiKey is provided (response.data.data shape)', async () => {
    mocks.getProviderKey.mockResolvedValue({
      data: { data: { key_name: 'Fetched Key', masked_api_key: 'sk-fetched', allow_all_models: true } },
    });

    render(<ViewApiKeyCard apiKeyName="lookup-name" />);

    // Loading indicator appears while fetching
    expect(screen.getByText('Loading latest key details…')).toBeInTheDocument();

    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalledWith('lookup-name'));
    await waitFor(() =>
      expect(screen.getAllByText('Fetched Key').length).toBeGreaterThanOrEqual(1)
    );

    expect(screen.getByText('sk-fetched')).toBeInTheDocument();
    // loading gone after settle
    await waitFor(() =>
      expect(screen.queryByText('Loading latest key details…')).not.toBeInTheDocument()
    );
  });

  it('fetches the key using response.data shape (no nested data)', async () => {
    mocks.getProviderKey.mockResolvedValue({
      data: { key_name: 'Flat Key', allow_all: false, allowed_models: ['a'] },
    });

    render(<ViewApiKeyCard apiKeyName="flat" />);

    await waitFor(() =>
      expect(screen.getAllByText('Flat Key').length).toBeGreaterThanOrEqual(1)
    );
    expect(screen.getByText('Restricted to 1 models')).toBeInTheDocument();
  });

  it('handles fetch error gracefully (sets fetchError, hides loading)', async () => {
    mocks.getProviderKey.mockRejectedValue(new Error('boom'));

    render(<ViewApiKeyCard apiKeyName="err-name" />);

    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalledWith('err-name'));
    // After error the loading message should be gone
    await waitFor(() =>
      expect(screen.queryByText('Loading latest key details…')).not.toBeInTheDocument()
    );
    // currentApiKey is {} => placeholders shown
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
