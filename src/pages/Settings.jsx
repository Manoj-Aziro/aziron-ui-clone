import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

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
  const navigate = useNavigate();
  const authUser = useAuthUser();
  const userId = useMemo(() => getUserId(authUser), [authUser]);
  const [profile, setProfile] = useState(null);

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
      .catch((fetchError) => {
        if (!isActive) {
          return;
        }
      });

    return () => {
      isActive = false;
    };
  }, [userId]);

  const displayUser = profile ?? authUser ?? {};
  const location = useLocation();

  // Parse pathname: /settings, /settings/account, /settings/api-keys, /settings/api-keys/create, etc.
  const pathParts = location.pathname.split('/').filter(Boolean);
  const currentTab = pathParts[1] || 'account'; // default to 'account'
  const routeAction = pathParts[2] || null; // e.g., 'create' or keyName

  const [activeTab, setActiveTab] = useState(currentTab);

  useEffect(() => {
    if (currentTab !== activeTab) {
      setActiveTab(currentTab);
    }
  }, [currentTab, activeTab]);

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    navigate(`/settings/${newTab}`, { replace: true });
  };

  // Redirect /settings to /settings/account
  useEffect(() => {
    if (location.pathname === '/settings') {
      navigate('/settings/account', { replace: true });
    }
  }, [location.pathname, navigate]);

  return (
    <div className="flex flex-col gap-4 p-4 w-full items-center overflow-x-hidden w-full max-w-[1920px] mx-auto">
      <div className="w-full space-y-4">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="flex gap-6">
          <SettingsTabList tabs={PROFILE_TABS} />

          <div className="flex-1 overflow-x-auto">
            <TabsContent value="account" className="mt-0">
              <AccountSection user={displayUser} />
            </TabsContent>

            <TabsContent value="appearance" className="mt-0">
              <AppearanceSection />
            </TabsContent>

            <TabsContent value="api-keys" className="mt-0">
              <KeySection routeAction={routeAction} routeKeyName={routeAction} />
            </TabsContent>

            <TabsContent value="support" className="mt-0">
              <SupportSection />
            </TabsContent>

            {PROFILE_TABS.filter(
              (tab) => !['account', 'appearance', 'api-keys', 'support'].includes(tab.value)
            ).map((tab) => (
              <TabsContent key={tab.value} value={tab.value} className="mt-0">
                <Card className="border-border/60 bg-card hover:bg-card">
                  <CardContent className="py-12 text-center text-sm text-muted-foreground">
                    {tab.label} details will appear here.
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
