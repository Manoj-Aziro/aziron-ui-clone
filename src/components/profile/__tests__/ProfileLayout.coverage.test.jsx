import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProfileLayout from '@/components/profile/ProfileLayout';

// ---- Mock hooks the layout depends on -------------------------------------
const mockUseAuthUser = vi.fn();
const mockUsePendingEnrollmentStatus = vi.fn();
const mockUseKekaEmployee = vi.fn();

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: (...args) => mockUseAuthUser(...args),
}));

vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  usePendingEnrollmentStatus: (...args) => mockUsePendingEnrollmentStatus(...args),
}));

vi.mock('@/hooks/useKekaEmployee', () => ({
  useKekaEmployee: (...args) => mockUseKekaEmployee(...args),
}));

// ---- Mock child components so we can inspect the props passed by the layout
vi.mock('@/components/profile/ProfileHeader', () => ({
  default: (props) => (
    <div
      data-testid="profile-header"
      data-display-name={props.displayName}
      data-user-title={props.userTitle}
      data-user-location={props.userLocation}
      data-user-department={props.userDepartment}
      data-collapsed={String(props.isCollapsed)}
    />
  ),
}));

vi.mock('@/components/profile/ProfileTabsBar', () => ({
  default: (props) => (
    <button
      type="button"
      data-testid="profile-tabs-bar"
      data-is-insurance={String(props.isInsurance)}
      data-insurance-nav-link={props.insuranceNavLink}
      onClick={props.onSettingsClick}
    >
      tabs-bar
    </button>
  ),
}));

// react-i18next: t returns the defaultValue if provided, otherwise the key.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, o) => o?.defaultValue || k }),
}));

function renderAt(pathname) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <Routes>
        <Route path="/profile" element={<ProfileLayout />}>
          <Route index element={<div data-testid="outlet-overview">overview</div>} />
          <Route path="insurance" element={<div data-testid="outlet-insurance">insurance</div>} />
          <Route
            path="insurance/submitted"
            element={<div data-testid="outlet-submitted">submitted</div>}
          />
        </Route>
        <Route path="/settings" element={<div data-testid="settings-page">settings</div>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuthUser.mockReturnValue(null);
  mockUsePendingEnrollmentStatus.mockReturnValue({ data: undefined });
  mockUseKekaEmployee.mockReturnValue({ data: undefined });
});

describe('ProfileLayout', () => {
  it('renders header, tabs bar and the overview outlet on /profile', () => {
    renderAt('/profile');

    expect(screen.getByTestId('profile-header')).toBeInTheDocument();
    expect(screen.getByTestId('profile-tabs-bar')).toBeInTheDocument();
    expect(screen.getByTestId('outlet-overview')).toBeInTheDocument();

    // On the overview route the header should be expanded (not collapsed)
    // and the tabs bar is not in insurance mode.
    expect(screen.getByTestId('profile-header')).toHaveAttribute('data-collapsed', 'false');
    expect(screen.getByTestId('profile-tabs-bar')).toHaveAttribute('data-is-insurance', 'false');
  });

  it('falls back to auth-user-derived meta when keka data is absent', () => {
    mockUseAuthUser.mockReturnValue({
      first_name: 'Jane',
      last_name: 'Doe',
      role: 'Engineer',
      location: 'NYC',
      department: 'Platform',
      avatar: 'http://example.com/a.png',
    });

    renderAt('/profile');

    const header = screen.getByTestId('profile-header');
    expect(header).toHaveAttribute('data-display-name', 'Jane Doe');
    expect(header).toHaveAttribute('data-user-title', 'Engineer');
    expect(header).toHaveAttribute('data-user-location', 'NYC');
    expect(header).toHaveAttribute('data-user-department', 'Platform');
  });

  it('prefers keka data over the auth-user fallback', () => {
    mockUseAuthUser.mockReturnValue({
      email: 'jane@x.com',
      first_name: 'Jane',
      last_name: 'Doe',
      role: 'Engineer',
    });
    mockUseKekaEmployee.mockReturnValue({
      data: {
        full_name: 'Jane From Keka',
        role: 'Staff Engineer',
        location: 'Remote',
        department: 'Core',
        image: 'http://keka/img.png',
      },
    });

    renderAt('/profile');

    // keka email is forwarded to the hook
    expect(mockUseKekaEmployee).toHaveBeenCalledWith('jane@x.com');

    const header = screen.getByTestId('profile-header');
    expect(header).toHaveAttribute('data-display-name', 'Jane From Keka');
    expect(header).toHaveAttribute('data-user-title', 'Staff Engineer');
    expect(header).toHaveAttribute('data-user-location', 'Remote');
    expect(header).toHaveAttribute('data-user-department', 'Core');
  });

  it('passes undefined email to keka hook when no auth user', () => {
    mockUseAuthUser.mockReturnValue(null);
    renderAt('/profile');
    expect(mockUseKekaEmployee).toHaveBeenCalledWith(undefined);
  });

  it('collapses the header and marks insurance mode on /profile/insurance', () => {
    renderAt('/profile/insurance');

    expect(screen.getByTestId('outlet-insurance')).toBeInTheDocument();
    expect(screen.getByTestId('profile-header')).toHaveAttribute('data-collapsed', 'true');
    expect(screen.getByTestId('profile-tabs-bar')).toHaveAttribute('data-is-insurance', 'true');
  });

  it('uses insurance tab alignment on submitted insurance route', () => {
    renderAt('/profile/insurance/submitted');

    expect(screen.getByTestId('outlet-submitted')).toBeInTheDocument();
    expect(screen.getByTestId('profile-header')).toHaveAttribute('data-collapsed', 'true');
    expect(screen.getByTestId('profile-tabs-bar')).toHaveAttribute('data-is-insurance', 'true');
  });

  it('uses the submitted insurance nav link when there is no pending enrollment', () => {
    mockUsePendingEnrollmentStatus.mockReturnValue({
      data: { pending_enrollment: false },
    });

    renderAt('/profile');

    expect(screen.getByTestId('profile-tabs-bar')).toHaveAttribute(
      'data-insurance-nav-link',
      '/profile/insurance/submitted'
    );
  });

  it('uses the open insurance nav link when there is a pending enrollment', () => {
    mockUsePendingEnrollmentStatus.mockReturnValue({
      data: { pending_enrollment: true },
    });

    renderAt('/profile');

    expect(screen.getByTestId('profile-tabs-bar')).toHaveAttribute(
      'data-insurance-nav-link',
      '/profile/insurance'
    );
  });

  it('navigates to /settings when the settings handler is invoked', async () => {
    const user = userEvent.setup();
    renderAt('/profile');

    await user.click(screen.getByTestId('profile-tabs-bar'));

    expect(screen.getByTestId('settings-page')).toBeInTheDocument();
  });
});
