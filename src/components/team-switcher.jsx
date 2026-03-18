import { useTheme } from 'next-themes';
import { useNavigate } from 'react-router-dom';

import azironLabelDark from '@/assets/svg/aziron-label-dark.svg';
import azironLabelWhite from '@/assets/svg/aziron-label-white.svg';
import azironGroupedLogo from '@/assets/svg/aziron-logo-animated.svg';
import { cn } from '@/lib/utils';
import { SidebarMenu, SidebarMenuItem, useSidebar } from './ui/sidebar';

export function TeamSwitcher({ azironName }) {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const sidebar = useSidebar();
  const isCollapsed = sidebar?.state === 'collapsed';
  let logoLabel;
  if (azironName) {
    logoLabel = azironName;
  } else {
    logoLabel = theme?.includes('dark') ? azironLabelWhite : azironLabelDark;
  }

  const handleNavigateHome = () => {
    navigate('/dashboard');
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem className="mx-auto">
        <button
          type="button"
          onClick={handleNavigateHome}
          className={cn(
            'flex w-full items-center gap-4 rounded-none border-0 bg-transparent px-0 text-left text-base font-semibold text-foreground outline-none transition-all duration-300 hover:bg-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 cursor-pointer',
            isCollapsed ? 'justify-center' : 'py-2 justify-start w-[100%] mx-auto'
          )}
          aria-label="Go to dashboard"
        >
          <img
            src={azironGroupedLogo}
            alt="Aziron logo"
            className={cn('h-10 w-10 transition-all duration-300', isCollapsed && 'h-12 w-12')}
          />
          {!isCollapsed && <img src={logoLabel} alt="Aziron label" className="h-8 w-2/4" />}
        </button>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
