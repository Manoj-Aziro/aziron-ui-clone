import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({ prefillData: undefined }));

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  useEnrollmentPrefill: () => ({ data: mocks.prefillData }),
}));

import PolicyPreviewSheet from '../PolicyPreviewSheet';

describe('PolicyPreviewSheet', () => {
  beforeEach(() => {
    mocks.prefillData = undefined;
  });

  it('renders nothing visible when closed', () => {
    render(<PolicyPreviewSheet policyOpen={false} setPolicyOpen={vi.fn()} handleProceed={vi.fn()} />);
    expect(screen.queryByText('Policy Preview')).not.toBeInTheDocument();
  });

  it('renders open sheet with fallback POLICY constants', () => {
    render(<PolicyPreviewSheet policyOpen setPolicyOpen={vi.fn()} handleProceed={vi.fn()} />);

    expect(screen.getByText('Policy Preview')).toBeInTheDocument();
    expect(screen.getByText('Sum Insured')).toBeInTheDocument();
    expect(screen.getByText('Continue Enrollment')).toBeInTheDocument();
    expect(screen.getByText(/What's covered/)).toBeInTheDocument();
  });

  it('renders prefill-derived metrics when available', () => {
    mocks.prefillData = {
      enrollments: [{ policy: { name: 'Acme Health' } }],
      self_coverage: { sum_insured_amount: 500000, premium_amount: 4200 },
      policy: { network_hospitals: '12,000+' },
    };

    render(<PolicyPreviewSheet policyOpen setPolicyOpen={vi.fn()} handleProceed={vi.fn()} />);

    expect(screen.getByText('Acme Health')).toBeInTheDocument();
    expect(screen.getByText('12,000+')).toBeInTheDocument();
  });

  it('invokes setPolicyOpen(false) and handleProceed on Continue', () => {
    const setPolicyOpen = vi.fn();
    const handleProceed = vi.fn();
    render(
      <PolicyPreviewSheet policyOpen setPolicyOpen={setPolicyOpen} handleProceed={handleProceed} />
    );

    fireEvent.click(screen.getByText('Continue Enrollment'));
    expect(setPolicyOpen).toHaveBeenCalledWith(false);
    expect(handleProceed).toHaveBeenCalled();
  });
});
