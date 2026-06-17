import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// Mock the heavy child chat component so the test focuses on the hero card.
vi.mock('../PolicyAssistantChat', () => ({
  default: ({ agent }) => (
    <div data-testid="policy-assistant-chat">
      <span data-testid="agent-id">{String(agent.id)}</span>
      <span data-testid="agent-name">{agent.name}</span>
      <span data-testid="agent-provider">{agent.provider}</span>
      <span data-testid="agent-model">{agent.model}</span>
      <span data-testid="agent-isflow">{String(agent.isFlow)}</span>
      <span data-testid="agent-ispreview">{String(agent.is_preview)}</span>
      <span data-testid="agent-quickprompts">{agent.quick_prompts.length}</span>
    </div>
  ),
}));

// Use real lucide-react icons (lightweight SVGs). The constants file imports a
// broad set of icons, so a partial stub would break that module's import.

import InsuranceHeroCard from '../InsuranceHeroCard';
import { INSURANCE_TAGS } from '@/constants/profile.constants';

describe('InsuranceHeroCard', () => {
  let setShowPolicyAssistant;

  beforeEach(() => {
    setShowPolicyAssistant = vi.fn();
  });

  function renderCard(overrides = {}) {
    const props = {
      showPolicyAssistant: false,
      setShowPolicyAssistant,
      policyName: 'Acme Corp',
      policyAgentId: 'agent-123',
      ...overrides,
    };
    return render(<InsuranceHeroCard {...props} />);
  }

  describe('overview view (showPolicyAssistant=false)', () => {
    it('renders the enrollment badge and policy name', () => {
      renderCard({ policyName: 'Acme Corp' });

      expect(screen.getByText('Enrollment open')).toBeInTheDocument();
      // policyName and "Group Mediclaim Policy" live in the same heading,
      // split by a <br/>, so match against the heading's text content.
      const heading = screen.getByRole('heading', { level: 2 });
      expect(heading).toHaveTextContent('Acme Corp');
      expect(heading).toHaveTextContent('Group Mediclaim Policy');
      expect(
        screen.getByText(/Comprehensive healthcare coverage/i)
      ).toBeInTheDocument();
    });

    it('renders all insurance tags with their labels', () => {
      renderCard();

      for (const tag of INSURANCE_TAGS) {
        expect(screen.getByText(tag.label)).toBeInTheDocument();
      }
    });

    it('renders the "Have questions?" CTA and not the assistant chat', () => {
      renderCard();

      expect(screen.getByText('Have questions?')).toBeInTheDocument();
      expect(
        screen.getByText('Ask about coverage, premiums or dependents')
      ).toBeInTheDocument();
      expect(screen.queryByTestId('policy-assistant-chat')).not.toBeInTheDocument();
    });

    it('calls setShowPolicyAssistant(true) when the CTA is clicked', () => {
      renderCard();

      const cta = screen.getByText('Have questions?').closest('button');
      expect(cta).toBeTruthy();
      fireEvent.click(cta);

      expect(setShowPolicyAssistant).toHaveBeenCalledTimes(1);
      expect(setShowPolicyAssistant).toHaveBeenCalledWith(true);
    });
  });

  describe('assistant view (showPolicyAssistant=true)', () => {
    it('renders the assistant chat and Back button instead of overview', () => {
      renderCard({ showPolicyAssistant: true });

      expect(screen.getByTestId('policy-assistant-chat')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
      // "Policy Assistant" header label shown in assistant view. It appears both
      // in the header badge and inside the mocked chat, so assert >= 1 match.
      expect(screen.getAllByText('Policy Assistant').length).toBeGreaterThan(0);
      // overview-only content not present
      expect(screen.queryByText('Enrollment open')).not.toBeInTheDocument();
      expect(screen.queryByText('Have questions?')).not.toBeInTheDocument();
    });

    it('passes a fully-formed agent object to PolicyAssistantChat', () => {
      renderCard({ showPolicyAssistant: true, policyAgentId: 'agent-xyz' });

      const chat = screen.getByTestId('policy-assistant-chat');
      expect(within(chat).getByTestId('agent-id')).toHaveTextContent('agent-xyz');
      expect(within(chat).getByTestId('agent-name')).toHaveTextContent(
        'Policy Assistant'
      );
      expect(within(chat).getByTestId('agent-provider')).toHaveTextContent(
        'anthropic'
      );
      expect(within(chat).getByTestId('agent-model')).toHaveTextContent(
        'claude-sonnet-4-6'
      );
      expect(within(chat).getByTestId('agent-isflow')).toHaveTextContent('false');
      expect(within(chat).getByTestId('agent-ispreview')).toHaveTextContent('false');
      expect(within(chat).getByTestId('agent-quickprompts')).toHaveTextContent('0');
    });

    it('calls setShowPolicyAssistant(false) when Back is clicked', () => {
      renderCard({ showPolicyAssistant: true });

      fireEvent.click(screen.getByRole('button', { name: 'Back' }));

      expect(setShowPolicyAssistant).toHaveBeenCalledTimes(1);
      expect(setShowPolicyAssistant).toHaveBeenCalledWith(false);
    });
  });

  it('toggles from overview to assistant view on rerender', () => {
    const { rerender } = renderCard({ showPolicyAssistant: false });
    expect(screen.getByText('Have questions?')).toBeInTheDocument();

    rerender(
      <InsuranceHeroCard
        showPolicyAssistant
        setShowPolicyAssistant={setShowPolicyAssistant}
        policyName="Acme Corp"
        policyAgentId="agent-123"
      />
    );

    expect(screen.getByTestId('policy-assistant-chat')).toBeInTheDocument();
    expect(screen.queryByText('Have questions?')).not.toBeInTheDocument();
  });
});
