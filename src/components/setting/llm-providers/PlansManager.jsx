import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Plus,
  Trash2,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Unlink,
  AlertTriangle,
  UserPlus,
  Users,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  listUnattachedPlanKeys,
  attachLlmPlanKey,
  detachLlmPlanKey,
  updateLlmPlanKeyOrder,
  updateLlmKey,
  listLlmPlanAssignments,
  listAllLlmPlanAssignments,
  createLlmPlanAssignment,
  deleteLlmPlanAssignment,
  resolveLlmPlan,
} from '@/services/llmProvidersService';
import { searchUsers } from '@/services/userService';
import KeyDialog from './KeyDialog';
import { errMsg, countdown } from './utils';

const byPriority = (a, b) => (a.priority ?? 0) - (b.priority ?? 0) || (a.id < b.id ? -1 : 1);

// Debounced type-ahead over the user directory, shared by the assignments picker
// and the resolution preview so the two can never drift apart. Two characters start
// a search.
//
// The cached answer is TAGGED with the query it answered, and `results` is derived
// by comparing that tag to the live query. So a stale answer is simply never
// rendered — nothing has to be imperatively cleared when the query changes, and the
// effect sets state only from its async callbacks (never synchronously in the body,
// which is what react-hooks/set-state-in-effect warns about).
//
// `results === null` means "nothing to show yet" — distinct from `[]`, which means
// "searched, matched nobody". Clearing the query is what dismisses the dropdown.
function useUserSearch(query) {
  const q = query.trim();
  const active = q.length >= 2;
  const [answer, setAnswer] = useState({ q: '', results: null, failed: false });

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchUsers(q, 8, 0)
        .then((data) => {
          if (cancelled) return;
          setAnswer({
            q,
            results: Array.isArray(data) ? data : data?.users || data?.data || [],
            failed: false,
          });
        })
        .catch(() => {
          // A FAILED search is not an empty one. Reporting [] made a 500 or an expired
          // session render as "No users matched 'alice'" — and the admin concludes alice
          // isn't in the directory. Keep the two distinguishable.
          if (!cancelled) setAnswer({ q, results: [], failed: true });
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, active]);

  const fresh = active && answer.q === q;
  const results = fresh ? answer.results : null;
  return { results, searching: active && results === null, failed: fresh && answer.failed };
}

// Plans manager — a PLAN is a STANDALONE key ladder, not an overlay on the org's
// ladder. It owns plan keys (is_plan_key), which are invisible to the org ladder;
// each key's own `enabled` and `priority` ARE this ladder's toggle and position.
//
// HARD ISOLATION: a user assigned to a plan (directly, or via their newest group)
// can ONLY use that plan's keys. There is no fallback to the org ladder — not when
// the plan is empty, not when it is disabled, not when its providers fail. An empty
// plan BLOCKS its members; a disabled plan BLOCKS its members. Users with no plan
// assignment run on the org ladder.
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
          <Badge variant={selected.enabled ? 'success' : 'inactive'}>
            {selected.enabled ? 'enabled' : 'disabled'}
          </Badge>
        </div>
        <PlanLadderEditor plan={selected} orgId={orgId} providers={providers} onChanged={load} />
        <Separator />
        <PlanAssignments plan={selected} plans={plans} orgId={orgId} onChanged={load} />
        <Separator />
        <PlanResolvePreview orgId={orgId} plans={plans} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          A plan is a standalone key ladder. Its members can use <strong>only</strong> the plan’s
          own keys — they never fall back to the org ladder, so an empty or disabled plan blocks
          them entirely. Users with no plan assignment run on the org ladder.
        </p>
        <Button
          size="sm"
          className="shrink-0"
          onClick={() => setEditor({ mode: 'create', plan: null })}
        >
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
                No plans yet — every user runs on the org ladder.
              </TableCell>
            </TableRow>
          ) : (
            plans.map((p) => (
              <TableRow key={p.id} className="cursor-pointer" onClick={() => setSelected(p)}>
                <TableCell>
                  <span className="font-medium">{p.name}</span>
                  {p.description && (
                    <p className="text-xs text-muted-foreground">{p.description}</p>
                  )}
                </TableCell>
                <TableCell>
                  {p.key_count > 0 ? (
                    `${p.key_count} key${p.key_count === 1 ? '' : 's'}`
                  ) : (
                    // An empty plan is not "permissive" — it serves nobody.
                    <span
                      className="inline-flex items-center gap-1 text-destructive"
                      title="An empty plan blocks its members — there is no fallback to the org ladder."
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> empty — blocks members
                    </span>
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
        size="md"
        description={`Delete plan "${deleteTarget?.name}"? Its members fall back to the ORG ladder. Its keys are NOT deleted — they become unattached plan keys you can attach to another plan.`}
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

// --- Blocked notice ---

// The most surprising rule in the model gets a standing, loud banner: a plan is a
// hard ceiling. When it cannot serve, its members are BLOCKED — never released to
// the org ladder.
function BlockedNotice({ children }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
      <p>{children}</p>
    </div>
  );
}

BlockedNotice.propTypes = {
  children: PropTypes.node,
};

// --- Create / edit dialog ---

function PlanEditorDialog({ mode, plan, orgId, onClose, onSaved }) {
  const [name, setName] = useState(plan?.name || '');
  const [description, setDescription] = useState(plan?.description || '');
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
          enabled,
        });
        toast.success(`Plan "${name.trim()}" created`);
      } else {
        await updateLlmPlan(plan.id, {
          name: name.trim(),
          description: description.trim(),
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
              placeholder="e.g. premium, restricted, contractors"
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
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label>Enabled</Label>
              <p className="text-xs text-muted-foreground">
                Disabling blocks this plan’s members — it does NOT release them to the org ladder.
              </p>
            </div>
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

// --- Plan ladder editor ---

// The plan's OWN ladder (mirrors KeysManager, because a plan now IS a ladder):
// per provider, the CLI tier drains before the API tier and each tier is ordered
// by priority. Reorder rewrites the keys' priorities via the plan order endpoint;
// the enable switch flips the key itself (updateLlmKey) — a plan key has no
// per-plan override, its own fields ARE the ladder.
function PlanLadderEditor({ plan, orgId, providers, onChanged }) {
  const [keys, setKeys] = useState([]); // this plan's ladder (full key objects)
  const [pool, setPool] = useState([]); // plan keys attached to no plan
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [dialogProvider, setDialogProvider] = useState(null); // provider for a new plan key
  const [detachTarget, setDetachTarget] = useState(null);

  const nameOfProvider = useMemo(() => {
    const m = {};
    (providers || []).forEach((p) => {
      m[p.id] = p.display_name || p.name;
    });
    return m;
  }, [providers]);

  const providerName = useCallback((id) => nameOfProvider[id] || id, [nameOfProvider]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ladder, unattached] = await Promise.all([
        listLlmPlanKeys(plan.id),
        // The attach POOL is secondary. Never let its failure take the LADDER down with
        // it: a rejected Promise.all left `keys` as [] and fired the red banner "this
        // plan is empty — its members are blocked", for a plan that is perfectly
        // healthy. The pool simultaneously read "No unattached plan keys", so the admin
        // was told the plan was empty AND that there was nothing to attach — and the
        // natural next action is destructive.
        listUnattachedPlanKeys(orgId).catch(() => ({ data: [] })),
      ]);
      setKeys(Array.isArray(ladder.data) ? ladder.data : []);
      setPool(Array.isArray(unattached.data) ? unattached.data : []);
      setLoadFailed(false);
    } catch (err) {
      // The LADDER itself failed to load. We do not know what this plan contains, so we
      // must not claim it is empty — suppress the warnings until we actually know.
      setLoadFailed(true);
      toast.error(errMsg(err, 'Failed to load plan keys'));
    } finally {
      setLoading(false);
    }
  }, [plan.id, orgId]);

  useEffect(() => {
    load();
  }, [load]);

  // A plan's keys can span providers, so the ladder is shown (and reordered) per
  // provider: within one, CLI keys are tried before API keys, lowest priority first.
  const groups = useMemo(() => {
    const byProvider = new Map();
    keys.forEach((k) => {
      const list = byProvider.get(k.provider_id) || [];
      list.push(k);
      byProvider.set(k.provider_id, list);
    });
    return [...byProvider.entries()]
      .map(([providerId, list]) => ({
        providerId,
        cli: list.filter((k) => k.kind === 'cli').sort(byPriority),
        api: list.filter((k) => k.kind !== 'cli').sort(byPriority),
      }))
      .sort((a, b) => providerName(a.providerId).localeCompare(providerName(b.providerId)));
  }, [keys, providerName]);

  const enabledCount = keys.filter((k) => k.enabled).length;

  // Providers this plan holds keys for, but NONE of them enabled — the per-provider
  // block the backend actually enforces. A plan can look healthy in aggregate ("3 keys",
  // no banner) while an entire provider is dark for every member.
  const blockedProviders = useMemo(
    () =>
      Object.entries(
        keys.reduce((acc, k) => {
          acc[k.provider_id] = acc[k.provider_id] || [];
          acc[k.provider_id].push(k);
          return acc;
        }, {})
      )
        .filter(([, list]) => !list.some((k) => k.enabled))
        .map(([providerId]) => providerId),
    [keys]
  );

  const persistOrder = async (orderedTier) => {
    setReordering(true);
    try {
      const orders = orderedTier.map((k, i) => ({ id: k.id, priority: i * 10 }));
      await updateLlmPlanKeyOrder(plan.id, orders);
      await load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to reorder plan keys'));
    } finally {
      setReordering(false);
    }
  };

  const move = (tier, index, dir) => {
    const next = [...tier];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    persistOrder(next);
  };

  const toggleEnabled = async (key, next) => {
    try {
      await updateLlmKey(key.provider_id, key.id, { enabled: next });
      toast.success(next ? 'Key enabled in this plan' : 'Key disabled in this plan');
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to update key'));
    }
  };

  const attach = async (key) => {
    try {
      const { data } = await attachLlmPlanKey(plan.id, key.id);
      setKeys(Array.isArray(data) ? data : []);
      setPool((prev) => prev.filter((k) => k.id !== key.id));
      toast.success(`Key attached to "${plan.name}"`);
      onChanged();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to attach key'));
    }
  };

  const detach = async () => {
    if (!detachTarget) return;
    try {
      await detachLlmPlanKey(plan.id, detachTarget.id);
      toast.success('Key detached — it is now an unattached plan key');
      setDetachTarget(null);
      await load();
      onChanged();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to detach key'));
    }
  };

  const secretCell = (k) =>
    k.has_secret ? (
      <span className="text-muted-foreground tracking-widest">••••</span>
    ) : (
      <Badge variant="destructive">not set</Badge>
    );

  const renderProvider = (g) => {
    // Rows run CLI tier then API tier; up/down moves a key within its own tier only.
    const rows = [
      ...g.cli.map((k, i) => ({ k, tier: g.cli, i })),
      ...g.api.map((k, i) => ({ k, tier: g.api, i })),
    ];
    return (
      <div key={g.providerId} className="space-y-2">
        <div>
          <h5 className="text-sm font-medium text-foreground">{providerName(g.providerId)}</h5>
          <p className="text-xs text-muted-foreground">
            CLI keys are drained before API keys; within a tier, lowest priority is tried first.
          </p>
        </div>
        <div className="rounded-md border border-border/60">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[90px]">Order</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Models</TableHead>
                <TableHead className="text-center">Secret</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-center">Enabled</TableHead>
                <TableHead className="w-[60px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ k, tier, i }) => {
                const cd = countdown(k.cooldown_until);
                return (
                  <TableRow key={k.id}>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          disabled={i === 0 || reordering}
                          onClick={() => move(tier, i, -1)}
                          aria-label="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          disabled={i === tier.length - 1 || reordering}
                          onClick={() => move(tier, i, 1)}
                          aria-label="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium flex items-center gap-1.5">
                        {k.label || <span className="italic text-muted-foreground">unlabeled</span>}
                        {/* Both tiers share one table, so the kind rides on the row. */}
                        <Badge variant="outline" className="font-normal">
                          {k.kind === 'cli' ? 'CLI' : 'API'}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">priority {k.priority}</div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[200px]">
                      {(k.whitelisted_models || []).length > 0 ? (
                        <span>{k.whitelisted_models.join(', ')}</span>
                      ) : (
                        <span className="italic">all</span>
                      )}
                      {(k.blacklisted_models || []).length > 0 && (
                        <div className="text-destructive/80">
                          − {k.blacklisted_models.join(', ')}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-center">{secretCell(k)}</TableCell>
                    <TableCell className="text-center">
                      {cd ? (
                        <Badge variant="secondary" title={k.cooldown_until}>
                          cooldown {cd}
                        </Badge>
                      ) : (
                        <Badge variant="success">active</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <Switch
                        checked={!!k.enabled}
                        title="A disabled key is skipped in this plan’s ladder."
                        onCheckedChange={(v) => toggleEnabled(k, v)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          title="Detach from this plan (the credential is NOT deleted)"
                          aria-label="Detach key from plan"
                          onClick={() => setDetachTarget(k)}
                        >
                          <Unlink className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {!plan.enabled && (
        <BlockedNotice>
          This plan is <strong>disabled</strong> — its members are blocked and cannot make any LLM
          call. A disabled plan does NOT release them to the org ladder.
        </BlockedNotice>
      )}
      {/* All three warnings are gated on `!loadFailed`: if the ladder never loaded we do
          not know what this plan holds, and telling an admin it is "empty" when we simply
          failed to ask invites a destructive fix. */}
      {plan.enabled && !loading && !loadFailed && keys.length === 0 && (
        <BlockedNotice>
          This plan is <strong>empty</strong> — its members are blocked and cannot make any LLM
          call. An empty plan does NOT fall back to the org ladder. Attach or create a key below
          before assigning anyone.
        </BlockedNotice>
      )}
      {plan.enabled && !loading && !loadFailed && keys.length > 0 && enabledCount === 0 && (
        <BlockedNotice>
          Every key in this plan is disabled — its members are blocked. There is no fallback to the
          org ladder.
        </BlockedNotice>
      )}
      {/* The block is PER PROVIDER, so the warning must be too. The backend fails a
          governed request with `plan "x" has no keys for this provider` — so a plan with
          an enabled Anthropic key and nothing usable for OpenAI looks healthy ("1 key",
          no banner) while every OpenAI call from every member hard-fails. Aggregating
          across providers hid exactly the case that breaks. */}
      {plan.enabled && !loading && !loadFailed && blockedProviders.length > 0 && (
        <BlockedNotice>
          This plan has no usable key for{' '}
          <strong>{blockedProviders.map(providerName).join(', ')}</strong> — members are blocked on{' '}
          {blockedProviders.length === 1 ? 'that provider' : 'those providers'} and do not fall back
          to the org ladder. A cross-provider fallback cannot rescue them either: the next provider
          re-resolves the same plan.
        </BlockedNotice>
      )}

      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-medium">Plan ladder</h4>
          <p className="text-xs text-muted-foreground">
            The only keys this plan’s members can use — they never fall back to the org ladder. A
            key’s position and its enabled switch here ARE the ladder; plan keys are invisible to
            the org’s own ladder.
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              disabled={(providers || []).length === 0}
            >
              <Plus className="h-4 w-4 mr-1" /> New plan key
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Provider</DropdownMenuLabel>
            {(providers || []).map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => setDialogProvider(p)}>
                {p.display_name || p.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground py-4">Loading…</p>
      ) : groups.length === 0 ? (
        <p className="rounded-md border border-dashed border-border/60 py-6 text-center text-sm text-muted-foreground">
          No keys in this plan. Attach one from the pool below, or create a new plan key.
        </p>
      ) : (
        <div className="space-y-5">{groups.map(renderProvider)}</div>
      )}

      <div className="space-y-2">
        <div>
          <h4 className="text-sm font-medium">Available plan keys</h4>
          <p className="text-xs text-muted-foreground">
            Plan keys that belong to no plan — they serve nobody until a plan attaches them.
            Attaching moves a key into this plan’s ladder.
          </p>
        </div>
        <div className="rounded-md border border-border/60">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provider</TableHead>
                <TableHead>Key</TableHead>
                <TableHead className="text-center">Secret</TableHead>
                <TableHead className="w-[110px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-5">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : pool.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-5">
                    No unattached plan keys. Create one with “New plan key”, or detach a key from
                    another plan.
                  </TableCell>
                </TableRow>
              ) : (
                pool.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell>{providerName(k.provider_id)}</TableCell>
                    <TableCell>
                      <div className="font-medium flex items-center gap-1.5">
                        {k.label || <span className="italic text-muted-foreground">unlabeled</span>}
                        <Badge variant="outline" className="font-normal">
                          {k.kind === 'cli' ? 'CLI' : 'API'}
                        </Badge>
                        {!k.enabled && <Badge variant="inactive">disabled</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground">priority {k.priority}</div>
                    </TableCell>
                    <TableCell className="text-center">{secretCell(k)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" className="h-7" onClick={() => attach(k)}>
                        <Plus className="h-3 w-3 mr-1" /> Attach
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {dialogProvider && (
        <KeyDialog
          mode="add"
          provider={dialogProvider}
          orgId={orgId}
          planScope={{ planId: plan.id, planName: plan.name }}
          open
          onClose={() => setDialogProvider(null)}
          onSaved={() => {
            setDialogProvider(null);
            load();
            onChanged();
          }}
        />
      )}

      <ConfirmDialog
        open={!!detachTarget}
        onClose={() => setDetachTarget(null)}
        title="Detach key from this plan?"
        size="md"
        description={`“${detachTarget?.label || 'unlabeled'}” leaves this plan’s ladder and becomes an unattached plan key. The credential is NOT deleted — you can attach it to another plan, or delete it under Providers → Keys. If this was the plan’s last key, its members are blocked.`}
        confirmText="Detach"
        variant="default"
        onConfirm={detach}
      />
    </div>
  );
}

PlanLadderEditor.propTypes = {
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
  const [moveTarget, setMoveTarget] = useState(null); // {userId,label,fromPlan}
  const [moving, setMoving] = useState(false);
  const { results: userResults, searching, failed: searchFailed } = useUserSearch(userQuery);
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

  const assign = async (payload, label) => {
    try {
      await createLlmPlanAssignment(plan.id, payload);
      toast.success(`${label} now on "${plan.name}"`);
      setUserQuery(''); // also dismisses the results dropdown (results derive from the query)
      setGroupPick('');
      load();
      onChanged();
    } catch (err) {
      // 409 = this assignment would leave someone reachable by two plans. That is
      // the admin being told what to undo, not a failure — so render the server's
      // reason in full (it names the people and the plans) instead of a bare toast.
      // A group conflict lists one line per member, so keep the newlines.
      if (err?.response?.status === 409) {
        toast.error('Cannot assign — already on another plan', {
          description: (
            <span className="whitespace-pre-line">{errMsg(err, 'Conflicting assignment')}</span>
          ),
          duration: 12000,
        });
        return;
      }
      toast.error(errMsg(err, 'Failed to assign plan'));
    }
  };

  // An explicit move. `replace: true` tells the server to drop the old assignment and
  // create the new one in ONE transaction — never two calls from here, which could
  // fail halfway and leave the user UNGOVERNED (silently back on the org's keys).
  const confirmMove = async () => {
    if (!moveTarget) return;
    setMoving(true);
    try {
      const target = moveTarget.isGroup
        ? { group_id: moveTarget.groupId }
        : { user_id: moveTarget.userId };
      await createLlmPlanAssignment(plan.id, { ...target, replace: true });
      toast.success(`${moveTarget.label} moved to "${plan.name}"`);
      setMoveTarget(null);
      setUserQuery('');
      setGroupPick('');
      load();
      onChanged();
    } catch (err) {
      if (err?.response?.status === 409) {
        toast.error('Cannot move — conflicting assignment', {
          description: (
            <span className="whitespace-pre-line">{errMsg(err, 'Conflicting assignment')}</span>
          ),
          duration: 12000,
        });
      } else {
        toast.error(errMsg(err, 'Failed to move'));
      }
      setMoveTarget(null);
      setGroupPick('');
    } finally {
      setMoving(false);
    }
  };

  const unassign = async (a) => {
    try {
      await deleteLlmPlanAssignment(plan.id, a.id);
      toast.success('Assignment removed — back on the org ladder');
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
        title="Remove from this plan (returns to the org ladder)"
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
    // Assignment no longer moves anyone silently — the action below is an explicit
    // "Move here", so say where they are, not what will happen to them.
    return (
      <span className="text-xs text-amber-600 dark:text-amber-500 shrink-0">
        on {planNameOf(targetPlanId)}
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
        Every request runs on the plan of its user (for agents/skills/flows: the owner). A user can
        be reached by <strong>only one plan</strong> — including through a group — so assigning
        someone who already has one is <strong>rejected</strong>, not silently moved. To move them,
        remove the existing assignment first. Members can use only this plan’s keys: if it is empty
        or disabled they are BLOCKED, not moved to the org ladder. Removing an assignment puts the
        member back on the org ladder.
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
                    {searchFailed
                      ? 'User search failed — retry. (This is NOT “no such user”.)'
                      : `No users matched “${userQuery.trim()}”.`}
                  </p>
                ) : (
                  userResults.map((u) => {
                    // A user holds exactly one plan. If they already hold one DIRECTLY,
                    // adding is not the action — moving is, and it must be deliberate, so
                    // it goes through a confirm and an atomic server-side replace.
                    //
                    // This only sees DIRECT assignments. Governance inherited from a group
                    // is invisible to the client, so such a user still shows a plain "Add";
                    // the server answers 409 and names the group to fix. That conflict is
                    // NOT movable — the group assignment would survive the move.
                    const governedBy = userPlanOf[u.id];
                    const label = u.email || u.name || 'User';
                    const alreadyHere = governedBy === plan.id;
                    const holdsAnother = !!governedBy && !alreadyHere;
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
                          {currentPlanHint(governedBy)}
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7"
                            disabled={alreadyHere}
                            onClick={() =>
                              holdsAnother
                                ? setMoveTarget({
                                    userId: u.id,
                                    label,
                                    fromPlan: planNameOf(governedBy),
                                  })
                                : assign({ user_id: u.id }, label)
                            }
                          >
                            {holdsAnother ? (
                              <>
                                <ArrowLeft className="h-3 w-3 mr-1 rotate-180" /> Move here
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3 mr-1" /> Add
                              </>
                            )}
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
                  if (!g) return;
                  const holder = groupPlanOf[g.id];
                  // A group on another plan is MOVED (confirmed + atomic), exactly like a
                  // user — assigning it here would otherwise silently take its members
                  // off the other plan's keys and budget.
                  if (holder && holder !== plan.id) {
                    setMoveTarget({
                      groupId: g.id,
                      label: `Group "${g.name}"`,
                      fromPlan: planNameOf(holder),
                      isGroup: true,
                    });
                    return;
                  }
                  assign({ group_id: g.id }, `Group "${g.name}"`);
                }}
              >
                <SelectTrigger className="h-8">
                  <SelectValue placeholder="Add a group…" />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((g) => {
                    const holder = groupPlanOf[g.id];
                    const onThisPlan = holder === plan.id;
                    const elsewhere =
                      holder && !onThisPlan ? ` — on ${planNameOf(holder)}, moves` : '';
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

      <ConfirmDialog
        open={!!moveTarget}
        onClose={() => {
          setMoveTarget(null);
          setGroupPick('');
        }}
        title={moveTarget?.isGroup ? 'Move this group to this plan?' : 'Move to this plan?'}
        size="md"
        loading={moving}
        description={
          moveTarget?.isGroup
            ? `${moveTarget?.label} is currently on "${moveTarget?.fromPlan}". Moving it to "${plan.name}" removes that assignment — EVERY member of the group moves with it. From then on they can use only this plan's keys and spend this plan's budget.`
            : `${moveTarget?.label} is currently on "${moveTarget?.fromPlan}". Moving them to "${plan.name}" removes that assignment — from then on they can use only this plan's keys, and they will spend this plan's budget instead.`
        }
        confirmText="Move here"
        onConfirm={confirmMove}
      />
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

// Pick a real user by name/email instead of pasting a UUID. Reuses useUserSearch,
// so this box behaves exactly like the assignments picker above it.
//
// Resolution runs the SAME code the credential ladder runs on every request
// (Service.ResolvePlan), so whatever this shows is what production will do — which
// is the whole point of it. It answers "which ladder does this person run on", and
// that is genuinely not readable off the assignments list: a direct assignment
// silently beats every group, and among groups the NEWEST binding wins.
function PlanResolvePreview({ orgId, plans }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [result, setResult] = useState(null);
  const { results, searching, failed: searchFailed } = useUserSearch(query);

  const resolveFor = async (user) => {
    try {
      const { data } = await resolveLlmPlan(orgId, user?.id || '');
      setPicked(user);
      setResult(data);
      setQuery(''); // also dismisses the results dropdown (results derive from the query)
    } catch (err) {
      toast.error(errMsg(err, 'Resolve failed'));
    }
  };

  const clear = () => {
    setPicked(null);
    setResult(null);
    setQuery('');
  };

  const verdict = () => {
    if (!result) return null;
    if (!result.plan) {
      return <span className="text-muted-foreground">→ no plan (org ladder)</span>;
    }
    if (!result.plan.enabled) {
      return (
        <span className="text-destructive">
          → <span className="font-medium">{result.plan.name}</span> (disabled — members blocked)
        </span>
      );
    }
    // An ENABLED but EMPTY plan blocks its members just as hard as a disabled one —
    // every LLM call they make fails, with no org fallback. Rendering that as a benign
    // "→ premium" made this screen lie about the one thing it exists to answer.
    const resolved = (plans || []).find((p) => p.id === result.plan.id);
    if (resolved && resolved.key_count === 0) {
      return (
        <span className="text-destructive">
          → <span className="font-medium">{result.plan.name}</span> (empty — members blocked)
        </span>
      );
    }
    return (
      <span>
        → <span className="font-medium">{result.plan.name}</span>
      </span>
    );
  };

  return (
    <div className="space-y-2">
      <div>
        <h4 className="font-medium">Resolution preview</h4>
        <p className="text-xs text-muted-foreground">
          Which ladder a user runs on. A plan is a hard ceiling: on a plan, only its keys — no plan,
          the org ladder.
        </p>
      </div>

      <div className="space-y-2 max-w-xl">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            className="h-8 pl-8"
            placeholder="Search a user by name or email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {searching && results === null && (
          <p className="px-1 text-xs text-muted-foreground">Searching…</p>
        )}

        {results !== null && (
          <div className="rounded-md border border-border/60 divide-y divide-border/60 max-h-52 overflow-y-auto">
            {results.length === 0 ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">
                {searchFailed
                  ? 'User search failed — retry. (This is NOT “no such user”.)'
                  : `No users matched “${query.trim()}”.`}
              </p>
            ) : (
              results.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-muted/50"
                  onClick={() => resolveFor(u)}
                >
                  <div className="min-w-0">
                    <p className="text-sm truncate">{u.name || u.email || u.id}</p>
                    {u.email && u.name && (
                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0">Resolve</span>
                </button>
              ))
            )}
          </div>
        )}

        {result && (
          <div className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-2">
            <span className="text-sm min-w-0 truncate">
              {picked ? picked.name || picked.email || picked.id : 'A user with no assignment'}
            </span>
            <span className="text-sm shrink-0">{verdict()}</span>
            <Button variant="ghost" size="sm" className="h-6 ml-auto shrink-0" onClick={clear}>
              Clear
            </Button>
          </div>
        )}

        {/* The hypothetical still needs to be askable: "what happens to somebody
            who is on no plan at all?" — that is the org-ladder baseline. */}
        <Button
          variant="outline"
          size="sm"
          className="h-8"
          onClick={() => resolveFor(null)}
          disabled={!orgId}
        >
          Check a user with no assignment
        </Button>
      </div>
    </div>
  );
}

PlanResolvePreview.propTypes = {
  orgId: PropTypes.string.isRequired,
  // Carries key_count so the verdict can tell an ENABLED-but-EMPTY plan (which blocks
  // its members just as hard as a disabled one) from a healthy one.
  plans: PropTypes.array,
};
