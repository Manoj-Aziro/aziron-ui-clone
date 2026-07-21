// RecommendedActionCard — the block 04 pause point. Pins the four states and
// the honesty contract: a recommendation only ever comes from the server's
// recommended_action; absence is the novel state; precedent chips link to the
// prior incidents; the dossier is opt-in per action.
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import RecommendedActionCard from '../RecommendedActionCard';

const action = (overrides) => ({
  name: 'rollback',
  level: 'L3 · approval required',
  executable: true,
  available: true,
  summary: 'Revert the anchored change through its own pipeline.',
  target: 'build #143',
  ...overrides,
});

function renderCard(props) {
  return render(
    <MemoryRouter>
      <RecommendedActionCard canRespond actions={[action()]} onRunAction={vi.fn()} {...props} />
    </MemoryRouter>
  );
}

describe('RecommendedActionCard', () => {
  it('shows the NOVEL state with no recommendation', () => {
    renderCard({ recommendation: null });
    expect(screen.getByText('Never seen before — Signal waits for you')).toBeInTheDocument();
  });

  it('shows the RECOMMENDED state with a linked precedent receipt', () => {
    renderCard({
      recommendation: {
        status: 'recommended',
        action_name: 'rollback',
        eligible: [
          {
            incident_id: 'KAN-12',
            score: 0.85,
            verification_status: 'verified',
            effectiveness: 'effective',
          },
        ],
      },
    });
    expect(screen.getByText(/Recommended — seen before/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /KAN-12/ })).toHaveAttribute(
      'href',
      '/signal/incidents/KAN-12'
    );
    expect(screen.getByText('recommended')).toBeInTheDocument();
    expect(screen.getByText(/never a merge input/)).toBeInTheDocument();
  });

  it('shows the REFUSED state verbatim', () => {
    renderCard({
      recommendation: {
        status: 'none',
        reason:
          'conflicting precedents recommend different steps (a, b); refusing an ambiguous recommendation',
      },
    });
    expect(
      screen.getByText(/conflicting precedents recommend different steps/)
    ).toBeInTheDocument();
  });

  it('dispatches on approve and reveals the dossier on expand', () => {
    const onRunAction = vi.fn();
    renderCard({ recommendation: null, onRunAction });
    fireEvent.click(screen.getByRole('button', { name: /Approve & execute/ }));
    expect(onRunAction).toHaveBeenCalledWith('rollback');

    expect(screen.queryByText(/what happens if you run this/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /what happens/ }));
    expect(screen.getByText(/what happens if you run this/)).toBeInTheDocument();
  });

  it('gates to a viewer', () => {
    renderCard({ recommendation: null, canRespond: false });
    expect(screen.getByText(/requires the responder or admin role/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve & execute/ })).not.toBeInTheDocument();
  });

  it('renders auto-initiated runs distinctly in the transcript', () => {
    renderCard({
      recommendation: null,
      actions: [],
      runs: [
        {
          id: 'r1',
          name: 'rollback',
          initiator_kind: 'auto',
          by: 'auto:precedent',
          status: 'verifying',
        },
      ],
    });
    expect(
      screen.getByText(/rollback — dispatched by auto \(auto:precedent\)/)
    ).toBeInTheDocument();
    expect(screen.getByText('verifying')).toBeInTheDocument();
  });
});
