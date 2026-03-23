import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import AccountSection from '@/components/setting/AccountSection';
import AppearanceSection from '@/components/setting/AppearanceSection';
import SettingsTabList from '@/components/setting/SettingsTabList';
import KeySection from '@/components/setting/api-key/KeySection';
import { useAuthUser } from '@/hooks/use-auth';
import { fetchUserProfile } from '@/services/userService';
import { PROFILE_TABS } from '@/constants';
import SupportSection from '@/components/setting/SupportSection';

const getUserId = (user) =>
  user?.id ?? user?.user_id ?? user?.userId ?? user?.uuid ?? user?.userID ?? '';

export default function Settings() {
  const { t } = useTranslation('settings');
  const navigate = useNavigate();
  const authUser = useAuthUser();
  const userId = useMemo(() => getUserId(authUser), [authUser]);
  const [profile, setProfile] = useState(null);

  // Translate PROFILE_TABS
  const translatedTabs = useMemo(
    () =>
      PROFILE_TABS.map((tab) => ({
        ...tab,
        label: t(`tabs.${tab.value}`, tab.label),
      })),
    [t]
  );

  useEffect(() => {
    if (!userId) {
      return;
    }

    let isActive = true;

    fetchUserProfile(userId)
      .then((data) => {
        if (!isActive) {
          return;
        }
        setProfile(data);
      })
      .catch(() => {
        if (!isActive) {
          return;
        }
      });

    return () => {
      isActive = false;
    };
  }, [userId]);

  const displayUser = profile ?? authUser ?? {};

  const { tabName } = useParams();
  // const [activeTab, setActiveTab] = useState(tabName || 'account');
  const activeTab = tabName || 'account';

  const handleTabChange = (newTab) => {
    navigate(`/settings/${newTab}`, { replace: true });
  };

  // Redirect /settings to /settings/account
  useEffect(() => {
    if (!tabName) navigate('/settings/account', { replace: true });
  }, [tabName, navigate]);

  return (
    <div className="flex flex-col gap-4 p-4 items-center overflow-x-hidden w-full max-w-[1920px] mx-auto">
      <div className="w-full space-y-4">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="flex gap-6">
          <SettingsTabList tabs={translatedTabs} />

          <div className="flex-1 overflow-x-auto">
            <TabsContent value="account" className="mt-0">
              <AccountSection user={displayUser} />
            </TabsContent>

            <TabsContent value="appearance" className="mt-0">
              <AppearanceSection />
            </TabsContent>

            <TabsContent value="api-keys" className="mt-0">
              <KeySection />
            </TabsContent>

            <TabsContent value="support" className="mt-0">
              <SupportSection />
            </TabsContent>

            {translatedTabs
              .filter(
                (tab) => !['account', 'appearance', 'api-keys', 'support'].includes(tab.value)
              )
              .map((tab) => (
                <TabsContent key={tab.value} value={tab.value} className="mt-0">
                  <Card className="border-border/60 bg-card hover:bg-card">
                    <CardContent className="py-12 text-center text-sm text-muted-foreground">
                      {tab.label} {t('detailsPlaceholder', 'details will appear here.')}
                    </CardContent>
                  </Card>
                </TabsContent>
              ))}
          </div>
        </Tabs>
      </div>
    </div>
  );
}
