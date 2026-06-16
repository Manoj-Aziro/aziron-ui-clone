import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  policyData: {},
  prefillData: {},
  myEnrollment: { data: undefined, isLoading: false, isError: false, error: null },
  devEnv: false,
}));

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  useActivePolicyDetails: () => ({ data: mocks.policyData }),
  useEnrollmentPrefill: () => ({ data: mocks.prefillData }),
  useMyEnrollment: () => mocks.myEnrollment,
}));

vi.mock('../SubmittedEnrollmentView', () => ({
  default: ({ submission, policyAgentId }) => (
    <div data-testid="submitted-view">
      {submission?.referenceId}-{policyAgentId}
    </div>
  ),
}));

vi.mock('@/constants', () => ({
  get DEV_ENV() {
    return mocks.devEnv;
  },
}));

import SubmittedEnrollmentFetcher from '../SubmittedEnrollmentFetcher';

describe('SubmittedEnrollmentFetcher', () => {
  beforeEach(() => {
    mocks.policyData = {};
    mocks.prefillData = {};
    mocks.myEnrollment = { data: undefined, isLoading: false, isError: false, error: null };
    mocks.devEnv = false;
  });

  it('renders loading state', () => {
    mocks.myEnrollment = { data: undefined, isLoading: true, isError: false, error: null };
    render(<SubmittedEnrollmentFetcher />);
    expect(screen.getByText('Loading submitted enrollment...')).toBeInTheDocument();
  });

  it('renders generic error message when DEV_ENV is false', () => {
    mocks.myEnrollment = {
      data: undefined,
      isLoading: false,
      isError: true,
      error: { message: 'boom' },
    };
    render(<SubmittedEnrollmentFetcher />);
    expect(screen.getByText('Unable to load details right now.')).toBeInTheDocument();
  });

  it('renders empty state when no submitted enrollment', () => {
    mocks.myEnrollment = { data: {}, isLoading: false, isError: false, error: null };
    render(<SubmittedEnrollmentFetcher />);
    expect(screen.getByText('No submitted enrollment found.')).toBeInTheDocument();
  });

  it('renders the submitted view with built submission', () => {
    mocks.myEnrollment = {
      data: { enrollments: [{ id: 'enr-9', status: 'submitted' }] },
      isLoading: false,
      isError: false,
      error: null,
    };
    render(<SubmittedEnrollmentFetcher policyAgentId="agent-x" />);
    expect(screen.getByTestId('submitted-view')).toHaveTextContent('enr-9-agent-x');
  });

  it('renders the dev error message when DEV_ENV is true', () => {
    mocks.devEnv = true;
    mocks.myEnrollment = {
      data: undefined,
      isLoading: false,
      isError: true,
      error: { message: 'detailed boom' },
    };
    render(<SubmittedEnrollmentFetcher />);
    expect(screen.getByText('detailed boom')).toBeInTheDocument();
  });

  it('renders empty state when myPayload is undefined (defaults to empty object)', () => {
    mocks.myEnrollment = { data: undefined, isLoading: false, isError: false, error: null };
    render(<SubmittedEnrollmentFetcher />);
    expect(screen.getByText('No submitted enrollment found.')).toBeInTheDocument();
  });

  it('defaults policyAgentId to empty string when not provided', () => {
    mocks.myEnrollment = {
      data: { enrollments: [{ id: 'enr-42', status: 'submitted' }] },
      isLoading: false,
      isError: false,
      error: null,
    };
    render(<SubmittedEnrollmentFetcher />);
    // policyAgentId defaults to '' -> "enr-42-" with trailing dash and nothing after
    expect(screen.getByTestId('submitted-view')).toHaveTextContent('enr-42-');
  });
});
