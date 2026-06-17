import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PulseTicketDetail from '../PulseTicketDetail';

// ---------------------------------------------------------------------------
// Hoisted mocks. We drive every branch of PulseTicketDetail:
//   - loading / load error / not-found early returns
//   - full header + sidebar render with all optional fields present and absent
//   - status change (success + error) via the Select onValueChange
//   - launch fix (success -> navigate, error -> toast, disabled gating)
//   - source link / view-agent link conditionals
//   - load() re-running when the route ticketId changes
// We stub the custom Popover-based Select so its items render eagerly and the
// onValueChange handler is exercised without driving the Popover open/close.
// ---------------------------------------------------------------------------
const mocks = vi.hoisted(() => ({
  pulseApi: {
    ticket: vi.fn(),
    updateTicket: vi.fn(),
    launchTicketFix: vi.fn(),
  },
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

// relativeTime is deterministic-mocked so the "created_at" meta chip is stable.
vi.mock('@/lib/pulse/format', () => ({
  relativeTime: (value) => (value ? `rel:${value}` : ''),
}));

// Spy navigate while keeping MemoryRouter / Routes / Link real.
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

// Light Select stub: renders each option as a clickable button so we can fire
// onValueChange directly without exercising the Popover lifecycle.
vi.mock('@/components/ui/select', () => {
  const Ctx = { current: null };
  return {
    Select: ({ value, onValueChange, children }) => {
      Ctx.current = { value, onValueChange };
      return (
        <div data-testid="select" data-value={value}>
          {children}
        </div>
      );
    },
    SelectTrigger: ({ children }) => <div data-testid="select-trigger">{children}</div>,
    SelectValue: () => <span data-testid="select-value">{Ctx.current?.value}</span>,
    SelectContent: ({ children }) => <div data-testid="select-content">{children}</div>,
    SelectItem: ({ value, children }) => (
      <button
        type="button"
        data-testid={`select-item-${value}`}
        onClick={() => Ctx.current?.onValueChange?.(value)}
      >
        {children}
      </button>
    ),
  };
});

const baseTicket = {
  id: 'tk1',
  title: 'Fix the login bug',
  source: 'github',
  workflow_status: 'todo',
};

function renderDetail(ticketId = 'tk1') {
  return render(
    <MemoryRouter initialEntries={[`/pulse/tickets/${ticketId}`]}>
      <Routes>
        <Route path="/pulse/tickets/:ticketId" element={<PulseTicketDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PulseTicketDetail', () => {
  it('shows the loading state before the ticket resolves', () => {
    let resolve;
    mocks.pulseApi.ticket.mockReturnValue(new Promise((r) => (resolve = r)));
    renderDetail();
    expect(screen.getByText('Loading ticket…')).toBeInTheDocument();
    // Resolve to avoid an unhandled promise after the test ends.
    resolve(baseTicket);
  });

  it('renders not-found when the ticket resolves to null', async () => {
    mocks.pulseApi.ticket.mockResolvedValue(null);
    renderDetail();
    expect(await screen.findByText('Ticket not found.')).toBeInTheDocument();
    expect(mocks.pulseApi.ticket).toHaveBeenCalledWith('tk1');
  });

  it('toasts and shows not-found when loading fails', async () => {
    mocks.pulseApi.ticket.mockRejectedValue(new Error('boom load'));
    renderDetail();
    expect(await screen.findByText('Ticket not found.')).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith('boom load');
  });

  it('falls back to a default message when load error has no message', async () => {
    mocks.pulseApi.ticket.mockRejectedValue({});
    renderDetail();
    expect(await screen.findByText('Ticket not found.')).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load ticket');
  });

  it('renders the full ticket with every optional field present', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      ...baseTicket,
      github_issue_number: 42,
      created_at: '2026-06-01T00:00:00Z',
      html_url: 'https://github.com/org/repo/issues/42',
      fix_session_id: 'sess-9',
      git_connection_id: 'conn-1',
      body: 'A detailed description',
      repo_full_name: 'org/repo',
      priority: 'P1',
      issue_type: 'bug',
      llm_model: 'opus',
      assignee: 'alice',
      external_status: 'open',
    });

    renderDetail();

    expect(await screen.findByText('Fix the login bug')).toBeInTheDocument();
    expect(screen.getByText('github')).toBeInTheDocument();
    expect(screen.getByText('· #42')).toBeInTheDocument();
    expect(screen.getByText('· rel:2026-06-01T00:00:00Z')).toBeInTheDocument();
    expect(screen.getByText('A detailed description')).toBeInTheDocument();
    expect(screen.getByText('org/repo')).toBeInTheDocument();

    // Sidebar fields.
    expect(screen.getByText('Priority')).toBeInTheDocument();
    expect(screen.getByText('P1')).toBeInTheDocument();
    expect(screen.getByText('Type')).toBeInTheDocument();
    expect(screen.getByText('bug')).toBeInTheDocument();
    expect(screen.getByText('Model')).toBeInTheDocument();
    expect(screen.getByText('opus')).toBeInTheDocument();
    expect(screen.getByText('Assignee')).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('Source status')).toBeInTheDocument();
    expect(screen.getByText('open')).toBeInTheDocument();

    // Open source link + View agent link present.
    const sourceLink = screen.getByRole('link', { name: /open source/i });
    expect(sourceLink).toHaveAttribute('href', 'https://github.com/org/repo/issues/42');
    const agentLink = screen.getByRole('link', { name: /view agent/i });
    expect(agentLink).toHaveAttribute('href', '/pulse/agent/sess-9');

    // All five status options rendered.
    ['todo', 'in_progress', 'in_review', 'done', 'blocked'].forEach((s) => {
      expect(screen.getByTestId(`select-item-${s}`)).toBeInTheDocument();
    });
    // Underscores are displayed as spaces.
    expect(screen.getByText('in progress')).toBeInTheDocument();
  });

  it('renders the minimal ticket with all optional fields absent', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({ ...baseTicket });
    renderDetail();

    expect(await screen.findByText('Fix the login bug')).toBeInTheDocument();
    // No body -> fallback text.
    expect(screen.getByText('No description.')).toBeInTheDocument();
    // No repo -> not-bound message.
    expect(screen.getByText('Not bound — required to launch a fix.')).toBeInTheDocument();
    // No source link, no view-agent link.
    expect(screen.queryByRole('link', { name: /open source/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /view agent/i })).toBeNull();
    // No optional sidebar fields.
    expect(screen.queryByText('Priority')).toBeNull();
    expect(screen.queryByText('Type')).toBeNull();
    expect(screen.queryByText('Model')).toBeNull();
    expect(screen.queryByText('Assignee')).toBeNull();
    expect(screen.queryByText('Source status')).toBeNull();
  });

  it('disables Launch fix when there is no git connection', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({ ...baseTicket });
    renderDetail();
    await screen.findByText('Fix the login bug');
    const launchBtn = screen.getByRole('button', { name: /launch fix/i });
    expect(launchBtn).toBeDisabled();
  });

  it('updates the status successfully via the Select', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({ ...baseTicket });
    mocks.pulseApi.updateTicket.mockResolvedValue({
      ...baseTicket,
      workflow_status: 'done',
      title: 'Updated title',
    });

    renderDetail();
    await screen.findByText('Fix the login bug');

    fireEvent.click(screen.getByTestId('select-item-done'));

    await waitFor(() =>
      expect(mocks.pulseApi.updateTicket).toHaveBeenCalledWith('tk1', {
        workflow_status: 'done',
      })
    );
    expect(await screen.findByText('Updated title')).toBeInTheDocument();
  });

  it('toasts when the status update fails', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({ ...baseTicket });
    mocks.pulseApi.updateTicket.mockRejectedValue(new Error('status fail'));

    renderDetail();
    await screen.findByText('Fix the login bug');

    fireEvent.click(screen.getByTestId('select-item-blocked'));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('status fail'));
  });

  it('uses the default message when status update error has no message', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({ ...baseTicket });
    mocks.pulseApi.updateTicket.mockRejectedValue({});

    renderDetail();
    await screen.findByText('Fix the login bug');

    fireEvent.click(screen.getByTestId('select-item-blocked'));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to update status')
    );
  });

  it('launches a fix and navigates to the agent session on success', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      ...baseTicket,
      git_connection_id: 'conn-1',
    });
    mocks.pulseApi.launchTicketFix.mockResolvedValue({ id: 'new-sess' });

    renderDetail();
    await screen.findByText('Fix the login bug');

    const launchBtn = screen.getByRole('button', { name: /launch fix/i });
    expect(launchBtn).toBeEnabled();
    fireEvent.click(launchBtn);

    await waitFor(() =>
      expect(mocks.pulseApi.launchTicketFix).toHaveBeenCalledWith('tk1', {})
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Agent session started');
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/agent/new-sess');
  });

  it('shows the "Starting…" label while a fix launch is in flight', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      ...baseTicket,
      git_connection_id: 'conn-1',
    });
    let resolveLaunch;
    mocks.pulseApi.launchTicketFix.mockReturnValue(new Promise((r) => (resolveLaunch = r)));

    renderDetail();
    await screen.findByText('Fix the login bug');

    fireEvent.click(screen.getByRole('button', { name: /launch fix/i }));

    expect(await screen.findByText('Starting…')).toBeInTheDocument();

    resolveLaunch({ id: 'late-sess' });
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/pulse/agent/late-sess')
    );
  });

  it('toasts when the fix launch fails and re-enables the button', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      ...baseTicket,
      git_connection_id: 'conn-1',
    });
    mocks.pulseApi.launchTicketFix.mockRejectedValue(new Error('launch fail'));

    renderDetail();
    await screen.findByText('Fix the login bug');

    fireEvent.click(screen.getByRole('button', { name: /launch fix/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('launch fail'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /launch fix/i })).toBeEnabled()
    );
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('uses the default message when fix launch error has no message', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      ...baseTicket,
      git_connection_id: 'conn-1',
    });
    mocks.pulseApi.launchTicketFix.mockRejectedValue({});

    renderDetail();
    await screen.findByText('Fix the login bug');

    fireEvent.click(screen.getByRole('button', { name: /launch fix/i }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to launch fix')
    );
  });

  it('reloads the ticket when the route ticketId changes', async () => {
    // Return a per-id title so we can prove load() re-runs when ticketId changes.
    mocks.pulseApi.ticket.mockImplementation((id) =>
      Promise.resolve({ ...baseTicket, id, title: `Ticket ${id}` })
    );

    render(
      <MemoryRouter initialEntries={['/pulse/tickets/tk1']}>
        <Routes>
          <Route path="/pulse/tickets/:ticketId" element={<PulseTicketDetail />} />
        </Routes>
        {/* Same router instance: clicking navigates the param so load() re-runs. */}
        <Link to="/pulse/tickets/tk2">go-tk2</Link>
      </MemoryRouter>
    );
    expect(await screen.findByText('Ticket tk1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'go-tk2' }));

    expect(await screen.findByText('Ticket tk2')).toBeInTheDocument();
    expect(mocks.pulseApi.ticket).toHaveBeenCalledWith('tk2');
  });

  it('renders the back link to the tickets list', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({ ...baseTicket });
    renderDetail();
    await screen.findByText('Fix the login bug');
    const links = screen.getAllByRole('link');
    expect(links.some((l) => l.getAttribute('href') === '/pulse/tickets')).toBe(true);
  });
});
