import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import StateStepper from '../StateStepper';

// Navigates from a step's label text up to the icon span that precedes it.
function iconSpanForStep(label) {
  return screen.getByText(label).parentElement.parentElement.firstElementChild;
}

// The connector line (if any) is the next sibling of the icon+text wrapper.
function connectorAfterStep(label) {
  return screen.getByText(label).parentElement.parentElement.nextElementSibling;
}

describe('StateStepper', () => {
  it('renders nothing when incident is null or omitted', () => {
    const { container: withNull } = render(<StateStepper incident={null} />);
    expect(withNull).toBeEmptyDOMElement();

    const { container: withOmitted } = render(<StateStepper />);
    expect(withOmitted).toBeEmptyDOMElement();
  });

  it('shows the full FORMING path with FORMING as the current step and later steps pending', () => {
    render(<StateStepper incident={{ state: 'FORMING' }} />);
    expect(screen.getByText('FORMING')).toBeInTheDocument();
    expect(screen.getByText('OPEN')).toBeInTheDocument();
    expect(screen.getByText('QUIET')).toBeInTheDocument();
    expect(screen.getByText('RESOLVED')).toBeInTheDocument();
    expect(screen.getByText('leading indicators — predictive')).toBeInTheDocument();
    expect(screen.getByText('correlating · TTL per event')).toBeInTheDocument();
    expect(screen.getByText('silence — guard armed')).toBeInTheDocument();
    expect(screen.getByText('reopen guard until window passes')).toBeInTheDocument();

    expect(iconSpanForStep('FORMING').className).toContain('border-primary'); // now
    expect(iconSpanForStep('OPEN').className).toContain('border-border'); // pending
    expect(iconSpanForStep('QUIET').className).toContain('border-border');
    expect(iconSpanForStep('RESOLVED').className).toContain('border-border');

    // nothing is done yet, so no connector should be emerald
    expect(connectorAfterStep('FORMING').className).toContain('bg-border');
    expect(connectorAfterStep('OPEN').className).toContain('bg-border');
    expect(connectorAfterStep('QUIET').className).toContain('bg-border');
    // RESOLVED is the last step: it has no trailing connector
    expect(connectorAfterStep('RESOLVED')).toBeNull();
  });

  it('includes FORMING in the path when predicted_at is set even though state is not FORMING', () => {
    render(<StateStepper incident={{ state: 'OPEN', predicted_at: '2026-07-01T00:00:00Z' }} />);
    expect(screen.getByText('FORMING')).toBeInTheDocument();
    expect(iconSpanForStep('FORMING').className).toContain('border-emerald-300'); // done (before current)
    expect(iconSpanForStep('OPEN').className).toContain('border-primary'); // now
    expect(connectorAfterStep('FORMING').className).toContain('bg-emerald-300');
  });

  it('marks the current OPEN step as "now" on the 3-step path when there is no predicted_at', () => {
    render(<StateStepper incident={{ state: 'OPEN' }} />);
    expect(screen.queryByText('FORMING')).not.toBeInTheDocument();
    expect(iconSpanForStep('OPEN').className).toContain('border-primary');
    expect(iconSpanForStep('QUIET').className).toContain('border-border');
    expect(iconSpanForStep('RESOLVED').className).toContain('border-border');
    expect(connectorAfterStep('OPEN').className).toContain('bg-border');
  });

  it('marks all steps done and appends the reopen suffix when the incident is RESOLVED with a reopen count', () => {
    render(<StateStepper incident={{ state: 'RESOLVED', reopen_count: 2 }} />);
    const resolvedLabel = 'RESOLVED (reopened ×2)';
    expect(iconSpanForStep('OPEN').className).toContain('border-emerald-300');
    expect(iconSpanForStep('QUIET').className).toContain('border-emerald-300');
    expect(screen.getByText(resolvedLabel).className).toContain('text-foreground');
    expect(iconSpanForStep(resolvedLabel).className).toContain('border-emerald-300');
    expect(connectorAfterStep('OPEN').className).toContain('bg-emerald-300');
    expect(connectorAfterStep('QUIET').className).toContain('bg-emerald-300');
  });

  it('omits the reopen suffix when reopen_count is 0', () => {
    render(<StateStepper incident={{ state: 'OPEN', reopen_count: 0 }} />);
    expect(screen.getByText('OPEN')).toBeInTheDocument();
    expect(screen.queryByText(/reopened/)).not.toBeInTheDocument();
  });

  it('treats an unrecognized current state as entirely upcoming (idx = -1) and never shows the reopen suffix', () => {
    render(<StateStepper incident={{ state: 'BOGUS', reopen_count: 5 }} />);
    expect(iconSpanForStep('OPEN').className).toContain('border-border');
    expect(iconSpanForStep('QUIET').className).toContain('border-border');
    expect(iconSpanForStep('RESOLVED').className).toContain('border-border');
    expect(connectorAfterStep('OPEN').className).toContain('bg-border');
    expect(connectorAfterStep('QUIET').className).toContain('bg-border');
    expect(screen.queryByText(/reopened/)).not.toBeInTheDocument();
  });
});
