import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import InsuranceTabContent from '@/components/profile/InsuranceTabContent';
import OverviewTabContent from '@/components/profile/OverviewTabContent';
import PolicyPreviewSheet from '@/components/profile/PolicyPreviewSheet';
import ProfileHeader from '@/components/profile/ProfileHeader';
import ProfileTabsBar from '@/components/profile/ProfileTabsBar';
import { Tabs } from '@/components/ui/tabs';
import { useAuthUser } from '@/hooks/use-auth';
import { getDisplayName, getInitials, getProfileMeta } from '@/utils/profile.utils';

export default function Profile() {
  const { t } = useTranslation(['profile', 'common']);
  const navigate = useNavigate();
  const authUser = useAuthUser();
  const [activeTab, setActiveTab] = useState('overview');
  const [showPolicyAssistant, setShowPolicyAssistant] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [showDeadlineInfo, setShowDeadlineInfo] = useState(false);
  const [showInsuranceEnrollment, setShowInsuranceEnrollment] = useState(false);

  const displayName = getDisplayName(authUser);
  const initials = getInitials(displayName);
  const { userTitle, userLocation, userDepartment, avatarUrl } = getProfileMeta(authUser);

  const handleSettingsClick = () => {
    navigate('/settings');
  };

  const handleTabChange = (tabValue) => {
    setActiveTab(tabValue);
    if (tabValue !== 'insurance') {
      setShowPolicyAssistant(false);
      setShowInsuranceEnrollment(false);
    }
  };

  const handleProceed = () => {
    setPolicyOpen(false);
    setActiveTab('insurance');
    setShowInsuranceEnrollment(true);
  };

  const handleContinueEnrollment = () => {
    setActiveTab('insurance');
    setShowInsuranceEnrollment(true);
  };

  const isInsurance = activeTab === 'insurance';

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
      <ProfileHeader
        isInsurance={isInsurance}
        displayName={displayName}
        userTitle={userTitle}
        userLocation={userLocation}
        userDepartment={userDepartment}
        avatarUrl={avatarUrl}
        initials={initials}
      />

      <ProfileTabsBar isInsurance={isInsurance} t={t} onSettingsClick={handleSettingsClick} />

      <OverviewTabContent />

      <InsuranceTabContent
        displayName={displayName}
        showPolicyAssistant={showPolicyAssistant}
        setShowPolicyAssistant={setShowPolicyAssistant}
        showDeadlineInfo={showDeadlineInfo}
        setShowDeadlineInfo={setShowDeadlineInfo}
        setPolicyOpen={setPolicyOpen}
        onContinueEnrollment={handleContinueEnrollment}
        showInsuranceEnrollment={showInsuranceEnrollment}
      />

      <PolicyPreviewSheet
        policyOpen={policyOpen}
        setPolicyOpen={setPolicyOpen}
        handleProceed={handleProceed}
      />
    </Tabs>
  );
}
