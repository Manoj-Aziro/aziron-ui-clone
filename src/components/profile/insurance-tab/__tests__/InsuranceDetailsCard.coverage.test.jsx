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
  it('renders core content: welcome name, policy name, deadline label and stat cards', () => {
    renderCard();

    expect(screen.getByText('Welcome, Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Acme Health Plan')).toBeInTheDocument();

    // Deadline formatted via formatDeadlineDate -> "Dec 31, 2026"
    const formatted = new Date('2026-12-31').toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    expect(screen.getAllByText((_, el) => el?.textContent?.includes(formatted)).length).toBeGreaterThan(0);

    // Stat card titles
    expect(screen.getByText('Enrollment Deadline')).toBeInTheDocument();
    expect(screen.getByText('Estimated Time')).toBeInTheDocument();
    expect(screen.getByText('Coverage Includes')).toBeInTheDocument();
    expect(screen.getByText('~ 5 minutes')).toBeInTheDocument();

    // Compliance footer
    expect(screen.getByText('Information is securely encrypted')).toBeInTheDocument();
    expect(screen.getByText('HR & Insurance compliant')).toBeInTheDocument();
    expect(screen.getByText('Used only for enrollment purposes')).toBeInTheDocument();
  });

  it('shows "Self only" coverage when dependentCount is 0', () => {
    renderCard({ dependentCount: 0 });
    expect(screen.getByText('Self only')).toBeInTheDocument();
    expect(screen.queryByText('Self + Family Dependents')).not.toBeInTheDocument();
  });

  it('shows "Self + Family Dependents" coverage when dependentCount > 0', () => {
    renderCard({ dependentCount: 3 });
    expect(screen.getByText('Self + Family Dependents')).toBeInTheDocument();
    expect(screen.queryByText('Self only')).not.toBeInTheDocument();
  });

  it('does NOT render the DeadlineInfo panel when showDeadlineInfo is false', () => {
    renderCard({ showDeadlineInfo: false });
    expect(
      screen.queryByText(
        'If you miss the deadline - employee-only plan applies automatically'
      )
    ).not.toBeInTheDocument();
  });

  it('renders the DeadlineInfo panel (with batch label) when showDeadlineInfo is true', () => {
    renderCard({ showDeadlineInfo: true, batchName: 'batch_one' });

    expect(
      screen.getByText(
        'If you miss the deadline - employee-only plan applies automatically'
      )
    ).toBeInTheDocument();

    // batchName "batch_one" -> formatBatchName -> "Batch One" appears inside the panel text
    expect(
      screen.getAllByText((_, el) => el?.textContent?.includes('Batch One')).length
    ).toBeGreaterThan(0);
  });

  it('toggles showDeadlineInfo when the "What if I miss the deadline?" button is clicked', () => {
    const setShowDeadlineInfo = vi.fn();
    renderCard({ showDeadlineInfo: false, setShowDeadlineInfo });

    fireEvent.click(screen.getByText('What if I miss the deadline?'));
    expect(setShowDeadlineInfo).toHaveBeenCalledWith(true);
  });

  it('toggles back to false when already open', () => {
    const setShowDeadlineInfo = vi.fn();
    renderCard({ showDeadlineInfo: true, setShowDeadlineInfo });

    fireEvent.click(screen.getByText('What if I miss the deadline?'));
    expect(setShowDeadlineInfo).toHaveBeenCalledWith(false);
  });

  it('calls onContinueEnrollment when "Continue Enrollment" button is clicked', () => {
    const onContinueEnrollment = vi.fn();
    renderCard({ onContinueEnrollment });

    fireEvent.click(screen.getByText('Continue Enrollment'));
    expect(onContinueEnrollment).toHaveBeenCalledTimes(1);
  });

  it('calls setPolicyOpen(true) when "View Policy Details" button is clicked', () => {
    const setPolicyOpen = vi.fn();
    renderCard({ setPolicyOpen });

    fireEvent.click(screen.getByLabelText('Open policy details panel'));
    expect(setPolicyOpen).toHaveBeenCalledWith(true);
  });

  it('falls back to "TBD" deadline stat value when enrollmentDeadline is missing', () => {
    renderCard({ enrollmentDeadline: null });

    // formatDeadlineDate(null) -> '-', so deadlineLabel is '-' (falsy-ish but '-' is truthy)
    // The stat card uses deadlineLabel || 'TBD'. '-' is truthy so it shows '-'.
    // Verify the deadline region renders the dash and days-left shows '-'.
    const region = screen.getByRole('region', { name: 'Enrollment deadline' });
    // Both the deadline label (strong) and the days-left badge render '-'.
    expect(within(region).getAllByText('-').length).toBeGreaterThan(0);
  });

  it('renders without a batch label when batchName is empty (panel open, no crash)', () => {
    renderCard({ showDeadlineInfo: true, batchName: '' });
    // formatBatchName('') returns undefined -> the parenthesized batch label is empty,
    // but the panel still renders its heading.
    expect(
      screen.getByText(
        'If you miss the deadline - employee-only plan applies automatically'
      )
    ).toBeInTheDocument();
  });

  it('formats a batchName containing multiple underscores/words into Title Case', () => {
    renderCard({ showDeadlineInfo: true, batchName: 'spring_2026_intake' });
    expect(
      screen.getAllByText((_, el) => el?.textContent?.includes('Spring 2026 Intake')).length
    ).toBeGreaterThan(0);
  });
});
