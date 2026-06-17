import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProfileInsuranceSubmitted from '../ProfileInsuranceSubmitted';

const mocks = vi.hoisted(() => ({
  pendingStatus: { data: null, isPending: false, fetchStatus: 'idle' },
  agentConfig: { data: null, isPending: false },
  fetcherProps: null,
  navigateProps: null,
}));

vi.mock('react-router-dom', () => ({
  Navigate: (props) => {
    mocks.navigateProps = props;
    return <div data-testid="navigate" data-to={props.to} />;
  },
}));

vi.mock('@/components/profile/insurance-enrollment/SubmittedEnrollmentFetcher', () => ({
  default: (props) => {
    mocks.fetcherProps = props;
    return <div data-testid="submitted-fetcher" />;
  },
}));

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  usePendingEnrollmentStatus: () => mocks.pendingStatus,
  useAgentConfig: () => mocks.agentConfig,
}));

describe('ProfileInsuranceSubmitted page', () => {
  beforeEach(() => {
    mocks.pendingStatus = { data: null, isPending: false, fetchStatus: 'idle' };
    mocks.agentConfig = { data: null, isPending: false };
    mocks.fetcherProps = null;
    mocks.navigateProps = null;
  });

  it('shows loading while queries are pending', () => {
    mocks.pendingStatus = { data: null, isPending: true, fetchStatus: 'fetching' };
    render(<ProfileInsuranceSubmitted />);
    expect(screen.getByText('Loading insurance details...')).toBeInTheDocument();
  });

  it('redirects to insurance overview when enrollment is still pending', () => {
    mocks.pendingStatus = {
      data: { pending_enrollment: true },
      isPending: false,
      fetchStatus: 'idle',
    };
    render(<ProfileInsuranceSubmitted />);
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/profile/insurance');
  });

  it('shows an error message when status data is missing', () => {
    mocks.pendingStatus = { data: null, isPending: false, fetchStatus: 'idle' };
    render(<ProfileInsuranceSubmitted />);
    expect(
      screen.getByText('Unable to check enrollment status. Please try again later.')
    ).toBeInTheDocument();
  });

  it('renders the submitted fetcher with the policy agent id', () => {
    mocks.pendingStatus = {
      data: { pending_enrollment: false, enrollment_id: 'e1' },
      isPending: false,
      fetchStatus: 'idle',
    };
    mocks.agentConfig = { data: { agent_id: 'agent-9' }, isPending: false };
    render(<ProfileInsuranceSubmitted />);
    expect(screen.getByTestId('submitted-fetcher')).toBeInTheDocument();
    expect(mocks.fetcherProps.policyAgentId).toBe('agent-9');
  });
});
