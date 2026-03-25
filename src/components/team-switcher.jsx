import { useTheme } from 'next-themes';
import { useNavigate } from 'react-router-dom';

import azironLabelDark from '@/assets/svg/aziron-label-dark.svg';
import azironLabelWhite from '@/assets/svg/aziron-label-white.svg';
import azironGroupedLogo from '@/assets/svg/aziron-logo-animated.svg';
import { cn } from '@/lib/utils';
import { SidebarMenu, SidebarMenuItem, useSidebar } from './ui/sidebar';

export function TeamSwitcher({ azironName, align = 'start' }) {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const sidebar = useSidebar();
  const isMobile = sidebar?.isMobile ?? false;
  const isCollapsed = !isMobile && sidebar?.state === 'collapsed';
  const showLabel = !isCollapsed || isMobile;
  const isCentered = align === 'center';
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
    <SidebarMenu className={cn(isCentered && 'items-center')}>
      <SidebarMenuItem
        className={cn(isCollapsed && !isMobile && 'mx-auto', isCentered && 'w-auto')}
      >
        <button
          type="button"
          onClick={handleNavigateHome}
          className={cn(
            'flex items-center gap-4 rounded-none border-0 bg-transparent text-left text-base font-semibold text-foreground outline-none transition-all duration-300 hover:bg-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 cursor-pointer',
            isCentered
              ? 'justify-center px-0 py-2 w-auto'
              : isCollapsed
                ? 'justify-center px-0 w-full'
                : 'py-2 justify-start w-[100%] px-2',
            isMobile && !isCentered && 'justify-start px-2 py-2'
          )}
          aria-label="Go to dashboard"
        >
          <img
            src={azironGroupedLogo}
            alt="Aziron logo"
            className={cn(
              'h-10 w-10 transition-all duration-300',
              isCollapsed && !isMobile && 'h-12 w-12'
            )}
          />
          {showLabel && <img src={logoLabel} alt="Aziron label" className="h-8 w-2/4" />}
        </button>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
