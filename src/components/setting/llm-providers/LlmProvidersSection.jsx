import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert, ArrowLeft, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { useAuthUser, isSuperUser } from '@/hooks/use-auth';
import { listLlmProviders } from '@/services/llmProvidersService';
import { listAdministeredOrgs } from '@/services/orgService';

import ProvidersList from './ProvidersList';
import ProviderDetail from './ProviderDetail';
import OrgNetworkConfig from './OrgNetworkConfig';
import KeysManager from './KeysManager';
import ModelsRegistry from './ModelsRegistry';
import FallbackChainEditor from './FallbackChainEditor';
import StatusDashboard from './StatusDashboard';
import PlansManager from './PlansManager';
import { errMsg } from './utils';

const orgIdOf = (user) =>
  user?.org_id ?? user?.organization_id ?? user?.orgId ?? user?.organizationId ?? '';

// Top-level super-admin area for LLM provider/key configuration (Phase 1).
// Hosts: providers list (A), provider detail (B), per-org network config (C),
// and the keys manager (D). Gated to super-admins.
export default function LlmProvidersSection() {
  const authUser = useAuthUser();
  const isAdmin = isSuperUser(authUser); // super-admin only (matches backend guard)

  const [orgId, setOrgId] = useState(orgIdOf(authUser));
  const [orgs, setOrgs] = useState([]); // orgs the user may administer (selector)
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState('providers'); // 'providers' | 'plans' | 'status'

  useEffect(() => {
    if (!orgId && orgIdOf(authUser)) setOrgId(orgIdOf(authUser));
  }, [authUser, orgId]);

  // A user can administer multiple orgs — offer them as a picker instead of a
  // raw UUID field. Falls back to the free-text input when the list is empty.
  useEffect(() => {
    if (!isAdmin) return;
    listAdministeredOrgs()
      .then((list) => {
        setOrgs(list);
        // Keep the current selection when it's in the list; otherwise default
        // to the caller's own org, else the first administered org.
        setOrgId((prev) => {
          if (prev && list.some((o) => o.id === prev)) return prev;
          const own = orgIdOf(authUser);
          if (own && list.some((o) => o.id === own)) return own;
          return list[0]?.id || prev;
        });
      })
      .catch(() => setOrgs([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await listLlmProviders(orgId);
      const list = Array.isArray(data) ? data : [];
      setProviders(list);
      // Keep the selected provider in sync with refreshed data.
      setSelected((prev) => (prev ? list.find((p) => p.id === prev.id) || null : null));
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load providers'));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    if (isAdmin) loadProviders();
  }, [isAdmin, loadProviders]);

  const headerRight = useMemo(
    () => (
      <div className="flex items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="scope-org" className="text-xs">
            Organization (key scope)
          </Label>
          {orgs.length > 0 ? (
            <Select value={orgId} onValueChange={setOrgId}>
              <SelectTrigger id="scope-org" className="h-9 w-[280px]">
                <SelectValue placeholder="Select organization" />
              </SelectTrigger>
              <SelectContent>
                {orgs.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {(o.name || o.id) + (o.slug ? ` (${o.slug})` : '')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input
              id="scope-org"
              className="h-9 w-[280px]"
              value={orgId}
              placeholder="org UUID"
              onChange={(e) => setOrgId(e.target.value.trim())}
            />
          )}
        </div>
        <Button variant="outline" size="sm" className="h-9" onClick={loadProviders}>
          <RefreshCw className="h-4 w-4 mr-1" /> Refresh
        </Button>
      </div>
    ),
    [orgId, orgs, loadProviders]
  );

  if (!isAdmin) {
    return (
      <Card className="border-border/60 bg-card hover:bg-card">
        <CardContent className="py-12 flex flex-col items-center text-center gap-3">
          <ShieldAlert className="h-10 w-10 text-muted-foreground" />
          <div>
            <p className="font-medium">Super-admin access required</p>
            <p className="text-sm text-muted-foreground">
              LLM provider configuration is restricted to super-admins.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border/60 bg-card hover:bg-card">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="text-xl">LLM Providers</CardTitle>
          <CardDescription>
            Configure providers, per-org network settings, and the CLI→API credential ladder.
          </CardDescription>
        </div>
        {headerRight}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={view === 'providers' ? 'default' : 'outline'}
            onClick={() => setView('providers')}
          >
            Providers
          </Button>
          <Button
            size="sm"
            variant={view === 'plans' ? 'default' : 'outline'}
            onClick={() => {
              setView('plans');
              setSelected(null);
            }}
          >
            Plans
          </Button>
          <Button
            size="sm"
            variant={view === 'status' ? 'default' : 'outline'}
            onClick={() => {
              setView('status');
              setSelected(null);
            }}
          >
            Status
          </Button>
        </div>

        {view === 'status' ? (
          <StatusDashboard />
        ) : view === 'plans' ? (
          <PlansManager orgId={orgId} providers={providers} />
        ) : !selected ? (
          <ProvidersList
            providers={providers}
            loading={loading}
            selectedId={selected?.id}
            onSelect={setSelected}
            onChanged={loadProviders}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
                <ArrowLeft className="h-4 w-4 mr-1" /> All providers
              </Button>
              <Separator orientation="vertical" className="h-5" />
              <span className="font-medium">{selected.display_name || selected.name}</span>
              <Badge variant={selected.enabled ? 'success' : 'inactive'}>
                {selected.enabled ? 'enabled' : 'disabled'}
              </Badge>
              {selected.requires_api_key === false ? (
                <Badge variant="outline">Keyless</Badge>
              ) : (
                selected.has_cli && <Badge variant="secondary">CLI</Badge>
              )}
            </div>

            <Tabs
              defaultValue={selected.requires_api_key === false ? 'detail' : 'keys'}
              className="w-full"
            >
              <TabsList>
                <TabsTrigger value="keys">Keys</TabsTrigger>
                <TabsTrigger value="models">Models</TabsTrigger>
                <TabsTrigger value="fallback">Fallback</TabsTrigger>
                <TabsTrigger value="detail">Detail</TabsTrigger>
                <TabsTrigger value="network">Network config</TabsTrigger>
              </TabsList>
              <TabsContent value="keys" className="mt-4">
                {selected.requires_api_key === false ? (
                  <div className="rounded-md border border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
                    No credentials required — this is a keyless provider. It is available to every
                    user in every organization with no API key. Set its shared endpoint under
                    “Detail”, or a per-org endpoint under “Network config”.
                  </div>
                ) : (
                  <KeysManager provider={selected} orgId={orgId} onChanged={loadProviders} />
                )}
              </TabsContent>
              <TabsContent value="models" className="mt-4">
                <ModelsRegistry provider={selected} />
              </TabsContent>
              <TabsContent value="fallback" className="mt-4">
                <FallbackChainEditor
                  provider={selected}
                  allProviders={providers}
                  onSaved={loadProviders}
                />
              </TabsContent>
              <TabsContent value="detail" className="mt-4">
                <ProviderDetail provider={selected} onChanged={loadProviders} />
              </TabsContent>
              <TabsContent value="network" className="mt-4">
                <OrgNetworkConfig provider={selected} orgId={orgId} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
