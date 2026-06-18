import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import SubmittedEnrollmentView from '../SubmittedEnrollmentView';

// --- Mocks ---------------------------------------------------------------

// lucide-react icons -> tiny stubs.
vi.mock('lucide-react', () => {
  const make = (name) => (props) => <span data-testid={`icon-${name}`} {...props} />;
  return {
    MessageCircle: make('message-circle'),
  };
});

// Mock the heavy chat child so we can assert it renders and inspect its agent prop.
vi.mock('../../insurance-tab/PolicyAssistantChat', () => ({
  default: ({ agent }) => (
    <div
      data-testid="policy-assistant-chat"
      data-agent-id={agent?.id}
      data-provider={agent?.provider}
      data-model={agent?.model}
    >
      PolicyAssistantChat
    </div>
  ),
}));

// Mock MemberCoverageCard from ./common to keep the render light and assert props.
vi.mock('../common', () => ({
  MemberCoverageCard: ({ member, isExpanded, setIsExpanded }) => (
    <button
      type="button"
      data-testid={`member-card-${member.id}`}
      data-expanded={String(isExpanded)}
      onClick={() => setIsExpanded((prev) => !prev)}
    >
      {member.name}
    </button>
  ),
}));

// --- Fixtures ------------------------------------------------------------

const baseSubmission = {
  premium: '₹12,000',
  coverageAmount: '₹5,00,000',
  plan: 'Family Floater',
  submittedOn: '17 June 2026',
  provider: 'Acme Health Insurance',
  policyStartDate: '01 July 2026',
  validity: '1 Year',
  members: [
    { id: 'm1', name: 'John Doe', relation: 'Self' },
    { id: 'm2', name: 'Jane Doe', relation: 'Wife' },
  ],
};

function renderView(props = {}) {
  return render(<SubmittedEnrollmentView submission={baseSubmission} {...props} />);
}

describe('SubmittedEnrollmentView', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
  });

  it('renders all submission summary fields', () => {
    renderView();
    // "Submitted" appears as both the status badge and a field label.
    expect(screen.getAllByText('Submitted').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Thanks, we've received your enrollment.")).toBeInTheDocument();
    expect(screen.getByText('₹12,000')).toBeInTheDocument();
    expect(screen.getByText('₹5,00,000')).toBeInTheDocument();
    expect(screen.getByText('Family Floater')).toBeInTheDocument();
    expect(screen.getByText('17 June 2026')).toBeInTheDocument();
    expect(screen.getByText('Acme Health Insurance')).toBeInTheDocument();
    expect(screen.getByText('01 July 2026')).toBeInTheDocument();
    expect(screen.getByText('1 Year')).toBeInTheDocument();
    expect(screen.getByText('2 insured')).toBeInTheDocument();
  });

  it('renders a member card for every member', () => {
    renderView();
    expect(screen.getByTestId('member-card-m1')).toHaveTextContent('John Doe');
    expect(screen.getByTestId('member-card-m2')).toHaveTextContent('Jane Doe');
  });

  it('shows the FAB button when chat is closed and hides the overlay', () => {
    renderView();
    expect(screen.getByLabelText('Open policy assistant')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('policy-assistant-chat')).not.toBeInTheDocument();
  });

  it('opens the chat overlay (portal) when FAB is clicked', () => {
    renderView({ policyAgentId: 'agent-42' });

    fireEvent.click(screen.getByLabelText('Open policy assistant'));

    // FAB hidden, dialog + chat shown.
    expect(screen.queryByLabelText('Open policy assistant')).not.toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    const chat = screen.getByTestId('policy-assistant-chat');
    expect(chat).toBeInTheDocument();
    // agent memo passes through the policyAgentId and static fields.
    expect(chat).toHaveAttribute('data-agent-id', 'agent-42');
    expect(chat).toHaveAttribute('data-provider', 'anthropic');
    expect(chat).toHaveAttribute('data-model', 'claude-sonnet-4-6');
  });

  it('locks body scroll while chat is open and restores it on close', () => {
    renderView();
    expect(document.body.style.overflow).toBe('');

    fireEvent.click(screen.getByLabelText('Open policy assistant'));
    expect(document.body.style.overflow).toBe('hidden');

    // Close via the explicit Close button.
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });

  it('closes the chat when the backdrop overlay is clicked', () => {
    renderView();
    fireEvent.click(screen.getByLabelText('Open policy assistant'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Close policy assistant'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Open policy assistant')).toBeInTheDocument();
  });

  it('stops propagation when clicking inside the dialog so it stays open', () => {
    renderView();
    fireEvent.click(screen.getByLabelText('Open policy assistant'));
    const dialog = screen.getByRole('dialog');

    // Clicking the dialog itself should not close it (stopPropagation).
    fireEvent.click(dialog);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // keydown inside dialog also stops propagation without crashing.
    fireEvent.keyDown(dialog, { key: 'a' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('toggles member card expanded state via setIsExpanded', () => {
    renderView();
    const card = screen.getByTestId('member-card-m1');
    expect(card).toHaveAttribute('data-expanded', 'false');
    fireEvent.click(card);
    expect(screen.getByTestId('member-card-m1')).toHaveAttribute('data-expanded', 'true');
  });

  it('defaults policyAgentId to empty string when not provided', () => {
    renderView();
    fireEvent.click(screen.getByLabelText('Open policy assistant'));
    expect(screen.getByTestId('policy-assistant-chat')).toHaveAttribute('data-agent-id', '');
  });

  it('renders zero members gracefully', () => {
    render(<SubmittedEnrollmentView submission={{ ...baseSubmission, members: [] }} />);
    expect(screen.getByText('0 insured')).toBeInTheDocument();
    expect(screen.queryByTestId('member-card-m1')).not.toBeInTheDocument();
  });
});
