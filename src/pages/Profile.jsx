import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  Settings,
  Bell,
  Shield,
  Lock,
  CreditCard,
  Key,
  Grid3x3 ,
  HelpCircle,
} from 'lucide-react';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import AccountSection from '@/components/profile/account-section';
import SettingsTabList from '@/components/profile/settings-tab-list';
import { useAuthUser } from '@/hooks/use-auth';
import { fetchUserProfile } from '@/services/userService';
import { formatValue, getInitials } from '@/utils/profile';

const PROFILE_TABS = [
  { value: 'account', label: 'Account', icon: User },
  { value: 'appearance', label: 'Appearance', icon: Settings },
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

export default function Profile() {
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
  const firstName = displayUser?.first_name ?? displayUser?.firstName ?? '';
  const lastName = displayUser?.last_name ?? displayUser?.lastName ?? '';
  const username =
    displayUser?.username ?? displayUser?.user_name ?? displayUser?.name ?? displayUser?.userName ?? '';
  const email = displayUser?.email ?? '';
  const role = displayUser?.role ?? displayUser?.user_role ?? '';
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || username || 'User';
  const initials = getInitials({ firstName, lastName, username, email });
  const isLoading = status === 'loading' && !profile && !authUser;

  return (
    <div className="flex flex-col gap-4 p-4 w-full items-center">
      <div className="w-full max-w-[80%] space-y-4">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          className="h-12 w-12"
        >
          <ArrowLeft size={50} />
        </Button>

        <div className="flex flex-col">
          <h1 className="text-[22px] font-semibold text-foreground">Settings</h1>
          <p className="text-muted-foreground text-sm">Manage your preferences</p>
        </div>
      </div>

      <Tabs defaultValue="account" className="flex gap-6">
        <SettingsTabList tabs={PROFILE_TABS} />

        <div className="flex-1">
          <TabsContent value="account" className="mt-0">
            <AccountSection user={displayUser} />
          </TabsContent>

          {PROFILE_TABS.filter((tab) => tab.value !== 'account').map((tab) => (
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
