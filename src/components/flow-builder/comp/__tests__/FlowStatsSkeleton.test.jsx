import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { FlowStatsSkeleton } from '../FlowStatsSkeleton';

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

describe('FlowStatsSkeleton', () => {
  it('renders multiple skeleton placeholders', () => {
    const { getAllByTestId } = render(<FlowStatsSkeleton />);
    expect(getAllByTestId('skeleton').length).toBeGreaterThan(3);
  });
});
