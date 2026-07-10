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
  it('renders welcome, deadline, policy copy and CTA', () => {
    render(<InsuranceDetailsCard {...baseProps} />);

    expect(screen.getByText('Welcome, Jane Doe')).toBeInTheDocument();
    expect(screen.getByText(/Open Enrollment - Closes Jun 15, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Enrollment closes/)).toBeInTheDocument();
    expect(screen.getByText('5 days left')).toBeInTheDocument();
    expect(screen.getByText('Acme Health')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Insurance Policy Document' })).toHaveAttribute(
      'href',
      'https://aziro.keka.com/#/org/documents/org/folder/2796/document/48587'
    );
    expect(screen.getByRole('button', { name: /Continue Enrollment/i })).toBeInTheDocument();
  });

  it('wires up continue enrollment handler', () => {
    const onContinueEnrollment = vi.fn();

    render(<InsuranceDetailsCard {...baseProps} onContinueEnrollment={onContinueEnrollment} />);

    fireEvent.click(screen.getByText('Continue Enrollment'));
    expect(onContinueEnrollment).toHaveBeenCalled();
  });

  it('handles missing batchName gracefully', () => {
    render(<InsuranceDetailsCard {...baseProps} batchName="" />);
    expect(screen.getByText('Welcome, Jane Doe')).toBeInTheDocument();
  });
});
