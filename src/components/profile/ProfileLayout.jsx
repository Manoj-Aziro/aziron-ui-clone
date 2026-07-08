import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import ProfileHeader from '@/components/profile/ProfileHeader';
import ProfileTabsBar from '@/components/profile/ProfileTabsBar';
import { useAuthUser } from '@/hooks/use-auth';
import { usePendingEnrollmentStatus } from '@/hooks/useInsuranceGmiPolicy';
import { useKekaEmployee } from '@/hooks/useKekaEmployee';
import { getDisplayName, getInitials, getProfileMeta } from '@/utils/profile.utils';

export default function ProfileLayout() {
  const { t } = useTranslation(['profile', 'common']);
  const location = useLocation();
  const navigate = useNavigate();
  const authUser = useAuthUser();
  const { data: pendingEnrollmentStatus } = usePendingEnrollmentStatus();
  const { data: kekaData } = useKekaEmployee(authUser?.email);

  const isInsurance = location.pathname === '/profile/insurance';
  const isOverview = location.pathname === '/profile';

  const isPendingEnrollment = Boolean(pendingEnrollmentStatus?.pending_enrollment);

  const insuranceNavLink = isPendingEnrollment
    ? '/profile/insurance'
    : '/profile/insurance/submitted';

  const fallbackMeta = getProfileMeta(authUser);
  const displayName = kekaData?.full_name ?? getDisplayName(authUser);
  const initials = getInitials(displayName);
  const userTitle = kekaData?.role ?? fallbackMeta.userTitle;
  const userLocation = kekaData?.location ?? fallbackMeta.userLocation;
  const userDepartment = kekaData?.department ?? fallbackMeta.userDepartment;
  const avatarUrl = kekaData?.image ?? fallbackMeta.avatarUrl;

  const handleSettingsClick = () => {
    navigate('/settings');
  };

  return (
    <div className="w-full flex flex-col h-full">
      {/* Header banner with height transition */}
      <div
        className={`transition-all duration-300 ease-in-out overflow-hidden ${isOverview ? 'max-h-56 opacity-100' : 'max-h-0 opacity-0'}`}
      >
        <ProfileHeader
          displayName={displayName}
          userTitle={userTitle}
          userLocation={userLocation}
          userDepartment={userDepartment}
          isCollapsed={!isOverview}
        />
      </div>

      {/* Avatar overlaps the tabs bar. Placed outside overflow-hidden so it is never clipped. */}
      <div className="relative">
        <div
          className={`absolute -top-10 left-6 z-40 transition-opacity duration-300 ease-in-out sm:left-8 lg:left-10 ${isOverview ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}`}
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
        insuranceNavLink={insuranceNavLink}
        showInsuranceTab={isPendingEnrollment}
      />

      <Outlet />
    </div>
  );
}
