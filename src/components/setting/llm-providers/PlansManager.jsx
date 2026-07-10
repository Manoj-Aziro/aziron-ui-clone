import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Plus, Trash2, ArrowLeft, Star, UserPlus, Users, Search } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

import apiClient from '@/lib/apiClient';
import {
  listLlmPlans,
  createLlmPlan,
  updateLlmPlan,
  deleteLlmPlan,
  listLlmPlanKeys,
  setLlmPlanKeys,
  listLlmKeys,
  listLlmPlanAssignments,
  listAllLlmPlanAssignments,
  createLlmPlanAssignment,
  deleteLlmPlanAssignment,
  resolveLlmPlan,
} from '@/services/llmProvidersService';
import { searchUsers } from '@/services/userService';
import { errMsg } from './utils';

// Plans manager — a PLAN is a named overlay of the org's key ladder: it selects
// which provider keys requests may use and at what priority. The org's default
// plan governs everyone without a direct or group assignment; agents/skills/
// flows run on their OWNER's plan; un-forked marketplace assets fall back to
// the default plan.
export default function PlansManager({ orgId, providers }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState(null); // {mode:'create'|'edit', plan}
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [selected, setSelected] = useState(null); // plan being managed

  const load = useCallback(async () => {
    if (!orgId) {
      setPlans([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data } = await listLlmPlans(orgId);
      const list = Array.isArray(data) ? data : [];
      setPlans(list);
      setSelected((prev) => (prev ? list.find((p) => p.id === prev.id) || null : null));
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load plans'));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async () => {
    if (!deleteTarget) return;
    try {
      await deleteLlmPlan(deleteTarget.id);
      toast.success(`Plan "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
      if (selected?.id === deleteTarget.id) setSelected(null);
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to delete plan'));
    }
  };

  if (!orgId) {
    return (
      <p className="text-sm text-muted-foreground py-6 text-center">
        Enter an Organization ID above to manage its plans.
      </p>
    );
  }

  if (selected) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
            <ArrowLeft className="h-4 w-4 mr-1" /> All plans
          </Button>
          <Separator orientation="vertical" className="h-5" />
          <span className="font-medium">{selected.name}</span>
          {selected.is_default && (
            <Badge variant="secondary">
              <Star className="h-3 w-3 mr-1" /> default
            </Badge>
          )}
          <Badge variant={selected.enabled ? 'success' : 'inactive'}>
            {selected.enabled ? 'enabled' : 'disabled'}
          </Badge>
        </div>
        <PlanKeysEditor plan={selected} orgId={orgId} providers={providers} onChanged={load} />
        <Separator />
        <PlanAssignments plan={selected} plans={plans} orgId={orgId} onChanged={load} />
        <Separator />
        <PlanResolvePreview orgId={orgId} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          A plan restricts and re-prioritizes the key ladder for its users. The default plan applies
          to everyone without an assignment; agents, skills, and flows use their owner&apos;s plan.
        </p>
        <Button size="sm" onClick={() => setEditor({ mode: 'create', plan: null })}>
          <Plus className="h-4 w-4 mr-1" /> New plan
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Keys</TableHead>
            <TableHead>Assignments</TableHead>
            <TableHead>Enabled</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                Loading…
              </TableCell>
            </TableRow>
          ) : plans.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                No plans yet — requests use the full key ladder.
              </TableCell>
            </TableRow>
          ) : (
            plans.map((p) => (
              <TableRow key={p.id} className="cursor-pointer" onClick={() => setSelected(p)}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{p.name}</span>
                    {p.is_default && (
                      <Badge variant="secondary">
                        <Star className="h-3 w-3 mr-1" /> default
                      </Badge>
                    )}
                  </div>
                  {p.description && (
                    <p className="text-xs text-muted-foreground">{p.description}</p>
                  )}
                </TableCell>
                <TableCell>
                  {p.key_count > 0 ? (
                    `${p.key_count} key${p.key_count === 1 ? '' : 's'}`
                  ) : (
                    <span className="text-muted-foreground">all keys</span>
                  )}
                </TableCell>
                <TableCell>{p.assignment_count}</TableCell>
                <TableCell>
                  <Badge variant={p.enabled ? 'success' : 'inactive'}>
                    {p.enabled ? 'enabled' : 'disabled'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditor({ mode: 'edit', plan: p })}
                  >
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(p)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {editor && (
        <PlanEditorDialog
          mode={editor.mode}
          plan={editor.plan}
          orgId={orgId}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            load();
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete plan?"
        description={`Delete plan "${deleteTarget?.name}"? Its users fall back to the default plan (or the full ladder).`}
        confirmText="Delete"
        onConfirm={remove}
        variant="destructive"
      />
    </div>
  );
}

PlansManager.propTypes = {
  orgId: PropTypes.string,
  providers: PropTypes.array,
};

// --- Create / edit dialog ---

function PlanEditorDialog({ mode, plan, orgId, onClose, onSaved }) {
  const [name, setName] = useState(plan?.name || '');
  const [description, setDescription] = useState(plan?.description || '');
  const [isDefault, setIsDefault] = useState(!!plan?.is_default);
  const [enabled, setEnabled] = useState(plan ? !!plan.enabled : true);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) {
      toast.error('Plan name is required');
      return;
    }
    setSaving(true);
    try {
      if (mode === 'create') {
        await createLlmPlan({
          org_id: orgId,
          name: name.trim(),
          description: description.trim(),
          is_default: isDefault,
          enabled,
        });
        toast.success(`Plan "${name.trim()}" created`);
      } else {
        await updateLlmPlan(plan.id, {
          name: name.trim(),
          description: description.trim(),
          is_default: isDefault,
          enabled,
        });
        toast.success(`Plan "${name.trim()}" updated`);
      }
      onSaved();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to save plan'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'New plan' : `Edit "${plan.name}"`}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label htmlFor="plan-name">Name</Label>
            <Input
              id="plan-name"
              value={name}
              placeholder="e.g. premium, restricted, default"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plan-desc">Description</Label>
            <Input
              id="plan-desc"
              value={description}
              placeholder="optional"
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label>Default plan for this org</Label>
              <p className="text-xs text-muted-foreground">
                Applies to every user without a direct or group assignment.
              </p>
            </div>
            <Switch checked={isDefault} onCheckedChange={setIsDefault} />
          </div>
          <div className="flex items-center justify-between">
            <Label>Enabled</Label>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

PlanEditorDialog.propTypes = {
  mode: PropTypes.oneOf(['create', 'edit']).isRequired,
  plan: PropTypes.object,
  orgId: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};

// --- Key overlay editor ---

function PlanKeysEditor({ plan, orgId, providers, onChanged }) {
  const [orgKeys, setOrgKeys] = useState([]); // all org keys across providers
  const [overlay, setOverlay] = useState({}); // key_id -> priority (included keys)
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const providerName = useMemo(() => {
    const m = {};
    (providers || []).forEach((p) => {
      m[p.id] = p.display_name || p.name;
    });
    return m;
  }, [providers]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const withKeys = (providers || []).filter((p) => (p.key_count ?? 0) > 0);
      const keyLists = await Promise.all(
        withKeys.map((p) =>
          listLlmKeys(p.id, orgId).then(({ data }) =>
            (Array.isArray(data) ? data : []).map((k) => ({ ...k, provider_id: p.id }))
          )
        )
      );
      setOrgKeys(keyLists.flat());
      const { data } = await listLlmPlanKeys(plan.id);
      const next = {};
      (Array.isArray(data) ? data : []).forEach((pk) => {
        next[pk.key_id] = pk.priority ?? 100;
      });
      setOverlay(next);
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load plan keys'));
    } finally {
      setLoading(false);
    }
  }, [plan.id, orgId, providers]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (keyId, included) => {
    setOverlay((prev) => {
      const next = { ...prev };
      if (included) next[keyId] = next[keyId] ?? 100;
      else delete next[keyId];
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const orders = Object.entries(overlay).map(([key_id, priority]) => ({
        key_id,
        priority: Number(priority) || 0,
      }));
      await setLlmPlanKeys(plan.id, orders);
      toast.success(
        orders.length
          ? `Plan restricted to ${orders.length} key${orders.length === 1 ? '' : 's'}`
          : 'Plan no longer restricts keys (full ladder)'
      );
      onChanged();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to save plan keys'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-medium">Keys in this plan</h4>
          <p className="text-xs text-muted-foreground">
            No keys selected = the plan does not restrict the ladder. Lower priority = tried first
            (CLI keys always precede API keys).
          </p>
        </div>
        <Button size="sm" onClick={save} disabled={saving || loading}>
          {saving ? 'Saving…' : 'Save keys'}
        </Button>
      </div>
      {loading ? (
        <p className="text-sm text-muted-foreground py-4">Loading…</p>
      ) : orgKeys.length === 0 ? (
        <p className="text-sm text-muted-foreground py-4">
          This org has no provider keys yet — add keys under Providers → Keys first.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10" />
              <TableHead>Provider</TableHead>
              <TableHead>Key</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead className="w-28">Plan priority</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orgKeys.map((k) => {
              const included = Object.prototype.hasOwnProperty.call(overlay, k.id);
              return (
                <TableRow key={k.id}>
                  <TableCell>
                    <Checkbox checked={included} onCheckedChange={(v) => toggle(k.id, !!v)} />
                  </TableCell>
                  <TableCell>{providerName[k.provider_id] || k.provider_id}</TableCell>
                  <TableCell>{k.label || k.id.slice(0, 8)}</TableCell>
                  <TableCell>
                    <Badge variant={k.kind === 'cli' ? 'secondary' : 'outline'}>{k.kind}</Badge>
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      className="h-8 w-24"
                      disabled={!included}
                      value={included ? overlay[k.id] : ''}
                      onChange={(e) => setOverlay((prev) => ({ ...prev, [k.id]: e.target.value }))}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

PlanKeysEditor.propTypes = {
  plan: PropTypes.object.isRequired,
  orgId: PropTypes.string.isRequired,
  providers: PropTypes.array,
  onChanged: PropTypes.func.isRequired,
};

// --- Assignments ---

// Two structured panels (Users / Groups). Assigned members render as list rows
// with a remove action; the add flows live INSIDE each panel and every pickable
// target is labeled with the plan it currently lives on (org-wide assignment
// map), so a "move" is explicit before it happens.
function PlanAssignments({ plan, plans, orgId, onChanged }) {
  const [assignments, setAssignments] = useState([]);
  const [orgAssignments, setOrgAssignments] = useState([]); // across ALL plans
  const [loading, setLoading] = useState(true);
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState(null); // null = no search yet
  const [searching, setSearching] = useState(false);
  const [groups, setGroups] = useState([]);
  const [groupPick, setGroupPick] = useState('');

  const planNameOf = useCallback(
    (planId) => (plans || []).find((p) => p.id === planId)?.name || 'another plan',
    [plans]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mine, all] = await Promise.all([
        listLlmPlanAssignments(plan.id),
        listAllLlmPlanAssignments(orgId).catch(() => ({ data: [] })),
      ]);
      setAssignments(Array.isArray(mine.data) ? mine.data : []);
      setOrgAssignments(Array.isArray(all.data) ? all.data : []);
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load assignments'));
    } finally {
      setLoading(false);
    }
  }, [plan.id, orgId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    apiClient
      .get('/api/v1/groups')
      .then(({ data }) => setGroups(Array.isArray(data) ? data : data?.groups || []))
      .catch(() => setGroups([]));
  }, []);

  // target id → assignment (org-wide), for "currently on plan X" hints.
  const userPlanOf = useMemo(() => {
    const m = {};
    orgAssignments.forEach((a) => {
      if (a.user_id) m[a.user_id] = a.plan_id;
    });
    return m;
  }, [orgAssignments]);
  const groupPlanOf = useMemo(() => {
    const m = {};
    orgAssignments.forEach((a) => {
      if (a.group_id) m[a.group_id] = a.plan_id;
    });
    return m;
  }, [orgAssignments]);

  const userRows = assignments.filter((a) => a.user_id);
  const groupRows = assignments.filter((a) => a.group_id);

  // Auto-suggest: debounced type-ahead on the user search box. Two characters
  // start a search; stale responses are dropped so fast typing never shows
  // results for an earlier query.
  useEffect(() => {
    const q = userQuery.trim();
    if (q.length < 2) {
      setUserResults(null);
      setSearching(false);
      return undefined;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      searchUsers(q, 8, 0)
        .then((data) => {
          if (cancelled) return;
          setUserResults(Array.isArray(data) ? data : data?.users || data?.data || []);
        })
        .catch(() => {
          if (!cancelled) setUserResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userQuery]);

  const assign = async (payload, label) => {
    try {
      await createLlmPlanAssignment(plan.id, payload);
      toast.success(`${label} now on "${plan.name}"`);
      setUserResults(null);
      setUserQuery('');
      setGroupPick('');
      load();
      onChanged();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to assign plan'));
    }
  };

  const unassign = async (a) => {
    try {
      await deleteLlmPlanAssignment(plan.id, a.id);
      toast.success('Assignment removed');
      load();
      onChanged();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to remove assignment'));
    }
  };

  // One assigned-member row (user or group panel).
  const memberRow = (a, icon, label) => (
    <div key={a.id} className="flex items-center justify-between gap-2 px-3 py-2">
      <div className="flex items-center gap-2 min-w-0">
        {icon}
        <span className="text-sm truncate">{label}</span>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive shrink-0"
        title="Remove from this plan"
        onClick={() => unassign(a)}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );

  // Hint for a pickable target: where it lives today.
  const currentPlanHint = (targetPlanId) => {
    if (!targetPlanId) return null;
    if (targetPlanId === plan.id) {
      return <span className="text-xs text-muted-foreground shrink-0">on this plan</span>;
    }
    return (
      <span className="text-xs text-amber-600 dark:text-amber-500 shrink-0">
        on {planNameOf(targetPlanId)} → moves
      </span>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h4 className="font-medium">Assignments</h4>
        <Badge variant="secondary">
          {userRows.length} user{userRows.length === 1 ? '' : 's'} · {groupRows.length} group
          {groupRows.length === 1 ? '' : 's'}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground -mt-2">
        Every request runs on the plan of its user (for agents/skills/flows: the owner). A user or
        group holds exactly one plan — assigning here moves it from its current plan.
        {plan.is_default && ' As the org default, this plan also covers everyone unassigned.'}
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Users panel */}
        <div className="rounded-md border border-border/60">
          <div className="flex items-center gap-2 border-b border-border/60 bg-muted/40 px-3 py-2">
            <UserPlus className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Users</span>
          </div>
          <div className="divide-y divide-border/60">
            {loading ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">Loading…</p>
            ) : userRows.length === 0 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">No users assigned.</p>
            ) : (
              userRows.map((a) =>
                memberRow(
                  a,
                  <UserPlus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />,
                  a.user_email || a.user_id
                )
              )
            )}
          </div>
          <div className="border-t border-border/60 p-3 space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                className="h-8 pl-8"
                placeholder="Type to search users by name or email…"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
              />
            </div>
            {searching && userResults === null && (
              <p className="px-1 text-xs text-muted-foreground">Searching…</p>
            )}
            {userResults !== null && (
              <div className="rounded-md border border-border/60 divide-y divide-border/60 max-h-52 overflow-y-auto">
                {userResults.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-muted-foreground">
                    No users matched “{userQuery.trim()}”.
                  </p>
                ) : (
                  userResults.map((u) => {
                    const onThisPlan = userPlanOf[u.id] === plan.id;
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm truncate">{u.name || u.email || u.id}</p>
                          {u.email && u.name && (
                            <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {currentPlanHint(userPlanOf[u.id])}
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7"
                            disabled={onThisPlan}
                            onClick={() => assign({ user_id: u.id }, u.email || u.name || 'User')}
                          >
                            <Plus className="h-3 w-3 mr-1" /> Add
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>

        {/* Groups panel */}
        <div className="rounded-md border border-border/60">
          <div className="flex items-center gap-2 border-b border-border/60 bg-muted/40 px-3 py-2">
            <Users className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Groups</span>
          </div>
          <div className="divide-y divide-border/60">
            {loading ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">Loading…</p>
            ) : groupRows.length === 0 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">No groups assigned.</p>
            ) : (
              groupRows.map((a) =>
                memberRow(
                  a,
                  <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />,
                  a.group_name || a.group_id
                )
              )
            )}
          </div>
          <div className="border-t border-border/60 p-3">
            {groups.length === 0 ? (
              <p className="text-xs text-muted-foreground">No groups in this org.</p>
            ) : (
              <Select
                value={groupPick}
                onValueChange={(gid) => {
                  setGroupPick(gid);
                  const g = groups.find((x) => x.id === gid);
                  if (g) assign({ group_id: g.id }, `Group "${g.name}"`);
                }}
              >
                <SelectTrigger className="h-8">
                  <SelectValue placeholder="Add a group…" />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((g) => {
                    const onThisPlan = groupPlanOf[g.id] === plan.id;
                    const elsewhere =
                      groupPlanOf[g.id] && groupPlanOf[g.id] !== plan.id
                        ? ` — on ${planNameOf(groupPlanOf[g.id])}, will move`
                        : '';
                    return (
                      <SelectItem key={g.id} value={g.id} disabled={onThisPlan}>
                        {g.name}
                        {onThisPlan ? ' — on this plan' : elsewhere}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

PlanAssignments.propTypes = {
  plan: PropTypes.object.isRequired,
  plans: PropTypes.array,
  orgId: PropTypes.string.isRequired,
  onChanged: PropTypes.func.isRequired,
};

// --- Resolve preview (debugging aid) ---

function PlanResolvePreview({ orgId }) {
  const [userId, setUserId] = useState('');
  const [result, setResult] = useState(null);

  const resolve = async () => {
    try {
      const { data } = await resolveLlmPlan(orgId, userId.trim());
      setResult(data);
    } catch (err) {
      toast.error(errMsg(err, 'Resolve failed'));
    }
  };

  return (
    <div className="space-y-2">
      <h4 className="font-medium">Resolution preview</h4>
      <div className="flex items-end gap-2">
        <div className="space-y-1">
          <Label className="text-xs">User ID (empty = unassigned user)</Label>
          <Input
            className="h-8 w-[320px]"
            value={userId}
            placeholder="user UUID"
            onChange={(e) => setUserId(e.target.value)}
          />
        </div>
        <Button variant="outline" size="sm" className="h-8" onClick={resolve}>
          Resolve
        </Button>
        {result && (
          <span className="text-sm pb-1.5">
            {result.plan ? (
              <>
                → <span className="font-medium">{result.plan.name}</span>{' '}
                {result.restrict
                  ? `(restricted to ${Object.keys(result.overlay || {}).length} keys)`
                  : '(no key restriction)'}
              </>
            ) : (
              <span className="text-muted-foreground">→ no plan (full ladder)</span>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

PlanResolvePreview.propTypes = {
  orgId: PropTypes.string.isRequired,
};
