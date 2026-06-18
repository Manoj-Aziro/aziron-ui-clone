import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProfileInsuranceOverview from '../ProfileInsuranceOverview';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  outletContext: { setPolicyOpen: vi.fn() },
  authUser: { first_name: 'Jane', last_name: 'Doe' },
  enrollmentPrefill: { data: undefined },
  pendingEnrollmentStatus: { data: undefined, isPending: false, fetchStatus: 'idle' },
  agentConfig: { data: undefined, isPending: false },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useOutletContext: () => mocks.outletContext,
  Navigate: ({ to, replace }) => (
    <div data-testid="navigate" data-to={to} data-replace={String(replace)} />
  ),
}));

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  useEnrollmentPrefill: () => mocks.enrollmentPrefill,
  usePendingEnrollmentStatus: () => mocks.pendingEnrollmentStatus,
  useAgentConfig: () => mocks.agentConfig,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mocks.authUser,
}));

vi.mock('@/utils/profile.utils', () => ({
  getDisplayName: (user) =>
    user?.first_name && user?.last_name
      ? `${user.first_name} ${user.last_name}`
      : user?.name || 'Admin',
}));

vi.mock('@/components/profile/insurance-tab/InsuranceHeroCard', () => ({
  default: ({ policyName, policyAgentId, showPolicyAssistant, setShowPolicyAssistant }) => (
    <div data-testid="hero-card">
      <span data-testid="hero-policy-name">{policyName}</span>
      <span data-testid="hero-agent-id">{policyAgentId}</span>
      <span data-testid="hero-assistant">{String(showPolicyAssistant)}</span>
      <button data-testid="hero-toggle" onClick={() => setShowPolicyAssistant(true)}>
        toggle
      </button>
    </div>
  ),
}));

vi.mock('@/components/profile/insurance-tab/InsuranceDetailsCard', () => ({
  default: ({
    displayName,
    policyName,
    enrollmentDeadline,
    batchName,
    selfCoverageAmount,
    dependentCount,
    setPolicyOpen,
    onContinueEnrollment,
    showDeadlineInfo,
    setShowDeadlineInfo,
  }) => (
    <div data-testid="details-card">
      <span data-testid="details-display-name">{displayName}</span>
      <span data-testid="details-policy-name">{policyName}</span>
      <span data-testid="details-deadline">{enrollmentDeadline}</span>
      <span data-testid="details-batch">{batchName}</span>
      <span data-testid="details-self-coverage">{String(selfCoverageAmount)}</span>
      <span data-testid="details-dependents">{String(dependentCount)}</span>
      <span data-testid="details-deadline-info">{String(showDeadlineInfo)}</span>
      <button data-testid="details-continue" onClick={onContinueEnrollment}>
        continue
      </button>
      <button data-testid="details-policy-open" onClick={() => setPolicyOpen(true)}>
        policy
      </button>
      <button data-testid="details-deadline-toggle" onClick={() => setShowDeadlineInfo(true)}>
        deadline
      </button>
    </div>
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.outletContext = { setPolicyOpen: vi.fn() };
  mocks.authUser = { first_name: 'Jane', last_name: 'Doe' };
  mocks.enrollmentPrefill = { data: undefined };
  mocks.pendingEnrollmentStatus = { data: undefined, isPending: false, fetchStatus: 'idle' };
  mocks.agentConfig = { data: undefined, isPending: false };
});

describe('ProfileInsuranceOverview - loading states', () => {
  it('renders loading when pending enrollment query is pending', () => {
    mocks.pendingEnrollmentStatus = { data: undefined, isPending: true, fetchStatus: 'idle' };
    render(<ProfileInsuranceOverview />);
    expect(screen.getByText('Loading insurance details...')).toBeInTheDocument();
    expect(screen.queryByTestId('hero-card')).not.toBeInTheDocument();
  });

  it('renders loading when fetchStatus is fetching', () => {
    mocks.pendingEnrollmentStatus = { data: undefined, isPending: false, fetchStatus: 'fetching' };
    render(<ProfileInsuranceOverview />);
    expect(screen.getByText('Loading insurance details...')).toBeInTheDocument();
  });

  it('renders loading when agent config is loading', () => {
    mocks.agentConfig = { data: undefined, isPending: true };
    render(<ProfileInsuranceOverview />);
    expect(screen.getByText('Loading insurance details...')).toBeInTheDocument();
  });
});

describe('ProfileInsuranceOverview - redirect', () => {
  it('redirects to submitted when not pending but enrollment id exists', () => {
    mocks.pendingEnrollmentStatus = {
      data: { pending_enrollment: false, enrollment_id: 'enr-123' },
      isPending: false,
      fetchStatus: 'idle',
    };
    render(<ProfileInsuranceOverview />);
    const nav = screen.getByTestId('navigate');
    expect(nav).toHaveAttribute('data-to', '/profile/insurance/submitted');
    expect(nav).toHaveAttribute('data-replace', 'true');
    expect(screen.queryByTestId('hero-card')).not.toBeInTheDocument();
  });

  it('does not redirect when pending enrollment is true even with enrollment id', () => {
    mocks.pendingEnrollmentStatus = {
      data: { pending_enrollment: true, enrollment_id: 'enr-123' },
      isPending: false,
      fetchStatus: 'idle',
    };
    render(<ProfileInsuranceOverview />);
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument();
    expect(screen.getByTestId('hero-card')).toBeInTheDocument();
  });
});

describe('ProfileInsuranceOverview - main render', () => {
  it('renders cards with fallback values when prefill data is empty', () => {
    render(<ProfileInsuranceOverview />);

    expect(screen.getByTestId('hero-card')).toBeInTheDocument();
    expect(screen.getByTestId('details-card')).toBeInTheDocument();

    // Fallback policy name
    expect(screen.getByTestId('hero-policy-name')).toHaveTextContent('Group Mediclaim Policy');
    expect(screen.getByTestId('details-policy-name')).toHaveTextContent('Group Mediclaim Policy');

    // Empty agent id fallback
    expect(screen.getByTestId('hero-agent-id')).toHaveTextContent('');

    // Display name from auth user
    expect(screen.getByTestId('details-display-name')).toHaveTextContent('Jane Doe');

    // Default deadline/batch empty, dependents 0
    expect(screen.getByTestId('details-deadline')).toHaveTextContent('');
    expect(screen.getByTestId('details-batch')).toHaveTextContent('');
    expect(screen.getByTestId('details-dependents')).toHaveTextContent('0');
    expect(screen.getByTestId('details-self-coverage')).toHaveTextContent('undefined');
  });

  it('renders with full prefill data, agent config and draft policy', () => {
    mocks.agentConfig = { data: { agent_id: 'agent-007' }, isPending: false };
    mocks.enrollmentPrefill = {
      data: {
        enrollments: [
          {
            enrollment_deadline: '2026-07-01',
            batch_name: 'Batch A',
            policy: { name: 'Draft Policy' },
          },
        ],
        self_coverage: { sum_insured_amount: 500000 },
        existing_dependents: [{ id: 1 }, { id: 2 }, { id: 3 }],
      },
    };

    render(<ProfileInsuranceOverview />);

    expect(screen.getByTestId('hero-agent-id')).toHaveTextContent('agent-007');
    expect(screen.getByTestId('hero-policy-name')).toHaveTextContent('Draft Policy');
    expect(screen.getByTestId('details-policy-name')).toHaveTextContent('Draft Policy');
    expect(screen.getByTestId('details-deadline')).toHaveTextContent('2026-07-01');
    expect(screen.getByTestId('details-batch')).toHaveTextContent('Batch A');
    expect(screen.getByTestId('details-self-coverage')).toHaveTextContent('500000');
    expect(screen.getByTestId('details-dependents')).toHaveTextContent('3');
  });

  it('falls back to top-level prefill policy name when draft policy name missing', () => {
    mocks.enrollmentPrefill = {
      data: {
        enrollments: [{ enrollment_deadline: '2026-08-01', batch_name: 'Batch B' }],
        policy: { name: 'Top Level Policy' },
      },
    };

    render(<ProfileInsuranceOverview />);
    expect(screen.getByTestId('details-policy-name')).toHaveTextContent('Top Level Policy');
    expect(screen.getByTestId('details-deadline')).toHaveTextContent('2026-08-01');
    expect(screen.getByTestId('details-batch')).toHaveTextContent('Batch B');
  });

  it('uses authUser name fallback for display name', () => {
    mocks.authUser = { name: 'Solo Name' };
    render(<ProfileInsuranceOverview />);
    expect(screen.getByTestId('details-display-name')).toHaveTextContent('Solo Name');
  });

  it('navigates to enrollment when continue is clicked', () => {
    render(<ProfileInsuranceOverview />);
    fireEvent.click(screen.getByTestId('details-continue'));
    expect(mocks.navigate).toHaveBeenCalledWith('/profile/insurance/enrollment');
  });

  it('toggles policy assistant state via hero card', () => {
    render(<ProfileInsuranceOverview />);
    expect(screen.getByTestId('hero-assistant')).toHaveTextContent('false');
    fireEvent.click(screen.getByTestId('hero-toggle'));
    expect(screen.getByTestId('hero-assistant')).toHaveTextContent('true');
  });

  it('toggles deadline info state via details card', () => {
    render(<ProfileInsuranceOverview />);
    expect(screen.getByTestId('details-deadline-info')).toHaveTextContent('false');
    fireEvent.click(screen.getByTestId('details-deadline-toggle'));
    expect(screen.getByTestId('details-deadline-info')).toHaveTextContent('true');
  });

  it('forwards setPolicyOpen from outlet context', () => {
    render(<ProfileInsuranceOverview />);
    fireEvent.click(screen.getByTestId('details-policy-open'));
    expect(mocks.outletContext.setPolicyOpen).toHaveBeenCalledWith(true);
  });
});
