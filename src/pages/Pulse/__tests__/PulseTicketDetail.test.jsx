import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseTicketDetail from '../PulseTicketDetail';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  pulseApi: {
    ticket: vi.fn(),
    updateTicket: vi.fn(),
    launchTicketFix: vi.fn(),
  },
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const renderDetail = () =>
  render(
    <MemoryRouter initialEntries={['/pulse/tickets/t1']}>
      <Routes>
        <Route path="/pulse/tickets/:ticketId" element={<PulseTicketDetail />} />
      </Routes>
    </MemoryRouter>
  );

describe('PulseTicketDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows a loading state then the ticket', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      id: 't1',
      title: 'Broken login',
      source: 'github',
      github_issue_number: 42,
      created_at: '2026-06-01T00:00:00Z',
      workflow_status: 'todo',
      body: 'Steps to reproduce',
      repo_full_name: 'org/repo',
      git_connection_id: 'c1',
      priority: 'high',
      issue_type: 'bug',
      llm_model: 'gpt-5.4',
      assignee: 'alice',
      external_status: 'open',
      html_url: 'https://github.com/org/repo/issues/42',
      fix_session_id: 'sess-1',
    });
    renderDetail();
    await waitFor(() => {
      expect(screen.getByText('Broken login')).toBeInTheDocument();
    });
    expect(screen.getByText('Steps to reproduce')).toBeInTheDocument();
    expect(screen.getByText('org/repo')).toBeInTheDocument();
  });

  it('renders the not-found state when the ticket is missing', async () => {
    mocks.pulseApi.ticket.mockResolvedValue(null);
    renderDetail();
    await waitFor(() => {
      expect(screen.getByText('Ticket not found.')).toBeInTheDocument();
    });
  });

  it('renders the empty/no-repo variant', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      id: 't1',
      title: 'No repo ticket',
      source: 'manual',
      workflow_status: 'todo',
    });
    renderDetail();
    await waitFor(() => {
      expect(screen.getByText('No repo ticket')).toBeInTheDocument();
    });
    expect(screen.getByText('No description.')).toBeInTheDocument();
    expect(screen.getByText(/Not bound/)).toBeInTheDocument();
  });

  it('shows an error toast when loading fails', async () => {
    mocks.pulseApi.ticket.mockRejectedValue(new Error('load failed'));
    renderDetail();
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load failed');
    });
  });

  it('launches a fix and navigates to the agent', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      id: 't1',
      title: 'Fixable',
      source: 'github',
      workflow_status: 'todo',
      git_connection_id: 'c1',
    });
    mocks.pulseApi.launchTicketFix.mockResolvedValue({ id: 'sess-9' });
    renderDetail();
    await waitFor(() => {
      expect(screen.getByText('Fixable')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /launch fix/i }));
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/pulse/agent/sess-9');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Agent session started');
  });

  it('surfaces a launch failure', async () => {
    mocks.pulseApi.ticket.mockResolvedValue({
      id: 't1',
      title: 'Fixable',
      source: 'github',
      workflow_status: 'todo',
      git_connection_id: 'c1',
    });
    mocks.pulseApi.launchTicketFix.mockRejectedValue(new Error('no pod'));
    renderDetail();
    await waitFor(() => {
      expect(screen.getByText('Fixable')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /launch fix/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('no pod');
    });
  });
});
