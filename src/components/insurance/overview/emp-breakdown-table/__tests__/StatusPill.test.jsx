import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { StatusPill } from '../StatusPill';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

describe('StatusPill', () => {
  it('shows "Enrolled" for approved status', () => {
    render(<StatusPill status="approved" enrollmentClosed={false} />);
    expect(screen.getByText('Enrolled')).toBeInTheDocument();
  });

  it('shows "Pending" when status is not_accessed and enrollment is open', () => {
    render(<StatusPill status="not_accessed" enrollmentClosed={false} />);
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  it('shows "Did not enroll" when status is not_accessed and enrollment is closed', () => {
    render(<StatusPill status="not_accessed" enrollmentClosed={true} />);
    expect(screen.getByText('Did not enroll')).toBeInTheDocument();
  });

  it('shows "Did not enroll" when status is closed and enrollment is closed', () => {
    render(<StatusPill status="closed" enrollmentClosed={true} />);
    expect(screen.getByText('Did not enroll')).toBeInTheDocument();
  });

  it('shows "Pending" for unknown status when enrollment is open', () => {
    render(<StatusPill status="unknown_status" enrollmentClosed={false} />);
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  it('renders a colored status dot', () => {
    const { container } = render(<StatusPill status="approved" enrollmentClosed={false} />);
    const dot = container.querySelector('span.rounded-full');
    expect(dot).toBeInTheDocument();
  });

  it('renders as an inline-flex element', () => {
    const { container } = render(<StatusPill status="approved" enrollmentClosed={false} />);
    expect(container.firstChild.className).toContain('inline-flex');
  });
});
