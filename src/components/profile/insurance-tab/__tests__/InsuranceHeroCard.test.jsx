import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../PolicyAssistantChat', () => ({
  default: ({ agent }) => <div data-testid="policy-chat">{agent?.id}</div>,
}));

import InsuranceHeroCard from '../InsuranceHeroCard';

describe('InsuranceHeroCard', () => {
  it('renders overview view with policy name, tags and CTA', () => {
    render(
      <InsuranceHeroCard
        showPolicyAssistant={false}
        setShowPolicyAssistant={vi.fn()}
        policyName="Acme Health"
        policyAgentId="agent-1"
      />
    );

    expect(screen.getByText(/Acme Health/)).toBeInTheDocument();
    expect(screen.getByText('Enrollment open')).toBeInTheDocument();
    expect(screen.getByText('Have questions?')).toBeInTheDocument();
    expect(screen.queryByTestId('policy-chat')).not.toBeInTheDocument();
  });

  it('toggles to assistant view on CTA click', () => {
    const setShow = vi.fn();
    render(
      <InsuranceHeroCard
        showPolicyAssistant={false}
        setShowPolicyAssistant={setShow}
        policyName="Acme Health"
        policyAgentId="agent-1"
      />
    );

    fireEvent.click(screen.getByText('Have questions?'));
    expect(setShow).toHaveBeenCalledWith(true);
  });

  it('renders the assistant view when showPolicyAssistant is true', () => {
    const setShow = vi.fn();
    render(
      <InsuranceHeroCard
        showPolicyAssistant
        setShowPolicyAssistant={setShow}
        policyName="Acme Health"
        policyAgentId="agent-1"
      />
    );

    expect(screen.getByTestId('policy-chat')).toHaveTextContent('agent-1');
    fireEvent.click(screen.getByText('Back'));
    expect(setShow).toHaveBeenCalledWith(false);
  });
});
