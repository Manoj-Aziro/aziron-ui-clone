import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  pathname: '/profile',
  authUser: { email: 'jane@aziro.com', name: 'Jane Doe' },
  pendingStatus: undefined,
  kekaData: undefined,
}));

vi.mock('react-router-dom', () => ({
  Outlet: () => <div data-testid="outlet">outlet</div>,
  useLocation: () => ({ pathname: mocks.pathname }),
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, f) => f ?? k }),
}));

vi.mock('@/components/ui/avatar', () => ({
  Avatar: ({ children }) => <div data-testid="avatar">{children}</div>,
  AvatarFallback: ({ children }) => <span>{children}</span>,
  AvatarImage: () => <img alt="" />,
}));

vi.mock('@/components/profile/ProfileHeader', () => ({
  default: ({ displayName }) => <div data-testid="profile-header">{displayName}</div>,
}));

vi.mock('@/components/profile/ProfileTabsBar', () => ({
  default: ({ insuranceNavLink, onSettingsClick }) => (
    <button type="button" data-testid="tabs-bar" onClick={onSettingsClick}>
      {insuranceNavLink}
    </button>
  ),
}));

vi.mock('@/hooks/use-auth', () => ({ useAuthUser: () => mocks.authUser }));
vi.mock('@/hooks/useInsuranceGmiPolicy', () => ({
  usePendingEnrollmentStatus: () => ({ data: mocks.pendingStatus }),
}));
vi.mock('@/hooks/useKekaEmployee', () => ({
  useKekaEmployee: () => ({ data: mocks.kekaData }),
}));

vi.mock('@/utils/profile.utils', () => ({
  getDisplayName: (u) => u?.name ?? 'User',
  getInitials: (n) => (n ? n[0] : ''),
  getProfileMeta: () => ({
    userTitle: 'Title',
    userLocation: 'Loc',
    userDepartment: 'Dept',
    avatarUrl: '',
  }),
}));

import ProfileLayout from '../ProfileLayout';

describe('ProfileLayout', () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.pathname = '/profile';
    mocks.authUser = { email: 'jane@aziro.com', name: 'Jane Doe' };
    mocks.pendingStatus = undefined;
    mocks.kekaData = undefined;
  });

  it('renders header, tabs bar and outlet on overview route', () => {
    render(<ProfileLayout />);
    expect(screen.getByTestId('profile-header')).toBeInTheDocument();
    expect(screen.getByTestId('tabs-bar')).toBeInTheDocument();
    expect(screen.getByTestId('outlet')).toBeInTheDocument();
    // default (no pending) -> submitted nav link
    expect(screen.getByTestId('tabs-bar')).toHaveTextContent('/profile/insurance/submitted');
  });

  it('uses keka data and pending enrollment nav link', () => {
    mocks.pathname = '/profile/insurance';
    mocks.pendingStatus = { pending_enrollment: true };
    mocks.kekaData = {
      full_name: 'Keka Name',
      role: 'Lead',
      location: 'NYC',
      department: 'R&D',
      image: 'img.png',
    };

    render(<ProfileLayout />);
    expect(screen.getByTestId('profile-header')).toHaveTextContent('Keka Name');
    expect(screen.getByTestId('tabs-bar')).toHaveTextContent('/profile/insurance');
  });

  it('navigates to settings when the settings click handler fires', () => {
    render(<ProfileLayout />);
    fireEvent.click(screen.getByTestId('tabs-bar'));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings');
  });

  it('falls back to default profile meta when keka data is absent', () => {
    mocks.kekaData = undefined;
    mocks.authUser = undefined;
    render(<ProfileLayout />);
    // getDisplayName falls back to 'User' when authUser is undefined
    expect(screen.getByTestId('profile-header')).toHaveTextContent('User');
  });
});
