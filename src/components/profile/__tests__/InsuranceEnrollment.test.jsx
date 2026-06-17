import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ----- Mock react-router-dom -----
const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  Navigate: ({ to }) => <div data-testid="navigate" data-to={to} />,
}));

// ----- Mock react-query (queryClient) -----
const mockInvalidateQueries = vi.fn();
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
}));

// ----- Mock insurance hooks -----
const mockUseActivePolicyDetails = vi.fn();
const mockUseEnrollmentPrefill = vi.fn();
const mockUsePendingEnrollmentStatus = vi.fn();
vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  useActivePolicyDetails: (...args) => mockUseActivePolicyDetails(...args),
  useEnrollmentPrefill: (...args) => mockUseEnrollmentPrefill(...args),
  usePendingEnrollmentStatus: (...args) => mockUsePendingEnrollmentStatus(...args),
  GMI_ENROLLMENT_PREFILL_QUERY_KEY: ['gmi', 'enrollment', 'prefill'],
  GMI_PENDING_ENROLLMENT_QUERY_KEY: ['gmi', 'user', 'pending-enrollment'],
}));

// ----- Mock services -----
const mockFetchMyEnrollment = vi.fn();
const mockSaveEnrollmentDraft = vi.fn();
const mockSubmitEnrollment = vi.fn();
vi.mock('@/services/insuranceGmiService', () => ({
  fetchMyEnrollment: (...args) => mockFetchMyEnrollment(...args),
  saveEnrollmentDraft: (...args) => mockSaveEnrollmentDraft(...args),
  submitEnrollment: (...args) => mockSubmitEnrollment(...args),
}));

// ----- Mock child section components -----
vi.mock('../insurance-enrollment', () => ({
  EnrollmentHeader: ({ mobile }) => <div data-testid="header">header:{mobile}</div>,
  EnrollmentDeadline: ({ enrollmentDeadline, batchName, batchMonth }) => (
    <div data-testid="deadline">
      deadline:{enrollmentDeadline}|{batchName}|{batchMonth}
    </div>
  ),
  CoverageSection: ({ selectedCoverage, onCoverageChange, policyName, coverageOptions }) => (
    <div data-testid="coverage">
      <span data-testid="coverage-selected">{selectedCoverage}</span>
      <span data-testid="coverage-policy">{policyName}</span>
      <span data-testid="coverage-count">{coverageOptions.length}</span>
      <button data-testid="coverage-change" onClick={() => onCoverageChange('cov-2')}>
        change
      </button>
    </div>
  ),
  SelfInsuranceSection: ({ selfDetails }) => (
    <div data-testid="self">{selfDetails?.name || 'no-self'}</div>
  ),
  FamilySection: ({ initialFamilyMembers, onFamilyMembersChange, onSaveDraft, enrollmentId }) => (
    <div data-testid="family">
      <span data-testid="family-count">{initialFamilyMembers.length}</span>
      <span data-testid="family-enrollment-id">{enrollmentId || ''}</span>
      <button
        data-testid="family-change"
        onClick={() =>
          onFamilyMembersChange([
            { id: 'm1', relation: 'Father', dob: '1960-01-01', name: 'Dad', premium: 100 },
          ])
        }
      >
        family-change
      </button>
      <button
        data-testid="family-save"
        onClick={() =>
          onSaveDraft([
            { id: 'm1', relation: 'Father', dob: '1960-01-01', name: 'Dad', premium: 100 },
          ])
        }
      >
        family-save
      </button>
    </div>
  ),
  ConsentAndActions: ({ hasFamilyMember, hasCoverage, onSubmit }) => (
    <div data-testid="consent">
      <span data-testid="consent-family">{String(hasFamilyMember)}</span>
      <span data-testid="consent-coverage">{String(hasCoverage)}</span>
      <button data-testid="open-review" onClick={onSubmit}>
        open-review
      </button>
    </div>
  ),
  StickySummary: ({ selectedCoverage, familyMembers, totalPremium }) => (
    <div data-testid="sticky">
      sticky:{selectedCoverage}|{familyMembers.length}|{totalPremium}
    </div>
  ),
  MobileSummaryButton: () => <div data-testid="mobile-summary" />,
  ReviewConfirmModal: ({ isOpen, onConfirm, onClose, isSubmitting, submitError }) =>
    isOpen ? (
      <div data-testid="review-modal">
        <span data-testid="review-submitting">{String(isSubmitting)}</span>
        {submitError ? <span data-testid="review-error">{submitError}</span> : null}
        <button data-testid="confirm-submit" onClick={onConfirm}>
          confirm
        </button>
        <button data-testid="close-review" onClick={onClose}>
          close
        </button>
      </div>
    ) : null,
}));

// constants is real (no need to mock); import after mocks
import InsuranceEnrollment from '../InsuranceEnrollment';

const basePrefill = {
  mobile: '9999999999',
  user_data: {
    first_name: 'John',
    last_name: 'Doe',
    date_of_birth: '1990-05-15',
    gender: 'male',
  },
  sum_insured_options: [
    { id: 'cov-1', amount: 500000, is_default: true },
    { id: 'cov-2', amount: 1000000 },
  ],
  self_coverage: { premium_amount: 2500 },
  enrollments: [
    {
      id: 'enr-1',
      status: 'draft',
      updated_at: '2026-01-01T00:00:00Z',
      enrollment_deadline: '2026-06-30',
      batch_name: 'Batch A',
      batch_month: 'June',
      policy_start_date: '2026-07-01',
      policy_end_date: '2027-06-30',
      total_premium: 5000,
      policy: { name: 'HealthFirst Group Mediclaim' },
      sum_insured_id: 'cov-1',
      enrollment_dependents: [
        {
          premium_amount: 1200,
          dependent: {
            id: 'dep-1',
            relationship: 'father',
            first_name: 'Senior',
            last_name: 'Doe',
            date_of_birth: '1960-03-10',
            gender: 'male',
          },
        },
      ],
    },
  ],
};

const basePolicy = {
  policy: { name: 'Active Policy Name', expiryDate: '2027-12-31' },
  coverageOptions: [{ id: 'cov-1', amount: 500000 }],
};

function setPending(pending) {
  mockUsePendingEnrollmentStatus.mockReturnValue({
    data: { pending_enrollment: pending },
    isPending: false,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseActivePolicyDetails.mockReturnValue({ data: basePolicy, isLoading: false });
  mockUseEnrollmentPrefill.mockReturnValue({ data: basePrefill, isPending: false });
  setPending(true);
  mockSaveEnrollmentDraft.mockResolvedValue({});
  mockSubmitEnrollment.mockResolvedValue({});
  mockFetchMyEnrollment.mockResolvedValue({ data: {} });
});

describe('InsuranceEnrollment - gating states', () => {
  it('shows a checking message while pending status is loading', () => {
    mockUsePendingEnrollmentStatus.mockReturnValue({ data: undefined, isPending: true });
    render(<InsuranceEnrollment />);
    expect(screen.getByText('Checking enrollment status...')).toBeInTheDocument();
  });

  it('redirects to submitted route when there is no pending enrollment', () => {
    setPending(false);
    render(<InsuranceEnrollment />);
    const nav = screen.getByTestId('navigate');
    expect(nav).toHaveAttribute('data-to', '/profile/insurance/submitted');
  });
});

describe('InsuranceEnrollment - main render with prefill', () => {
  it('renders all sections and prefills coverage, family, and self details', () => {
    render(<InsuranceEnrollment />);

    // coverage prefilled from enrollment sum_insured_id
    expect(screen.getByTestId('coverage-selected')).toHaveTextContent('cov-1');
    expect(screen.getByTestId('coverage-count')).toHaveTextContent('2');
    // family prefilled from enrollment_dependents
    expect(screen.getByTestId('family-count')).toHaveTextContent('1');
    // self details computed
    expect(screen.getByTestId('self')).toHaveTextContent('John Doe');
    // header mobile passed through
    expect(screen.getByTestId('header')).toHaveTextContent('9999999999');
    // deadline metadata
    expect(screen.getByTestId('deadline')).toHaveTextContent('Batch A');
    // consent reflects hasCoverage true, hasFamilyMember true (summary set from prefill)
    expect(screen.getByTestId('consent-coverage')).toHaveTextContent('true');
    expect(screen.getByTestId('consent-family')).toHaveTextContent('true');
    // enrollment id passed to family section
    expect(screen.getByTestId('family-enrollment-id')).toHaveTextContent('enr-1');
  });

  it('falls back to default coverage from prefill options when enrollment has no coverage id', () => {
    const prefill = {
      ...basePrefill,
      enrollments: [
        {
          id: 'enr-9',
          status: 'draft',
          updated_at: '2026-02-02T00:00:00Z',
          policy: { name: 'P' },
          enrollment_dependents: [],
        },
      ],
    };
    mockUseEnrollmentPrefill.mockReturnValue({ data: prefill, isPending: false });
    render(<InsuranceEnrollment />);
    // is_default option cov-1
    expect(screen.getByTestId('coverage-selected')).toHaveTextContent('cov-1');
  });

  it('handles empty/absent prefill gracefully', () => {
    mockUseEnrollmentPrefill.mockReturnValue({ data: undefined, isPending: true });
    render(<InsuranceEnrollment />);
    expect(screen.getByTestId('coverage-selected')).toHaveTextContent('');
    expect(screen.getByTestId('family-count')).toHaveTextContent('0');
    expect(screen.getByTestId('consent-coverage')).toHaveTextContent('false');
  });
});

describe('InsuranceEnrollment - coverage change saves draft', () => {
  it('updates selected coverage and persists a draft', async () => {
    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('coverage-change'));

    expect(screen.getByTestId('coverage-selected')).toHaveTextContent('cov-2');
    await waitFor(() => expect(mockSaveEnrollmentDraft).toHaveBeenCalledTimes(1));
    const payload = mockSaveEnrollmentDraft.mock.calls[0][0];
    expect(payload.enrollment_id).toBe('enr-1');
    expect(payload.sum_insured_id).toBe('cov-2');
    await waitFor(() => expect(mockInvalidateQueries).toHaveBeenCalled());
  });

  it('swallows save errors on coverage change (best effort)', async () => {
    mockSaveEnrollmentDraft.mockRejectedValueOnce(new Error('boom'));
    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('coverage-change'));
    expect(screen.getByTestId('coverage-selected')).toHaveTextContent('cov-2');
    await waitFor(() => expect(mockSaveEnrollmentDraft).toHaveBeenCalled());
  });
});

describe('InsuranceEnrollment - family save draft', () => {
  it('saves draft with current coverage and provided members', async () => {
    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('family-save'));
    await waitFor(() => expect(mockSaveEnrollmentDraft).toHaveBeenCalledTimes(1));
    const payload = mockSaveEnrollmentDraft.mock.calls[0][0];
    expect(payload.sum_insured_id).toBe('cov-1');
    expect(Array.isArray(payload.dependents)).toBe(true);
    expect(payload.dependents[0].relationship).toBe('father');
  });

  it('does not call save service when there is no enrollment id', async () => {
    const prefill = {
      ...basePrefill,
      enrollments: [],
    };
    mockUseEnrollmentPrefill.mockReturnValue({ data: prefill, isPending: false });
    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('family-save'));
    // give microtasks a chance
    await Promise.resolve();
    expect(mockSaveEnrollmentDraft).not.toHaveBeenCalled();
  });
});

describe('InsuranceEnrollment - review and submit flow', () => {
  it('opens the review modal when consent submit is triggered', () => {
    render(<InsuranceEnrollment />);
    expect(screen.queryByTestId('review-modal')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('open-review'));
    expect(screen.getByTestId('review-modal')).toBeInTheDocument();
  });

  it('closes the review modal', () => {
    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('open-review'));
    fireEvent.click(screen.getByTestId('close-review'));
    expect(screen.queryByTestId('review-modal')).not.toBeInTheDocument();
  });

  it('submits enrollment successfully and navigates to submitted route', async () => {
    mockFetchMyEnrollment.mockResolvedValueOnce({
      data: {
        enrollments: [
          {
            id: 'sub-1',
            status: 'submitted',
            total_premium: 6000,
            sum_insured_amount: 500000,
            submitted_at: '2026-06-17T00:00:00Z',
            policy_end_date: '2027-06-30',
            enrollment_dependents: [
              { dependent: { id: 'd1', relationship: 'father', name: 'Dad', date_of_birth: '1960-01-01', gender: 'male' } },
            ],
          },
        ],
      },
    });

    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('open-review'));
    fireEvent.click(screen.getByTestId('confirm-submit'));

    await waitFor(() => expect(mockSubmitEnrollment).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/profile/insurance/submitted'));
    expect(mockInvalidateQueries).toHaveBeenCalled();
    const payload = mockSubmitEnrollment.mock.calls[0][0];
    expect(payload.enrollment_id).toBe('enr-1');
    expect(payload.sum_insured_id).toBe('cov-1');
  });

  it('shows backend error message when submit fails', async () => {
    mockSubmitEnrollment.mockRejectedValueOnce({
      response: { data: { error: 'Server rejected enrollment' } },
    });
    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('open-review'));
    fireEvent.click(screen.getByTestId('confirm-submit'));

    await waitFor(() =>
      expect(screen.getByTestId('review-error')).toHaveTextContent('Server rejected enrollment')
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows a generic error message when failure has no backend detail', async () => {
    mockSubmitEnrollment.mockRejectedValueOnce(new Error('network'));
    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('open-review'));
    fireEvent.click(screen.getByTestId('confirm-submit'));

    await waitFor(() =>
      expect(screen.getByTestId('review-error')).toHaveTextContent(
        'Unable to submit enrollment right now. Please try again.'
      )
    );
  });

  it('sets an error when submitting without an enrollment id', async () => {
    mockUseEnrollmentPrefill.mockReturnValue({
      data: { ...basePrefill, enrollments: [] },
      isPending: false,
    });
    render(<InsuranceEnrollment />);
    fireEvent.click(screen.getByTestId('open-review'));
    fireEvent.click(screen.getByTestId('confirm-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('review-error')).toHaveTextContent(
        'Unable to submit enrollment: enrollment id is missing.'
      )
    );
    expect(mockSubmitEnrollment).not.toHaveBeenCalled();
  });
});

describe('InsuranceEnrollment - submitted-only view loading', () => {
  it('loads the submitted enrollment view when showSubmittedOnly with an id', async () => {
    mockFetchMyEnrollment.mockResolvedValueOnce({
      data: {
        enrollment: {
          id: 'my-1',
          total_premium: 7000,
          coverage_amount: 800000,
        },
      },
    });
    render(<InsuranceEnrollment showSubmittedOnly submittedEnrollmentId="sub-99" />);
    // The submitted-view effect depends on derived objects (selfDetails) that change
    // identity across the prefill state updates, so it may fire more than once before
    // submittedEnrollment is set; assert it ran at least once.
    await waitFor(() => expect(mockFetchMyEnrollment).toHaveBeenCalled());
  });

  it('handles failure while loading the submitted view', async () => {
    mockFetchMyEnrollment.mockRejectedValueOnce(new Error('nope'));
    render(<InsuranceEnrollment showSubmittedOnly submittedEnrollmentId="sub-77" />);
    await waitFor(() => expect(mockFetchMyEnrollment).toHaveBeenCalled());
    // component still renders the main form layout
    expect(screen.getByTestId('coverage')).toBeInTheDocument();
  });

  it('does not load submitted view when no submittedEnrollmentId is provided', async () => {
    render(<InsuranceEnrollment showSubmittedOnly />);
    await Promise.resolve();
    expect(mockFetchMyEnrollment).not.toHaveBeenCalled();
  });
});
