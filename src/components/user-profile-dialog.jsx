import { useEffect, useMemo, useState } from 'react';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuthUser } from '@/hooks/use-auth';
import { fetchUserProfile } from '@/services/userService';

const PROFILE_TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'account', label: 'Account' },
  { value: 'preferences', label: 'Preferences' },
  { value: 'connectors', label: 'Connectors' },
  { value: 'billing', label: 'Plan & Billing' },
  { value: 'credits', label: 'Credits Usage' },
];

const getUserId = (user) =>
  user?.id ?? user?.user_id ?? user?.userId ?? user?.uuid ?? user?.userID ?? '';

const formatValue = (value) => (value ? value : '--');

const getInitials = ({ firstName, lastName, username, email }) => {
  const initials = [firstName, lastName]
    .filter(Boolean)
    .map((name) => name.trim()[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (initials) {
    return initials;
  }

  if (username) {
    return username.trim().slice(0, 2).toUpperCase();
  }

  if (email) {
    return email.trim()[0]?.toUpperCase() ?? 'U';
  }

  return 'U';
};

export function UserProfileDialog({ open, onOpenChange }) {
  const authUser = useAuthUser();
  const userId = useMemo(() => getUserId(authUser), [authUser]);
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) {
      return;
    }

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
  }, [open, userId]);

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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95%] md:w-[85%] lg:w-[75%] p-0 gap-0 overflow-y-auto">
        <DialogHeader className="px-6 pt-6 text-left">
          <DialogTitle className="text-2xl font-semibold">My Profile</DialogTitle>
          {status === 'loading' && (
            <p className="text-xs text-muted-foreground">Syncing profile details...</p>
          )}
          {status === 'error' && (
            <p className="text-xs text-destructive">{error ?? 'Unable to load profile.'}</p>
          )}
        </DialogHeader>

        <div className="px-6 pb-6 pt-4">
          <Tabs defaultValue="overview">
            <TabsList className="h-auto flex flex-wrap gap-2 rounded-full bg-muted/70 p-1.5">
              {PROFILE_TABS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="rounded-full px-4 py-1 text-xs md:text-sm data-[state=active]:bg-background data-[state=active]:text-foreground"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="overview" className="mt-6 space-y-6">
              <Card className="border-border/60 bg-card/80">
                <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center">
                  <Avatar className="h-16 w-16">
                    <AvatarFallback className="text-lg font-semibold">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="space-y-1">
                    <p className="text-lg font-semibold">{fullName}</p>
                    <p className="text-sm text-muted-foreground">{formatValue(role)}</p>
                    <p className="text-sm text-muted-foreground">{formatValue(email)}</p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/60 bg-card/80">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Account Details</CardTitle>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-4 w-56" />
                      <Skeleton className="h-4 w-48" />
                    </div>
                  ) : (
                    <dl className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1">
                        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Username
                        </dt>
                        <dd className="text-sm font-medium">{formatValue(username)}</dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Email
                        </dt>
                        <dd className="text-sm font-medium">{formatValue(email)}</dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          First name
                        </dt>
                        <dd className="text-sm font-medium">{formatValue(firstName)}</dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Last name
                        </dt>
                        <dd className="text-sm font-medium">{formatValue(lastName)}</dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Role
                        </dt>
                        <dd className="text-sm font-medium">{formatValue(role)}</dd>
                      </div>
                    </dl>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {PROFILE_TABS.filter((tab) => tab.value !== 'overview').map((tab) => (
              <TabsContent key={tab.value} value={tab.value} className="mt-6">
                <Card className="border-dashed border-border/60 bg-card/60">
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    {tab.label} details will appear here.
                  </CardContent>
                </Card>
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
