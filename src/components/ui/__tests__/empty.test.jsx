import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '../empty';

describe('Empty', () => {
  it('renders full composition with default media variant', () => {
    render(
      <Empty data-testid="empty">
        <EmptyHeader>
          <EmptyMedia>icon</EmptyMedia>
          <EmptyTitle>No data</EmptyTitle>
          <EmptyDescription>Nothing here</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>action</EmptyContent>
      </Empty>
    );
    expect(screen.getByTestId('empty')).toBeInTheDocument();
    expect(screen.getByText('No data').tagName).toBe('H2');
    expect(screen.getByText('Nothing here').tagName).toBe('P');
  });

  it('renders EmptyMedia with icon variant and custom className', () => {
    const { container } = render(
      <EmptyMedia variant="icon" className="custom">
        x
      </EmptyMedia>
    );
    expect(container.querySelector('.custom')).toBeTruthy();
  });
});
