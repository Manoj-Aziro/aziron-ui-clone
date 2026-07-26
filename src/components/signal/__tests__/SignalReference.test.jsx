import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SignalReference, { SignalReferenceProvider } from '../SignalReference';
import { deriveIncidentClaimVerdict } from '../signalReferenceState';

const incident = {
  evidence: [{ id: 'metric-1', provider: 'prometheus' }],
  events: [{ id: 'event-1', source: 'grafana' }],
};

const supportedPlan = {
  diagnostic_assessment: {
    status: 'supported',
    required_checks: 1,
    supporting_checks: 1,
    contradicting_checks: 0,
    supporting_evidence_refs: ['evidence:metric-1'],
    contradicting_evidence_refs: [],
    missing_evidence: [],
    checks: [
      {
        id: 'error-ratio',
        status: 'evaluated',
        classification: 'supporting',
        supporting_evidence_refs: ['evidence:metric-1'],
        missing_evidence: [],
      },
    ],
  },
};

describe('SignalReference', () => {
  it('links exact incident evidence and events while marking unresolved citations', () => {
    render(
      <SignalReferenceProvider incident={incident}>
        <SignalReference reference="evidence:metric-1" />
        <SignalReference reference="event:event-1" />
        <SignalReference reference="evidence:missing" />
      </SignalReferenceProvider>
    );

    expect(
      screen.getByRole('link', { name: 'evidence citation evidence:metric-1' })
    ).toHaveAttribute('href', '#signal-evidence-metric-1');
    expect(screen.getByRole('link', { name: 'event citation event:event-1' })).toHaveAttribute(
      'href',
      '#signal-event-event-1'
    );
    expect(screen.getByLabelText('evidence:missing unresolved citation')).toHaveAttribute(
      'data-signal-reference-resolved',
      'false'
    );
  });

  it('allows a supported verdict only when every required citation resolves', () => {
    expect(deriveIncidentClaimVerdict(incident, supportedPlan)).toBe('supported');
    expect(
      deriveIncidentClaimVerdict(incident, {
        diagnostic_assessment: {
          ...supportedPlan.diagnostic_assessment,
          supporting_evidence_refs: ['evidence:not-loaded'],
        },
      })
    ).toBe('candidate');
    expect(
      deriveIncidentClaimVerdict(incident, {
        diagnostic_assessment: {
          ...supportedPlan.diagnostic_assessment,
          missing_evidence: ['fresh healthy baseline'],
        },
      })
    ).toBe('candidate');
    expect(
      deriveIncidentClaimVerdict(incident, {
        diagnostic_assessment: {
          ...supportedPlan.diagnostic_assessment,
          status: 'contradicted',
          contradicting_checks: 1,
        },
      })
    ).toBe('contradicted');
  });
});
