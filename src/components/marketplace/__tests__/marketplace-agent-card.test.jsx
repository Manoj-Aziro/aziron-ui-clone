import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MarketplaceAgentCard } from '../marketplace-agent-card';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => {
      const map = {
        'card.untitledAgent': 'Untitled Agent',
        'card.agent': 'Agent',
        'card.unknownProvider': 'Unknown Provider',
        'card.owned': 'Owned',
        'card.openActions': `Actions for ${options?.name || 'agent'}`,
        'card.fork': 'Fork',
        'card.unpublish': 'Unpublish',
        'card.noDescription': 'No description available',
        'card.unknown': 'Unknown',
        'card.forks': `${options?.count ?? 0} forks`,
        'card.uses': `${options?.count ?? 0} uses`,
        'card.quickAction': 'Quick Action',
      };
      return map[key] || key;
    },
  }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...props }) => (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={props['aria-label']}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div data-testid="popover">{children}</div>,
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

const baseAgent = {
  id: 'agent-1',
  name: 'Test Agent',
  description: 'A test agent description',
  visibility: 'public',
  fork_count: 5,
  execution_count: 10,
  is_owned_by_me: false,
  can_fork: true,
  provider: 'OpenAI',
  model: 'gpt-4',
};

describe('MarketplaceAgentCard', () => {
  it('renders agent name, description, and metadata', () => {
    render(<MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} />);

    expect(screen.getByText('Test Agent')).toBeInTheDocument();
    expect(screen.getByText('A test agent description')).toBeInTheDocument();
    expect(screen.getByText('public')).toBeInTheDocument();
    expect(screen.getByText('5 forks')).toBeInTheDocument();
    expect(screen.getByText('10 uses')).toBeInTheDocument();
  });

  it('highlights search matches in name and description', () => {
    const { container } = render(
      <MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} searchTerm="test" />
    );

    const highlights = [...container.querySelectorAll('mark')].map((node) => node.textContent);
    expect(highlights).toEqual(['Test', 'test']);
  });

  it('renders provider and model info', () => {
    render(<MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} />);

    expect(screen.getByText('OpenAI · gpt-4')).toBeInTheDocument();
  });

  it('renders fallback text when agent has no name or description', () => {
    const agent = { ...baseAgent, name: '', description: '' };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    expect(screen.getByText('Untitled Agent')).toBeInTheDocument();
    expect(screen.getByText('No description available')).toBeInTheDocument();
  });

  it('shows owned badge when agent is owned by user', () => {
    const agent = { ...baseAgent, is_owned_by_me: true };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    expect(screen.getByText('Owned')).toBeInTheDocument();
  });

  it('hides the agent type badge when requested', () => {
    render(<MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} showTypeBadge={false} />);

    expect(screen.queryByText('Agent')).not.toBeInTheDocument();
    expect(screen.getByText('Test Agent')).toBeInTheDocument();
  });

  it('does not show owned badge when agent is not owned', () => {
    render(<MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} />);

    expect(screen.queryByText('Owned')).not.toBeInTheDocument();
  });

  it('calls onSelect when card is clicked', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} onSelect={onSelect} />
    );

    fireEvent.click(container.querySelector('article'));
    expect(onSelect).toHaveBeenCalledWith(baseAgent);
  });

  it('calls onSelect on Enter key press on the card', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} onSelect={onSelect} />
    );

    const card = container.querySelector('article');
    fireEvent.keyDown(card, { key: 'Enter', target: card, currentTarget: card });
    expect(onSelect).toHaveBeenCalledWith(baseAgent);
  });

  it('calls onSelect on Space key press on the card', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} onSelect={onSelect} />
    );

    const card = container.querySelector('article');
    fireEvent.keyDown(card, { key: ' ', target: card, currentTarget: card });
    expect(onSelect).toHaveBeenCalledWith(baseAgent);
  });

  it('does not call onSelect on key press when target differs from currentTarget', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} onSelect={onSelect} />
    );

    const card = container.querySelector('article');
    const innerEl = card.querySelector('p');
    fireEvent.keyDown(card, { key: 'Enter', target: innerEl, currentTarget: card });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('calls onFork when fork button in popover is clicked', () => {
    const onFork = vi.fn();
    render(<MarketplaceAgentCard agent={baseAgent} onFork={onFork} />);

    const forkButtons = screen.getAllByText('Fork');
    // Click the fork button inside the popover content
    fireEvent.click(forkButtons[0]);
    expect(onFork).toHaveBeenCalledWith(baseAgent, 'agent');
  });

  it('does not call onFork when can_fork is false', () => {
    const onFork = vi.fn();
    const agent = { ...baseAgent, can_fork: false };
    render(<MarketplaceAgentCard agent={agent} onFork={onFork} />);

    const forkButtons = screen.getAllByText('Fork');
    fireEvent.click(forkButtons[0]);
    expect(onFork).not.toHaveBeenCalled();
  });

  it('disables quick action fork button when can_fork is false', () => {
    const agent = { ...baseAgent, can_fork: false };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    const quickActionSection = screen.getByText('Quick Action').closest('div');
    const forkButton = quickActionSection.querySelector('button');
    expect(forkButton).toBeDisabled();
  });

  it('renders private visibility badge with correct styling', () => {
    const agent = { ...baseAgent, visibility: 'private' };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    expect(screen.getByText('private')).toBeInTheDocument();
  });

  it('renders unknown visibility badge for undefined values', () => {
    const agent = { ...baseAgent, visibility: '' };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });

  it('renders provider without model when model is absent', () => {
    const agent = { ...baseAgent, model: '' };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    expect(screen.getByText('OpenAI')).toBeInTheDocument();
    expect(screen.queryByText(/·/)).not.toBeInTheDocument();
  });

  it('renders unknown provider fallback when provider is missing', () => {
    const agent = { ...baseAgent, provider: '' };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    expect(screen.getByText(/Unknown Provider/)).toBeInTheDocument();
  });

  it('handles zero fork and execution counts', () => {
    const agent = { ...baseAgent, fork_count: 0, execution_count: 0 };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    expect(screen.getByText('0 forks')).toBeInTheDocument();
    expect(screen.getByText('0 uses')).toBeInTheDocument();
  });

  it('does not throw when onSelect is not provided and card is clicked', () => {
    expect(() => {
      const { container } = render(<MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} />);
      fireEvent.click(container.querySelector('article'));
    }).not.toThrow();
  });

  it('renders unpublish button and calls onUnpublish when owned', () => {
    const onUnpublish = vi.fn();
    const agent = { ...baseAgent, is_owned_by_me: true };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} onUnpublish={onUnpublish} />);

    const unpublishBtn = screen.getByText('Unpublish');
    fireEvent.click(unpublishBtn);
    expect(onUnpublish).toHaveBeenCalledWith(agent, 'agent');
  });

  it('does not render unpublish button when not owned', () => {
    render(<MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} />);

    expect(screen.queryByText('Unpublish')).not.toBeInTheDocument();
  });

  it('does not throw clicking unpublish when onUnpublish is omitted', () => {
    const agent = { ...baseAgent, is_owned_by_me: true };
    expect(() => {
      render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);
      fireEvent.click(screen.getByText('Unpublish'));
    }).not.toThrow();
  });

  it('calls onFork from quick action button when can_fork is true', () => {
    const onFork = vi.fn();
    render(<MarketplaceAgentCard agent={baseAgent} onFork={onFork} />);

    const quickActionSection = screen.getByText('Quick Action').closest('div');
    const forkButton = quickActionSection.querySelector('button');
    fireEvent.click(forkButton);
    expect(onFork).toHaveBeenCalledWith(baseAgent, 'agent');
  });

  it('stops propagation on the actions trigger button click without selecting', () => {
    const onSelect = vi.fn();
    render(<MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} onSelect={onSelect} />);

    const trigger = screen.getByLabelText('Actions for Test Agent');
    fireEvent.click(trigger);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('handles agent being undefined-ish without name and renders fallbacks', () => {
    const agent = { id: 'a', can_fork: false };
    render(<MarketplaceAgentCard agent={agent} onFork={vi.fn()} />);

    expect(screen.getByText('Untitled Agent')).toBeInTheDocument();
    expect(screen.getByText(/Unknown Provider/)).toBeInTheDocument();
    expect(screen.getByText('No description available')).toBeInTheDocument();
  });

  it('does not call onSelect on non-activation keys', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceAgentCard agent={baseAgent} onFork={vi.fn()} onSelect={onSelect} />
    );

    const card = container.querySelector('article');
    fireEvent.keyDown(card, { key: 'Escape', target: card, currentTarget: card });
    expect(onSelect).not.toHaveBeenCalled();
  });
});
