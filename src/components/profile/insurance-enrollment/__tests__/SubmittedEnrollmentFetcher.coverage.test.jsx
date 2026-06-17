import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';

// --- Mock the policy hooks ---
const mockUseActivePolicyDetails = vi.fn();
const mockUseEnrollmentPrefill = vi.fn();
const mockUseMyEnrollment = vi.fn();

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  useActivePolicyDetails: (...args) => mockUseActivePolicyDetails(...args),
  useEnrollmentPrefill: (...args) => mockUseEnrollmentPrefill(...args),
  useMyEnrollment: (...args) => mockUseMyEnrollment(...args),
}));

// --- Mock the API adapters ---
const mockGetSelfDetailsFromPrefill = vi.fn();
const mockPickSubmittedEnrollment = vi.fn();
const mockBuildSubmittedViewFromMy = vi.fn();

vi.mock('../apiAdapters', () => ({
  getSelfDetailsFromPrefill: (...args) => mockGetSelfDetailsFromPrefill(...args),
  pickSubmittedEnrollment: (...args) => mockPickSubmittedEnrollment(...args),
  buildSubmittedViewFromMy: (...args) => mockBuildSubmittedViewFromMy(...args),
}));

// --- Mock the child view so we can assert props passed to it ---
vi.mock('../SubmittedEnrollmentView', () => ({
  default: ({ submission, policyAgentId }) => (
    <div
      data-testid="submitted-view"
      data-policy-agent-id={policyAgentId}
      data-submission={JSON.stringify(submission)}
    >
      submitted-view
    </div>
  ),
}));

// --- Mock constants so we can flip DEV_ENV ---
let mockDevEnv = false;
vi.mock('@/constants', () => ({
  get DEV_ENV() {
    return mockDevEnv;
  },
}));

import SubmittedEnrollmentFetcher from '../SubmittedEnrollmentFetcher';

function setHookDefaults() {
  mockUseActivePolicyDetails.mockReturnValue({ data: undefined });
  mockUseEnrollmentPrefill.mockReturnValue({ data: undefined });
  mockUseMyEnrollment.mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
    error: undefined,
  });
}

describe('SubmittedEnrollmentFetcher', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDevEnv = false;
    setHookDefaults();
    mockGetSelfDetailsFromPrefill.mockReturnValue(null);
    mockPickSubmittedEnrollment.mockReturnValue(null);
    mockBuildSubmittedViewFromMy.mockReturnValue(null);
  });

  it('renders the loading state when myEnrollment isLoading', () => {
    mockUseMyEnrollment.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: undefined,
    });

    render(<SubmittedEnrollmentFetcher />);

    expect(screen.getByText('Loading submitted enrollment...')).toBeInTheDocument();
    // Should not reach the view nor pick logic
    expect(screen.queryByTestId('submitted-view')).not.toBeInTheDocument();
    expect(mockPickSubmittedEnrollment).not.toHaveBeenCalled();
  });

  it('renders generic error message when isError and DEV_ENV is false', () => {
    mockUseMyEnrollment.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { message: 'boom secret detail' },
    });

    render(<SubmittedEnrollmentFetcher />);

    expect(screen.getByText('Unable to load details right now.')).toBeInTheDocument();
    expect(screen.queryByText('boom secret detail')).not.toBeInTheDocument();
    expect(screen.queryByTestId('submitted-view')).not.toBeInTheDocument();
  });

  it('renders the raw error message when isError and DEV_ENV is true', () => {
    mockDevEnv = true;
    mockUseMyEnrollment.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { message: 'boom secret detail' },
    });

    render(<SubmittedEnrollmentFetcher />);

    expect(screen.getByText('boom secret detail')).toBeInTheDocument();
  });

  it('handles isError with undefined error object in DEV_ENV (optional chaining branch)', () => {
    mockDevEnv = true;
    mockUseMyEnrollment.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: undefined,
    });

    const { container } = render(<SubmittedEnrollmentFetcher />);

    // error?.message is undefined -> destructive div renders empty
    const destructive = container.querySelector('.text-destructive');
    expect(destructive).toBeInTheDocument();
    expect(destructive.textContent).toBe('');
  });

  it('renders "No submitted enrollment found." when pickSubmittedEnrollment returns falsy', () => {
    mockUseMyEnrollment.mockReturnValue({
      data: { some: 'payload' },
      isLoading: false,
      isError: false,
      error: undefined,
    });
    mockPickSubmittedEnrollment.mockReturnValue(null);

    render(<SubmittedEnrollmentFetcher />);

    expect(screen.getByText('No submitted enrollment found.')).toBeInTheDocument();
    expect(mockPickSubmittedEnrollment).toHaveBeenCalledWith({ some: 'payload' });
    expect(mockBuildSubmittedViewFromMy).not.toHaveBeenCalled();
  });

  it('passes empty object to pick when myPayload is falsy', () => {
    mockUseMyEnrollment.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      error: undefined,
    });
    mockPickSubmittedEnrollment.mockReturnValue(null);

    render(<SubmittedEnrollmentFetcher />);

    expect(mockPickSubmittedEnrollment).toHaveBeenCalledWith({});
  });

  it('builds the submission and renders SubmittedEnrollmentView on the happy path', () => {
    const policyData = { policy: 'P-1' };
    const prefillData = { prefill: true };
    const myPayload = { enrollment: 'E-1' };
    const selfDetails = { name: 'Jane' };
    const builtSubmission = { id: 'sub-1', ok: true };

    mockUseActivePolicyDetails.mockReturnValue({ data: policyData });
    mockUseEnrollmentPrefill.mockReturnValue({ data: prefillData });
    mockUseMyEnrollment.mockReturnValue({
      data: myPayload,
      isLoading: false,
      isError: false,
      error: undefined,
    });
    mockGetSelfDetailsFromPrefill.mockReturnValue(selfDetails);
    mockPickSubmittedEnrollment.mockReturnValue({ found: true });
    mockBuildSubmittedViewFromMy.mockReturnValue(builtSubmission);

    render(<SubmittedEnrollmentFetcher policyAgentId="agent-77" />);

    const view = screen.getByTestId('submitted-view');
    expect(view).toBeInTheDocument();
    expect(view).toHaveAttribute('data-policy-agent-id', 'agent-77');
    expect(JSON.parse(view.getAttribute('data-submission'))).toEqual(builtSubmission);

    // selfDetails derived from prefill
    expect(mockGetSelfDetailsFromPrefill).toHaveBeenCalledWith(prefillData);

    // verify buildSubmittedViewFromMy received the right shape
    const buildArg = mockBuildSubmittedViewFromMy.mock.calls[0][0];
    expect(buildArg.myPayload).toEqual(myPayload);
    expect(buildArg.selectedCoverage).toBe('');
    expect(buildArg.familyMembers).toEqual([]);
    expect(typeof buildArg.submittedAt).toBe('string');
    expect(buildArg.selfDetails).toEqual(selfDetails);
    expect(buildArg.policyData).toEqual(policyData);
    expect(buildArg.prefillData).toEqual(prefillData);
  });

  it('defaults policyAgentId to empty string when not provided', () => {
    mockUseMyEnrollment.mockReturnValue({
      data: { enrollment: 'E-1' },
      isLoading: false,
      isError: false,
      error: undefined,
    });
    mockPickSubmittedEnrollment.mockReturnValue({ found: true });
    mockBuildSubmittedViewFromMy.mockReturnValue({ id: 'sub' });

    render(<SubmittedEnrollmentFetcher />);

    expect(screen.getByTestId('submitted-view')).toHaveAttribute(
      'data-policy-agent-id',
      ''
    );
  });

  it('passes empty object to buildSubmittedViewFromMy when myPayload is falsy on happy path', () => {
    mockUseMyEnrollment.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      error: undefined,
    });
    mockPickSubmittedEnrollment.mockReturnValue({ found: true });
    mockBuildSubmittedViewFromMy.mockReturnValue({ id: 'sub' });

    render(<SubmittedEnrollmentFetcher />);

    expect(mockBuildSubmittedViewFromMy.mock.calls[0][0].myPayload).toEqual({});
    expect(screen.getByTestId('submitted-view')).toBeInTheDocument();
  });
});
