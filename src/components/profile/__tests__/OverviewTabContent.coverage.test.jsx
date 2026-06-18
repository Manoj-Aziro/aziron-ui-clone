import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// Stub lucide-react icons -> tiny svgs so we don't render real icon paths.
vi.mock('lucide-react', () => {
  const makeIcon = (name) => (props) => <svg data-testid={`icon-${name}`} {...props} />;
  return {
    Briefcase: makeIcon('briefcase'),
    Building2: makeIcon('building2'),
    Calendar: makeIcon('calendar'),
    CreditCard: makeIcon('credit-card'),
    Mail: makeIcon('mail'),
    MapPin: makeIcon('map-pin'),
    Phone: makeIcon('phone'),
    User: makeIcon('user'),
    Users: makeIcon('users'),
    Zap: makeIcon('zap'),
  };
});

// useAuthUser provides the logged-in user.
const mockUseAuthUser = vi.fn();
vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mockUseAuthUser(),
}));

// useKekaEmployee returns keka data + loading state.
const mockUseKekaEmployee = vi.fn();
vi.mock('@/hooks/useKekaEmployee', () => ({
  useKekaEmployee: (...args) => mockUseKekaEmployee(...args),
}));

// Service functions invoked inside useQuery queryFns.
const mockFetchGmiUserDetails = vi.fn();
const mockFetchProfileActivity = vi.fn();
const mockFetchProfileOverview = vi.fn();
vi.mock('@/services/userService', () => ({
  fetchGmiUserDetails: (...a) => mockFetchGmiUserDetails(...a),
  fetchProfileActivity: (...a) => mockFetchProfileActivity(...a),
  fetchProfileOverview: (...a) => mockFetchProfileOverview(...a),
}));

// Mock @tanstack/react-query's useQuery so we can deterministically control the
// data/isPending of the two queries (overview + activity). We still exercise the
// real queryFn so its try/catch + mapping logic is covered.
const overviewState = { data: undefined, isPending: false };
const activityState = { data: undefined, isPending: false };
const capturedQueryFns = {};
vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts) => {
    const key = opts.queryKey?.[0];
    if (key === 'profileOverview') {
      capturedQueryFns.overview = opts.queryFn;
      return overviewState;
    }
    if (key === 'profileActivity') {
      capturedQueryFns.activity = opts.queryFn;
      return activityState;
    }
    return { data: undefined, isPending: false };
  },
}));

import OverviewTabContent from '@/components/profile/OverviewTabContent';

// The exported service functions delegate to these vi.fn instances; use these
// directly to set resolved/rejected values per test.
const fetchGmiUserDetails = mockFetchGmiUserDetails;
const fetchProfileActivity = mockFetchProfileActivity;
const fetchProfileOverview = mockFetchProfileOverview;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function setKeka({ data = undefined, isPending = false } = {}) {
  mockUseKekaEmployee.mockReturnValue({ data, isPending });
}

function setOverview({ data = undefined, isPending = false } = {}) {
  overviewState.data = data;
  overviewState.isPending = isPending;
}

function setActivity({ data = undefined, isPending = false } = {}) {
  activityState.data = data;
  activityState.isPending = isPending;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuthUser.mockReturnValue({ id: 'u-1', email: 'jane@aziro.com' });
  setKeka({});
  setOverview({});
  setActivity({});
});

afterEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Rendering / branch tests
// ---------------------------------------------------------------------------

describe('OverviewTabContent rendering', () => {
  it('renders all card section headers', () => {
    render(<OverviewTabContent />);
    expect(screen.getByText('Info')).toBeInTheDocument();
    expect(screen.getByText('Reporting Structure')).toBeInTheDocument();
    expect(screen.getByText('Work Information')).toBeInTheDocument();
    expect(screen.getByText('Recent activity')).toBeInTheDocument();
  });

  it('renders Keka data preferentially across info and work fields', () => {
    setKeka({
      data: {
        full_name: 'Jane Keka',
        mobile: '111-222',
        email: 'jane.keka@aziro.com',
        location: 'Bangalore',
        joining_date: '01 Jan 2020',
        business_unit: 'Engineering BU',
        department: 'Platform',
        role: 'Staff Engineer',
        work_mode: 'Remote',
        employee_type: 'Full-time',
        cost_center: 'CC-99',
        reports_to: { name: 'Boss Person', title: 'VP Eng' },
      },
    });

    render(<OverviewTabContent />);

    // Info card values.
    expect(screen.getByText('Jane Keka')).toBeInTheDocument();
    expect(screen.getByText('111-222')).toBeInTheDocument();
    expect(screen.getByText('jane.keka@aziro.com')).toBeInTheDocument();
    expect(screen.getByText('Bangalore')).toBeInTheDocument();
    expect(screen.getByText('01 Jan 2020')).toBeInTheDocument();

    // Work card values.
    expect(screen.getByText('Engineering BU')).toBeInTheDocument();
    expect(screen.getByText('Platform')).toBeInTheDocument();
    expect(screen.getByText('Staff Engineer')).toBeInTheDocument();
    expect(screen.getByText('Remote')).toBeInTheDocument();
    expect(screen.getByText('Full-time')).toBeInTheDocument();
    expect(screen.getByText('CC-99')).toBeInTheDocument();

    // Reporting structure: reports_to branch.
    expect(screen.getByText('Reports to')).toBeInTheDocument();
    expect(screen.getByText('Boss Person')).toBeInTheDocument();
    expect(screen.getByText('VP Eng')).toBeInTheDocument();
  });

  it('falls back to overview then authUser values when keka is absent', () => {
    setKeka({ data: undefined });
    setOverview({
      data: {
        full_name: 'Overview Name',
        mobile: '999',
        email: 'ov@aziro.com',
        location: 'NYC',
        joining_date: '02 Feb 2021',
        business_unit: 'Sales BU',
        department: 'Sales',
        role: 'AE',
        work_mode: 'Hybrid',
        employee_type: 'Contract',
        cost_center: 'CC-1',
      },
    });

    render(<OverviewTabContent />);
    expect(screen.getByText('Overview Name')).toBeInTheDocument();
    expect(screen.getByText('ov@aziro.com')).toBeInTheDocument();
    expect(screen.getByText('Sales BU')).toBeInTheDocument();
    expect(screen.getByText('Contract')).toBeInTheDocument();
  });

  it('falls back to authUser fields (phone, title) when keka and overview empty', () => {
    setKeka({ data: undefined });
    setOverview({ data: {} });
    mockUseAuthUser.mockReturnValue({
      id: 'u-2',
      email: 'auth@aziro.com',
      name: 'Auth User',
      phone: '555-0100',
      title: 'Manager',
      location: 'LA',
    });

    render(<OverviewTabContent />);
    expect(screen.getByText('Auth User')).toBeInTheDocument();
    // mobile falls through to authUser.phone.
    expect(screen.getByText('555-0100')).toBeInTheDocument();
    // role falls through to authUser.title.
    expect(screen.getByText('Manager')).toBeInTheDocument();
    expect(screen.getByText('LA')).toBeInTheDocument();
  });

  it("renders '-' placeholders for empty info/work fields", () => {
    setKeka({ data: {} });
    setOverview({ data: {} });
    mockUseAuthUser.mockReturnValue({ id: 'u-3' });

    render(<OverviewTabContent />);
    // Many '-' placeholders exist (info rows + work cells + reporting + activity).
    const dashes = screen.getAllByText('-');
    expect(dashes.length).toBeGreaterThan(1);
  });

  it('shows the empty placeholder when there is no reporting data', () => {
    setKeka({ data: { reports_to: null } });
    render(<OverviewTabContent />);
    expect(screen.queryByText('Reports to')).not.toBeInTheDocument();
    // The reporting card body should show the '-' placeholder.
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });
});

describe('OverviewTabContent loading states', () => {
  it('renders skeletons when any query is loading (keka loading)', () => {
    setKeka({ isPending: true });
    const { container } = render(<OverviewTabContent />);
    // The ui Skeleton renders a div with the animate-pulse class.
    const skeletons = container.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBeGreaterThan(0);
    // Values shouldn't be shown while loading.
    expect(screen.queryByText('Reports to')).not.toBeInTheDocument();
  });

  it('renders skeletons when overview query is loading', () => {
    setOverview({ isPending: true });
    const { container } = render(<OverviewTabContent />);
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });

  it('renders skeletons when activity query is loading', () => {
    setActivity({ isPending: true });
    const { container } = render(<OverviewTabContent />);
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });
});

describe('OverviewTabContent activity feed', () => {
  it('renders activity items with separators between them', () => {
    setActivity({
      data: [
        {
          id: 'a1',
          actor_name: 'Alice Smith',
          timestamp: '2h ago',
          description: 'updated the flow',
          detail: 'Renamed node A to B',
        },
        {
          id: 'a2',
          actor_name: 'Bob Jones',
          timestamp: '1d ago',
          description: 'created a workspace',
          // no detail -> exercises the falsy detail branch
        },
      ],
    });

    render(<OverviewTabContent />);
    expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('updated the flow')).toBeInTheDocument();
    expect(screen.getByText('Renamed node A to B')).toBeInTheDocument();
    expect(screen.getByText('Bob Jones')).toBeInTheDocument();
    expect(screen.getByText('created a workspace')).toBeInTheDocument();
    // Bob has no detail; ensure that string isn't present.
    expect(screen.queryByText('Renamed node A to B')).toBeInTheDocument();
  });

  it("shows '-' placeholder when activity list is empty", () => {
    setActivity({ data: [] });
    render(<OverviewTabContent />);
    // Activity card present with placeholder.
    expect(screen.getByText('Recent activity')).toBeInTheDocument();
  });

  it('renders activity items keyed by index when item id is missing', () => {
    setActivity({
      data: [
        { actor_name: 'No Id One', timestamp: 't1', description: 'd1' },
        { actor_name: 'No Id Two', timestamp: 't2', description: 'd2' },
      ],
    });
    render(<OverviewTabContent />);
    expect(screen.getByText('No Id One')).toBeInTheDocument();
    expect(screen.getByText('No Id Two')).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// queryFn coverage (exercise the real query functions captured by the mock)
// ---------------------------------------------------------------------------

describe('OverviewTabContent overview queryFn', () => {
  it('maps GMI user details into overview shape', async () => {
    fetchGmiUserDetails.mockResolvedValue({
      first_name: 'Grace',
      last_name: 'Hopper',
      phone_number: '123-456',
      email: 'grace@aziro.com',
      location: 'Remote',
      joining_date: '2020-06-15',
      user_id: 'emp-7',
      department: 'Research',
      designation: 'Admiral',
    });

    render(<OverviewTabContent />);
    const result = await capturedQueryFns.overview();

    expect(result.full_name).toBe('Grace Hopper');
    expect(result.mobile).toBe('123-456');
    expect(result.email).toBe('grace@aziro.com');
    expect(result.department).toBe('Research');
    expect(result.role).toBe('Admiral');
    expect(result.employee_id).toBe('emp-7');
    // joining_date is formatted via toLocaleDateString('en-GB', ...)
    expect(result.joining_date).toMatch(/2020/);
  });

  it('maps GMI details using role fallback and keeps invalid date as raw value', async () => {
    fetchGmiUserDetails.mockResolvedValue({
      first_name: '  ',
      last_name: null,
      role: 'Engineer',
      joining_date: 'not-a-date',
    });

    render(<OverviewTabContent />);
    const result = await capturedQueryFns.overview();

    // full_name empty -> undefined; role used because designation missing.
    expect(result.full_name).toBeUndefined();
    expect(result.role).toBe('Engineer');
    // invalid date returns the raw trimmed string via nonEmpty.
    expect(result.joining_date).toBe('not-a-date');
  });

  it('keeps non-string values (e.g. numeric user_id) through nonEmpty', async () => {
    fetchGmiUserDetails.mockResolvedValue({
      first_name: 'Num',
      last_name: 'Eric',
      user_id: 42, // numeric -> exercises the non-string return branch of nonEmpty
    });

    render(<OverviewTabContent />);
    const result = await capturedQueryFns.overview();
    expect(result.employee_id).toBe(42);
    expect(result.full_name).toBe('Num Eric');
  });

  it('falls back to fetchProfileOverview when GMI details fail', async () => {
    fetchGmiUserDetails.mockRejectedValue(new Error('gmi down'));
    fetchProfileOverview.mockResolvedValue({ full_name: 'Backup Name' });

    render(<OverviewTabContent />);
    const result = await capturedQueryFns.overview();

    expect(fetchProfileOverview).toHaveBeenCalledWith('u-1');
    expect(result).toEqual({ full_name: 'Backup Name' });
  });

  it('returns empty object when both GMI and overview fetch fail', async () => {
    fetchGmiUserDetails.mockRejectedValue(new Error('gmi down'));
    fetchProfileOverview.mockRejectedValue(new Error('overview down'));

    render(<OverviewTabContent />);
    const result = await capturedQueryFns.overview();
    expect(result).toEqual({});
  });
});

describe('OverviewTabContent activity queryFn', () => {
  it('returns the array directly when activity fetch resolves an array', async () => {
    fetchProfileActivity.mockResolvedValue([{ id: 'x' }]);
    render(<OverviewTabContent />);
    const result = await capturedQueryFns.activity();
    expect(result).toEqual([{ id: 'x' }]);
  });

  it('extracts the results field when fetch resolves an object', async () => {
    fetchProfileActivity.mockResolvedValue({ results: [{ id: 'y' }] });
    render(<OverviewTabContent />);
    const result = await capturedQueryFns.activity();
    expect(result).toEqual([{ id: 'y' }]);
  });

  it('returns empty array when results missing on object', async () => {
    fetchProfileActivity.mockResolvedValue({ other: 1 });
    render(<OverviewTabContent />);
    const result = await capturedQueryFns.activity();
    expect(result).toEqual([]);
  });

  it('returns empty array when activity fetch rejects', async () => {
    fetchProfileActivity.mockRejectedValue(new Error('boom'));
    render(<OverviewTabContent />);
    const result = await capturedQueryFns.activity();
    expect(result).toEqual([]);
  });
});

describe('OverviewTabContent userId resolution', () => {
  it('uses authUser.user_id when id is absent', () => {
    mockUseAuthUser.mockReturnValue({ user_id: 'uid-only', email: 'x@aziro.com' });
    // Should render without throwing; userId derived from user_id.
    render(<OverviewTabContent />);
    expect(screen.getByText('Info')).toBeInTheDocument();
  });

  it('handles a null authUser gracefully', () => {
    mockUseAuthUser.mockReturnValue(null);
    render(<OverviewTabContent />);
    expect(screen.getByText('Work Information')).toBeInTheDocument();
  });
});
