import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Plus, Trash2, ArrowUp, ArrowDown, Pencil, Lock } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

import {
  listLlmKeys,
  listLlmPlans,
  updateLlmKey,
  deleteLlmKey,
  updateLlmKeyOrder,
} from '@/services/llmProvidersService';
import KeyDialog from './KeyDialog';
import { errMsg, countdown } from './utils';

const byPriority = (a, b) => (a.priority ?? 0) - (b.priority ?? 0) || (a.id < b.id ? -1 : 1);

// Screen D — Keys manager. The ORG ladder is two independently-ordered groups
// (CLI first, then API), reflecting the ladder's CLI→API tier order. Reorder uses
// up/down (no drag-and-drop dependency); the resulting priorities are persisted
// via the bulk order endpoint.
//
// PLAN keys (is_plan_key) belong to a plan's own standalone ladder, not the org's.
// A key's `priority` IS its position in that ladder and its `enabled` IS that
// ladder's toggle, so they are listed read-only here: reordering them from this
// screen would silently renumber a plan's ladder. Rotation/deletion still happen
// here — it is the same credential.
export default function KeysManager({ provider, orgId, onChanged }) {
  const [keys, setKeys] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null); // {mode, initial}
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reordering, setReordering] = useState(false);

  const load = useCallback(async () => {
    if (!orgId) {
      setKeys([]);
      setPlans([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [keysRes, plansRes] = await Promise.all([
        listLlmKeys(provider.id, orgId),
        // Plan names are cosmetic (plan_id → name); never fail the key list over them.
        listLlmPlans(orgId).catch(() => ({ data: [] })),
      ]);
      setKeys(Array.isArray(keysRes.data) ? keysRes.data : []);
      setPlans(Array.isArray(plansRes.data) ? plansRes.data : []);
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load keys'));
    } finally {
      setLoading(false);
    }
  }, [provider.id, orgId]);

  useEffect(() => {
    load();
  }, [load]);

  // The org ladder is ORG keys only. Plan keys must never reach cliKeys/apiKeys:
  // persistOrder bulk-rewrites the priorities of whatever it is handed, and a plan
  // key's priority is its slot in its PLAN's ladder.
  const orgKeys = keys.filter((k) => !k.is_plan_key);
  const cliKeys = orgKeys.filter((k) => k.kind === 'cli').sort(byPriority);
  const apiKeys = orgKeys.filter((k) => k.kind === 'api_key').sort(byPriority);

  const planLabel = (k) =>
    k.plan_id ? plans.find((p) => p.id === k.plan_id)?.name || k.plan_id : '';

  // Grouped by plan (unattached last), then in each plan ladder's own order:
  // CLI tier first, then API, priority asc.
  const planKeys = keys
    .filter((k) => k.is_plan_key)
    .sort(
      (a, b) =>
        (planLabel(a) ? 0 : 1) - (planLabel(b) ? 0 : 1) ||
        planLabel(a).localeCompare(planLabel(b)) ||
        (a.kind === 'cli' ? 0 : 1) - (b.kind === 'cli' ? 0 : 1) ||
        byPriority(a, b)
    );

  const persistOrder = async (orderedTier) => {
    // Defensive: only the org ladder is reorderable from this screen.
    if (orderedTier.some((k) => k.is_plan_key)) return;
    setReordering(true);
    try {
      const orders = orderedTier.map((k, i) => ({ id: k.id, priority: i * 10 }));
      await updateLlmKeyOrder(provider.id, orders);
      await load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to reorder keys'));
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
    // A plan key's `enabled` is its plan ladder's toggle — flip it under Plans.
    if (key.is_plan_key) return;
    try {
      await updateLlmKey(provider.id, key.id, { enabled: next });
      toast.success(next ? 'Key enabled' : 'Key disabled');
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to update key'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteLlmKey(provider.id, deleteTarget.id);
      toast.success('Key deleted');
      setDeleteTarget(null);
      load();
      onChanged?.();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to delete key'));
    }
  };

  // `readOnly` renders the plan-key section: the Order column becomes a locked Plan
  // column and the Enabled switch is inert — both live in the plan's ladder. Edit
  // (rotation) and delete stay active; the credential itself is still managed here.
  const renderTier = (title, tier, hint, readOnly = false) => (
    <div className="space-y-2">
      <div>
        <h4 className="text-sm font-medium text-foreground">{title}</h4>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className={readOnly ? 'w-[150px]' : 'w-[90px]'}>
                {readOnly ? 'Plan' : 'Order'}
              </TableHead>
              <TableHead>Label</TableHead>
              <TableHead>Models</TableHead>
              <TableHead className="text-center">Secret</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="text-center">Enabled</TableHead>
              <TableHead className="w-[90px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {tier.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-5">
                  No {title.toLowerCase()} yet.
                </TableCell>
              </TableRow>
            )}
            {tier.map((k, i) => {
              const cd = countdown(k.cooldown_until);
              return (
                <TableRow key={k.id}>
                  <TableCell>
                    {readOnly ? (
                      <div
                        className="flex items-center gap-1.5 text-muted-foreground"
                        title="managed under Plans"
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        {planLabel(k) ? (
                          <span className="text-xs font-medium text-foreground truncate">
                            {planLabel(k)}
                          </span>
                        ) : (
                          <span className="text-xs italic">unattached</span>
                        )}
                      </div>
                    ) : (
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
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium flex items-center gap-1.5">
                      {k.label || <span className="italic text-muted-foreground">unlabeled</span>}
                      {/* The plan list mixes both tiers, so the kind rides on the row. */}
                      {readOnly && (
                        <Badge variant="outline" className="font-normal">
                          {k.kind === 'cli' ? 'CLI' : 'API'}
                        </Badge>
                      )}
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
                      <div className="text-destructive/80">− {k.blacklisted_models.join(', ')}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    {k.has_secret ? (
                      <span className="text-muted-foreground tracking-widest">••••</span>
                    ) : (
                      <Badge variant="destructive">not set</Badge>
                    )}
                  </TableCell>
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
                      disabled={readOnly}
                      title={readOnly ? 'managed under Plans' : undefined}
                      onCheckedChange={(v) => toggleEnabled(k, v)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => setDialog({ mode: 'edit', initial: k })}
                        aria-label="Edit key"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() => setDeleteTarget(k)}
                        aria-label="Delete key"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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

  if (!orgId) {
    return (
      <p className="text-sm text-muted-foreground">
        Set an Organization ID in the scope bar above to manage keys.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Keys are scoped to org <code className="text-xs">{orgId}</code>. CLI keys are drained
          before API keys; within a tier, lowest priority is tried first.
        </p>
        <Button size="sm" variant="outline" onClick={() => setDialog({ mode: 'add' })}>
          <Plus className="h-4 w-4 mr-1" /> Add key
        </Button>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading keys…</div>
      ) : (
        <>
          {provider.has_cli &&
            renderTier('CLI keys', cliKeys, 'Tried first. Drain one before the next.')}
          {renderTier('API keys', apiKeys, 'Tried after CLI keys, in priority order.')}
          {planKeys.length > 0 &&
            renderTier(
              'Plan keys',
              planKeys,
              'Not part of the org ladder — each serves only its plan’s members. Order and enabled are managed under Plans; rotate or delete the credential here.',
              true
            )}
        </>
      )}

      {dialog && (
        <KeyDialog
          mode={dialog.mode}
          provider={provider}
          orgId={orgId}
          initial={dialog.initial}
          open={!!dialog}
          onClose={() => setDialog(null)}
          onSaved={() => {
            load();
            onChanged?.();
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete key?"
        description={`This permanently removes the key “${deleteTarget?.label || 'unlabeled'}”.`}
        confirmText="Delete"
        onConfirm={handleDelete}
        variant="destructive"
      />
    </div>
  );
}

KeysManager.propTypes = {
  provider: PropTypes.object.isRequired,
  orgId: PropTypes.string,
  onChanged: PropTypes.func,
};
