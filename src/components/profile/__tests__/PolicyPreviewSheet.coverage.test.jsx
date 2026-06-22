import { render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PolicyPreviewSheet from '@/components/profile/PolicyPreviewSheet';
import { POLICY } from '@/constants/profile.constants';

// Control the prefill data returned by the policy hook.
const mockUseEnrollmentPrefill = vi.fn();

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  useEnrollmentPrefill: (...args) => mockUseEnrollmentPrefill(...args),
}));

const renderSheet = (props = {}) =>
  render(
    <PolicyPreviewSheet
      policyOpen
      setPolicyOpen={props.setPolicyOpen || vi.fn()}
      handleProceed={props.handleProceed || vi.fn()}
      {...props}
    />
  );

describe('PolicyPreviewSheet', () => {
  beforeEach(() => {
    mockUseEnrollmentPrefill.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders default POLICY fallbacks when there is no prefill data', () => {
    mockUseEnrollmentPrefill.mockReturnValue({ data: undefined });

    renderSheet();

    // Header title + default policy name fallback.
    expect(screen.getByText('Policy Preview')).toBeInTheDocument();
    expect(screen.getByText(POLICY.name)).toBeInTheDocument();

    // Summary metric labels are always present.
    expect(screen.getByText('Sum Insured')).toBeInTheDocument();
    expect(screen.getByText('Premium')).toBeInTheDocument();
    expect(screen.getByText('Hospitals')).toBeInTheDocument();

    // Default metric values from POLICY constant.
    expect(screen.getByText(POLICY.sumInsured)).toBeInTheDocument();
    expect(screen.getByText(POLICY.premiumRange)).toBeInTheDocument();
    expect(screen.getByText(POLICY.networkHospitals)).toBeInTheDocument();
  });

  it('renders the coverage types and key highlights from POLICY', () => {
    mockUseEnrollmentPrefill.mockReturnValue({ data: null });

    renderSheet();

    expect(screen.getByText("What's covered")).toBeInTheDocument();
    expect(screen.getByText('Key highlights')).toBeInTheDocument();

    // Every coverage type label + description is rendered.
    POLICY.coverageTypes.forEach(({ label, desc }) => {
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText(desc)).toBeInTheDocument();
    });

    // Every highlight is rendered.
    POLICY.highlights.forEach((highlight) => {
      expect(screen.getByText(highlight)).toBeInTheDocument();
    });
  });

  it('uses the enrollment policy name when present (enrollments[0].policy.name)', () => {
    mockUseEnrollmentPrefill.mockReturnValue({
      data: {
        enrollments: [{ policy: { name: 'Enrollment Policy Name' } }],
        policy: { name: 'Should Not Be Used' },
      },
    });

    renderSheet();

    expect(screen.getByText('Enrollment Policy Name')).toBeInTheDocument();
    expect(screen.queryByText('Should Not Be Used')).not.toBeInTheDocument();
  });

  it('falls back to policy.name when enrollments name is missing', () => {
    mockUseEnrollmentPrefill.mockReturnValue({
      data: {
        enrollments: [{}],
        policy: { name: 'Top Level Policy Name' },
      },
    });

    renderSheet();

    expect(screen.getByText('Top Level Policy Name')).toBeInTheDocument();
  });

  it('formats sum insured and premium from prefill self_coverage', () => {
    mockUseEnrollmentPrefill.mockReturnValue({
      data: {
        self_coverage: {
          sum_insured_amount: 1000000,
          premium_amount: 4199.6,
        },
        policy: { network_hospitals: '7,500+' },
      },
    });

    renderSheet();

    // 1,000,000 -> Indian grouping ₹10,00,000.
    expect(screen.getByText('₹10,00,000')).toBeInTheDocument();
    // 4199.6 rounds to 4200 -> ₹4,200/yr.
    expect(screen.getByText('₹4,200/yr')).toBeInTheDocument();
    // network hospitals from prefill.policy.
    expect(screen.getByText('7,500+')).toBeInTheDocument();
  });

  it('falls back to defaults when sum insured is absent and premium is not finite', () => {
    mockUseEnrollmentPrefill.mockReturnValue({
      data: {
        self_coverage: {
          // No sum_insured_amount -> default.
          premium_amount: 'not-a-number', // not finite -> default.
        },
      },
    });

    renderSheet();

    expect(screen.getByText(POLICY.sumInsured)).toBeInTheDocument();
    expect(screen.getByText(POLICY.premiumRange)).toBeInTheDocument();
    // No prefill.policy.network_hospitals -> default.
    expect(screen.getByText(POLICY.networkHospitals)).toBeInTheDocument();
  });

  it('formats a zero premium (finite) as ₹0/yr', () => {
    mockUseEnrollmentPrefill.mockReturnValue({
      data: {
        self_coverage: {
          sum_insured_amount: 500000,
          premium_amount: 0,
        },
      },
    });

    renderSheet();

    expect(screen.getByText('₹0/yr')).toBeInTheDocument();
    expect(screen.getByText('₹5,00,000')).toBeInTheDocument();
  });

  it('calls setPolicyOpen(false) and handleProceed when Continue Enrollment is clicked', () => {
    mockUseEnrollmentPrefill.mockReturnValue({ data: undefined });
    const setPolicyOpen = vi.fn();
    const handleProceed = vi.fn();

    renderSheet({ setPolicyOpen, handleProceed });

    const button = screen.getByRole('button', { name: /Continue Enrollment/i });
    fireEvent.click(button);

    expect(setPolicyOpen).toHaveBeenCalledWith(false);
    expect(handleProceed).toHaveBeenCalledTimes(1);
  });

  it('does not render sheet content when policyOpen is false', () => {
    mockUseEnrollmentPrefill.mockReturnValue({ data: undefined });

    renderSheet({ policyOpen: false });

    // Radix dialog does not mount content when closed.
    expect(screen.queryByText('Policy Preview')).not.toBeInTheDocument();
  });
});
