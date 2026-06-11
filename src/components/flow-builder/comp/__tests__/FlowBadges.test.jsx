import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FlowVisibilityBadge, FlowAccessBadge } from '../FlowBadges';

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children, className, variant }) => (
    <span data-testid="badge" data-variant={variant} className={className}>
      {children}
    </span>
  ),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

describe('FlowVisibilityBadge', () => {
  it('shows "Public" for public visibility', () => {
    render(<FlowVisibilityBadge visibility="public" />);
    expect(screen.getByText('Public')).toBeInTheDocument();
  });

  it('shows "Private" for non-public visibility', () => {
    render(<FlowVisibilityBadge visibility="private" />);
    expect(screen.getByText('Private')).toBeInTheDocument();
  });

  it('applies public styling when visibility is public', () => {
    const { container } = render(<FlowVisibilityBadge visibility="public" />);
    const badge = container.querySelector('[data-testid="badge"]');
    expect(badge.className).toContain('text-primary');
  });

  it('applies private styling when visibility is not public', () => {
    const { container } = render(<FlowVisibilityBadge visibility="private" />);
    const badge = container.querySelector('[data-testid="badge"]');
    expect(badge.className).toContain('text-muted-foreground');
  });

  it('shows "Private" when visibility is undefined', () => {
    render(<FlowVisibilityBadge />);
    expect(screen.getByText('Private')).toBeInTheDocument();
  });
});

describe('FlowAccessBadge', () => {
  it('shows only visibility badge when last execution is not failed', () => {
    const flow = { visibility: 'public', last_execution: { status: 'completed' } };
    render(<FlowAccessBadge flow={flow} />);
    expect(screen.getByText('Public')).toBeInTheDocument();
    expect(screen.queryByText('Error')).not.toBeInTheDocument();
  });

  it('shows Error badge and visibility badge when last execution is failed', () => {
    const flow = { visibility: 'public', last_execution: { status: 'failed' } };
    render(<FlowAccessBadge flow={flow} />);
    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
  });

  it('shows Error badge with private visibility badge when failed', () => {
    const flow = { visibility: 'private', last_execution: { status: 'failed' } };
    render(<FlowAccessBadge flow={flow} />);
    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.getByText('Private')).toBeInTheDocument();
  });

  it('shows visibility badge when flow has no last_execution', () => {
    const flow = { visibility: 'private' };
    render(<FlowAccessBadge flow={flow} />);
    expect(screen.getByText('Private')).toBeInTheDocument();
    expect(screen.queryByText('Error')).not.toBeInTheDocument();
  });
});
