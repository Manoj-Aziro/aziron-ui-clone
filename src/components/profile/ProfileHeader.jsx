import { Building2, MapPin } from 'lucide-react';
import PropTypes from 'prop-types';

import { PROFILE_HEADER_GRADIENT } from '@/constants/profile.constants';

export default function ProfileHeader({
  displayName,
  userTitle,
  userLocation,
  userDepartment,
  isCollapsed = false,
}) {
  return (
    <div className="w-full border-b border-border">
      <div
        className={`relative w-full transition-[height] duration-300 ease-in-out ${isCollapsed ? 'h-16 sm:h-20' : 'h-36 sm:h-44'}`}
        style={{ background: PROFILE_HEADER_GRADIENT }}
      >
        <div className="relative flex h-full w-full items-end px-4 pb-4 sm:px-8 sm:pb-5 lg:px-10">
          <div
            className={`min-w-0 text-white transition-[padding] duration-300 ease-in-out ${isCollapsed ? 'pl-0' : 'pl-20 sm:pl-28 lg:pl-32'}`}
          >
            <h1 className="truncate text-lg font-bold leading-tight sm:text-xl">{displayName}</h1>
            {!isCollapsed && (
              <>
                <p className="mt-0.5 truncate text-sm font-semibold text-white/85">{userTitle}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 sm:gap-3">
                  <span className="flex items-center gap-1 text-xs text-white/65">
                    <MapPin className="size-3 shrink-0" />
                    {userLocation}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-white/65">
                    <Building2 className="size-3 shrink-0" />
                    {userDepartment}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

ProfileHeader.propTypes = {
  displayName: PropTypes.string.isRequired,
  userTitle: PropTypes.string.isRequired,
  userLocation: PropTypes.string.isRequired,
  userDepartment: PropTypes.string.isRequired,
  isCollapsed: PropTypes.bool,
};
