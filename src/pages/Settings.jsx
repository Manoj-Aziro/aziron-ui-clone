import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import AccountSection from '@/components/setting/AccountSection';
import AppearanceSection from '@/components/setting/AppearanceSection';
import AppConnectSection from '@/components/setting/AppConnectSection';
import SettingsTabList from '@/components/setting/SettingsTabList';
import NotificationSection from '@/components/setting/NotificationSection';
import LlmProvidersSection from '@/components/setting/llm-providers/LlmProvidersSection';
import { useAuthUser, isSuperUser } from '@/hooks/use-auth';
import { useIsMobile } from '@/hooks/use-mobile';
import { fetchUserProfile } from '@/services/userService';
import { ENV_VALUE, PROFILE_TABS } from '@/constants';
import SupportSection from '@/components/setting/SupportSection';
import { isNotificationSystemEnabled } from '@/config/featureFlags';

const getUserId = (user) =>
  user?.id ?? user?.user_id ?? user?.userId ?? user?.uuid ?? user?.userID ?? '';

export default function Settings() {
  const { t } = useTranslation('settings');
  const navigate = useNavigate();
  const authUser = useAuthUser();
  const userId = useMemo(() => getUserId(authUser), [authUser]);
  const [profile, setProfile] = useState(null);
  const isMobile = useIsMobile(1000);
  const [mobileAccordionValue, setMobileAccordionValue] = useState('');

  const featureDisable = import.meta.env.VITE_ENV === ENV_VALUE;

  // Translate PROFILE_TABS
  const translatedTabs = useMemo(
    () =>
      PROFILE_TABS
        // Hide tabs when corresponding feature flags are disabled
        .filter((tab) => {
          if (tab.value === 'notification' && (!isNotificationSystemEnabled || featureDisable)) {
            return false;
          }
          if (tab.value === 'integration' && featureDisable) return false;
          if (tab.value === 'support' && featureDisable) return false;
          // LLM Providers is a super-admin-only configuration area (NOT a plain
          // org admin) — the backend requires super_user and it exposes key/secret
          // management.
          if (tab.value === 'llm-providers' && !isSuperUser(authUser)) return false;
          return true;
        })
        .map((tab) => ({
          ...tab,
          label: t(`tabs.${tab.value}`, tab.label),
        })),
    [t, featureDisable, authUser]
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
  const availableTabValues = useMemo(
    () => translatedTabs.map((tab) => tab.value),
    [translatedTabs]
  );
  const fallbackTab = 'appearance';
  const activeTab = availableTabValues.includes(tabName) ? tabName : fallbackTab;

  const handleTabChange = (newTab) => {
    navigate(`/settings/${newTab}`, { replace: true });
  };

  // Redirect /settings to /settings/appearance
  useEffect(() => {
    if (!tabName || !availableTabValues.includes(tabName)) {
      navigate(`/settings/${fallbackTab}`, { replace: true });
    }
  }, [tabName, navigate, availableTabValues, fallbackTab]);

  const renderTabContent = (tabValue) => {
    if (tabValue === 'account') {
      return <AccountSection user={displayUser} />;
    }

    if (tabValue === 'appearance') {
      return <AppearanceSection />;
    }

    if (tabValue === 'notification') {
      return <NotificationSection />;
    }

    if (tabValue === 'integration') {
      return <AppConnectSection />;
    }

    // Retired from the tab list (see PROFILE_TABS): the LLM transport moved to
    // the standalone Harness, so provider/key/plan editing belongs on
    // Harness → Providers. The branch survives so an existing deep link still
    // resolves during migration — the legacy endpoints remain readable as the
    // import source — but nothing navigates here anymore.
    if (tabValue === 'llm-providers') {
      return <LlmProvidersSection />;
    }

    if (tabValue === 'support') {
      return <SupportSection />;
    }

    const tab = translatedTabs.find((t) => t.value === tabValue);

    return (
      <Card className="border-border/60 bg-card hover:bg-card">
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          {tab?.label ?? tabValue} {t('detailsPlaceholder', 'details will appear here.')}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="flex flex-col gap-4 p-4 items-center overflow-x-hidden w-full max-w-[1920px] mx-auto">
      <div className="w-full space-y-4">
        {isMobile ? (
          <Accordion
            type="single"
            collapsible
            value={mobileAccordionValue}
            onValueChange={(value) => {
              setMobileAccordionValue(value);
              if (value) handleTabChange(value);
            }}
            className="w-full space-y-2"
          >
            {translatedTabs.map((tab) => (
              <AccordionItem key={tab.value} value={tab.value}>
                <AccordionTrigger className="cursor-pointer hover:no-underline">
                  {tab.label}
                </AccordionTrigger>
                <AccordionContent>{renderTabContent(tab.value)}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        ) : (
          <Tabs value={activeTab} onValueChange={handleTabChange} className="flex gap-6">
            <SettingsTabList tabs={translatedTabs} />

            <div className="flex-1 overflow-x-auto">
              <TabsContent value="account" className="mt-0">
                {renderTabContent('account')}
              </TabsContent>

              <TabsContent value="appearance" className="mt-0">
                {renderTabContent('appearance')}
              </TabsContent>

              <TabsContent value="support" className="mt-0">
                {renderTabContent('support')}
              </TabsContent>

              {translatedTabs
                .filter((tab) => !['account', 'appearance', 'support'].includes(tab.value))
                .map((tab) => (
                  <TabsContent key={tab.value} value={tab.value} className="mt-0">
                    {renderTabContent(tab.value)}
                  </TabsContent>
                ))}
            </div>
          </Tabs>
        )}
      </div>
    </div>
  );
}
