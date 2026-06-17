import { useEffect, useState } from 'react';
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
} from 'lucide-react';

import { ConnectorsIcon, StorageIcon, TextFileIcon } from '@/components/icons/sidebar-icons';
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
  useAuthActions,
  useAuthUser,
} from '@/hooks/use-auth';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';

const DEFAULT_DATA = {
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
      label: 'HOME',
      items: [
        {
          title: 'Dashboard',
          url: '/dashboard',
          icon: Sparkles,
          description: 'Overview of your automations and quick actions.',
        },
        {
          title: 'Agents',
          url: `/agents?${AGNT_CHAT_PAN_STAT}=${encodeURIComponent(ZERO)}`,
          icon: Bot,
          description: 'Create and oversee your team of virtual professionals.',
        },
        {
          title: 'Flows',
          url: '/flows',
          icon: FlowTileIcon,
          description: 'Create and manage your flows, run history and run issues',
        },
        {
          title: 'Marketplace',
          url: '/marketplace',
          icon: Store,
          description: 'Discover, search, and fork public agents and flows.',
        },
      ],
    },
    {
      label: 'PLATFORM',
      items: [
        {
          title: 'Workspace',
          url: '/workspace',
          icon: Code2,
          description: 'Launch your development environment with VS Code',
          featureKey: 'workspace',
        },
        {
          title: 'Pulse',
          url: '/pulse',
          icon: RadioTower,
          description: 'Engineering AI operations for PR review, RCA, and fix sessions.',
          pulseOnly: true,
          items: [
            { title: 'Overview', url: '/pulse' },
            { title: 'Tickets', url: '/pulse/tickets' },
            { title: 'Flows', url: '/pulse/flows' },
          ],
        },
        {
          title: 'Canvas',
          url: '/canvas',
          icon: LayoutDashboard,
          description: 'Build dashboards from a prompt — live preview and publish.',
          canvasOnly: true,
        },
        {
          title: 'Knowledge Hub',
          url: '/knowledge-hub',
          icon: StorageIcon,
        },
        {
          title: 'Logs',
          url: '/logs',
          icon: TextFileIcon,
          featureKey: 'logs',
        },
        {
          title: 'Vaults',
          url: '/vaults',
          icon: Vault,
        },
        {
          title: 'Connectors',
          url: '/connectors',
          icon: ConnectorsIcon,
          featureKey: 'connectors',
        },
      ],
    },
    {
      label: 'FINANCE',
      financeOnly: true,
      items: [
        {
          title: 'Invoice Management',
          url: '/invoice-reports',
          icon: BookText,
          description: 'Manage invoices, payments, and financial reports',
          financeOnly: true,
          items: [
            {
              title: 'Customers',
              url: '/invoice-customers',
            },
            {
              title: 'Projects',
              url: '/invoice-projects',
            },
            {
              title: 'Currency Rates',
              url: '/currency-rates',
            },
            {
              title: 'Invoices',
              url: '/invoices/list',
            },
            {
              title: 'Payments',
              url: '/payments',
            },
            {
              title: 'Reports',
              url: '/invoice-reports',
            },
            {
              title: 'User Management',
              url: '/invoice-users',
              arAdminOnly: true,
            },
          ],
        },
      ],
    },
    {
      label: 'SUPPORT',
      items: [
        {
          title: 'Support',
          url: 'https://teams.microsoft.com/l/channel/19%3Ar1LqoCg5VAqUsV02yJKWDLrOrLDkQYb0S96OjSE3Xss1%40thread.tacv2/aziron?groupId=fbf0b784-f2bf-4e69-882a-a4b9b3159453&tenantId=0540b69a-7ff8-497e-a99c-045243c2b269',
          icon: LifeBuoy,
          external: true,
          featureKey: 'support_team',
        },
      ],
    },
    {
      label: 'HISTORY',
      items: [
        {
          type: 'conv-history',
        },
      ],
    },
    {
      label: 'ADMIN',
      adminOnly: true,
      items: [
        {
          title: 'Insurance',
          url: '/insurance/overview',
          icon: Shield,
          description: 'Manage insurance enrollment and financial insights.',
          adminOnly: true,
        },
      ],
    },
  ],
  navSecondary: [
    {
      title: 'Settings',
      url: '#settings',
      icon: Settings2,
    },
    {
      title: 'Support',
      url: '#support',
      icon: LifeBuoy,
    },
  ],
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
  const canAccessPulse =
    Boolean(pulseApp) && (pulseApp.access_mode === 'all_users' || isPulseUser(user));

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
          },
          {
            title: t('navigation:sidebar.items.notebooks.label', 'Notebooks'),
            url: '/notebooks',
            icon: BookText,
            description: t(
              'navigation:sidebar.items.notebooks.description',
              'Author and run ML notebooks with marimo'
            ),
          },
          {
            title: t('navigation:sidebar.items.models.label', 'Model Registry'),
            url: '/models',
            icon: Database,
            description: t(
              'navigation:sidebar.items.models.description',
              'View and promote registered ML models'
            ),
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
      },
      {
        label: 'TALENT ACQUISITION',
        interviewAccessOnly: true,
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
    logout();
    toast.success(t('common:messages.signedOut', 'Signed out successfully.'));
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
    if (entry.featureKey && !isFeatureEnabled(entry.featureKey)) return false;
    if (entry.adminOnly) return isAdmin;
    if (entry.arAdminOnly) return userIsArAdmin;
    if (entry.financeOnly) return isFinance;
    if (entry.invoiceAccessOnly) return canAccessInvoiceManagement;
    if (entry.interviewAccessOnly) return canAccessInterviewManagement;
    if (entry.pulseOnly) return canAccessPulse;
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
      <Sidebar collapsible="icon" className="border-r-0 p-2 bg-sidebar z-29" {...props}>
        <SidebarHeader className="px-0 py-0">
          <TeamSwitcher />
        </SidebarHeader>

        <SidebarContent style={{ scrollbarGutter: 'stable' }}>
          <NavMain items={filteredNavMain} />
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton className="h-auto py-2 -ml-2 px-2">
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
