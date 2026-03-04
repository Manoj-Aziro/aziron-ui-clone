import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useTheme } from 'next-themes';
import azironLabelDark from '@/assets/svg/aziron-label-dark.svg';
import azironLabelWhite from '@/assets/svg/aziron-label-white.svg';
import azironGroupedLogo from '@/assets/svg/aziron-logo-animated.svg';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from './ui/sidebar';

// import azironGroupedLogoDark from '@/assets/svg/azironGroupedLogoDark.svg';

export function TeamSwitcher() {
  // DO NOT DELETE THE COMMENTED OUT CODE BELOW. We will be using it in the future when we have a dark mode logo ready.
  const { theme } = useTheme();
  const logo = theme?.includes('dark') ? azironLabelWhite : azironLabelDark;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Avatar
          // className="min-w-[80px] md:w-[102px] md:h-[23px] rounded-none"
          className="w-full h-auto rounded-none"
        >
          <SidebarMenuButton className="hover:bg-transparent data-[state=open]:bg-transparent h-auto py-2 cursor-default">
            <AvatarImage src={azironGroupedLogo} alt="Aziron logo" className="size-6" />

            <AvatarImage src={logo} alt="Aziron label" className="h-8 w-24" />
            <AvatarFallback>AZ</AvatarFallback>
          </SidebarMenuButton>
        </Avatar>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
