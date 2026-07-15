import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import ResolutionLearningCard from '../ResolutionLearningCard';
import { normalizeResolutionLearning } from '@/lib/signal/resolutionLearning';

const INCIDENT = {
  id: 'INC-2026-1001',
  state: 'RESOLVED',
  events: [{ id: 'EVT-1' }],
  evidence: [{ id: 'EVD-1' }],
};

const renderCard = (props = {}) =>
  render(
    <MemoryRouter>
      <ResolutionLearningCard incident={INCIDENT} {...props} />
    </MemoryRouter>
  );

describe('ResolutionLearningCard', () => {
  it('shows a truthful knowledge gap and structured questions for a legacy manual closure', () => {
    const learning = normalizeResolutionLearning(
      {
        learning: {
          status: 'missing',
          knowledge_gap: true,
          closure_mode: 'legacy_unverified',
          questions: [
            { id: 'cause', prompt: 'What caused the workload saturation?', required: true },
            { id: 'fix', prompt: 'Which mitigation restored service?' },
          ],
        },
      },
      INCIDENT
    );

    renderCard({ learning, canRecord: true });

    expect(screen.getByRole('heading', { name: 'Resolution knowledge gap' })).toBeInTheDocument();
    expect(
      screen.getByText(/Signal will not invent the root cause or mitigation/)
    ).toBeInTheDocument();
    expect(screen.getByText('What caused the workload saturation?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record resolution outcome' })).toBeEnabled();
  });

  it('keeps recording unavailable to a viewer while explaining the role boundary', () => {
    const learning = normalizeResolutionLearning({ knowledge_gap: true }, INCIDENT);
    renderCard({ learning, canRecord: false });

    expect(screen.queryByRole('button', { name: 'Record resolution outcome' })).toBeNull();
    expect(screen.getByText(/Viewer access can inspect the gap/)).toBeInTheDocument();
  });

  it('shows one non-spamming degraded state and preserves the last successful snapshot', () => {
    const learning = normalizeResolutionLearning(
      {
        current_outcome: {
          root_cause: 'A bounded worker pool saturated',
          mitigation: 'Raised the worker limit',
          effectiveness: 'effective',
          verification_status: 'operator_reported',
        },
      },
      INCIDENT
    );
    const retry = vi.fn();
    renderCard({ learning, error: new Error('learning unavailable'), onRetry: retry });

    expect(screen.getAllByText(/Resolution learning is degraded/)).toHaveLength(1);
    expect(screen.getByText('A bounded worker pool saturated')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry learning' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('distinguishes an unverified recorded outcome from a missing outcome', () => {
    const learning = normalizeResolutionLearning({
      knowledge_gap: true,
      status: 'operator_reported',
      current_outcome: {
        root_cause: 'A bounded worker pool saturated',
        mitigation: 'Raised the worker limit',
        effectiveness: 'effective',
        verification_status: 'operator_reported',
      },
      questions: ['Which stored evidence proves the recovery?'],
    });
    renderCard({ learning, canRecord: true });

    expect(screen.getByText('Operator-reported outcome')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Outcome verification gap' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Resolution knowledge gap' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Record resolution outcome' })).toBeNull();
  });

  it('separates verified precedents from operator-reported context and links prior cases', () => {
    const learning = normalizeResolutionLearning({
      prior_cases: [
        {
          incident_id: 'INC-VERIFIED',
          title: 'Verified recovery',
          verification_status: 'verified',
          eligible_for_recommendation: true,
          effectiveness: 'effective',
        },
        {
          incident_id: 'INC-CONTEXT',
          title: 'Operator report',
          verification_status: 'operator_reported',
          eligible_for_recommendation: true,
          effectiveness: 'effective',
        },
        {
          incident_id: 'INC-PARTIAL',
          verification_status: 'verified',
          eligible_for_recommendation: true,
          effectiveness: 'partially_effective',
        },
      ],
    });
    renderCard({ learning });

    expect(screen.getByText('Verified precedent')).toBeInTheDocument();
    expect(screen.getByText('Operator-reported context')).toBeInTheDocument();
    expect(screen.getByText('Verified context')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'INC-VERIFIED' })).toHaveAttribute(
      'href',
      '/signal/incidents/INC-VERIFIED'
    );
    expect(screen.getAllByText('Not eligible for recommendation')).toHaveLength(2);
  });

  it('records an allowlisted outcome without actor, tenant, or verification claims', async () => {
    const onRecord = vi.fn().mockResolvedValue({ ok: true });
    const learning = normalizeResolutionLearning({ knowledge_gap: true }, INCIDENT);
    renderCard({ learning, canRecord: true, onRecord });

    fireEvent.click(screen.getByRole('button', { name: 'Record resolution outcome' }));
    const dialog = screen.getByRole('dialog', {
      name: 'Record resolution outcome · INC-2026-1001',
    });
    expect(
      within(dialog).getByText(/does not reopen or resolve the incident and never executes/)
    ).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Cause category'), {
      target: { value: 'capacity' },
    });
    fireEvent.change(within(dialog).getByLabelText('Mitigation effectiveness'), {
      target: { value: 'effective' },
    });
    fireEvent.change(within(dialog).getByLabelText('Confirmed root cause'), {
      target: { value: 'Worker queue exhausted' },
    });
    fireEvent.change(within(dialog).getByLabelText('Mitigation performed'), {
      target: { value: 'Raised the bounded worker count' },
    });
    fireEvent.click(within(dialog).getByLabelText(/EVT-1/i));
    fireEvent.change(within(dialog).getByLabelText('Additional evidence references'), {
      target: { value: 'EVD-2, TRACE/9' },
    });
    fireEvent.change(within(dialog).getByLabelText('Runbook ID'), {
      target: { value: 'worker-recovery' },
    });
    fireEvent.change(within(dialog).getByLabelText('Version'), {
      target: { value: 'v2' },
    });
    fireEvent.change(within(dialog).getByLabelText('Step ID'), {
      target: { value: 'raise-limit' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Record operator outcome' }));

    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(1));
    const payload = onRecord.mock.calls[0][0];
    expect(payload).toEqual({
      cause_category: 'capacity',
      root_cause: 'Worker queue exhausted',
      mitigation: 'Raised the bounded worker count',
      effectiveness: 'effective',
      evidence_refs: ['EVT-1', 'EVD-2', 'TRACE/9'],
      runbook_id: 'worker-recovery',
      runbook_version: 'v2',
      runbook_step_id: 'raise-limit',
    });
    expect(payload).not.toHaveProperty('actor');
    expect(payload).not.toHaveProperty('tenant_id');
    expect(payload).not.toHaveProperty('verification_status');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('rejects unsafe free-form evidence references before submission', async () => {
    const onRecord = vi.fn();
    const learning = normalizeResolutionLearning({ knowledge_gap: true }, INCIDENT);
    renderCard({ learning, canRecord: true, onRecord });
    fireEvent.click(screen.getByRole('button', { name: 'Record resolution outcome' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Confirmed root cause'), {
      target: { value: 'Known cause' },
    });
    fireEvent.change(within(dialog).getByLabelText('Mitigation performed'), {
      target: { value: 'Known mitigation' },
    });
    fireEvent.change(within(dialog).getByLabelText('Additional evidence references'), {
      target: { value: 'EVT-2, unsafe reference' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Record operator outcome' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Evidence references may contain only'
    );
    expect(onRecord).not.toHaveBeenCalled();
  });
});
