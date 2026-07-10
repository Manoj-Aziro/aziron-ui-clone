import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

import InsuranceDetailsCard from '@/components/profile/insurance-tab/InsuranceDetailsCard';

// Note: lucide-react icons and the ui Card / pure date helpers are lightweight and
// render fine under jsdom, so they are intentionally left unmocked.

const baseProps = {
  displayName: 'Jane Doe',
  showDeadlineInfo: false,
  setShowDeadlineInfo: vi.fn(),
  setPolicyOpen: vi.fn(),
  onContinueEnrollment: vi.fn(),
  enrollmentDeadline: '2026-12-31',
  batchName: 'batch_one',
  policyName: 'Acme Health Plan',
  dependentCount: 0,
};

const renderCard = (overrides = {}) =>
  render(<InsuranceDetailsCard {...baseProps} {...overrides} />);

describe('InsuranceDetailsCard', () => {
  it('renders core content: welcome name, policy name, deadline label and policy link', () => {
    renderCard();

    expect(screen.getByText('Welcome, Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Acme Health Plan')).toBeInTheDocument();

    // Deadline formatted via formatDeadlineDate -> "Dec 31, 2026"
    const formatted = new Date('2026-12-31').toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    expect(
      screen.getAllByText((_, el) => el?.textContent?.includes(formatted)).length
    ).toBeGreaterThan(0);

    expect(screen.getByText(/Review the policy and complete enrollment/)).toBeInTheDocument();
    expect(screen.getByText(/Dependents will not be covered/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Insurance Policy Document' })).toHaveAttribute(
      'href',
      'https://aziro.keka.com/#/org/documents/org/folder/2796/document/48587'
    );
  });

  it('calls onContinueEnrollment when "Continue Enrollment" button is clicked', () => {
    const onContinueEnrollment = vi.fn();
    renderCard({ onContinueEnrollment });

    fireEvent.click(screen.getByText('Continue Enrollment'));
    expect(onContinueEnrollment).toHaveBeenCalledTimes(1);
  });

  it('renders fallback deadline values when enrollmentDeadline is missing', () => {
    renderCard({ enrollmentDeadline: null });

    const region = screen.getByRole('region', { name: 'Enrollment deadline' });
    expect(within(region).getAllByText('-').length).toBeGreaterThan(0);
  });

  it('renders without batchName-dependent content when batchName is empty', () => {
    renderCard({ batchName: '' });
    expect(screen.getByText('Welcome, Jane Doe')).toBeInTheDocument();
  });
});
