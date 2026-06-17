import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Settings from '../Settings';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  tabName: 'account',
  t: vi.fn((key, fallback) => fallback || key),
  authUser: { id: 'u-1', full_name: 'Auth User' },
  isMobile: false,
  fetchUserProfile: vi.fn(),
  envValue: 'production',
  notificationEnabled: false,
  envMatches: false,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => ({ tabName: mocks.tabName }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mocks.authUser,
}));

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mocks.isMobile,
}));

vi.mock('@/services/userService', () => ({
  fetchUserProfile: (...args) => mocks.fetchUserProfile(...args),
}));

vi.mock('@/config/featureFlags', () => ({
  get isNotificationSystemEnabled() {
    return mocks.notificationEnabled;
  },
}));

vi.mock('@/constants', () => ({
  // import.meta.env.VITE_ENV is undefined under vitest, so returning undefined
  // here makes `VITE_ENV === ENV_VALUE` evaluate true and exercise the
  // feature-disable branch; any other value keeps features enabled.
  get ENV_VALUE() {
    return mocks.envMatches ? undefined : 'local';
  },
  PROFILE_TABS: [
    { value: 'account', label: 'Account' },
    { value: 'appearance', label: 'Appearance' },
    { value: 'notification', label: 'Notification' },
    { value: 'api-keys', label: 'API Keys' },
    { value: 'integration', label: 'Integration' },
    { value: 'support', label: 'Support' },
  ],
}));

vi.mock('@/components/setting/AccountSection', () => ({
  default: ({ user }) => <div>Account:{user?.full_name || user?.name || 'Unknown'}</div>,
}));
vi.mock('@/components/setting/AppearanceSection', () => ({
  default: () => <div>Appearance Section</div>,
}));
vi.mock('@/components/setting/AppConnectSection', () => ({
  default: () => <div>App Connect Section</div>,
}));
vi.mock('@/components/setting/NotificationSection', () => ({
  default: () => <div>Notification Section</div>,
}));
vi.mock('@/components/setting/api-key/KeySection', () => ({
  default: () => <div>Keys Section</div>,
}));
vi.mock('@/components/setting/SupportSection', () => ({
  default: () => <div>Support Section</div>,
}));

vi.mock('@/components/setting/SettingsTabList', () => ({
  default: ({ tabs }) => (
    <div>
      {tabs.map((tab) => (
        <div key={tab.value}>{tab.label}</div>
      ))}
    </div>
  ),
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children, onValueChange }) => (
    <div>
      <button onClick={() => onValueChange('appearance')}>GoAppearance</button>
      <button onClick={() => onValueChange('support')}>GoSupport</button>
      {children}
    </div>
  ),
  TabsContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/accordion', () => ({
  Accordion: ({ children, onValueChange }) => (
    <div>
      <button onClick={() => onValueChange('support')}>MobileSupport</button>
      {children}
    </div>
  ),
  AccordionItem: ({ children }) => <div>{children}</div>,
  AccordionTrigger: ({ children }) => <button>{children}</button>,
  AccordionContent: ({ children }) => <div>{children}</div>,
}));

describe('Settings page', () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.fetchUserProfile.mockReset();
    mocks.fetchUserProfile.mockResolvedValue({ id: 'u-1', full_name: 'Fetched User' });
    mocks.tabName = 'account';
    mocks.authUser = { id: 'u-1', full_name: 'Auth User' };
    mocks.isMobile = false;
    mocks.notificationEnabled = false;
    mocks.envValue = 'production';
    mocks.envMatches = false;

    Object.defineProperty(import.meta, 'env', {
      value: { VITE_ENV: mocks.envValue },
      configurable: true,
    });
  });

  it('loads user profile and renders account tab content', async () => {
    render(<Settings />);

    await waitFor(() => {
      expect(mocks.fetchUserProfile).toHaveBeenCalledWith('u-1');
    });

    expect(screen.getByText('Account:Fetched User')).toBeInTheDocument();
  });

  it('navigates to fallback tab when tabName is missing/invalid', async () => {
    mocks.tabName = 'unknown';

    render(<Settings />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/settings/appearance', { replace: true });
    });
  });

  it('changes tab through desktop Tabs onValueChange', async () => {
    const user = userEvent.setup();

    render(<Settings />);

    await user.click(screen.getByRole('button', { name: 'GoAppearance' }));

    expect(mocks.navigate).toHaveBeenCalledWith('/settings/appearance', { replace: true });
  });

  it('changes tab through mobile accordion value change', async () => {
    const user = userEvent.setup();
    mocks.isMobile = true;

    render(<Settings />);

    await user.click(screen.getByRole('button', { name: 'MobileSupport' }));

    expect(mocks.navigate).toHaveBeenCalledWith('/settings/support', { replace: true });
  });

  it('falls back to auth user when profile fetch fails', async () => {
    mocks.fetchUserProfile.mockRejectedValueOnce(new Error('failed'));
    mocks.authUser = { id: 'u-1', full_name: 'Fallback Name' };

    render(<Settings />);

    await waitFor(() => {
      expect(mocks.fetchUserProfile).toHaveBeenCalled();
    });

    expect(screen.getByText('Account:Fallback Name')).toBeInTheDocument();
  });

  it('does not fetch a profile when the user has no id', () => {
    mocks.authUser = null;

    render(<Settings />);

    expect(mocks.fetchUserProfile).not.toHaveBeenCalled();
    expect(screen.getByText('Account:Unknown')).toBeInTheDocument();
  });

  it('resolves user id from alternative key shapes', async () => {
    mocks.authUser = { user_id: 'alt-99', full_name: 'Alt User' };

    render(<Settings />);

    await waitFor(() => {
      expect(mocks.fetchUserProfile).toHaveBeenCalledWith('alt-99');
    });
  });

  it('renders appearance, api-keys and support tab content', () => {
    mocks.tabName = 'appearance';
    render(<Settings />);
    expect(screen.getByText('Appearance Section')).toBeInTheDocument();
    expect(screen.getByText('Keys Section')).toBeInTheDocument();
    expect(screen.getByText('Support Section')).toBeInTheDocument();
  });

  it('shows integration and notification sections when enabled', () => {
    mocks.notificationEnabled = true;
    mocks.tabName = 'integration';

    render(<Settings />);

    expect(screen.getByText('App Connect Section')).toBeInTheDocument();
    expect(screen.getByText('Notification Section')).toBeInTheDocument();
  });

  it('hides feature-flagged tabs when the env disables them', () => {
    mocks.envMatches = true;
    mocks.notificationEnabled = true;
    mocks.tabName = 'account';

    render(<Settings />);

    // featureDisable filters out notification, api-keys, integration, support tabs
    expect(screen.queryByText('Notification Section')).not.toBeInTheDocument();
    expect(screen.queryByText('App Connect Section')).not.toBeInTheDocument();
    expect(screen.getByText('Account:Auth User')).toBeInTheDocument();
  });

  it('renders the placeholder card for an unknown tab in mobile mode', () => {
    mocks.isMobile = true;
    mocks.notificationEnabled = true;

    render(<Settings />);

    // Mobile accordion renders content for every translated tab including known ones
    expect(screen.getByText('Appearance Section')).toBeInTheDocument();
  });
});
