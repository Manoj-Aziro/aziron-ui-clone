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

  it('M1: a warned action stays runnable and routes through the acknowledge sheet', async () => {
    const onRunAction = vi.fn().mockResolvedValue({ ok: true });
    renderCard({
      recommendation: null,
      onRunAction,
      actions: [
        action({
          available: true,
          executable: false,
          warnings: ['incident is RESOLVED — this action runs post-closure'],
        }),
      ],
    });
    // The warning is visible up front, and the button is enabled (not locked).
    expect(screen.getByText(/incident is RESOLVED/)).toBeInTheDocument();
    const reviewBtn = screen.getByRole('button', { name: /Review & simulate/ });
    expect(reviewBtn).toBeEnabled();

    // Clicking does NOT dispatch — it opens the confirm sheet.
    fireEvent.click(reviewBtn);
    expect(onRunAction).not.toHaveBeenCalled();
    expect(screen.getByText(/Run rollback anyway\?/)).toBeInTheDocument();

    // Acknowledging dispatches with the override flag.
    fireEvent.click(screen.getByRole('button', { name: /Run anyway — I acknowledge/ }));
    expect(onRunAction).toHaveBeenCalledWith('rollback', { acknowledgeWarnings: true });
  });

  it('M1: a HARD-blocked action is locked with its reason', () => {
    const onRunAction = vi.fn();
    renderCard({
      recommendation: null,
      onRunAction,
      actions: [
        action({ available: false, reason: 'rollback is already executing and verifying' }),
      ],
    });
    const btn = screen.getByRole('button', { name: /Approve & execute/ });
    expect(btn).toBeDisabled();
    expect(screen.getByText(/already executing and verifying/)).toBeInTheDocument();
  });

  it('M1: acknowledged warnings render struck-through on the executed run', () => {
    renderCard({
      recommendation: null,
      actions: [],
      runs: [
        {
          id: 'r1',
          name: 'restart',
          initiator_kind: 'human',
          by: 'dominic@aziro.com',
          status: 'verifying',
          acknowledged_warnings: ['incident is RESOLVED — this action runs post-closure'],
        },
      ],
    });
    expect(screen.getByText('overrode:')).toBeInTheDocument();
    expect(screen.getByText(/incident is RESOLVED/)).toBeInTheDocument();
  });

  it('M2: renders the router banner and highlights the preferred, validated action', () => {
    renderCard({
      recommendation: null,
      reasonerModel: 'claude-opus-4-8',
      routing: {
        class: 'infra',
        rationale: 'capacity/topology problem — restart/scale/rollback the deployment',
        preferred_option: 'restart',
        preferred_rationale: 'clears leaked runtime state at the lowest blast radius',
        option_validated: true,
        model_briefing: 'restart the deployment, then watch 5xx fall below 1% within the settle window',
        source: 'reasoner',
      },
      actions: [
        action({ name: 'restart', executable: false, available: true }),
        action({ name: 'scale', executable: false, available: true }),
      ],
    });
    // Banner shows class + source.
    expect(screen.getByText(/AI suggests — infrastructure/)).toBeInTheDocument();
    expect(screen.getByText('claude-opus-4-8')).toBeInTheDocument();
    // Preferred action carries the "AI suggests" chip.
    expect(screen.getByText('AI suggests')).toBeInTheDocument();
    // The briefing appears in the dossier only when expanded, under the model chip.
    expect(screen.queryByText(/watch 5xx fall below/)).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /what happens/ })[0]);
    expect(screen.getByText(/watch 5xx fall below/)).toBeInTheDocument();
    expect(screen.getByText(/claude-opus-4-8 · advisory/)).toBeInTheDocument();
  });

  it('M2: an unvalidated preferred option is shown but never highlights a button', () => {
    renderCard({
      recommendation: null,
      routing: {
        class: 'application',
        rationale: 'the fault is in the shipped code',
        preferred_option: 'fix_pr',
        preferred_rationale: 'raise a fix-forward PR',
        option_validated: false,
        source: 'deterministic',
      },
      actions: [action({ name: 'restart', available: true })],
    });
    expect(screen.getByText(/Signal routing — application/)).toBeInTheDocument();
    expect(screen.getByText(/not currently offered/)).toBeInTheDocument();
    // No action button gets the AI-suggests chip because fix_pr is not offered.
    expect(screen.queryByText('AI suggests')).not.toBeInTheDocument();
  });

  it('M6: renders the app_remediate op queue with per-op approve/deny', () => {
    const onOpAction = vi.fn();
    renderCard({
      recommendation: null,
      actions: [],
      onOpAction,
      runs: [
        {
          id: 'INC-1-RUN-5',
          name: 'app_remediate',
          initiator_kind: 'human',
          by: 'dominic@aziro.com',
          status: 'awaiting_approval',
          ops: [
            {
              id: 'OP-01',
              kind: 'db',
              description: 'clear stale sessions',
              command: 'SELECT pg_terminate_backend(1)',
              target: 'primary',
              status: 'proposed',
            },
            {
              id: 'OP-02',
              kind: 'mcp',
              description: 'bump pool',
              command: 'ops.set(x)',
              status: 'executed',
              result: 'ok — pool now 150',
              approved_by: 'dominic@aziro.com',
              grant_hash: 'abc123',
            },
          ],
        },
      ],
    });
    // The proposed op shows its command verbatim + Approve/Deny.
    expect(screen.getByText('SELECT pg_terminate_backend(1)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Approve & run/ }));
    expect(onOpAction).toHaveBeenCalledWith('INC-1-RUN-5', 'OP-01', 'approve');
    // The executed op shows its result + grant fingerprint, no buttons.
    expect(screen.getByText(/ok — pool now 150/)).toBeInTheDocument();
    expect(screen.getByText('abc123')).toBeInTheDocument();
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
