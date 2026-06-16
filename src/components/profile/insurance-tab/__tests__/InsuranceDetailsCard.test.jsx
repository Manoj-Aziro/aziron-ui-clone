import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/components/profile/insurance-enrollment/EnrollmentFormSections', () => ({
  formatDeadlineDate: (v) => (v ? 'Jun 15, 2026' : '-'),
  getDaysLeftText: (v) => (v ? '5 days left' : '-'),
}));

import InsuranceDetailsCard from '../InsuranceDetailsCard';

const baseProps = {
  displayName: 'Jane Doe',
  showDeadlineInfo: false,
  setShowDeadlineInfo: vi.fn(),
  setPolicyOpen: vi.fn(),
  onContinueEnrollment: vi.fn(),
  enrollmentDeadline: '2026-06-15',
  batchName: 'batch_one',
  policyName: 'Acme Health',
  dependentCount: 2,
};

describe('InsuranceDetailsCard', () => {
  it('renders welcome, deadline and stat cards (with dependents)', () => {
    render(<InsuranceDetailsCard {...baseProps} />);

    expect(screen.getByText('Welcome, Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Enrollment Deadline')).toBeInTheDocument();
    expect(screen.getByText('Self + Family Dependents')).toBeInTheDocument();
    expect(screen.getByText('5 days left')).toBeInTheDocument();
    // deadline info collapsed
    expect(
      screen.queryByText(/employee-only plan applies automatically/)
    ).not.toBeInTheDocument();
  });

  it('renders self-only coverage when no dependents', () => {
    render(<InsuranceDetailsCard {...baseProps} dependentCount={0} />);
    expect(screen.getByText('Self only')).toBeInTheDocument();
  });

  it('shows deadline info panel when expanded', () => {
    render(<InsuranceDetailsCard {...baseProps} showDeadlineInfo />);
    expect(
      screen.getByText(/employee-only plan applies automatically/)
    ).toBeInTheDocument();
  });

  it('wires up button handlers', () => {
    const setShowDeadlineInfo = vi.fn();
    const setPolicyOpen = vi.fn();
    const onContinueEnrollment = vi.fn();

    render(
      <InsuranceDetailsCard
        {...baseProps}
        setShowDeadlineInfo={setShowDeadlineInfo}
        setPolicyOpen={setPolicyOpen}
        onContinueEnrollment={onContinueEnrollment}
      />
    );

    fireEvent.click(screen.getByText('What if I miss the deadline?'));
    expect(setShowDeadlineInfo).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByText('Continue Enrollment'));
    expect(onContinueEnrollment).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Open policy details panel'));
    expect(setPolicyOpen).toHaveBeenCalledWith(true);
  });

  it('handles missing batchName gracefully', () => {
    render(<InsuranceDetailsCard {...baseProps} batchName="" showDeadlineInfo />);
    expect(screen.getByText('Welcome, Jane Doe')).toBeInTheDocument();
  });
});
