import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  Palette,
  Bell,
  Shield,
  Lock,
  CreditCard,
  Key,
  Grid3x3,
  HelpCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import AccountSection from '@/components/setting/AccountSection';
import AppearanceSection from '@/components/setting/AppearanceSection';
import SettingsTabList from '@/components/setting/SettingsTabList';
import KeySection from '@/components/setting/api-key/KeySection';
import { useAuthUser } from '@/hooks/use-auth';
import { fetchUserProfile } from '@/services/userService';
import { getInitials } from '@/utils/profile';

const PROFILE_TABS = [
  { value: 'account', label: 'Account', icon: User },
  { value: 'appearance', label: 'Appearance', icon: Palette },
  { value: 'notification', label: 'Notification', icon: Bell },
  { value: 'security', label: 'Security', icon: Shield },
  { value: 'data-privacy', label: 'Data & Privacy', icon: Lock },
  { value: 'billing', label: 'Billing & Usage', icon: CreditCard },
  { value: 'api-keys', label: 'API Keys', icon: Key },
  { value: 'integration', label: 'Integration', icon: Grid3x3 },
  { value: 'support', label: 'Support', icon: HelpCircle },
];

const getUserId = (user) =>
  user?.id ?? user?.user_id ?? user?.userId ?? user?.uuid ?? user?.userID ?? '';

export default function Settings() {
  const navigate = useNavigate();
  const authUser = useAuthUser();
  const userId = useMemo(() => getUserId(authUser), [authUser]);
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!userId) {
      setStatus('error');
      setError('Missing user id');
      return;
    }

    let isActive = true;
    setStatus('loading');
    setError(null);

    fetchUserProfile(userId)
      .then((data) => {
        if (!isActive) {
          return;
        }
        setProfile(data);
        setStatus('success');
      })
      .catch((fetchError) => {
        if (!isActive) {
          return;
        }
        setStatus('error');
        setError(fetchError?.message ?? 'Unable to load profile');
      });

    return () => {
      isActive = false;
    };
  }, [userId]);

  const displayUser = profile ?? authUser ?? {};
  return (
    <div className="flex flex-col gap-4 p-4 w-full items-center overflow-x-hidden">
      <div className="w-full space-y-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="h-12 w-12">
            <ArrowLeft size={24} />
          </Button>

          <div className="flex flex-col">
            <h1 className="text-[22px] font-semibold text-foreground">Settings</h1>
            <p className="text-muted-foreground text-sm">Manage your preferences</p>
          </div>
        </div>

        <Tabs defaultValue="account" className="flex gap-6">
          <SettingsTabList tabs={PROFILE_TABS} />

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

            {PROFILE_TABS.filter(
              (tab) => !['account', 'appearance', 'api-keys'].includes(tab.value)
            ).map((tab) => (
              <TabsContent key={tab.value} value={tab.value} className="mt-0">
                <Card className="border-border/60 bg-card/80">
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
