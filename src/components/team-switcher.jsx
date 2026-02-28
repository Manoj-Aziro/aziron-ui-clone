import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useTheme } from 'next-themes';
import azironGroupedLogo from '@/assets/svg/azironGroupedLogo.svg';
import azironGroupedLogoDark from '@/assets/svg/azironGroupedLogoDark.svg';

export function TeamSwitcher() {
  const { theme } = useTheme();
  const logo = theme === 'dark' ? azironGroupedLogo : azironGroupedLogoDark;

  return (
    <Avatar className="min-w-[80px] md:w-[102px] md:h-[23px] rounded-none -ml-2">
      <AvatarImage src={logo} alt="Aziron" className="h-full w-full" />
      <AvatarFallback>AZ</AvatarFallback>
    </Avatar>
  );
}
