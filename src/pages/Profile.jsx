import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import InsuranceTabContent from '@/components/profile/InsuranceTabContent';
import OverviewTabContent from '@/components/profile/OverviewTabContent';
import PolicyPreviewSheet from '@/components/profile/PolicyPreviewSheet';
import ProfileHeader from '@/components/profile/ProfileHeader';
import ProfileTabsBar from '@/components/profile/ProfileTabsBar';
import { Tabs } from '@/components/ui/tabs';
import { useAuthUser } from '@/hooks/use-auth';
import { usePendingEnrollmentStatus } from '@/hooks/useInsuranceGmiPolicy';
import { useKekaEmployee } from '@/hooks/useKekaEmployee';
import { getDisplayName, getInitials, getProfileMeta } from '@/utils/profile.utils';

const PROFILE_TAB_VALUES = new Set(['overview', 'insurance']);

const getProfileSubPath = (pathname = '') => {
  const parts = pathname.split('/').filter(Boolean);
  const profileIndex = parts.indexOf('profile');
  if (profileIndex === -1) {
    return '';
  }

  return parts[profileIndex + 1] || '';
};

const getActiveTabFromPath = (pathname = '') => {
  const subPath = getProfileSubPath(pathname);
  return PROFILE_TAB_VALUES.has(subPath) ? subPath : 'overview';
};

export default function Profile() {
  const { t } = useTranslation(['profile', 'common']);
  const navigate = useNavigate();
  const location = useLocation();
  const authUser = useAuthUser();
  const [activeTab, setActiveTab] = useState(() => getActiveTabFromPath(location.pathname));
  const [showPolicyAssistant, setShowPolicyAssistant] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [showDeadlineInfo, setShowDeadlineInfo] = useState(false);
  const { data: pendingEnrollmentStatus, isLoading: isPendingEnrollmentLoading } =
    usePendingEnrollmentStatus();

  const isPendingEnrollment = Boolean(pendingEnrollmentStatus?.pending_enrollment);
  const pendingEnrollmentId = pendingEnrollmentStatus?.enrollment_id;
  const hasEnrollmentId = Boolean(pendingEnrollmentId);
  const canAccessInsuranceTab = isPendingEnrollment || hasEnrollmentId;

  const userId = authUser?.id || authUser?.user_id;
  const { data: kekaData, isLoading: isKekaLoading } = useKekaEmployee('aramachandran@aziro.com');

  const insuranceViewMode = isPendingEnrollment
    ? 'enrollment'
    : hasEnrollmentId
      ? 'submitted'
      : 'overview';

  const displayName = kekaData?.full_name || getDisplayName(authUser);
  const initials = getInitials(displayName);
  const { userTitle, userLocation, userDepartment, avatarUrl: fallbackAvatarUrl } =
    getProfileMeta(authUser);

  const avatarUrl = kekaData?.image || fallbackAvatarUrl;
  const profileTitle = kekaData?.role || userTitle;
  const profileLocation = kekaData?.location || userLocation;
  const profileDepartment = kekaData?.department || userDepartment;

  const handleSettingsClick = () => {
    navigate('/settings');
  };

  useEffect(() => {
    const subPath = getProfileSubPath(location.pathname);

    if (subPath && !PROFILE_TAB_VALUES.has(subPath)) {
      navigate('/profile', { replace: true });
      return;
    }

    if (!isPendingEnrollmentLoading && subPath === 'insurance' && !canAccessInsuranceTab) {
      navigate('/profile', { replace: true });
      return;
    }

    const nextActiveTab = getActiveTabFromPath(location.pathname);
    const safeActiveTab =
      nextActiveTab === 'insurance' && !canAccessInsuranceTab ? 'overview' : nextActiveTab;

    setActiveTab((prev) => (prev === safeActiveTab ? prev : safeActiveTab));
  }, [canAccessInsuranceTab, isPendingEnrollmentLoading, location.pathname, navigate]);

  const handleTabChange = (tabValue) => {
    if (tabValue === 'insurance' && !canAccessInsuranceTab) {
      setActiveTab('overview');
      navigate('/profile', { replace: true });
      return;
    }

    setActiveTab(tabValue);
    navigate(tabValue === 'insurance' ? '/profile/insurance' : '/profile');

    if (tabValue !== 'insurance') {
      setShowPolicyAssistant(false);
    }
  };

  const handleProceed = () => {
    setPolicyOpen(false);
    setActiveTab('insurance');
    navigate('/profile/insurance');
  };

  const handleContinueEnrollment = () => {
    setActiveTab('insurance');
    navigate('/profile/insurance');
  };

  const isInsurance = activeTab === 'insurance';

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
      <ProfileHeader
        isInsurance={isInsurance}
        displayName={displayName}
        userTitle={profileTitle}
        userLocation={profileLocation}
        userDepartment={profileDepartment}
        avatarUrl={avatarUrl}
        initials={initials}
        loading={isKekaLoading}
      />

      <ProfileTabsBar
        isInsurance={isInsurance}
        t={t}
        onSettingsClick={handleSettingsClick}
        showInsuranceTab={canAccessInsuranceTab}
      />

      <OverviewTabContent />

      <InsuranceTabContent
        displayName={displayName}
        showPolicyAssistant={showPolicyAssistant}
        setShowPolicyAssistant={setShowPolicyAssistant}
        showDeadlineInfo={showDeadlineInfo}
        setShowDeadlineInfo={setShowDeadlineInfo}
        setPolicyOpen={setPolicyOpen}
        onContinueEnrollment={handleContinueEnrollment}
        insuranceViewMode={insuranceViewMode}
        submittedEnrollmentId={pendingEnrollmentId}
      />

      <PolicyPreviewSheet
        policyOpen={policyOpen}
        setPolicyOpen={setPolicyOpen}
        handleProceed={handleProceed}
      />
    </Tabs>
  );
}
