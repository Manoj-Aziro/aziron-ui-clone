import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProfileInsuranceOverview from '../ProfileInsuranceOverview';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  outletContext: { setPolicyOpen: vi.fn() },
  authUser: { name: 'Jane Doe' },
  prefill: { data: null, isPending: false },
  pendingStatus: { data: null, isPending: false, fetchStatus: 'idle' },
  agentConfig: { data: null, isPending: false },
  heroProps: null,
  detailsProps: null,
  navigateProps: null,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useOutletContext: () => mocks.outletContext,
  Navigate: (props) => {
    mocks.navigateProps = props;
    return <div data-testid="navigate" data-to={props.to} />;
  },
}));

vi.mock('@/components/profile/insurance-tab/InsuranceHeroCard', () => ({
  default: (props) => {
    mocks.heroProps = props;
    return <div data-testid="hero-card" />;
  },
}));

vi.mock('@/components/profile/insurance-tab/InsuranceDetailsCard', () => ({
  default: (props) => {
    mocks.detailsProps = props;
    return <div data-testid="details-card" />;
  },
}));

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  useAgentConfig: () => mocks.agentConfig,
  useEnrollmentPrefill: () => mocks.prefill,
  usePendingEnrollmentStatus: () => mocks.pendingStatus,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mocks.authUser,
}));

vi.mock('@/utils/profile.utils', () => ({
  getDisplayName: (user) => user?.name ?? 'User',
}));

describe('ProfileInsuranceOverview page', () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.outletContext = { setPolicyOpen: vi.fn() };
    mocks.authUser = { name: 'Jane Doe' };
    mocks.prefill = { data: null, isPending: false };
    mocks.pendingStatus = { data: null, isPending: false, fetchStatus: 'idle' };
    mocks.agentConfig = { data: null, isPending: false };
    mocks.heroProps = null;
    mocks.detailsProps = null;
    mocks.navigateProps = null;
  });

  it('shows loading while queries are pending', () => {
    mocks.prefill = { data: null, isPending: true };
    render(<ProfileInsuranceOverview />);
    expect(screen.getByText('Loading insurance details...')).toBeInTheDocument();
  });

  it('redirects to submitted page when enrollment closed and submitted', () => {
    mocks.pendingStatus = {
      data: { pending_enrollment: false, enrollment_id: 'e1' },
      isPending: false,
      fetchStatus: 'idle',
    };
    render(<ProfileInsuranceOverview />);
    expect(screen.getByTestId('navigate')).toHaveAttribute(
      'data-to',
      '/profile/insurance/submitted'
    );
  });

  it('renders hero and details cards with prefill data', () => {
    mocks.pendingStatus = {
      data: { pending_enrollment: true },
      isPending: false,
      fetchStatus: 'idle',
    };
    mocks.agentConfig = { data: { agent_id: 'agent-1' }, isPending: false };
    mocks.prefill = {
      data: {
        enrollments: [
          {
            enrollment_deadline: '2025-12-31',
            batch_name: 'Batch A',
            policy: { name: 'Custom Policy' },
          },
        ],
        self_coverage: { sum_insured_amount: 500000 },
        existing_dependents: [{ id: 'd1' }, { id: 'd2' }],
      },
      isPending: false,
    };

    render(<ProfileInsuranceOverview />);

    expect(screen.getByTestId('hero-card')).toBeInTheDocument();
    expect(screen.getByTestId('details-card')).toBeInTheDocument();
    expect(mocks.heroProps.policyName).toBe('Custom Policy');
    expect(mocks.heroProps.policyAgentId).toBe('agent-1');
    expect(mocks.detailsProps.displayName).toBe('Jane Doe');
    expect(mocks.detailsProps.dependentCount).toBe(2);
  });

  it('continue enrollment callback navigates to enrollment page', () => {
    mocks.pendingStatus = {
      data: { pending_enrollment: true },
      isPending: false,
      fetchStatus: 'idle',
    };
    render(<ProfileInsuranceOverview />);
    mocks.detailsProps.onContinueEnrollment();
    expect(mocks.navigate).toHaveBeenCalledWith('/profile/insurance/enrollment');
  });

  it('falls back to default policy name when none provided', () => {
    mocks.pendingStatus = {
      data: { pending_enrollment: true },
      isPending: false,
      fetchStatus: 'idle',
    };
    mocks.prefill = { data: { enrollments: [] }, isPending: false };
    render(<ProfileInsuranceOverview />);
    expect(mocks.heroProps.policyName).toBe('Group Mediclaim Policy');
  });
});
