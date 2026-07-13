import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../EnrollmentFormSections', () => ({
  getDisplayRelation: (r) => r ?? '-',
  formatDobDisplay: (v) => (v ? `dob:${v}` : '-'),
}));

import ReviewConfirmModal from '../ReviewConfirmModal';

const baseProps = {
  isOpen: true,
  onClose: vi.fn(),
  onConfirm: vi.fn(),
  familyMembers: [
    { id: 'm1', name: 'Spouse', dob: '1992-03-03', relation: 'Wife', age: 33, premium: 1200 },
  ],
  selectedCoverageAmount: 500000,
  policyName: 'Acme Health',
  policyStartDate: '2026-07-01',
  policyEndDate: '2027-06-30',
  selfDetails: { name: 'Jane', dob: '1990-01-01', age: 36, premium: 3000 },
};

describe('ReviewConfirmModal', () => {
  it('returns null when closed', () => {
    const { container } = render(<ReviewConfirmModal {...baseProps} isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders policy details, premium breakdown and total', () => {
    render(<ReviewConfirmModal {...baseProps} />);

    expect(screen.getByText('Review & Confirm Enrollment')).toBeInTheDocument();
    expect(screen.getAllByText('Acme Health').length).toBeGreaterThan(0);
    expect(screen.getByText('Spouse')).toBeInTheDocument();
    expect(screen.getByText(/Policy tenure/)).toBeInTheDocument();
    // Total premium row mentions members count (self + 1 dependent = 2)
    expect(screen.getByText(/Total Premium \(2 members\)/)).toBeInTheDocument();
  });

  it('disables confirm until checkbox is ticked, then fires onConfirm', () => {
    const onConfirm = vi.fn();
    render(<ReviewConfirmModal {...baseProps} onConfirm={onConfirm} />);

    const confirmBtn = screen.getByText('Confirm & Submit').closest('button');
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/I confirm/));
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalled();
  });

  it('does not fire onConfirm via handleConfirm when not checked', () => {
    const onConfirm = vi.fn();
    render(<ReviewConfirmModal {...baseProps} onConfirm={onConfirm} />);
    // clicking the disabled button does nothing; assert state remains unconfirmed
    fireEvent.click(screen.getByText('Confirm & Submit').closest('button'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('fires onClose on Review Again and close icon', () => {
    const onClose = vi.fn();
    render(<ReviewConfirmModal {...baseProps} onClose={onClose} />);

    fireEvent.click(screen.getByText('Review Again'));
    fireEvent.click(screen.getByLabelText('Close dialog'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows submitting state and submit error', () => {
    render(
      <ReviewConfirmModal
        {...baseProps}
        isSubmitting
        submitError="Something failed"
      />
    );

    expect(screen.getByText('Submitting...')).toBeInTheDocument();
    expect(screen.getByText('Something failed')).toBeInTheDocument();
  });

  it('renders dash defaults when amounts/policy missing', () => {
    render(
      <ReviewConfirmModal
        {...baseProps}
        policyName=""
        selectedCoverageAmount="abc"
        policyStartDate=""
        policyEndDate=""
        familyMembers={[]}
        selfDetails={{}}
      />
    );

    // policy tenure block hidden when dates absent
    expect(screen.queryByText(/Policy tenure/)).not.toBeInTheDocument();
    expect(screen.getByText(/Total Premium \(1 members\)/)).toBeInTheDocument();
  });
});
