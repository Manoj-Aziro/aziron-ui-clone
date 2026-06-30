import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Plus, Trash2, ArrowUp, ArrowDown, Pencil } from 'lucide-react';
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
  updateLlmKey,
  deleteLlmKey,
  updateLlmKeyOrder,
} from '@/services/llmProvidersService';
import KeyDialog from './KeyDialog';
import { errMsg, countdown } from './utils';

const byPriority = (a, b) => (a.priority ?? 0) - (b.priority ?? 0) || (a.id < b.id ? -1 : 1);

// Screen D — Keys manager. Two independently-ordered groups (CLI first, then API),
// reflecting the ladder's CLI→API tier order. Reorder uses up/down + a numeric
// priority field (no drag-and-drop dependency); the resulting priorities are
// persisted via the bulk order endpoint.
export default function KeysManager({ provider, orgId, onChanged }) {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null); // {mode, initial}
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reordering, setReordering] = useState(false);

  const load = useCallback(async () => {
    if (!orgId) {
      setKeys([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data } = await listLlmKeys(provider.id, orgId);
      setKeys(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load keys'));
    } finally {
      setLoading(false);
    }
  }, [provider.id, orgId]);

  useEffect(() => {
    load();
  }, [load]);

  const cliKeys = keys.filter((k) => k.kind === 'cli').sort(byPriority);
  const apiKeys = keys.filter((k) => k.kind === 'api_key').sort(byPriority);

  const persistOrder = async (orderedTier) => {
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

  const renderTier = (title, tier, hint) => (
    <div className="space-y-2">
      <div>
        <h4 className="text-sm font-medium text-foreground">{title}</h4>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[90px]">Order</TableHead>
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
                    <div className="font-medium">
                      {k.label || <span className="italic text-muted-foreground">unlabeled</span>}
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
                    <Switch checked={!!k.enabled} onCheckedChange={(v) => toggleEnabled(k, v)} />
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
