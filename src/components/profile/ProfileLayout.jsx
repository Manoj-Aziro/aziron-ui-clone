import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import ProfileHeader from '@/components/profile/ProfileHeader';
import ProfileTabsBar from '@/components/profile/ProfileTabsBar';
import { useAuthUser } from '@/hooks/use-auth';
import { usePendingEnrollmentStatus } from '@/hooks/useInsuranceGmiPolicy';
import { getDisplayName, getInitials, getProfileMeta } from '@/utils/profile.utils';

export default function ProfileLayout() {
  const { t } = useTranslation(['profile', 'common']);
  const location = useLocation();
  const navigate = useNavigate();
  const authUser = useAuthUser();
  const { data: pendingEnrollmentStatus } = usePendingEnrollmentStatus();

  const isInsurance = location.pathname === '/profile/insurance';
  const isPendingEnrollment = Boolean(pendingEnrollmentStatus?.pending_enrollment);
  const hasEnrollmentId = Boolean(pendingEnrollmentStatus?.enrollment_id);
  const showInsuranceTab = isPendingEnrollment || hasEnrollmentId;

  const displayName = getDisplayName(authUser);
  const initials = getInitials(displayName);
  const { userTitle, userLocation, userDepartment, avatarUrl } = getProfileMeta(authUser);

  const handleSettingsClick = () => {
    navigate('/settings');
  };

  return (
    <div className="w-full">
      {/* Collapsing header banner */}
      <div
        className={`transition-all duration-300 ease-in-out overflow-hidden ${
          isInsurance ? 'max-h-0 opacity-0' : 'max-h-56 opacity-100'
        }`}
      >
        <ProfileHeader
          displayName={displayName}
          userTitle={userTitle}
          userLocation={userLocation}
          userDepartment={userDepartment}
        />
      </div>

      {/* Avatar overlaps the tabs bar. Placed outside overflow-hidden so it is never clipped. */}
      <div className="relative">
        <div
          className={`absolute -top-10 left-6 z-40 transition-opacity duration-300 ease-in-out sm:left-8 lg:left-10 ${
            isInsurance ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'
          }`}
        >
          <Avatar className="size-20 ring-4 ring-background shadow-xl">
            <AvatarImage src={avatarUrl} alt={displayName} className="object-cover" />
            <AvatarFallback className="bg-muted text-sm font-bold text-muted-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
        </div>
      </div>

      <ProfileTabsBar
        isInsurance={isInsurance}
        t={t}
        onSettingsClick={handleSettingsClick}
        showInsuranceTab={showInsuranceTab}
      />

      <Outlet />
    </div>
  );
}
