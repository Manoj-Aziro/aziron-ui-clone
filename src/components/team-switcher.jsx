import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import azironGroupedLogo from '@/assets/svg/azironGroupedLogo.svg';

export function TeamSwitcher() {
  return (
    <Avatar className="min-w-[80px] md:w-[102px] md:h-[23px] rounded-none">
      <AvatarImage src={azironGroupedLogo} alt="Aziron" className="h-full w-full" />
      <AvatarFallback>AZ</AvatarFallback>
    </Avatar>
  );
}
