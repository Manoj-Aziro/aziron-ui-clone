import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MarketplaceFlowCard } from '../marketplace-flow-card';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => {
      const map = {
        'card.untitledFlow': 'Untitled Flow',
        'card.flow': 'Flow',
        'card.noDescription': 'No description available',
        'card.owned': 'Owned',
        'card.openActions': `Actions for ${options?.name || 'flow'}`,
        'card.fork': 'Fork',
        'card.unpublish': 'Unpublish',
        'card.unknown': 'Unknown',
        'card.forks': `${options?.count ?? 0} forks`,
        'card.uses': `${options?.count ?? 0} uses`,
        'card.steps': `${options?.count ?? 0} steps`,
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

const baseFlow = {
  id: 'flow-1',
  name: 'Test Flow',
  description: 'A test flow description',
  visibility: 'public',
  status: 'active',
  fork_count: 3,
  execution_count: 15,
  step_count: 5,
  latest_version: 2,
  is_owned_by_me: false,
  can_fork: true,
};

describe('MarketplaceFlowCard', () => {
  it('renders flow name, description, and metadata', () => {
    render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} />);

    expect(screen.getByText('Test Flow')).toBeInTheDocument();
    expect(screen.getByText('A test flow description')).toBeInTheDocument();
    expect(screen.getByText('active')).toBeInTheDocument();
    expect(screen.getByText('3 forks')).toBeInTheDocument();
    expect(screen.getByText('15 uses')).toBeInTheDocument();
    expect(screen.getByText('public')).toBeInTheDocument();
  });

  it('highlights search matches in name and description', () => {
    const { container } = render(
      <MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} searchTerm="test" />
    );

    const highlights = [...container.querySelectorAll('mark')].map((node) => node.textContent);
    expect(highlights).toEqual(['Test', 'test']);
  });

  it('renders step count and version info', () => {
    render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} />);

    expect(screen.getByText(/5 steps/)).toBeInTheDocument();
    expect(screen.getByText(/· v2/)).toBeInTheDocument();
  });

  it('renders fallback text when flow has no name or description', () => {
    const flow = { ...baseFlow, name: '', description: '' };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getByText('Untitled Flow')).toBeInTheDocument();
    expect(screen.getByText('No description available')).toBeInTheDocument();
  });

  it('shows owned badge when flow is owned by user', () => {
    const flow = { ...baseFlow, is_owned_by_me: true };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getByText('Owned')).toBeInTheDocument();
  });

  it('hides the flow type badge when requested', () => {
    render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} showTypeBadge={false} />);

    expect(screen.queryByText('Flow')).not.toBeInTheDocument();
    expect(screen.getByText('Test Flow')).toBeInTheDocument();
  });

  it('does not show owned badge when flow is not owned', () => {
    render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} />);

    expect(screen.queryByText('Owned')).not.toBeInTheDocument();
  });

  it('calls onFork when fork button in popover is clicked', () => {
    const onFork = vi.fn();
    render(<MarketplaceFlowCard flow={baseFlow} onFork={onFork} />);

    const forkButtons = screen.getAllByText('Fork');
    fireEvent.click(forkButtons[0]);
    expect(onFork).toHaveBeenCalledWith(baseFlow, 'flows');
  });

  it('does not call onFork when can_fork is false', () => {
    const onFork = vi.fn();
    const flow = { ...baseFlow, can_fork: false };
    render(<MarketplaceFlowCard flow={flow} onFork={onFork} />);

    const forkButtons = screen.getAllByText('Fork');
    fireEvent.click(forkButtons[0]);
    expect(onFork).not.toHaveBeenCalled();
  });

  it('disables quick action fork button when can_fork is false', () => {
    const flow = { ...baseFlow, can_fork: false };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    const quickActionSection = screen.getByText('Quick Action').closest('div');
    const forkButton = quickActionSection.querySelector('button');
    expect(forkButton).toBeDisabled();
  });

  it('calls onFork from quick action button', () => {
    const onFork = vi.fn();
    render(<MarketplaceFlowCard flow={baseFlow} onFork={onFork} />);

    const quickActionSection = screen.getByText('Quick Action').closest('div');
    const forkButton = quickActionSection.querySelector('button');
    fireEvent.click(forkButton);
    expect(onFork).toHaveBeenCalledWith(baseFlow, 'flows');
  });

  it('renders draft status badge', () => {
    const flow = { ...baseFlow, status: 'draft' };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getByText('draft')).toBeInTheDocument();
  });

  it('renders failed status badge', () => {
    const flow = { ...baseFlow, status: 'failed' };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getByText('failed')).toBeInTheDocument();
  });

  it('renders unknown status fallback for empty status', () => {
    const flow = { ...baseFlow, status: '' };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getAllByText('Unknown').length).toBeGreaterThanOrEqual(1);
  });

  it('renders unknown visibility fallback when visibility is missing', () => {
    const flow = { ...baseFlow, visibility: '' };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getAllByText('Unknown').length).toBeGreaterThanOrEqual(1);
  });

  it('does not render version when latest_version is absent', () => {
    const flow = { ...baseFlow, latest_version: null };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.queryByText(/· v/)).not.toBeInTheDocument();
  });

  it('handles zero fork and execution counts', () => {
    const flow = { ...baseFlow, fork_count: 0, execution_count: 0 };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getByText('0 forks')).toBeInTheDocument();
    expect(screen.getByText('0 uses')).toBeInTheDocument();
  });

  it('renders the Flow type badge', () => {
    render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} />);

    expect(screen.getByText('Flow')).toBeInTheDocument();
  });

  it('renders actions button with correct aria-label', () => {
    render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} />);

    expect(screen.getByLabelText('Actions for Test Flow')).toBeInTheDocument();
  });

  it('calls onSelect when card is clicked', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} onSelect={onSelect} />
    );

    fireEvent.click(container.querySelector('article'));
    expect(onSelect).toHaveBeenCalledWith(baseFlow);
  });

  it('calls onSelect on Enter key press on the card', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} onSelect={onSelect} />
    );

    const card = container.querySelector('article');
    fireEvent.keyDown(card, { key: 'Enter', target: card, currentTarget: card });
    expect(onSelect).toHaveBeenCalledWith(baseFlow);
  });

  it('calls onSelect on Space key press on the card', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} onSelect={onSelect} />
    );

    const card = container.querySelector('article');
    fireEvent.keyDown(card, { key: ' ', target: card, currentTarget: card });
    expect(onSelect).toHaveBeenCalledWith(baseFlow);
  });

  it('does not call onSelect on key press when target differs from currentTarget', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} onSelect={onSelect} />
    );

    const card = container.querySelector('article');
    const innerEl = card.querySelector('p');
    fireEvent.keyDown(card, { key: 'Enter', target: innerEl, currentTarget: card });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('does not call onSelect on non-activation key', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} onSelect={onSelect} />
    );

    const card = container.querySelector('article');
    fireEvent.keyDown(card, { key: 'Escape', target: card, currentTarget: card });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('does not throw when onSelect is not provided and card is clicked', () => {
    expect(() => {
      const { container } = render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} />);
      fireEvent.click(container.querySelector('article'));
    }).not.toThrow();
  });

  it('renders unpublish button and calls onUnpublish when owned', () => {
    const onUnpublish = vi.fn();
    const flow = { ...baseFlow, is_owned_by_me: true };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} onUnpublish={onUnpublish} />);

    fireEvent.click(screen.getByText('Unpublish'));
    expect(onUnpublish).toHaveBeenCalledWith(flow, 'flows');
  });

  it('does not render unpublish button when not owned', () => {
    render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} />);

    expect(screen.queryByText('Unpublish')).not.toBeInTheDocument();
  });

  it('does not throw clicking unpublish when onUnpublish is omitted', () => {
    const flow = { ...baseFlow, is_owned_by_me: true };
    expect(() => {
      render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);
      fireEvent.click(screen.getByText('Unpublish'));
    }).not.toThrow();
  });

  it('renders error status badge', () => {
    const flow = { ...baseFlow, status: 'error' };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getByText('error')).toBeInTheDocument();
  });

  it('renders an unspecified status badge with default styling', () => {
    const flow = { ...baseFlow, status: 'paused' };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getByText('paused')).toBeInTheDocument();
  });

  it('stops propagation on the actions trigger button click without selecting', () => {
    const onSelect = vi.fn();
    render(<MarketplaceFlowCard flow={baseFlow} onFork={vi.fn()} onSelect={onSelect} />);

    fireEvent.click(screen.getByLabelText('Actions for Test Flow'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('handles missing step count and version', () => {
    const flow = { ...baseFlow, step_count: 0, latest_version: null };
    render(<MarketplaceFlowCard flow={flow} onFork={vi.fn()} />);

    expect(screen.getByText(/0 steps/)).toBeInTheDocument();
  });
});
