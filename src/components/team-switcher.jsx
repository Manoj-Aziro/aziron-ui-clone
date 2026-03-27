import { useTheme } from 'next-themes';
import { useNavigate } from 'react-router-dom';

import azironLabelDark from '@/assets/svg/aziron-label-dark.svg';
import azironLabelWhite from '@/assets/svg/aziron-label-white.svg';
import azironGroupedLogo from '@/assets/gif/aziron-logo.gif';
import { cn } from '@/lib/utils';
import { SidebarMenu, SidebarMenuItem, useSidebar } from './ui/sidebar';

export function TeamSwitcher({ azironName, logoClass = 'h-8 w-8' }) {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const sidebar = useSidebar();
  const isMobile = sidebar?.isMobile ?? false;
  const isCollapsed = !isMobile && sidebar?.state === 'collapsed';
  const showLabel = !isCollapsed || isMobile;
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
    <SidebarMenu className="items-center">
      <SidebarMenuItem>
        <button
          type="button"
          onClick={handleNavigateHome}
          className={cn(
            'flex items-center gap-2 rounded-none border-0 bg-transparent text-base font-semibold text-foreground outline-none transition-all duration-300 hover:bg-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 cursor-pointer py-1 justify-center'
          )}
          aria-label="Go to dashboard"
        >
          <img
            src={azironGroupedLogo}
            alt="Aziron logo"
            className={cn(logoClass, 'transition-all duration-300')}
          />
          {showLabel && <img src={logoLabel} alt="Aziron label" className="h-6 w-[100px]" />}
        </button>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
