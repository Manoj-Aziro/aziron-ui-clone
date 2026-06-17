import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseTickets from '../PulseTickets';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  pulseApi: {
    tickets: vi.fn(),
    gitConnections: vi.fn(),
    syncTickets: vi.fn(),
    launchTicketFix: vi.fn(),
  },
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@/services/pulseApiService', () => ({ pulseApi: mocks.pulseApi }));

vi.mock('sonner', () => ({ toast: mocks.toast }));

vi.mock('@/lib/pulse/format', () => ({
  relativeTime: (value) => `rel:${value}`,
}));

// Light, testable stub for the Radix Select so we can drive onValueChange.
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }) => (
    <div data-testid="sync-select" data-value={value || ''}>
      <button type="button" onClick={() => onValueChange('conn-2')}>
        select-conn-2
      </button>
      {children}
    </div>
  ),
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ value, children }) => (
    <div data-testid={`select-item-${value}`}>{children}</div>
  ),
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectValue: ({ placeholder }) => <span>{placeholder}</span>,
}));

// Stub CreateTicketDialog to expose open state + callbacks.
vi.mock('@/pages/Pulse/CreateTicketDialog', () => ({
  default: ({ open, onOpenChange, connections, onCreated }) => (
    <div data-testid="create-dialog" data-open={open ? 'true' : 'false'}>
      <span data-testid="dialog-conn-count">{(connections || []).length}</span>
      <button type="button" onClick={() => onOpenChange(false)}>
        dialog-close
      </button>
      <button type="button" onClick={() => onCreated()}>
        dialog-created
      </button>
    </div>
  ),
}));

const makeTicket = (overrides = {}) => ({
  id: 't-1',
  source: 'github',
  title: 'Crash on save',
  workflow_status: 'todo',
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pulseApi.tickets.mockResolvedValue({ tickets: [] });
  mocks.pulseApi.gitConnections.mockResolvedValue({ connections: [] });
  mocks.pulseApi.syncTickets.mockResolvedValue({ inserted: 0, updated: 0 });
  mocks.pulseApi.launchTicketFix.mockResolvedValue({ id: 'sess-1' });
});

describe('PulseTickets', () => {
  it('shows loading then empty state when there are no tickets', async () => {
    render(<PulseTickets />);
    expect(screen.getByText('Loading tickets…')).toBeInTheDocument();

    await waitFor(() =>
      expect(
        screen.getByText('No tickets yet — create one or sync a linked GitHub repo.')
      ).toBeInTheDocument()
    );
    expect(mocks.pulseApi.tickets).toHaveBeenCalledWith({ limit: 200 });
    expect(mocks.pulseApi.gitConnections).toHaveBeenCalled();
    expect(screen.queryByTestId('sync-select')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sync GitHub/i })).toBeDisabled();
  });

  it('shows a toast error when loading fails', async () => {
    mocks.pulseApi.tickets.mockRejectedValueOnce(new Error('boom load'));
    render(<PulseTickets />);
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('boom load'));
  });

  it('uses fallback message when load error has no message', async () => {
    mocks.pulseApi.tickets.mockRejectedValueOnce({});
    render(<PulseTickets />);
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('Failed to load tickets')
    );
  });

  it('renders tickets grouped into columns with counts', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [
        makeTicket({ id: 'a', workflow_status: 'todo', title: 'Todo one' }),
        makeTicket({ id: 'b', workflow_status: 'in_progress', title: 'Progress one' }),
        makeTicket({ id: 'c', workflow_status: 'done', title: 'Done one' }),
        makeTicket({ id: 'd', workflow_status: 'mystery', title: 'Fallback one' }),
      ],
    });
    render(<PulseTickets />);

    await waitFor(() => expect(screen.getByText('Todo one')).toBeInTheDocument());
    expect(screen.getByText('Progress one')).toBeInTheDocument();
    expect(screen.getByText('Done one')).toBeInTheDocument();
    expect(screen.getByText('Fallback one')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('renders rich ticket card fields and relativeTime', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [
        makeTicket({
          id: 'rich',
          title: 'Rich ticket',
          priority: 'high',
          github_issue_number: 42,
          repo_full_name: 'org/repo',
          created_at: '2024-01-01T00:00:00Z',
          git_connection_id: 'gc-1',
        }),
      ],
    });
    render(<PulseTickets />);

    await waitFor(() => expect(screen.getByText('Rich ticket')).toBeInTheDocument());
    expect(screen.getByText('high')).toBeInTheDocument();
    expect(screen.getByText('#42')).toBeInTheDocument();
    expect(screen.getByText('org/repo')).toBeInTheDocument();
    expect(screen.getByText('rel:2024-01-01T00:00:00Z')).toBeInTheDocument();
  });

  it('renders the "no repo" branch when ticket has no repo', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [makeTicket({ id: 'norepo', title: 'No repo ticket', repo_full_name: '' })],
    });
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByText('No repo ticket')).toBeInTheDocument());
    expect(screen.getByText('no repo')).toBeInTheDocument();
  });

  it('navigates to ticket detail when a card is opened', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [makeTicket({ id: 'open-me', title: 'Open me' })],
    });
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByText('Open me')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Open me'));
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/tickets/open-me');
  });

  it('disables Launch fix without a git connection and enables it with one', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [
        makeTicket({ id: 'bound', title: 'Bound', git_connection_id: 'gc-1' }),
        makeTicket({ id: 'unbound', title: 'Unbound' }),
      ],
    });
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByText('Bound')).toBeInTheDocument());

    const launchButtons = screen.getAllByRole('button', { name: /Launch fix/i });
    expect(launchButtons).toHaveLength(2);
    const enabled = launchButtons.filter((b) => !b.disabled);
    const disabled = launchButtons.filter((b) => b.disabled);
    expect(enabled).toHaveLength(1);
    expect(disabled).toHaveLength(1);
  });

  it('launches a fix, toasts success, and navigates to the agent session', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [makeTicket({ id: 'launch-me', title: 'Launch me', git_connection_id: 'gc-1' })],
    });
    mocks.pulseApi.launchTicketFix.mockResolvedValue({ id: 'sess-99' });
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByText('Launch me')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Launch fix/i }));

    await waitFor(() =>
      expect(mocks.pulseApi.launchTicketFix).toHaveBeenCalledWith('launch-me', {})
    );
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Agent session started')
    );
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/agent/sess-99');
  });

  it('shows error toast when launch fails', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [makeTicket({ id: 'fail', title: 'Fail launch', git_connection_id: 'gc-1' })],
    });
    mocks.pulseApi.launchTicketFix.mockRejectedValueOnce(new Error('launch boom'));
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByText('Fail launch')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Launch fix/i }));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('launch boom'));
  });

  it('shows fallback error message when launch error has no message', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [makeTicket({ id: 'fail2', title: 'Fail launch 2', git_connection_id: 'gc-1' })],
    });
    mocks.pulseApi.launchTicketFix.mockRejectedValueOnce({});
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByText('Fail launch 2')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Launch fix/i }));
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('Failed to launch fix')
    );
  });

  it('disables sync when there are no connections', async () => {
    render(<PulseTickets />);
    await waitFor(() =>
      expect(
        screen.getByText('No tickets yet — create one or sync a linked GitHub repo.')
      ).toBeInTheDocument()
    );
    expect(screen.getByRole('button', { name: /Sync GitHub/i })).toBeDisabled();
  });

  it('renders connection Select and syncs the default connection', async () => {
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [
        { id: 'conn-1', repo_full_name: 'org/first' },
        { id: 'conn-2', repo_full_name: 'org/second' },
      ],
    });
    mocks.pulseApi.syncTickets.mockResolvedValue({ inserted: 3, updated: 2 });
    render(<PulseTickets />);

    await waitFor(() => expect(screen.getByTestId('sync-select')).toBeInTheDocument());
    expect(screen.getByTestId('select-item-conn-1')).toHaveTextContent('org/first');
    expect(screen.getByTestId('select-item-conn-2')).toHaveTextContent('org/second');

    fireEvent.click(screen.getByRole('button', { name: /Sync GitHub/i }));

    await waitFor(() =>
      expect(mocks.pulseApi.syncTickets).toHaveBeenCalledWith({ git_connection_id: 'conn-1' })
    );
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Synced — 3 new, 2 updated.')
    );
    expect(mocks.pulseApi.tickets).toHaveBeenCalledTimes(2);
  });

  it('uses the explicitly selected connection id when syncing', async () => {
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [
        { id: 'conn-1', repo_full_name: 'org/first' },
        { id: 'conn-2', repo_full_name: 'org/second' },
      ],
    });
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByTestId('sync-select')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /select-conn-2/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sync GitHub/i }));

    await waitFor(() =>
      expect(mocks.pulseApi.syncTickets).toHaveBeenCalledWith({ git_connection_id: 'conn-2' })
    );
  });

  it('uses fallback sync counts when response omits them', async () => {
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [{ id: 'conn-1', repo_full_name: 'org/first' }],
    });
    mocks.pulseApi.syncTickets.mockResolvedValue({});
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByTestId('sync-select')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Sync GitHub/i }));
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Synced — 0 new, 0 updated.')
    );
  });

  it('shows error toast when sync fails', async () => {
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [{ id: 'conn-1', repo_full_name: 'org/first' }],
    });
    mocks.pulseApi.syncTickets.mockRejectedValueOnce(new Error('sync boom'));
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByTestId('sync-select')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Sync GitHub/i }));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('sync boom'));
  });

  it('shows fallback error message when sync error has no message', async () => {
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [{ id: 'conn-1', repo_full_name: 'org/first' }],
    });
    mocks.pulseApi.syncTickets.mockRejectedValueOnce({});
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByTestId('sync-select')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Sync GitHub/i }));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Sync failed'));
  });

  it('opens the create dialog and reloads after a ticket is created', async () => {
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [{ id: 'conn-1', repo_full_name: 'org/first' }],
    });
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByTestId('create-dialog')).toBeInTheDocument());
    expect(screen.getByTestId('create-dialog')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('dialog-conn-count')).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('button', { name: /New ticket/i }));
    expect(screen.getByTestId('create-dialog')).toHaveAttribute('data-open', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'dialog-created' }));
    expect(screen.getByTestId('create-dialog')).toHaveAttribute('data-open', 'false');
    await waitFor(() => expect(mocks.pulseApi.tickets).toHaveBeenCalledTimes(2));
  });

  it('closes the create dialog via onOpenChange', async () => {
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByTestId('create-dialog')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /New ticket/i }));
    expect(screen.getByTestId('create-dialog')).toHaveAttribute('data-open', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'dialog-close' }));
    expect(screen.getByTestId('create-dialog')).toHaveAttribute('data-open', 'false');
  });

  it('renders the launching spinner state while a fix is in flight', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [makeTicket({ id: 'spin', title: 'Spinner', git_connection_id: 'gc-1' })],
    });
    let resolveLaunch;
    mocks.pulseApi.launchTicketFix.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLaunch = resolve;
        })
    );
    render(<PulseTickets />);
    await waitFor(() => expect(screen.getByText('Spinner')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Launch fix/i }));
    await waitFor(() => expect(screen.getByText('Starting…')).toBeInTheDocument());

    resolveLaunch({ id: 'sess-spin' });
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/pulse/agent/sess-spin')
    );
  });
});
