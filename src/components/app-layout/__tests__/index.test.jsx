import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const routeState = vi.hoisted(() => ({ pathname: '/dashboard' }));
const breadcrumbsState = vi.hoisted(() => ({
  items: [{ title: 'Home', href: '/dashboard' }, { title: 'Agents' }, { title: 'Detail' }],
}));
const navigateMock = vi.hoisted(() => vi.fn());
const featureFlagsState = vi.hoisted(() => ({ isNotificationSystemEnabled: false }));

vi.mock('@/config/featureFlags', () => featureFlagsState);

vi.mock('react-router-dom', () => ({
  Link: ({ to, children, className }) => (
    <a href={typeof to === 'string' ? to : to?.pathname || '#'} className={className}>
      {children}
    </a>
  ),
  Outlet: () => <div data-testid="outlet-content">Outlet Content</div>,
  useLocation: () => ({ pathname: routeState.pathname }),
  useNavigate: () => navigateMock,
}));

vi.mock('@/hooks/useBreadcrumbs', () => ({
  useBreadcrumbs: () => breadcrumbsState.items,
}));

vi.mock('@/components/ui/sidebar', () => ({
  SidebarProvider: ({ children, open, onOpenChange, className }) => (
    <div data-testid="sidebar-provider" data-open={String(open)} className={className}>
      <button type="button" onClick={() => onOpenChange?.(!open)}>
        toggle-left-sidebar
      </button>
      {children}
    </div>
  ),
  SidebarInset: ({ children, className }) => <div className={className}>{children}</div>,
}));

vi.mock('@/components/sidebar-left', () => ({
  SidebarLeft: () => <aside>SidebarLeft</aside>,
}));

vi.mock('@/components/SidebarCollapseToggle', () => ({
  default: () => <button type="button">SidebarCollapseToggle</button>,
}));

vi.mock('@/components/knowledge-hub/KnowledgeHub', () => ({
  default: ({ isTitleBtn, modalOnly }) => (
    <div
      data-testid="kh-modal"
      data-title-btn={String(isTitleBtn)}
      data-modal-only={String(modalOnly)}
    >
      KnowledgeHubInitial
    </div>
  ),
}));

vi.mock('@/components/notification', () => ({
  AppNotifications: () => <div>AppNotifications</div>,
}));

vi.mock('../LanguageSelect', () => ({
  default: () => (
    <span className="font-medium text-sm tracking-wide lowercase">LanguageSelect</span>
  ),
}));

import { AppLayout, useAgentSidebar, useHeaderActions } from '../index';

function HeaderActionsSetter() {
  const { setHeaderRightContent, setBreadcrumbOverride, setHideAppHeader } = useHeaderActions();

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setHeaderRightContent(<div data-testid="header-right-content">HeaderRightContent</div>);
          setBreadcrumbOverride({ title: 'Overridden Detail' });
          setHideAppHeader(false);
        }}
      >
        apply-title-override
      </button>
      <button
        type="button"
        onClick={() => {
          setHeaderRightContent(<div data-testid="header-right-content">HeaderRightContent</div>);
          setBreadcrumbOverride({ title: 'Hidden Header Detail' });
          setHideAppHeader(true);
        }}
      >
        apply-hidden-header
      </button>
      <button
        type="button"
        onClick={() => {
          setHeaderRightContent(<div data-testid="header-right-content">HeaderRightContent</div>);
          setBreadcrumbOverride({
            title: 'IgnoredByNode',
            node: <span data-testid="override-node">Override Node</span>,
          });
          setHideAppHeader(false);
        }}
      >
        apply-node-override
      </button>
    </div>
  );
}

function RouteHeaderRegistration({ label }) {
  const { setHeaderRightContent, setBreadcrumbOverride } = useHeaderActions();

  useEffect(() => {
    setHeaderRightContent(<div data-testid="route-header-content">{label} Actions</div>);
    setBreadcrumbOverride({ title: `${label} Breadcrumb` });

    return () => {
      setHeaderRightContent(null);
      setBreadcrumbOverride(null);
    };
  }, [label, setBreadcrumbOverride, setHeaderRightContent]);

  return null;
}

function SidebarActionsProbe() {
  const {
    selectedAgent,
    isAgentSidebarOpen,
    selectAgent,
    clearAgentSelection,
    openCreateAgentDialog,
    leftSidebarOpen,
    setLeftSidebarOpen,
  } = useAgentSidebar();

  return (
    <div>
      <span data-testid="selected-agent-id">{selectedAgent?.id || 'none'}</span>
      <span data-testid="agent-open-flag">{String(isAgentSidebarOpen)}</span>
      <span data-testid="left-open-flag">{String(leftSidebarOpen)}</span>
      <button type="button" onClick={() => selectAgent({ id: 'agent-1' })}>
        select-agent
      </button>
      <button type="button" onClick={() => selectAgent(null)}>
        select-none
      </button>
      <button type="button" onClick={() => clearAgentSelection()}>
        clear-agent
      </button>
      <button type="button" onClick={() => openCreateAgentDialog()}>
        open-create-agent
      </button>
      <button type="button" onClick={() => setLeftSidebarOpen(false)}>
        close-left
      </button>
    </div>
  );
}

function HeaderActionsConsumerOutsideProvider() {
  const value = useHeaderActions();
  return (
    <div>
      <span>{String(value.hideAppHeader)}</span>
      <button type="button" onClick={() => value.setHideAppHeader(true)}>
        set-hide
      </button>
      <button type="button" onClick={() => value.setHeaderRightContent(<div>noop-right</div>)}>
        set-right
      </button>
      <button
        type="button"
        onClick={() => value.setBreadcrumbOverride({ title: 'noop-breadcrumb' })}
      >
        set-breadcrumb
      </button>
    </div>
  );
}

function AgentSidebarConsumerOutsideProvider() {
  const value = useAgentSidebar();
  return (
    <div>
      <span>{String(value.leftSidebarOpen)}</span>
      <button type="button" onClick={() => value.selectAgent({ id: 'noop' })}>
        noop-select
      </button>
      <button type="button" onClick={() => value.clearAgentSelection()}>
        noop-clear
      </button>
      <button type="button" onClick={() => value.openCreateAgentDialog()}>
        noop-open
      </button>
      <button type="button" onClick={() => value.setLeftSidebarOpen(false)}>
        noop-left
      </button>
    </div>
  );
}

describe('app-layout index module', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    routeState.pathname = '/dashboard';
    breadcrumbsState.items = [
      { title: 'Home', href: '/dashboard' },
      { title: 'Agents' },
      { title: 'Detail' },
    ];
    featureFlagsState.isNotificationSystemEnabled = false;
    navigateMock.mockReset();
    vi.unstubAllEnvs();
    window.localStorage.clear();
  });

  it('returns useHeaderActions fallback and warns in DEV without provider', () => {
    vi.stubEnv('DEV', true);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<HeaderActionsConsumerOutsideProvider />);
    expect(warnSpy).toHaveBeenCalledWith(
      'useHeaderActions called without AppLayout provider context.'
    );

    fireEvent.click(screen.getByRole('button', { name: 'set-hide' }));
    fireEvent.click(screen.getByRole('button', { name: 'set-right' }));
    fireEvent.click(screen.getByRole('button', { name: 'set-breadcrumb' }));

    warnSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('returns useHeaderActions fallback without warning when DEV is false', () => {
    vi.stubEnv('DEV', false);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<HeaderActionsConsumerOutsideProvider />);
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('returns useAgentSidebar fallback and warns in DEV without provider', () => {
    vi.stubEnv('DEV', true);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<AgentSidebarConsumerOutsideProvider />);
    expect(screen.getByText('true')).toBeInTheDocument();
    expect(warnSpy).toHaveBeenCalledWith(
      'useAgentSidebar called without AppLayout provider context.'
    );

    fireEvent.click(screen.getByRole('button', { name: 'noop-select' }));
    fireEvent.click(screen.getByRole('button', { name: 'noop-clear' }));
    fireEvent.click(screen.getByRole('button', { name: 'noop-open' }));
    fireEvent.click(screen.getByRole('button', { name: 'noop-left' }));

    warnSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('returns useAgentSidebar fallback without warning when DEV is false', () => {
    vi.stubEnv('DEV', false);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<AgentSidebarConsumerOutsideProvider />);
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('renders breadcrumb trail and language selector in non-prod', () => {
    vi.stubEnv('VITE_ENV', 'staging');
    featureFlagsState.isNotificationSystemEnabled = true;

    render(<AppLayout />);

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByText('Agents')).toBeInTheDocument();
    expect(screen.getByText('Detail')).toBeInTheDocument();
    expect(screen.getByText('AppNotifications')).toBeInTheDocument();
    expect(screen.getByText('LanguageSelect')).toBeInTheDocument();
    expect(screen.getByText('Outlet Content')).toBeInTheDocument();
    expect(screen.getByTestId('kh-modal')).toBeInTheDocument();
  });

  it('hides language selector in prod env', () => {
    vi.stubEnv('VITE_ENV', 'prod');

    render(<AppLayout />);
    expect(screen.queryByText('LanguageSelect')).not.toBeInTheDocument();
  });

  it('renders header right content and breadcrumb title override from context', async () => {
    vi.stubEnv('VITE_ENV', 'dev');

    render(
      <AppLayout>
        <HeaderActionsSetter />
      </AppLayout>
    );

    fireEvent.click(screen.getByRole('button', { name: 'apply-title-override' }));

    expect(await screen.findByTestId('header-right-content')).toBeInTheDocument();
    expect(await screen.findByText('Overridden Detail')).toBeInTheDocument();
  });

  it('prefers breadcrumb override node when provided', async () => {
    render(
      <AppLayout>
        <HeaderActionsSetter />
      </AppLayout>
    );

    fireEvent.click(screen.getByRole('button', { name: 'apply-node-override' }));

    expect(await screen.findByTestId('override-node')).toBeInTheDocument();
    expect(screen.queryByText('IgnoredByNode')).not.toBeInTheDocument();
  });

  it('keeps newly registered route header overrides after navigation cleanup', async () => {
    vi.useFakeTimers();
    routeState.pathname = '/flows/old';

    const { rerender } = render(
      <AppLayout>
        <RouteHeaderRegistration label="Old Flow" />
      </AppLayout>
    );

    await act(async () => {});
    expect(screen.getByText('Old Flow Actions')).toBeInTheDocument();

    routeState.pathname = '/flows/new';
    rerender(
      <AppLayout>
        <RouteHeaderRegistration label="New Flow" />
      </AppLayout>
    );

    await act(async () => {
      vi.runAllTimers();
    });

    expect(screen.getByText('New Flow Actions')).toBeInTheDocument();
    expect(screen.getByText('New Flow Breadcrumb')).toBeInTheDocument();
  });

  it('applies hidden header classes when hideAppHeader is true', async () => {
    render(
      <AppLayout>
        <HeaderActionsSetter />
      </AppLayout>
    );

    fireEvent.click(screen.getByRole('button', { name: 'apply-hidden-header' }));
    expect(await screen.findByTestId('header-right-content')).toBeInTheDocument();

    const hiddenContainer = document.querySelector('[aria-hidden="true"]');
    expect(hiddenContainer).toBeInTheDocument();
    expect(hiddenContainer).toHaveClass('max-h-0');
  });

  it('opens sidebar state from local storage but auto-closes on settings route', async () => {
    routeState.pathname = '/settings/account';
    window.localStorage.setItem('aziron:left-sidebar-open', 'true');

    render(<AppLayout />);

    await waitFor(() => {
      expect(screen.getByTestId('sidebar-provider')).toHaveAttribute('data-open', 'false');
    });
  });

  it('handles localStorage write failures gracefully', () => {
    const originalSetItem = window.localStorage.setItem.bind(window.localStorage);
    window.localStorage.setItem = vi.fn(() => {
      throw new Error('storage denied');
    });

    render(<AppLayout />);

    fireEvent.click(screen.getByRole('button', { name: 'toggle-left-sidebar' }));
    expect(screen.getByTestId('sidebar-provider')).toBeInTheDocument();

    window.localStorage.setItem = originalSetItem;
  });

  it('exposes agent sidebar controls and supports create-agent navigation', () => {
    routeState.pathname = '/agents';

    render(
      <AppLayout>
        <SidebarActionsProbe />
      </AppLayout>
    );

    expect(screen.getByTestId('selected-agent-id')).toHaveTextContent('none');
    expect(screen.getByTestId('agent-open-flag')).toHaveTextContent('false');

    fireEvent.click(screen.getByRole('button', { name: 'select-agent' }));
    expect(screen.getByTestId('selected-agent-id')).toHaveTextContent('agent-1');
    expect(screen.getByTestId('agent-open-flag')).toHaveTextContent('true');

    fireEvent.click(screen.getByRole('button', { name: 'select-none' }));
    expect(screen.getByTestId('selected-agent-id')).toHaveTextContent('none');
    expect(screen.getByTestId('agent-open-flag')).toHaveTextContent('false');

    fireEvent.click(screen.getByRole('button', { name: 'clear-agent' }));
    expect(screen.getByTestId('selected-agent-id')).toHaveTextContent('none');
    expect(screen.getByTestId('agent-open-flag')).toHaveTextContent('false');

    fireEvent.click(screen.getByRole('button', { name: 'open-create-agent' }));
    expect(navigateMock).toHaveBeenCalledWith({
      pathname: '/create-agent',
      search: '?back=/agents',
    });
  });

  it('does not keep selected agent sidebar open on unsupported routes', () => {
    routeState.pathname = '/dashboard';

    render(
      <AppLayout>
        <SidebarActionsProbe />
      </AppLayout>
    );

    fireEvent.click(screen.getByRole('button', { name: 'select-agent' }));
    expect(screen.getByTestId('selected-agent-id')).toHaveTextContent('none');
    expect(screen.getByTestId('agent-open-flag')).toHaveTextContent('false');
  });

  it('hides knowledge hub modal on knowledge-hub routes', () => {
    routeState.pathname = '/knowledge-hub';

    render(<AppLayout />);
    expect(screen.queryByTestId('kh-modal')).not.toBeInTheDocument();
  });
});
