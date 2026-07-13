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
        className={`relative w-full transition-[height] duration-300 ease-in-out ${isCollapsed ? 'h-20' : 'h-44'}`}
        style={{ background: PROFILE_HEADER_GRADIENT }}
      >
        <div className="relative flex h-full w-full items-end px-6 pb-5 sm:px-8 lg:px-10">
          <div
            className={`min-w-0 text-white transition-[padding] duration-300 ease-in-out ${isCollapsed ? 'pl-0' : 'pl-28 sm:pl-32'}`}
          >
            <h1 className="text-xl font-bold leading-tight">{displayName}</h1>
            {!isCollapsed && (
              <>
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
