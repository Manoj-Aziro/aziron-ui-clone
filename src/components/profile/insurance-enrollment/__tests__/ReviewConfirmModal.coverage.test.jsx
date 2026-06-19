import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import ReviewConfirmModal from '../ReviewConfirmModal';

// lucide-react icons -> tiny stubs (preserve other icons used elsewhere in the bundle)
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  const make = (name) => (props) => <span data-testid={`icon-${name}`} {...props} />;
  return {
    ...actual,
    CircleCheck: make('circle-check'),
    Shield: make('shield'),
    X: make('x'),
  };
});

const baseProps = {
  isOpen: true,
  onClose: vi.fn(),
  familyMembers: [],
  selectedCoverageAmount: 500000,
  policyName: 'Aziron Gold Plan',
  policyStartDate: '2026-01-01',
  policyEndDate: '2026-12-31',
  selfDetails: { name: 'John Doe', dob: '1990-05-15', age: 36, premium: 1200 },
  isSubmitting: false,
  submitError: '',
  onConfirm: vi.fn(),
};

const renderModal = (overrides = {}) =>
  render(<ReviewConfirmModal {...baseProps} {...overrides} />);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ReviewConfirmModal', () => {
  it('renders nothing when isOpen is false', () => {
    const { container } = renderModal({ isOpen: false });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders header, policy details, and resolved coverage amount when open', () => {
    renderModal();
    expect(screen.getByText('Review & Confirm Enrollment')).toBeInTheDocument();
    // policyName appears in header card and in the consent label
    expect(screen.getAllByText('Aziron Gold Plan').length).toBeGreaterThanOrEqual(1);
    // formatCurrency uses ₹ + en-IN grouping
    expect(screen.getByText('₹5,00,000')).toBeInTheDocument();
    // policy tenure shown when both dates present
    expect(screen.getByText(/Policy tenure:/)).toBeInTheDocument();
  });

  it('falls back to "-" for missing policy name and invalid coverage amount', () => {
    renderModal({ policyName: '', selectedCoverageAmount: 'not-a-number' });
    // sum insured line should render the dash fallback
    const sumInsured = screen.getByText('Sum insured:').closest('p');
    expect(within(sumInsured).getByText('-')).toBeInTheDocument();
  });

  it('does not render policy tenure when start/end dates are missing', () => {
    renderModal({ policyStartDate: '', policyEndDate: '' });
    expect(screen.queryByText(/Policy tenure:/)).not.toBeInTheDocument();
  });

  it('renders self row with employee fallback name and dash age when age is not finite', () => {
    renderModal({ selfDetails: { dob: '', age: undefined, premium: undefined } });
    // name fallback
    expect(screen.getByText('Employee')).toBeInTheDocument();
    // self premium falls back to 0 when premium not finite
    expect(screen.getAllByText('₹0').length).toBeGreaterThanOrEqual(1);
  });

  it('renders self age as years when finite', () => {
    renderModal();
    expect(screen.getByText('36 years')).toBeInTheDocument();
  });

  it('renders dependent rows including premium/age branches and totals', () => {
    const familyMembers = [
      { id: 'm1', name: 'Jane Doe', dob: '1992-03-10', relation: 'wife', age: 34, premium: 800 },
      // member with non-finite premium -> 0, non-finite age -> '-', empty name -> '-'
      { id: 'm2', name: '', dob: '', relation: '', age: undefined, premium: undefined },
    ];
    renderModal({ familyMembers });

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    // wife relation display via getDisplayRelation
    expect(screen.getByText('Wife')).toBeInTheDocument();
    expect(screen.getByText('34 years')).toBeInTheDocument();

    // total members = dependents (2) + 1 self = 3
    expect(screen.getByText('Total Premium (3 members)')).toBeInTheDocument();
    // total premium = self 1200 + 800 + 0 = 2000
    expect(screen.getByText('₹2,000')).toBeInTheDocument();
  });

  it('renders empty dependent name/meta fallback dashes', () => {
    const familyMembers = [
      { id: 'm2', name: '', dob: '', relation: 'cousin', age: undefined, premium: undefined },
    ];
    renderModal({ familyMembers, selfDetails: { name: 'Self', premium: 0 } });
    // getDisplayRelation capitalizes unknown relation
    expect(screen.getByText('Cousin')).toBeInTheDocument();
    // dash fallbacks present for empty name + meta + age
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(1);
  });

  it('shows submit error when provided', () => {
    renderModal({ submitError: 'Something went wrong' });
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });

  it('does not render submit error paragraph when empty', () => {
    renderModal({ submitError: '' });
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument();
  });

  it('calls onClose via the X button and resets confirm state', () => {
    const onClose = vi.fn();
    renderModal({ onClose });
    fireEvent.click(screen.getByLabelText('Close dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose via the "Review Again" button', () => {
    const onClose = vi.fn();
    renderModal({ onClose });
    fireEvent.click(screen.getByRole('button', { name: 'Review Again' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps confirm button disabled and does not call onConfirm until checkbox is checked', () => {
    const onConfirm = vi.fn();
    renderModal({ onConfirm });
    const confirmBtn = screen.getByRole('button', { name: /Confirm & Submit/ });
    expect(confirmBtn).toBeDisabled();

    // clicking disabled button should not invoke onConfirm
    fireEvent.click(confirmBtn);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('enables confirm after checking the box and calls onConfirm', () => {
    const onConfirm = vi.fn();
    renderModal({ onConfirm });

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    const confirmBtn = screen.getByRole('button', { name: /Confirm & Submit/ });
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('handleConfirm guard returns early when somehow invoked unchecked (covered via disabled state)', () => {
    // Toggle on then off to exercise the onChange false branch, ensuring guard path
    const onConfirm = vi.fn();
    renderModal({ onConfirm });
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox); // true
    fireEvent.click(checkbox); // false
    expect(checkbox).not.toBeChecked();
    const confirmBtn = screen.getByRole('button', { name: /Confirm & Submit/ });
    expect(confirmBtn).toBeDisabled();
    fireEvent.click(confirmBtn);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('shows submitting state and disables confirm even when checked', () => {
    renderModal({ isSubmitting: true });
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    const confirmBtn = screen.getByRole('button', { name: /Submitting/ });
    expect(confirmBtn).toBeDisabled();
    expect(screen.getByText('Submitting...')).toBeInTheDocument();
  });

  it('resets checkbox state when reopened after close', () => {
    const onClose = vi.fn();
    const { rerender } = renderModal({ onClose });
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    // close clears local confirmChecked
    fireEvent.click(screen.getByLabelText('Close dialog'));
    expect(onClose).toHaveBeenCalled();

    // simulate parent closing then reopening
    rerender(<ReviewConfirmModal {...baseProps} onClose={onClose} isOpen={false} />);
    rerender(<ReviewConfirmModal {...baseProps} onClose={onClose} isOpen />);
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });
});
