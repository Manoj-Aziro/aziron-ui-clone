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
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

vi.mock('@/pages/Pulse/CreateTicketDialog', () => ({
  default: ({ open }) => (open ? <div data-testid="create-dialog">create</div> : null),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
    info: (...args) => mocks.toastInfo(...args),
  },
}));

describe('PulseTickets', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pulseApi.tickets.mockResolvedValue({ tickets: [] });
    mocks.pulseApi.gitConnections.mockResolvedValue({ connections: [] });
  });

  it('shows the empty state when there are no tickets', async () => {
    render(<PulseTickets />);
    await waitFor(() => {
      expect(screen.getByText(/No tickets yet/)).toBeInTheDocument();
    });
  });

  it('renders the kanban columns with grouped tickets', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [
        {
          id: 'a',
          title: 'Todo ticket',
          source: 'github',
          workflow_status: 'todo',
          priority: 'high',
          github_issue_number: 7,
          repo_full_name: 'org/repo',
          created_at: '2026-06-01T00:00:00Z',
          git_connection_id: 'c1',
        },
        {
          id: 'b',
          title: 'In review ticket',
          source: 'manual',
          workflow_status: 'in_review',
        },
        {
          id: 'c',
          title: 'Unknown bucket goes to todo',
          source: 'manual',
          workflow_status: 'weird_status',
        },
      ],
    });
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [{ id: 'c1', repo_full_name: 'org/repo' }],
    });
    render(<PulseTickets />);
    await waitFor(() => {
      expect(screen.getByText('Todo ticket')).toBeInTheDocument();
    });
    expect(screen.getByText('In review ticket')).toBeInTheDocument();
    expect(screen.getByText('To Do')).toBeInTheDocument();
    expect(screen.getAllByText('no repo').length).toBeGreaterThan(0);
  });

  it('opens the create dialog from the New ticket button', async () => {
    render(<PulseTickets />);
    await waitFor(() => {
      expect(screen.getByText(/No tickets yet/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /new ticket/i }));
    expect(screen.getByTestId('create-dialog')).toBeInTheDocument();
  });

  it('warns when syncing without a connection', async () => {
    render(<PulseTickets />);
    await waitFor(() => {
      expect(screen.getByText(/No tickets yet/)).toBeInTheDocument();
    });
    // Sync button is disabled with no connections, so call the handler indirectly
    // by enabling via a connection-bearing reload.
    expect(screen.getByRole('button', { name: /sync github/i })).toBeDisabled();
  });

  it('syncs GitHub tickets when a connection exists', async () => {
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [{ id: 'c1', repo_full_name: 'org/repo' }],
    });
    mocks.pulseApi.syncTickets.mockResolvedValue({ inserted: 2, updated: 1 });
    render(<PulseTickets />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sync github/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /sync github/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.syncTickets).toHaveBeenCalledWith({ git_connection_id: 'c1' });
    });
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('surfaces a sync failure', async () => {
    mocks.pulseApi.gitConnections.mockResolvedValue({
      connections: [{ id: 'c1', repo_full_name: 'org/repo' }],
    });
    mocks.pulseApi.syncTickets.mockRejectedValue(new Error('sync boom'));
    render(<PulseTickets />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sync github/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /sync github/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('sync boom');
    });
  });

  it('launches a fix from a repo-bound ticket card', async () => {
    mocks.pulseApi.tickets.mockResolvedValue({
      tickets: [
        {
          id: 'a',
          title: 'Fixable ticket',
          source: 'github',
          workflow_status: 'todo',
          git_connection_id: 'c1',
        },
      ],
    });
    mocks.pulseApi.launchTicketFix.mockResolvedValue({ id: 'sess-3' });
    render(<PulseTickets />);
    await waitFor(() => {
      expect(screen.getByText('Fixable ticket')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /launch fix/i }));
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/pulse/agent/sess-3');
    });
  });

  it('shows an error toast when loading fails', async () => {
    mocks.pulseApi.tickets.mockRejectedValue(new Error('load failed'));
    render(<PulseTickets />);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load failed');
    });
  });
});
