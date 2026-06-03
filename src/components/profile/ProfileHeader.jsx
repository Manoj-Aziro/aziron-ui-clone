import { Building2, MapPin } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PROFILE_HEADER_GRADIENT } from '@/constants/profile.constants';

export default function ProfileHeader({
  isInsurance,
  displayName,
  userTitle,
  userLocation,
  userDepartment,
  avatarUrl,
  initials,
}) {
  if (isInsurance) {
    return null;
  }

  return (
    <div className="w-full border-b border-border">
      <div
        className="relative h-44 w-full overflow-visible"
        style={{ background: PROFILE_HEADER_GRADIENT }}
      >
        <div className="relative flex h-full w-full items-end px-6 pb-5 sm:px-8 lg:px-10">
          <div className="min-w-0 pl-28 text-white sm:pl-32">
            <h1 className="text-xl font-bold leading-tight">{displayName}</h1>
            <p className="mt-0.5 text-sm font-semibold text-white/85">{userTitle}</p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1 text-xs text-white/65">
                <MapPin className="size-3 shrink-0" />
                {userLocation}
              </span>
              <span className="flex items-center gap-1 text-xs text-white/65">
                <Building2 className="size-3 shrink-0" />
                {userDepartment}
              </span>
            </div>
          </div>
        </div>

        <div className="absolute bottom-0 left-6 z-40 translate-y-1/2 pointer-events-none sm:left-8 lg:left-10">
          <Avatar className="pointer-events-auto size-20 ring-4 ring-background shadow-xl">
            <AvatarImage src={avatarUrl} alt={displayName} className="object-cover" />
            <AvatarFallback className="bg-muted text-sm font-bold text-muted-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
        </div>
      </div>
    </div>
  );
}
