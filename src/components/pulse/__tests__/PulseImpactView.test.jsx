import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PulseImpactView from '../PulseImpactView';
import pr686 from '@/pages/Pulse/__tests__/fixtures/pr686Review.json';

// Regression tests for PR-review vs RCA mode selection: PR reviews also run on the
// native_pulse runner, so runner alone must never flip a review payload into RCA mode.
describe('PulseImpactView mode selection', () => {
  it('treats a native_pulse review payload with top-level PR markers as a review, not RCA', () => {
    const { container } = render(<PulseImpactView output={pr686} />);

    expect(
      screen.getByText(/Single-repo change — impact contained in this repository/i)
    ).toBeInTheDocument();
    expect(container.textContent).toContain('changed file');
    expect(container.textContent).not.toContain('RCA citation evidence');
    expect(container.textContent).not.toContain('cited file');
  });

  it('still detects a review when PR markers exist only under evidence_refs', () => {
    // Strip every top-level PR marker; evidence_refs keeps pr_number/pr_url (as in real
    // native-pulse payloads) and runner === 'native_pulse'.
    const {
      pr_number: _prNumber,
      pr_url: _prUrl,
      review_status: _reviewStatus,
      ...evidenceOnly
    } = pr686;
    expect(evidenceOnly.evidence_refs.pr_number).toBeTruthy();
    expect(evidenceOnly.evidence_refs.runner).toBe('native_pulse');

    render(<PulseImpactView output={evidenceOnly} />);

    expect(
      screen.getByText(/Single-repo change — impact contained in this repository/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/RCA citation evidence/i)).not.toBeInTheDocument();
  });

  it('keeps RCA mode for an explicit rca session_type', () => {
    const rcaOutput = {
      session_type: 'rca',
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      evidence_refs: {
        runner: 'native_pulse',
        repo_full_name: 'MsysTechnologiesllc/aziron-ui',
        files: [{ filename: 'src/lib/pulse/runStages.js', additions: 3, deletions: 1 }],
      },
      findings: {
        files: [{ filename: 'src/lib/pulse/runStages.js', overview: 'cited in RCA' }],
      },
    };

    const { container } = render(<PulseImpactView output={rcaOutput} />);

    expect(screen.getByText(/Single-repo RCA citation evidence/i)).toBeInTheDocument();
    expect(container.textContent).toContain('cited file');
    expect(container.textContent).not.toContain('impact contained in this repository');
  });

  it('falls back to RCA mode for a native_pulse payload with no PR markers anywhere', () => {
    const rcaLike = {
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      evidence_refs: {
        runner: 'native_pulse',
        repo_full_name: 'MsysTechnologiesllc/aziron-ui',
        files: [{ filename: 'src/lib/pulse/runStages.js', additions: 3, deletions: 1 }],
      },
      findings: {
        files: [{ filename: 'src/lib/pulse/runStages.js', overview: 'cited in RCA' }],
      },
    };

    render(<PulseImpactView output={rcaLike} />);

    expect(screen.getByText(/Single-repo RCA citation evidence/i)).toBeInTheDocument();
  });
});
