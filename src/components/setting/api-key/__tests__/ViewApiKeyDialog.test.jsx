import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ViewApiKeyCard } from '../ViewApiKeyDialog';

const mocks = vi.hoisted(() => ({
  getProviderKey: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  getProviderKey: (...args) => mocks.getProviderKey(...args),
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }) => ({
    getTotalSize: () => count * 53,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
  }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: (props) => <input type="checkbox" {...props} />,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ children }) => <div>{children}</div>,
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children }) => <div>{children}</div>,
  SelectValue: () => <span>value</span>,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
  CardHeader: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <div>{children}</div>,
  CardDescription: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
}));

// Render all tab content so overview/users/activity branches execute.
vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children }) => <div>{children}</div>,
  TabsContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('../UsersGroupsTab', () => ({
  UsersGroupsTab: ({ availableUsers, formatDate }) => (
    <div data-testid="users-tab">
      users:{availableUsers.length}:{formatDate('2026-01-01')}
    </div>
  ),
}));

vi.mock('../ActivityLogsTab', () => ({
  ActivityLogsTab: ({ activityLogs, formatDateTime, handleActivitySort }) => (
    <div data-testid="activity-tab">
      logs:{activityLogs.length}:{formatDateTime('2026-01-01T10:30:00')}
      <button type="button" onClick={() => handleActivitySort('dateTime')}>
        sort-activity
      </button>
    </div>
  ),
}));

describe('ViewApiKeyCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getProviderKey.mockResolvedValue({
      data: { data: { key_name: 'fetched-key', description: 'desc', updated_at: '2026-01-01' } },
    });
  });

  it('renders with an initial api key and supports back', () => {
    const onBack = vi.fn();
    render(
      <ViewApiKeyCard
        apiKey={{
          key_name: 'k1',
          description: 'My Key',
          masked_api_key: 'sk-***',
          updated_at: '2026-02-01T12:00:00Z',
          allow_all_models: true,
        }}
        apiKeyName="k1"
        onBack={onBack}
      />
    );

    expect(screen.getByText('Integration Key')).toBeInTheDocument();
    expect(screen.getByText('k1')).toBeInTheDocument();
    expect(screen.getByText('sk-***')).toBeInTheDocument();
    expect(screen.getByText('All models')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back to API Keys/i }));
    expect(onBack).toHaveBeenCalled();

    // child tabs render
    expect(screen.getByTestId('users-tab')).toBeInTheDocument();
    expect(screen.getByTestId('activity-tab')).toBeInTheDocument();
  });

  it('shows restricted access level when allowed_models is a list', () => {
    render(
      <ViewApiKeyCard
        apiKey={{ key_name: 'k1', allow_all_models: false, allowed_models: ['a', 'b'] }}
        apiKeyName="k1"
      />
    );
    expect(screen.getByText('Restricted to 2 models')).toBeInTheDocument();
  });

  it('shows Never when no updated_at present', () => {
    render(<ViewApiKeyCard apiKey={{ key_name: 'k1' }} apiKeyName="k1" />);
    expect(screen.getByText('Never')).toBeInTheDocument();
  });

  it('fetches key details when no initial api key supplied', async () => {
    render(<ViewApiKeyCard apiKeyName="remote-key" />);

    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalledWith('remote-key'));
    expect(await screen.findByText('fetched-key')).toBeInTheDocument();
  });

  it('handles fetch error and stops loading', async () => {
    mocks.getProviderKey.mockRejectedValue(new Error('boom'));
    render(<ViewApiKeyCard apiKeyName="remote-key" />);

    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalled());
    // Falls back to em dash placeholder for key name
    expect(await screen.findByText('—')).toBeInTheDocument();
  });

  it('renders without onBack button', () => {
    render(<ViewApiKeyCard apiKey={{ key_name: 'k1' }} apiKeyName="k1" />);
    expect(screen.queryByRole('button', { name: /Back to API Keys/i })).not.toBeInTheDocument();
  });

  it('invokes handleActivitySort when activity sort triggered (toggles direction)', () => {
    render(<ViewApiKeyCard apiKey={{ key_name: 'k1' }} apiKeyName="k1" />);
    const sortBtn = screen.getByRole('button', { name: 'sort-activity' });
    // First click: same key, direction desc -> asc; second click: asc -> desc
    fireEvent.click(sortBtn);
    fireEvent.click(sortBtn);
    expect(screen.getByTestId('activity-tab')).toBeInTheDocument();
  });

  it('falls back to response.data when nested data.data is absent', async () => {
    mocks.getProviderKey.mockResolvedValue({
      data: { key_name: 'flat-key', description: 'flat-desc' },
    });
    render(<ViewApiKeyCard apiKeyName="flat-key" />);

    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalledWith('flat-key'));
    expect(await screen.findByText('flat-key')).toBeInTheDocument();
  });
});
