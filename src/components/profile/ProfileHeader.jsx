import { Building2, MapPin } from 'lucide-react';

import { PROFILE_HEADER_GRADIENT } from '@/constants/profile.constants';

export default function ProfileHeader({ displayName, userTitle, userLocation, userDepartment }) {
  return (
    <div className="w-full border-b border-border">
      <div className="relative h-44 w-full" style={{ background: PROFILE_HEADER_GRADIENT }}>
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
      </div>
    </div>
  );
}
