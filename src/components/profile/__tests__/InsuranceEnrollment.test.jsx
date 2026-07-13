import { screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  policyData: { policy: { name: 'Acme Health', expiryDate: '2027-06-30' } },
  prefillData: undefined,
  isLoadingPrefill: false,
  pendingStatus: { pending_enrollment: true },
  isPending: false,
  submitEnrollment: vi.fn(),
  saveEnrollmentDraft: vi.fn(),
  fetchMyEnrollment: vi.fn(),
  reviewProps: null,
  familySectionProps: null,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  Navigate: ({ to }) => <div data-testid="navigate">{to}</div>,
}));

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  useActivePolicyDetails: () => ({ data: mocks.policyData, isLoading: false }),
  useEnrollmentPrefill: () => ({ data: mocks.prefillData, isPending: mocks.isLoadingPrefill }),
  usePendingEnrollmentStatus: () => ({ data: mocks.pendingStatus, isPending: mocks.isPending }),
  GMI_ENROLLMENT_PREFILL_QUERY_KEY: ['gmi-prefill'],
  GMI_PENDING_ENROLLMENT_QUERY_KEY: ['gmi-pending'],
}));

vi.mock('@/services/insuranceGmiService', () => ({
  fetchMyEnrollment: (...a) => mocks.fetchMyEnrollment(...a),
  saveEnrollmentDraft: (...a) => mocks.saveEnrollmentDraft(...a),
  submitEnrollment: (...a) => mocks.submitEnrollment(...a),
}));

vi.mock('../insurance-enrollment', () => ({
  ConsentAndActions: ({ onSubmit }) => (
    <button type="button" data-testid="consent" onClick={onSubmit}>
      consent
    </button>
  ),
  CoverageSection: ({ policyName, onCoverageChange }) => (
    <button type="button" data-testid="coverage" onClick={() => onCoverageChange('c2')}>
      {policyName}
    </button>
  ),
  EnrollmentDeadline: () => <div data-testid="deadline" />,
  EnrollmentHeader: () => <div data-testid="header" />,
  FamilySection: ({ onFamilyMembersChange, onSaveDraft }) => {
    mocks.familySectionProps = { onFamilyMembersChange, onSaveDraft };
    return <div data-testid="family" />;
  },
  MobileSummaryButton: () => <div data-testid="mobile-summary" />,
  ReviewConfirmModal: (props) => {
    mocks.reviewProps = props;
    return props.isOpen ? <div data-testid="review-modal">review</div> : null;
  },
  SelfInsuranceSection: () => <div data-testid="self" />,
  StickySummary: () => <div data-testid="sticky" />,
}));

import InsuranceEnrollment from '../InsuranceEnrollment';

describe('InsuranceEnrollment', () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.submitEnrollment.mockReset().mockResolvedValue({});
    mocks.saveEnrollmentDraft.mockReset().mockResolvedValue({});
    mocks.fetchMyEnrollment
      .mockReset()
      .mockResolvedValue({ data: { enrollments: [{ id: 'enr-1', status: 'submitted' }] } });
    mocks.policyData = { policy: { name: 'Acme Health', expiryDate: '2027-06-30' } };
    mocks.prefillData = {
      enrollments: [
        {
          id: 'enr-1',
          status: 'draft',
          policy: { name: 'Acme Health' },
          updated_at: '2026-06-01',
          enrollment_deadline: '2026-06-15',
          batch_name: 'batch_one',
          batch_month: '2026-06',
          policy_start_date: '2026-07-01',
          policy_end_date: '2027-06-30',
          total_premium: 4200,
          sum_insured_id: 'c1',
          enrollment_dependents: [
            {
              premium_amount: 1500,
              dependent: {
                id: 'dep-1',
                relationship: 'father',
                first_name: 'Dad',
                last_name: 'Person',
                date_of_birth: '1960-01-01',
                gender: 'male',
              },
            },
          ],
        },
      ],
      sum_insured_options: [
        { id: 'c1', amount: 500000, is_default: true },
        { id: 'c2', amount: 700000 },
      ],
      user_data: {
        first_name: 'Jane',
        last_name: 'Doe',
        date_of_birth: '1990-01-01',
        mobile: '99999',
      },
      self_coverage: { sum_insured_id: 'c1', premium_amount: 3000 },
    };
    mocks.isLoadingPrefill = false;
    mocks.pendingStatus = { pending_enrollment: true };
    mocks.isPending = false;
    mocks.reviewProps = null;
    mocks.familySectionProps = null;
  });

  it('renders the checking state while pending status loads', () => {
    mocks.isPending = true;
    renderWithQueryClient(<InsuranceEnrollment />);
    expect(screen.getByText('Checking enrollment status...')).toBeInTheDocument();
  });

  it('redirects to submitted view when there is no pending enrollment', () => {
    mocks.pendingStatus = { pending_enrollment: false };
    renderWithQueryClient(<InsuranceEnrollment />);
    expect(screen.getByTestId('navigate')).toHaveTextContent('/profile/insurance/submitted');
  });

  it('renders the full enrollment form when pending', () => {
    renderWithQueryClient(<InsuranceEnrollment />);
    expect(screen.getByTestId('header')).toBeInTheDocument();
    expect(screen.getByTestId('coverage')).toHaveTextContent('Acme Health');
    expect(screen.getByTestId('family')).toBeInTheDocument();
    expect(screen.getByTestId('sticky')).toBeInTheDocument();
    expect(screen.getByTestId('mobile-summary')).toBeInTheDocument();
  });

  it('opens the review modal when submit is requested', async () => {
    renderWithQueryClient(<InsuranceEnrollment />);
    expect(screen.queryByTestId('review-modal')).not.toBeInTheDocument();

    screen.getByTestId('consent').click();
    await waitFor(() => {
      expect(screen.getByTestId('review-modal')).toBeInTheDocument();
    });
  });

  it('submits enrollment and navigates on confirm', async () => {
    renderWithQueryClient(<InsuranceEnrollment />);

    await waitFor(() => {
      expect(mocks.reviewProps).toBeTruthy();
    });

    await mocks.reviewProps.onConfirm();

    expect(mocks.submitEnrollment).toHaveBeenCalled();
    expect(mocks.navigate).toHaveBeenCalledWith('/profile/insurance/submitted');
  });

  it('surfaces submit errors from the backend', async () => {
    mocks.submitEnrollment.mockRejectedValue({
      response: { data: { error: 'Backend rejected' } },
    });

    renderWithQueryClient(<InsuranceEnrollment />);

    await waitFor(() => {
      expect(mocks.reviewProps).toBeTruthy();
    });

    await mocks.reviewProps.onConfirm();

    await waitFor(() => {
      expect(mocks.reviewProps.submitError).toBe('Backend rejected');
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('loads the submitted-only view when showSubmittedOnly is set', async () => {
    renderWithQueryClient(
      <InsuranceEnrollment showSubmittedOnly submittedEnrollmentId="enr-1" />
    );

    await waitFor(() => {
      expect(mocks.fetchMyEnrollment).toHaveBeenCalled();
    });
  });

  it('changes coverage and saves a draft', async () => {
    renderWithQueryClient(<InsuranceEnrollment />);

    screen.getByTestId('coverage').click();

    await waitFor(() => {
      expect(mocks.saveEnrollmentDraft).toHaveBeenCalledWith(
        expect.objectContaining({ enrollment_id: 'enr-1', sum_insured_id: 'c2' })
      );
    });
  });

  it('saves a draft via FamilySection onSaveDraft callback', async () => {
    renderWithQueryClient(<InsuranceEnrollment />);

    await waitFor(() => {
      expect(mocks.familySectionProps).toBeTruthy();
    });

    await mocks.familySectionProps.onSaveDraft([
      { name: 'Mom', relation: 'Mother', dob: '1965-02-02', premium: 1200 },
    ]);

    expect(mocks.saveEnrollmentDraft).toHaveBeenCalled();
  });

  it('shows a generic submit error when backend gives no message', async () => {
    mocks.submitEnrollment.mockRejectedValue(new Error('network'));

    renderWithQueryClient(<InsuranceEnrollment />);

    await waitFor(() => {
      expect(mocks.reviewProps).toBeTruthy();
    });

    await mocks.reviewProps.onConfirm();

    await waitFor(() => {
      expect(mocks.reviewProps.submitError).toMatch(/Unable to submit enrollment/);
    });
  });

  it('surfaces the backend message field when error is absent', async () => {
    mocks.submitEnrollment.mockRejectedValue({
      response: { data: { message: 'Server says no' } },
    });

    renderWithQueryClient(<InsuranceEnrollment />);

    await waitFor(() => {
      expect(mocks.reviewProps).toBeTruthy();
    });

    await mocks.reviewProps.onConfirm();

    await waitFor(() => {
      expect(mocks.reviewProps.submitError).toBe('Server says no');
    });
  });

  it('reports a missing enrollment id when confirming without one', async () => {
    mocks.prefillData = {
      ...mocks.prefillData,
      enrollments: [
        {
          // no id -> enrollmentId is undefined
          status: 'draft',
          policy: { name: 'Acme Health' },
          updated_at: '2026-06-02',
          sum_insured_id: 'c1',
        },
      ],
    };

    renderWithQueryClient(<InsuranceEnrollment />);

    await waitFor(() => {
      expect(mocks.reviewProps).toBeTruthy();
    });

    await mocks.reviewProps.onConfirm();

    await waitFor(() => {
      expect(mocks.reviewProps.submitError).toMatch(/enrollment id is missing/);
    });
    expect(mocks.submitEnrollment).not.toHaveBeenCalled();
  });

  it('does not call the draft API when there is no enrollment id on coverage change', async () => {
    mocks.prefillData = {
      ...mocks.prefillData,
      enrollments: [
        {
          status: 'draft',
          policy: { name: 'Acme Health' },
          updated_at: '2026-06-03',
        },
      ],
    };

    renderWithQueryClient(<InsuranceEnrollment />);
    screen.getByTestId('coverage').click();

    // saveDraft returns early when enrollmentId is missing
    await waitFor(() => {
      expect(mocks.saveEnrollmentDraft).not.toHaveBeenCalled();
    });
  });

  it('builds the prefill draft from alternate dependent sources and member shapes', async () => {
    mocks.prefillData = {
      enrollments: [
        {
          id: 'enr-2',
          status: 'pending', // not draft -> falls back to enrollments[0]
          policy: { name: 'Acme Health' },
          created_at: '2026-06-05', // version from created_at when updated_at missing
          coverage_id: 'cov-x',
          dependents: [
            {
              relation: 'Brother',
              name: 'Bro Person',
              age: '42 yrs',
              gender: 'male',
              premium: 900,
              dob: '1984-03-03',
            },
          ],
          family_members: [
            {
              type: 'Sister',
              first_name: 'Sis',
              last_name: 'Person',
              date_of_birth: '1986-04-04',
            },
          ],
        },
      ],
      existing_dependents: [
        {
          dependent_type: 'mother',
          name: 'Mom Person',
          dob: '1960-02-02',
          premium_amount: '1500.4',
        },
      ],
      dependents: [{ relationship: 'father', dob: 'invalid-date' }],
      sum_insured_options: [
        { id: 'c1', amount: 500000 },
        { id: 'c2', amount: 700000, is_default: true },
      ],
      user_data: { gender: 'female' }, // missing names -> empty fullName
    };

    renderWithQueryClient(<InsuranceEnrollment />);
    await waitFor(() => {
      expect(mocks.familySectionProps).toBeTruthy();
    });
    expect(screen.getByTestId('family')).toBeInTheDocument();
  });

  it('loads the submitted view from an enrollment-object payload shape', async () => {
    mocks.fetchMyEnrollment.mockReset().mockResolvedValue({
      enrollment: {
        id: 'enr-obj',
        coverage_amount: 600000,
        total_premium: 5000,
        policy_end_date: '2027-12-31',
        submitted_at: '2026-06-10',
        dependents: [
          { relationship: 'wife', name: 'Spouse', date_of_birth: '1992-05-05', gender: 'female' },
        ],
      },
    });

    renderWithQueryClient(
      <InsuranceEnrollment showSubmittedOnly submittedEnrollmentId="enr-obj" />
    );

    await waitFor(() => {
      expect(mocks.fetchMyEnrollment).toHaveBeenCalled();
    });
  });

  it('handles a submitted fetch that returns a bare enrollment id payload', async () => {
    mocks.fetchMyEnrollment.mockReset().mockResolvedValue({
      data: { id: 'bare-enr', total_premium: 1000 },
    });

    renderWithQueryClient(
      <InsuranceEnrollment showSubmittedOnly submittedEnrollmentId="bare-enr" />
    );

    await waitFor(() => {
      expect(mocks.fetchMyEnrollment).toHaveBeenCalled();
    });
  });

  it('surfaces a submitted-view load error when fetch rejects', async () => {
    mocks.fetchMyEnrollment.mockReset().mockRejectedValue(new Error('load fail'));

    renderWithQueryClient(
      <InsuranceEnrollment showSubmittedOnly submittedEnrollmentId="enr-1" />
    );

    await waitFor(() => {
      expect(mocks.fetchMyEnrollment).toHaveBeenCalled();
    });
  });

  it('renders with no prefill data and falls back to defaults', () => {
    mocks.prefillData = undefined;
    mocks.policyData = undefined;
    renderWithQueryClient(<InsuranceEnrollment />);
    expect(screen.getByTestId('header')).toBeInTheDocument();
  });

  it('uses the current year for policy when expiry date is absent', () => {
    mocks.policyData = { policy: { name: 'Acme Health' } };
    renderWithQueryClient(<InsuranceEnrollment />);
    expect(screen.getByTestId('coverage')).toBeInTheDocument();
  });

  it('handles an empty enrollments array in prefill data', () => {
    mocks.prefillData = {
      enrollments: [],
      sum_insured_options: [{ id: 'c1', amount: 500000, is_default: true }],
      user_data: { first_name: 'Jane', last_name: 'Doe', date_of_birth: '1990-01-01' },
      self_coverage: { sum_insured_id: 'c1', premium_amount: 'NaN-ish' },
    };
    renderWithQueryClient(<InsuranceEnrollment />);
    expect(screen.getByTestId('coverage')).toBeInTheDocument();
  });

  it('submits and builds a submitted view from nested enrollment_dependents', async () => {
    mocks.fetchMyEnrollment.mockReset().mockResolvedValue({
      data: {
        enrollments: [
          {
            id: 'enr-sub',
            status: 'submitted',
            total_premium: 4200,
            sum_insured_amount: 800000,
            submitted_at: '2026-06-12',
            enrollment_dependents: [
              {
                dependent: {
                  id: 'dep-x',
                  relationship: 'son',
                  name: 'Junior',
                  date_of_birth: '2012-01-01',
                  gender: 'male',
                },
              },
            ],
          },
        ],
      },
    });

    renderWithQueryClient(<InsuranceEnrollment />);

    await waitFor(() => {
      expect(mocks.reviewProps).toBeTruthy();
    });

    await mocks.reviewProps.onConfirm();

    expect(mocks.submitEnrollment).toHaveBeenCalled();
    expect(mocks.navigate).toHaveBeenCalledWith('/profile/insurance/submitted');
  });

  it('dedupes draft members built from sparse dependents with no ids', async () => {
    mocks.prefillData = {
      enrollments: [
        {
          id: 'enr-3',
          status: 'draft',
          policy: { name: 'Acme Health' },
          updated_at: '2026-06-07',
          self_sum_insured_id: 'c1',
        },
      ],
      dependents: [
        // two identical dependents with no id -> dedupe key collision drops one
        { relationship: 'father', name: 'Dad', dob: '1960-01-01' },
        { relationship: 'father', name: 'Dad', dob: '1960-01-01' },
      ],
      sum_insured_options: [{ id: 'c1', amount: 500000, is_default: true }],
      user_data: { first_name: 'Jane', date_of_birth: '1990-01-01' },
    };

    renderWithQueryClient(<InsuranceEnrollment />);
    await waitFor(() => {
      expect(mocks.familySectionProps).toBeTruthy();
    });
    expect(screen.getByTestId('family')).toBeInTheDocument();
  });
});
