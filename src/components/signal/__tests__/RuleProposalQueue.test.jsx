import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  proposals: vi.fn(),
  refreshProposals: vi.fn(),
  approveProposal: vi.fn(),
  rejectProposal: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    proposals: (...args) => mocks.proposals(...args),
    refreshProposals: (...args) => mocks.refreshProposals(...args),
    approveProposal: (...args) => mocks.approveProposal(...args),
    rejectProposal: (...args) => mocks.rejectProposal(...args),
  },
}));

vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }));

import RuleProposalQueue from '../RuleProposalQueue';

const proposal = {
  id: 'PROP-1',
  kind: 'chain',
  payload: { name: 'mined:http', steps: ['api_5xx', 'conn_timeout'] },
  confidence: 0.78,
  provenance: {
    source: 'miner',
    method: 'prefixspan',
    commit_sha: '0123456789abcdef',
  },
};

describe('RuleProposalQueue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.proposals.mockResolvedValue({ proposals: [proposal] });
    mocks.refreshProposals.mockResolvedValue({ report: { stored: 2, deduped: 3 } });
    mocks.approveProposal.mockResolvedValue({ ...proposal, status: 'approved' });
    mocks.rejectProposal.mockResolvedValue({ ...proposal, status: 'rejected' });
  });

  it('lists pending proposals with confidence and reproducible provenance', async () => {
    render(<RuleProposalQueue />);
    expect(await screen.findByText('mined:http · api_5xx → conn_timeout')).toBeInTheDocument();
    expect(screen.getByText('78%')).toBeInTheDocument();
    expect(screen.getByText(/miner · prefixspan · commit 0123456789ab/)).toBeInTheDocument();
    expect(mocks.proposals).toHaveBeenCalledWith({ status: 'pending' });
  });

  it('refreshes discovery and reloads only real provider output', async () => {
    render(<RuleProposalQueue />);
    await screen.findByText('mined:http · api_5xx → conn_timeout');
    fireEvent.click(screen.getByRole('button', { name: /refresh discovery/i }));
    await waitFor(() => expect(mocks.refreshProposals).toHaveBeenCalled());
    await waitFor(() =>
      expect(mocks.success).toHaveBeenCalledWith('Discovery complete — 2 new, 3 unchanged')
    );
    expect(mocks.proposals).toHaveBeenCalledTimes(2);
  });

  it('ratifies or rejects through the native proposal endpoints', async () => {
    const { rerender } = render(<RuleProposalQueue />);
    await screen.findByText('mined:http · api_5xx → conn_timeout');
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(mocks.approveProposal).toHaveBeenCalledWith('PROP-1'));

    rerender(<RuleProposalQueue />);
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(mocks.rejectProposal).toHaveBeenCalledWith('PROP-1'));
  });

  it('shows honest empty and error states', async () => {
    mocks.proposals.mockResolvedValueOnce({ proposals: [] });
    const { unmount } = render(<RuleProposalQueue />);
    expect(await screen.findByText(/No pending proposals/)).toBeInTheDocument();
    unmount();

    mocks.proposals.mockRejectedValueOnce(new Error('backend unavailable'));
    render(<RuleProposalQueue />);
    expect(await screen.findByText('backend unavailable')).toBeInTheDocument();
  });
});
