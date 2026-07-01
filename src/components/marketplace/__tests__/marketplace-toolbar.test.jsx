import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MarketplaceToolbar } from '../marketplace-toolbar';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => {
      const map = {
        'toolbar.all': 'All',
        'toolbar.agents': 'Agents',
        'toolbar.flows': 'Flows',
        'toolbar.skills': 'Skills',
      };
      return map[key] || key;
    },
  }),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

describe('MarketplaceToolbar', () => {
  it('renders all mode buttons', () => {
    render(<MarketplaceToolbar mode="all" onModeChange={vi.fn()} />);

    expect(screen.getByText('All')).toBeInTheDocument();
    expect(screen.getByText('Agents')).toBeInTheDocument();
    expect(screen.getByText('Flows')).toBeInTheDocument();
    expect(screen.getByText('Skills')).toBeInTheDocument();
  });

  it('marks the active mode button as pressed', () => {
    render(<MarketplaceToolbar mode="agent" onModeChange={vi.fn()} />);

    expect(screen.getByText('Agents').closest('button')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('All').closest('button')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Flows').closest('button')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Skills').closest('button')).toHaveAttribute('aria-pressed', 'false');
  });

  it('marks multiple concrete mode buttons as pressed', () => {
    render(<MarketplaceToolbar mode="agent,flows" onModeChange={vi.fn()} />);

    expect(screen.getByText('Agents').closest('button')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Flows').closest('button')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Skills').closest('button')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('All').closest('button')).toHaveAttribute('aria-pressed', 'false');
  });

  it('calls onModeChange with correct id when a button is clicked', () => {
    const onModeChange = vi.fn();
    render(<MarketplaceToolbar mode="all" onModeChange={onModeChange} />);

    fireEvent.click(screen.getByText('Agents'));
    expect(onModeChange).toHaveBeenCalledWith('agent');

    fireEvent.click(screen.getByText('Flows'));
    expect(onModeChange).toHaveBeenCalledWith('flows');

    fireEvent.click(screen.getByText('All'));
    expect(onModeChange).toHaveBeenCalledWith('all');

    fireEvent.click(screen.getByText('Skills'));
    expect(onModeChange).toHaveBeenCalledWith('skills');
  });

  it('applies active styling to the selected mode', () => {
    render(<MarketplaceToolbar mode="flows" onModeChange={vi.fn()} />);

    const flowsButton = screen.getByText('Flows').closest('button');
    expect(flowsButton.className).toContain('border-foreground');

    const allButton = screen.getByText('All').closest('button');
    expect(allButton.className).toContain('border-border');
  });

  it('renders icons as hidden from accessibility', () => {
    const { container } = render(<MarketplaceToolbar mode="all" onModeChange={vi.fn()} />);

    const svgs = container.querySelectorAll('svg[aria-hidden="true"]');
    expect(svgs).toHaveLength(4);
  });
});
