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
    // Each load fetches pending + the auto-approved ledger: 2 loads × 2 lists.
    expect(mocks.proposals).toHaveBeenCalledTimes(4);
  });

  it('fetches both the pending queue and the auto-approved ledger on load', async () => {
    render(<RuleProposalQueue />);
    await screen.findByText('mined:http · api_5xx → conn_timeout');
    expect(mocks.proposals).toHaveBeenCalledWith({ status: 'pending' });
    expect(mocks.proposals).toHaveBeenCalledWith({ status: 'auto_approved' });
  });

  it('renders auto-approved rows read-only with the full audit receipt', async () => {
    const autoProposal = {
      id: 'PROP-9',
      kind: 'topology_edge',
      status: 'auto_approved',
      payload: { service: 'mesh-gateway', depends_on: 'mesh-checkout' },
      confidence: 0.94,
      decided_at: '2026-07-21T09:00:00Z',
      decided_by: 'auto:atlas',
      result: 'topology edge added: mesh-gateway -> mesh-checkout',
      provenance: { source: 'atlas', method: 'route-contract', commit_sha: '47888fad9aaa' },
    };
    mocks.proposals.mockImplementation((params) =>
      Promise.resolve(
        params?.status === 'auto_approved'
          ? { proposals: [autoProposal] }
          : { proposals: [proposal] }
      )
    );
    render(<RuleProposalQueue />);
    await screen.findByText('mined:http · api_5xx → conn_timeout');

    fireEvent.click(screen.getByRole('tab', { name: /Auto-approved 1/ }));
    expect(screen.getByText('mesh-gateway → mesh-checkout')).toBeInTheDocument();
    expect(screen.getByText('auto-approved · atlas ≥ 0.90')).toBeInTheDocument();
    expect(screen.getByText('auto:atlas')).toBeInTheDocument();
    // The dispatch commit receipt, verbatim.
    expect(
      screen.getByText('topology edge added: mesh-gateway -> mesh-checkout')
    ).toBeInTheDocument();
    expect(screen.getByText(/atlas · route-contract · commit 47888fad9aaa/)).toBeInTheDocument();
    // Read-only: the ledger offers no decision buttons.
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('shows the honest empty-ledger copy and surfaces pending dispatch failures', async () => {
    mocks.proposals.mockImplementation((params) =>
      Promise.resolve(
        params?.status === 'auto_approved'
          ? { proposals: [] }
          : {
              proposals: [
                { ...proposal, result: 'auto-approval dispatch failed: store not durable' },
              ],
            }
      )
    );
    render(<RuleProposalQueue />);
    // A pending proposal carrying a result is a failed auto-approval dispatch —
    // it must be visible, not silently hidden.
    expect(
      await screen.findByText('auto-approval dispatch failed: store not durable')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Auto-approved 0/ }));
    expect(screen.getByText(/No auto-approved proposals\. Atlas proposals at/)).toBeInTheDocument();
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
