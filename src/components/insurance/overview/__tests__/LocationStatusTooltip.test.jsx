import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import LocationStatusTooltip from '../LocationStatusTooltip';

const makePayload = (overrides = {}) => [
  {
    payload: {
      location: 'Bangalore',
      total: 10,
      completed: 6,
      pending: 3,
      missed: 1,
      cost: 50000,
      ...overrides,
    },
  },
];

describe('LocationStatusTooltip', () => {
  it('returns null when active is false', () => {
    const { container } = render(
      <LocationStatusTooltip active={false} payload={makePayload()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('returns null when payload is empty', () => {
    const { container } = render(<LocationStatusTooltip active payload={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when payload is null', () => {
    const { container } = render(<LocationStatusTooltip active={true} payload={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the location name', () => {
    render(<LocationStatusTooltip active payload={makePayload()} />);
    expect(screen.getByText('Bangalore')).toBeInTheDocument();
  });

  it('renders the total count', () => {
    render(<LocationStatusTooltip active payload={makePayload()} />);
    expect(screen.getByText('10 total')).toBeInTheDocument();
  });

  it('renders the completed count and label', () => {
    render(<LocationStatusTooltip active payload={makePayload()} />);
    expect(screen.getByText('Enrolled')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
  });

  it('renders the pending count and label', () => {
    render(<LocationStatusTooltip active payload={makePayload()} />);
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('renders the missed count and label', () => {
    render(<LocationStatusTooltip active payload={makePayload()} />);
    expect(screen.getByText('Did not enroll')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('skips status rows with zero count', () => {
    render(<LocationStatusTooltip active payload={makePayload({ missed: 0 })} />);
    expect(screen.queryByText('Did not enroll')).not.toBeInTheDocument();
  });

  it('renders enrollment rate percentage', () => {
    render(<LocationStatusTooltip active payload={makePayload()} />);
    // 6/10 = 60% — appears in status row percentage AND in the enrollment rate section
    expect(screen.getAllByText('60%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Enrollment rate')).toBeInTheDocument();
  });

  it('renders estimated premium label', () => {
    render(<LocationStatusTooltip active payload={makePayload()} />);
    expect(screen.getByText('Estimated premium')).toBeInTheDocument();
  });
});
