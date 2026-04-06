import { useState } from 'react';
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
  LayoutDashboard,
  AppWindow,
} from 'lucide-react';

import {
  ConnectorsIcon,
  StorageIcon,
  TextFileIcon,
  WorkflowIcon,
} from '@/components/icons/sidebar-icons';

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
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar';

import { APP_NAME } from '@/constants';
import { AGNT_CHAT_PAN_STAT, ZERO } from '@/constants/sidebar-left-constant';
import { isAdminUser, isFinanceUser, useAuthActions, useAuthUser } from '@/hooks/use-auth';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from 'sonner';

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
          icon: WorkflowIcon,
          description: 'Create and manage your flows, run history and run issues',
        },
        {
          title: 'Pulse',
          url: '/pulse',
          icon: LayoutDashboard,
          description: 'AI-generated dashboards from any data source',
        },
        {
          title: 'Pulse Apps',
          url: '/pulse-apps',
          icon: AppWindow,
          description: 'AI-generated interactive apps from any data source',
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
        },
      ],
    },
    {
      label: 'FINANCE',
      financeOnly: true,
      items: [
        {
          title: 'Invoice Management',
          url: '/invoices/list',
          icon: BookText,
          description: 'Manage invoices, payments, and financial reports',
          financeOnly: true,
          items: [
            // {
            //   title: 'Dashboard',
            //   url: '/invoices/dashboard',
            // },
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
          ],
        },
      ],
    },
    {
      label: 'SUPPORT',
      items: [
        {
          title: 'Support',
          url: 'https://teams.microsoft.com/l/channel/19%3A1cb3afca1d944c14ad5ee7a53de440d0%40thread.tacv2/support?groupId=fbf0b784-f2bf-4e69-882a-a4b9b3159453&tenantId=0540b69a-7ff8-497e-a99c-045243c2b269',
          icon: LifeBuoy,
          external: true,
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
  const authUser = useAuthUser();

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
            icon: WorkflowIcon,
            description: t(
              'navigation:sidebar.items.flows.description',
              'Create and manage your flows, run history and run issues'
            ),
          },
          {
            title: t('navigation:sidebar.items.pulse.label', 'Pulse'),
            url: '/pulse',
            icon: LayoutDashboard,
            description: t(
              'navigation:sidebar.items.pulse.description',
              'AI-generated dashboards from any data source'
            ),
          },
          {
            title: t('navigation:sidebar.items.pulseApps.label', 'Pulse Apps'),
            url: '/pulse-apps',
            icon: AppWindow,
            description: t(
              'navigation:sidebar.items.pulseApps.description',
              'AI-generated interactive apps from any data source'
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
          },
          {
            title: t('navigation:sidebar.items.knowledgeHub.label', 'Knowledge Hub'),
            url: '/knowledge-hub',
            icon: StorageIcon,
          },
          {
            title: t('navigation:sidebar.items.logs.label', 'Logs'),
            url: '/logs',
            icon: TextFileIcon,
          },
          {
            title: t('navigation:sidebar.items.vaults.label', 'Vaults'),
            url: '/vaults',
            icon: Vault,
          },
          {
            title: t('navigation:sidebar.items.connectors.label', 'Connectors'),
            url: '/connectors',
            icon: ConnectorsIcon,
          },
        ],
      },
      {
        label: t('navigation:sidebar.groups.finance', 'FINANCE'),
        financeOnly: true,
        items: [
          {
            title: t('navigation:sidebar.items.invoiceManagement.label', 'Invoice Management'),
            url: '/invoices/dashboard',
            icon: BookText,
            description: t(
              'navigation:sidebar.items.invoiceManagement.description',
              'Manage invoices, payments, and financial reports'
            ),
            financeOnly: true,
            items: [
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.dashboard',
                  'Dashboard'
                ),
                url: '/invoices/dashboard',
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.customers',
                  'Customers'
                ),
                url: '/invoice-customers',
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.projects',
                  'Projects'
                ),
                url: '/invoice-projects',
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.currencyRates',
                  'Currency Rates'
                ),
                url: '/currency-rates',
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.invoices',
                  'Invoices'
                ),
                url: '/invoices/list',
              },
              {
                title: t(
                  'navigation:sidebar.items.invoiceManagement.subitems.payments',
                  'Payments'
                ),
                url: '/payments',
              },
              {
                title: t('navigation:sidebar.items.invoiceManagement.subitems.reports', 'Reports'),
                url: '/invoice-reports',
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
            url: 'https://teams.microsoft.com/l/channel/19%3A1cb3afca1d944c14ad5ee7a53de440d0%40thread.tacv2/support?groupId=fbf0b784-f2bf-4e69-882a-a4b9b3159453&tenantId=0540b69a-7ff8-497e-a99c-045243c2b269',
            icon: LifeBuoy,
            external: true,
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

  // Use authenticated user if available, otherwise fall back to default
  const user = authUser ?? finalData.user ?? DEFAULT_DATA.user;
  const navigate = useNavigate();
  const { logout } = useAuthActions();
  const isAdmin = isAdminUser(user);
  const sidebar = useSidebar();
  const isCollapsed = sidebar?.state === 'collapsed';
  const isFinance = isFinanceUser(user);

  const getUserLogo = (user) => {
    const { first_name, last_name } = user || {};
    const userLogo = `${first_name} ${last_name}`;

    return userLogo;
  };

  const userName = getUserLogo(user);

  const handleLogoutClick = (event) => {
    event.preventDefault();
    setShowLogoutConfirm(true);
  };

  const handleLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    toast.success(t('common:messages.signedOut', 'Signed out successfully.'));
    navigate('/login', { replace: true });
  };

  const handleOpenSettings = () => {
    navigate('/settings');
  };
  // Filter navigation items based on admin-only / finance-only flags
  const filteredNavMain = finalData.navMain
    .filter((section) => {
      if (section.adminOnly) return isAdmin;
      if (section.financeOnly) return isFinance;
      return true;
    })
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (item.adminOnly) return isAdmin;
        if (item.financeOnly) return isFinance;
        return true;
      }),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <>
      <Sidebar collapsible="icon" className="border-r-0 p-2 bg-sidebar" {...props}>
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

                    {!isCollapsed && (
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
                  align="end"
                  sideOffset={8}
                  className={cn('min-w-[10rem]', isCollapsed && 'translate-x-4')}
                >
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
        <SidebarRail />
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
