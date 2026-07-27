import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import {
  Command,
  LifeBuoy,
  Settings2,
  Sparkles,
  User2,
  ChevronUp,
  Code2,
  Settings,
  LogOut,
  Vault,
  Bot,
  BookText,
  User,
  Store,
  Shield,
  RadioTower,
  LayoutDashboard,
  Database,
  BrainCircuit,
  Filter,
  FlaskConical,
  GitFork,
  GitPullRequest,
  History,
  Layers,
  Network,
  Scale,
  SlidersHorizontal,
  Target,
  Tickets,
  Wrench,
  Activity,
  AlertTriangle,
  Bell,
  KeyRound,
  ListOrdered,
  ShieldAlert,
  ShieldCheck,
  Plug,
  PiggyBank,
  Waypoints,
} from 'lucide-react';

import { StorageIcon } from '@/components/icons/sidebar-icons';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';

import { NavMain } from '@/components/nav-main';
import { TeamSwitcher } from '@/components/team-switcher';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';

import { APP_NAME, ENV_VALUE, DISABLE_FEATURES } from '@/constants';
import { AGNT_CHAT_PAN_STAT, ZERO } from '@/constants/sidebar-left-constant';
import {
  isAdminUser,
  isFinanceUser,
  isStakeholdersUser,
  isInterviewAdminUser,
  isArAdmin,
  isPulseUser,
  isSignalAdmin,
  isSignalUser,
  useAuthActions,
  useAuthUser,
} from '@/hooks/use-auth';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';

const DEFAULT_DATA = {
  user: {
    name: 'Hey User',
    email: 'user@aziron.com',
  },
};

export function SidebarLeft({ data, ...props }) {
  const { t } = useTranslation(['navigation', 'common']);

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [registeredApps, setRegisteredApps] = useState([]);
  const authUser = useAuthUser();
  const fallbackUser = data?.user ?? DEFAULT_DATA.user;
  const user = authUser ?? fallbackUser;
  const isAdmin = isAdminUser(user);
  const sidebar = useSidebar();
  const isCollapsed = sidebar?.state === 'collapsed';
  const isFinance = isFinanceUser(user);
  const isStakeholder = isStakeholdersUser(user);
  const userIsArAdmin = isArAdmin(user);
  const canAccessInvoiceManagement = isFinance || isStakeholder;
  const canAccessInterviewManagement = isInterviewAdminUser(user);
  const isProd = import.meta.env.VITE_ENV === ENV_VALUE;
  const pulseApp = registeredApps.find(
    (app) =>
      app?.status === 'active' &&
      (app?.slug === 'pulse-service' ||
        app?.slug === 'aziron-pulse' ||
        app?.route_prefix === '/pulse')
  );
  // VITE_ENABLE_PULSE=true force-enables the Pulse nav item (local/dev override) even when
  // the Pulse app is not registered or the user lacks a Pulse role. In production leave it
  // unset so visibility falls back to the registered-app + role-based checks below.
  const pulseEnabledByEnv = import.meta.env.VITE_ENABLE_PULSE === 'true';
  const canAccessPulse =
    pulseEnabledByEnv ||
    (Boolean(pulseApp) && (pulseApp.access_mode === 'all_users' || isPulseUser(user)));
  const signalApp = registeredApps.find(
    (app) =>
      app?.status === 'active' &&
      (app?.slug === 'signal-service' ||
        app?.slug === 'aziron-signal' ||
        app?.route_prefix === '/signal')
  );
  // VITE_ENABLE_SIGNAL=true force-enables the Signal nav item (local/dev override) even when
  // the Signal app is not registered or the user lacks a Signal role. Signal is registered with
  // access_mode='groups_only', so in production visibility relies on the az_signal_* groups
  // (isSignalUser) — the all_users branch below never trips for Signal but mirrors Pulse.
  const signalEnabledByEnv = import.meta.env.VITE_ENABLE_SIGNAL === 'true';
  const canAccessSignal =
    signalEnabledByEnv ||
    (Boolean(signalApp) && (signalApp.access_mode === 'all_users' || isSignalUser(user)));
  const canAdminSignal = isSignalAdmin(user);

  useEffect(() => {
    let mounted = true;

    apiClient
      .get('/api/v1/apps')
      .then((response) => {
        if (!mounted) return;
        setRegisteredApps(Array.isArray(response.data?.data) ? response.data.data : []);
      })
      .catch(() => {
        if (!mounted) return;
        setRegisteredApps([]);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Disable features only in production; enable all in other modes
  const disabledFeatures = isProd ? DISABLE_FEATURES : [];

  const isFeatureEnabled = (featureKey) => !featureKey || !disabledFeatures.includes(featureKey);

  // Build navigation data with translations
  const translatedData = {
    teams: [
      {
        name: APP_NAME,
        logo: Command,
        plan: 'Product',
      },
      {
        name: 'Internal Tools',
        logo: Sparkles,
        plan: 'Preview',
      },
    ],
    navMain: [
      {
        label: t('navigation:sidebar.groups.home', 'HOME'),
        items: [
          {
            title: t('navigation:sidebar.items.dashboard.label', 'Dashboard'),
            url: '/dashboard',
            icon: Sparkles,
            description: t(
              'navigation:sidebar.items.dashboard.description',
              'Overview of your automations and quick actions.'
            ),
          },
          {
            title: t('navigation:sidebar.items.agents.label', 'Agents'),
            url: `/agents?${AGNT_CHAT_PAN_STAT}=${encodeURIComponent(ZERO)}`,
            icon: Bot,
            description: t(
              'navigation:sidebar.items.agents.description',
              'Create and oversee your team of virtual professionals.'
            ),
          },
          {
            title: t('navigation:sidebar.items.flows.label', 'Flows'),
            url: '/flows',
            icon: FlowTileIcon,
            description: t(
              'navigation:sidebar.items.flows.description',
              'Create and manage your flows, run history and run issues'
            ),
          },
          {
            title: t('navigation:sidebar.items.skills.label', 'Skills'),
            url: '/skills',
            icon: Wrench,
            description: t(
              'navigation:sidebar.items.skills.description',
              'Create and release reusable AI skill bundles.'
            ),
          },
          {
            title: t('navigation:sidebar.items.marketplace.label', 'Marketplace'),
            url: '/marketplace',
            icon: Store,
            description: t(
              'navigation:sidebar.items.marketplace.description',
              'Discover, search, and fork public agents and flows.'
            ),
          },
        ],
      },
      {
        label: t('navigation:sidebar.groups.platform', 'PLATFORM'),
        items: [
          {
            title: t('navigation:sidebar.items.workspace.label', 'Workspace'),
            url: '/workspace',
            icon: Code2,
            description: t(
              'navigation:sidebar.items.workspace.description',
              'Launch your development environment with VS Code'
            ),
            featureKey: 'workspace',
            hidden: true,
          },
          {
            title: t('navigation:sidebar.items.notebooks.label', 'Notebooks'),
            url: '/notebooks',
            icon: BookText,
            description: t(
              'navigation:sidebar.items.notebooks.description',
              'Author and run ML notebooks with marimo'
            ),
            hidden: true,
          },
          {
            title: t('navigation:sidebar.items.models.label', 'Model Registry'),
            url: '/models',
            icon: Database,
            description: t(
              'navigation:sidebar.items.models.description',
              'View and promote registered ML models'
            ),
            hidden: true,
          },
          {
            title: t('navigation:sidebar.items.knowledgeHub.label', 'Knowledge Hub'),
            url: '/knowledge-hub',
            icon: StorageIcon,
          },
          // {
          //   title: t('navigation:sidebar.items.logs.label', 'Logs'),
          //   url: '/logs',
          //   icon: TextFileIcon,
          //   featureKey: 'logs',
          // },
          {
            title: t('navigation:sidebar.items.vaults.label', 'Vaults'),
            url: '/vaults',
            icon: Vault,
          },
          {
            title: 'Pulse',
            url: '/pulse',
            icon: RadioTower,
            description: 'Engineering AI operations for PR review, RCA, and fix sessions.',
            pulseOnly: true,
            items: [
              { title: 'Overview', url: '/pulse', icon: LayoutDashboard, exact: true },
              // Draft-first consolidated dashboard (implementation-plan.md · Phase 3).
              // Parallel to the live Overview; removed only via decommission-tracker.md.
              { title: 'Overview [draft]', url: '/pulse/overview-draft', icon: FlaskConical },
              { title: 'PR Review', url: '/pulse/pr-review', icon: GitPullRequest },
              { title: 'Runs', url: '/pulse/runs', icon: RadioTower },
              { title: 'SignalChain', url: '/pulse/signalchain', icon: GitFork },
              { title: 'Selection', url: '/pulse/selection', icon: Filter },
              { title: 'Change graph', url: '/pulse/change-graph', icon: Network },
              { title: 'Coverage', url: '/pulse/coverage', icon: Target },
              { title: 'Flake docket', url: '/pulse/flake', icon: Scale },
              { title: 'Risk model', url: '/pulse/risk-model', icon: BrainCircuit },
              { title: 'Code intelligence', url: '/pulse/code-intelligence', icon: Database },
              { title: 'Shadow replay', url: '/pulse/shadow-replay', icon: History },
              { title: 'Fleet', url: '/pulse/fleet', icon: Layers },
              { title: 'Settings', url: '/pulse/settings', icon: SlidersHorizontal },
              { title: 'Tickets', url: '/pulse/tickets', icon: Tickets },
              { title: 'Flows', url: '/pulse/flows', icon: FlowTileIcon },
            ],
          },
          {
            title: 'Security',
            url: '/security',
            icon: ShieldAlert,
            description: 'Repository vulnerability scanning, triage, baselines, and fix sessions.',
            pulseOnly: true,
            items: [
              { title: 'Overview', url: '/security', icon: LayoutDashboard, exact: true },
              { title: 'Scans', url: '/security/scans', icon: History },
            ],
          },
          {
            title: 'Signal · AIOps',
            url: '/signal',
            icon: Activity,
            description: 'Intelligent incident correlation, noise reduction, RCA, and runbooks.',
            signalOnly: true,
            items: [
              { title: 'Overview', url: '/signal', icon: LayoutDashboard, exact: true },
              { title: 'Incidents', url: '/signal/incidents', icon: AlertTriangle },
              { title: 'Events', url: '/signal/events', icon: Bell },
              { title: 'Service map', url: '/signal/topology', icon: Network },
              { title: 'Alert quality', url: '/signal/hygiene', icon: ShieldCheck },
              {
                title: 'Integrations',
                url: '/signal/integrations',
                icon: Plug,
              },
              {
                title: 'Correlation admin',
                url: '/signal/correlation',
                icon: GitFork,
                signalAdminOnly: true,
              },
              {
                title: 'Demo lab',
                url: '/signal/lab',
                icon: FlaskConical,
                signalAdminOnly: true,
              },
              {
                title: 'Settings',
                url: '/signal/settings',
                icon: SlidersHorizontal,
                signalAdminOnly: true,
              },
            ],
          },
          {
            title: 'Harness',
            url: '/harness',
            icon: Waypoints,
            description: 'LLM gateway — virtual keys, fallback ladders, and a usage ledger.',
            // Backend parity: /api/v1/harness/* is org-admin only (it manages
            // provider credentials, caller keys and the spend ledger).
            adminOnly: true,
            items: [
              { title: 'Overview', url: '/harness', icon: LayoutDashboard, exact: true },
              { title: 'Requests', url: '/harness/requests', icon: History },
              { title: 'Virtual keys', url: '/harness/keys', icon: KeyRound },
              { title: 'Plans', url: '/harness/plans', icon: ListOrdered },
              { title: 'Providers', url: '/harness/providers', icon: Plug },
              { title: 'MCP tools', url: '/harness/mcp-tools', icon: Wrench },
              { title: 'Savings', url: '/harness/savings', icon: PiggyBank },
            ],
          },
          {
            title: 'Canvas',
            url: '/canvas',
            icon: LayoutDashboard,
            description: 'Build dashboards from a prompt — live preview and publish.',
            canvasOnly: true,
          },
          // {
          //   title: t('navigation:sidebar.items.connectors.label', 'Connectors'),
          //   url: '/connectors',
          //   icon: ConnectorsIcon,
          //   featureKey: 'connectors',
          // },
        ],
      },
      {
        label: t('navigation:sidebar.groups.finance', 'FINANCE'),
        invoiceAccessOnly: true,
        items: [
          {
            title: t('navigation:sidebar.items.invoiceManagement.label', 'Invoice Management'),
            url: '/invoice-reports',
            icon: BookText,
            description: t(
              'navigation:sidebar.items.invoiceManagement.description',
              'Manage invoices, payments, and financial reports'
            ),
            invoiceAccessOnly: true,
            items: [
              {
                title: t('navigation:sidebar.items.invoiceManagement.subitems.reports', 'Reports'),
                url: '/invoice-reports',
                invoiceAccessOnly: true,
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.invoices',
                  'Invoices'
                ),
                url: '/invoices/list',
                financeOnly: true,
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.payments',
                  'Payments'
                ),
                url: '/payments',
                financeOnly: true,
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.creditNotes',
                  'Credit Notes'
                ),
                url: '/credit-notes',
                financeOnly: true,
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.customers',
                  'Customers'
                ),
                url: '/invoice-customers',
                financeOnly: true,
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.projects',
                  'Projects'
                ),
                url: '/invoice-projects',
                financeOnly: true,
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.currencyRates',
                  'Currency Rates'
                ),
                url: '/currency-rates',
                financeOnly: true,
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.userManagement',
                  'User Management'
                ),
                url: '/invoice-users',
                arAdminOnly: true,
              },
            ],
          },
        ],
        hidden: false,
      },
      {
        label: 'TALENT ACQUISITION',
        interviewAccessOnly: true,
        hidden: true,
        items: [
          {
            title: 'Talent Assurance',
            url: '/interview/dashboard',
            icon: BookText,
            description: 'Validate CV claims against JDs with interview evidence and scorecards',
            interviewAccessOnly: true,
            items: [
              {
                title: 'Dashboard',
                url: '/interview/dashboard',
                interviewAccessOnly: true,
              },
              {
                title: 'Requisitions',
                url: '/interview/requisitions',
                interviewAccessOnly: true,
              },
              {
                title: 'Candidates',
                url: '/interview/candidates',
                interviewAccessOnly: true,
              },
              {
                title: 'Applications',
                url: '/interview/applications',
                interviewAccessOnly: true,
              },
              {
                title: 'Sessions',
                url: '/interview/sessions',
                interviewAccessOnly: true,
              },
              {
                title: 'Scorecards',
                url: '/interview/scorecards',
                interviewAccessOnly: true,
              },
              {
                title: 'Audit log',
                url: '/interview/audit',
                interviewAccessOnly: true,
              },
              {
                title: 'Settings',
                url: '/interview/settings',
                interviewAccessOnly: true,
              },
            ],
          },
        ],
      },
      {
        label: t('navigation:sidebar.groups.support', 'SUPPORT'),
        items: [
          {
            title: t('navigation:sidebar.items.support.label', 'Support'),
            url: 'https://teams.microsoft.com/l/channel/19%3Ar1LqoCg5VAqUsV02yJKWDLrOrLDkQYb0S96OjSE3Xss1%40thread.tacv2/aziron?groupId=fbf0b784-f2bf-4e69-882a-a4b9b3159453&tenantId=0540b69a-7ff8-497e-a99c-045243c2b269',
            icon: LifeBuoy,
            external: true,
          },
        ],
      },
      {
        label: t('navigation:sidebar.groups.admin', 'ADMIN'),
        adminOnly: true,
        hidden: false,
        items: [
          {
            title: t('navigation:sidebar.items.insurance.label', 'Insurance'),
            url: '/insurance/overview',
            icon: Shield,
            description: t(
              'navigation:sidebar.items.insurance.description',
              'Manage insurance enrollment and financial insights.'
            ),
            adminOnly: true,
          },
        ],
      },
    ],
    navSecondary: [
      {
        title: t('navigation:header.settings', 'Settings'),
        url: '#settings',
        icon: Settings2,
      },
      {
        title: t('navigation:header.support', 'Support'),
        url: '#support',
        icon: LifeBuoy,
      },
    ],
    user: {
      name: 'Hey User',
      email: 'user@aziron.com',
    },
  };
  // Use provided data or translated default data
  const finalData = data ?? translatedData;
  const navigate = useNavigate();
  const { logout } = useAuthActions();

  const getUserLogo = (user) => {
    const { first_name, last_name } = user || {};
    const userLogo = `${first_name} ${last_name}`;

    return userLogo;
  };

  const userName = getUserLogo(user);

  const handleLogoutClick = (event) => {
    // Close sidebar on both mobile (sheet) and desktop
    if (sidebar?.isMobile && sidebar?.setOpenMobile) {
      sidebar.setOpenMobile(false);
    } else if (sidebar?.setOpen) {
      sidebar.setOpen(false);
    }
    event.preventDefault();
    setShowLogoutConfirm(true);
  };

  const handleLogout = () => {
    setShowLogoutConfirm(false);
    const postLogoutRedirectUrl = logout();
    toast.success(t('common:messages.signedOut', 'Signed out successfully.'));
    if (postLogoutRedirectUrl) {
      window.location.assign(postLogoutRedirectUrl);
      return;
    }
    navigate('/login', { replace: true });
  };

  const handleOpenProfile = () => {
    navigate('/profile');
    // Close sidebar on both mobile (sheet) and desktop
    // if (sidebar?.isMobile && sidebar?.setOpenMobile) {
    //   sidebar.setOpenMobile(false);
    // } else if (sidebar?.setOpen) {
    //   sidebar.setOpen(false);
    // }
  };

  const handleOpenSettings = () => {
    navigate('/settings');

    // Close sidebar on both mobile (sheet) and desktop
    if (sidebar?.isMobile && sidebar?.setOpenMobile) {
      sidebar.setOpenMobile(false);
    } else if (sidebar?.setOpen) {
      sidebar.setOpen(false);
    }
  };

  const hasAccess = (entry) => {
    if (entry.hidden) return false;
    if (entry.featureKey && !isFeatureEnabled(entry.featureKey)) return false;
    if (entry.adminOnly) return isAdmin;
    if (entry.arAdminOnly) return userIsArAdmin;
    if (entry.financeOnly) return isFinance;
    if (entry.invoiceAccessOnly) return canAccessInvoiceManagement;
    if (entry.interviewAccessOnly) return canAccessInterviewManagement;
    if (entry.pulseOnly) return canAccessPulse;
    if (entry.signalOnly) return canAccessSignal;
    if (entry.signalAdminOnly) return canAdminSignal;
    if (entry.canvasOnly) return canAccessPulse;
    return true;
  };

  const filterNavItems = (items = []) =>
    items
      .filter(hasAccess)
      .map((item) => ({
        ...item,
        items: Array.isArray(item.items) ? filterNavItems(item.items) : item.items,
      }))
      .filter((item) => !Array.isArray(item.items) || item.items.length > 0);

  // Filter navigation items based on admin-only / finance-only flags
  const filteredNavMain = finalData.navMain
    .filter(hasAccess)
    .map((section) => ({
      ...section,
      items: filterNavItems(section.items),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <>
      <Sidebar collapsible="icon" className="border-r-0 bg-sidebar z-29" {...props}>
        <SidebarHeader>
          <TeamSwitcher />
        </SidebarHeader>

        <SidebarContent className="px-2 pb-2" style={{ scrollbarGutter: 'stable' }}>
          <NavMain items={filteredNavMain} />
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton className="h-auto py-2 px-2 m-auto">
                    <User2 />

                    {(!isCollapsed || sidebar?.isMobile) && (
                      <>
                        <div className="grid flex-1 text-left leading-tight">
                          <span className="truncate text-sm font-medium">{userName}</span>
                          <span className="truncate text-xs text-sidebar-foreground/70">
                            {user.email}
                          </span>
                        </div>
                        <ChevronUp className="ml-auto" />
                      </>
                    )}
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  side="top"
                  sideOffset={8}
                  className={cn(
                    'min-w-[10rem] translate-x-1/3 md:translate-x-4 ',
                    isCollapsed && 'translate-x-0',
                    'z-50'
                  )}
                >
                  <DropdownMenuItem onSelect={handleOpenProfile}>
                    <User className="h-4 w-4" />
                    <span>{t('navigation:header.profile', 'My Profile')}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={handleOpenSettings}>
                    <Settings className="h-4 w-4" />
                    <span>{t('navigation:header.settings', 'Settings')}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={handleLogoutClick}>
                    <LogOut className="h-4 w-4" />
                    <span>{t('navigation:header.logout', 'Sign out')}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        {/* <SidebarRail /> */}
      </Sidebar>
      <ConfirmDialog
        open={showLogoutConfirm}
        onClose={setShowLogoutConfirm}
        onConfirm={handleLogout}
        title={t('navigation:header.signOutConfirm', 'Sign out?')}
        confirmText={t('navigation:header.logout', 'Sign out')}
        description={t(
          'navigation:header.signOutDescription',
          'You will need to sign back in to continue using Aziron.'
        )}
        icon={LogOut}
      />
    </>
  );
}

SidebarLeft.propTypes = {
  data: PropTypes.shape({
    user: PropTypes.shape({
      name: PropTypes.string,
      email: PropTypes.string,
      first_name: PropTypes.string,
      last_name: PropTypes.string,
    }),
  }),
};
