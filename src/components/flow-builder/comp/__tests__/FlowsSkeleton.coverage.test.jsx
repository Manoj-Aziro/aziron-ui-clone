import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FlowsSkeleton } from '../FlowsSkeleton';

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, className }) => (
    <div data-testid="card" className={className}>
      {children}
    </div>
  ),
  CardHeader: ({ children, className }) => (
    <div data-testid="card-header" className={className}>
      {children}
    </div>
  ),
  CardFooter: ({ children, className }) => (
    <div data-testid="card-footer" className={className}>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('@/components/ui/separator', () => ({
  Separator: ({ className }) => <hr data-testid="separator" className={className} />,
}));

describe('FlowsSkeleton', () => {
  it('renders without crashing', () => {
    const { container } = render(<FlowsSkeleton />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders exactly 10 skeleton cards', () => {
    render(<FlowsSkeleton />);
    expect(screen.getAllByTestId('card')).toHaveLength(10);
  });

  it('renders a card header, footer and separator for each card', () => {
    render(<FlowsSkeleton />);
    expect(screen.getAllByTestId('card-header')).toHaveLength(10);
    expect(screen.getAllByTestId('card-footer')).toHaveLength(10);
    expect(screen.getAllByTestId('separator')).toHaveLength(10);
  });

  it('renders the expected number of skeleton placeholders per card', () => {
    render(<FlowsSkeleton />);
    // Each card has 9 Skeleton elements -> 9 * 10 = 90 total.
    expect(screen.getAllByTestId('skeleton')).toHaveLength(90);
  });

  it('applies the responsive grid layout classes to the root container', () => {
    const { container } = render(<FlowsSkeleton />);
    const root = container.firstChild;
    expect(root).toHaveClass('grid');
    expect(root.className).toContain('grid-cols-1');
    expect(root.className).toContain('md:grid-cols-2');
    expect(root.className).toContain('lg:grid-cols-3');
    expect(root.className).toContain('2xl:grid-cols-4');
  });

  it('applies card styling classes', () => {
    render(<FlowsSkeleton />);
    const firstCard = screen.getAllByTestId('card')[0];
    expect(firstCard.className).toContain('rounded-lg');
    expect(firstCard.className).toContain('bg-card');
  });

  it('gives skeletons the secondary background class', () => {
    render(<FlowsSkeleton />);
    const skeletons = screen.getAllByTestId('skeleton');
    skeletons.forEach((s) => {
      expect(s.className).toContain('bg-secondary');
    });
  });

  it('applies the separator spacing class', () => {
    render(<FlowsSkeleton />);
    const firstSeparator = screen.getAllByTestId('separator')[0];
    expect(firstSeparator).toHaveClass('my-3');
  });
});
