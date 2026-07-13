import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import AgentLoop from '../AgentLoop';

// Navigates from the step's title text to its row ("flex gap-2.5") div.
function rowFor(title) {
  return screen.getByText(title).parentElement.parentElement;
}

// The icon wrapper span is always the row's first child.
function iconSpanFor(title) {
  return rowFor(title).firstElementChild;
}

describe('AgentLoop', () => {
  it('renders a dash placeholder when steps is omitted (default prop)', () => {
    render(<AgentLoop />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('renders a dash placeholder when steps is an empty array', () => {
    render(<AgentLoop steps={[]} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('renders a tool step with its blue tone, tool badge, result line, and duration', () => {
    render(
      <AgentLoop
        steps={[
          {
            kind: 'tool',
            title: 'Query CloudWatch',
            tool: 'cloudwatch:GetMetricData',
            result: 'ok',
            ms: 120,
          },
        ]}
      />
    );
    expect(screen.getByText('Query CloudWatch')).toBeInTheDocument();
    expect(screen.getByText('cloudwatch:GetMetricData')).toBeInTheDocument();
    expect(screen.getByText('→ ok')).toBeInTheDocument();
    expect(screen.getByText('120ms')).toBeInTheDocument();
    expect(iconSpanFor('Query CloudWatch').className).toContain('border-blue-200');
  });

  it('renders a gate step with its emerald tone', () => {
    render(<AgentLoop steps={[{ kind: 'gate', title: 'Dedup gate' }]} />);
    expect(iconSpanFor('Dedup gate').className).toContain('border-emerald-200');
  });

  it('renders a synthesis step with its violet tone', () => {
    render(<AgentLoop steps={[{ kind: 'synthesis', title: 'RCA synthesis' }]} />);
    expect(iconSpanFor('RCA synthesis').className).toContain('border-violet-200');
  });

  it('renders a ticket step with its amber tone', () => {
    render(<AgentLoop steps={[{ kind: 'ticket', title: 'Write Jira ticket' }]} />);
    expect(iconSpanFor('Write Jira ticket').className).toContain('border-amber-200');
  });

  it('falls back to the default border tone for an unrecognized kind', () => {
    render(<AgentLoop steps={[{ kind: 'mystery', title: 'Unknown step' }]} />);
    expect(iconSpanFor('Unknown step').className).toContain('border-border');
  });

  it('omits the tool badge, result line, and duration when they are absent', () => {
    render(<AgentLoop steps={[{ kind: 'tool', title: 'Bare step' }]} />);
    expect(screen.getByText('Bare step')).toBeInTheDocument();
    expect(screen.queryByText(/→/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ms$/)).not.toBeInTheDocument();
  });

  it('renders a falsy-but-defined result of 0 and a duration of 0ms', () => {
    render(<AgentLoop steps={[{ kind: 'tool', title: 'Zeroed step', result: 0, ms: 0 }]} />);
    expect(screen.getByText('→ 0')).toBeInTheDocument();
    expect(screen.getByText('0ms')).toBeInTheDocument();
  });
});
