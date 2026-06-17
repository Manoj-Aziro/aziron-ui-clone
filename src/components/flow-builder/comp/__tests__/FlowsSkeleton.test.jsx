import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { FlowsSkeleton } from '../FlowsSkeleton';

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div data-testid="card">{children}</div>,
  CardFooter: ({ children }) => <div data-testid="card-footer">{children}</div>,
  CardHeader: ({ children }) => <div data-testid="card-header">{children}</div>,
}));
vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));
vi.mock('@/components/ui/separator', () => ({
  Separator: ({ className }) => <hr data-testid="separator" className={className} />,
}));

describe('FlowsSkeleton', () => {
  it('renders 10 skeleton cards', () => {
    const { getAllByTestId } = render(<FlowsSkeleton />);
    expect(getAllByTestId('card')).toHaveLength(10);
    expect(getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(getAllByTestId('separator')).toHaveLength(10);
  });
});
