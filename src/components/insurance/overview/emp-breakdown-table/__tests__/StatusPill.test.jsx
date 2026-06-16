import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

// Real getOverviewStatus only ever returns completed/missed/pending — all of
// which exist in OVERVIEW_STATUS_META — so the `?? OVERVIEW_STATUS_META.pending`
// fallback on line 7 is unreachable through the real mapping. Wrap the real
// module and let one test override the resolved status to an unknown key so the
// fallback branch executes.
const statusMocks = vi.hoisted(() => ({ override: null }));

vi.mock('../../../common/utils', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getOverviewStatus: (status, closed) =>
      statusMocks.override ?? actual.getOverviewStatus(status, closed),
  };
});

import { StatusPill } from '../StatusPill';

describe('StatusPill', () => {
  afterEach(() => {
    statusMocks.override = null;
  });

  it('falls back to the pending meta for an unknown status key', () => {
    statusMocks.override = 'totally_unknown_key';
    render(<StatusPill status="approved" enrollmentClosed={false} />);
    // Unknown key is absent from OVERVIEW_STATUS_META -> falls back to pending meta.
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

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
