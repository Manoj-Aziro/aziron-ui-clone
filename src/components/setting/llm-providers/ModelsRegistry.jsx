import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

import {
  listLlmModels,
  listLlmLiveModels,
  createLlmModel,
  updateLlmModel,
  deleteLlmModel,
} from '@/services/llmProvidersService';
import { errMsg } from './utils';

const TIERS = ['small', 'mid', 'large'];
const blank = {
  name: '',
  tier: 'mid',
  context_window: '',
  reasoning: false,
  vision: false,
  enabled: true,
};

const tierVariant = (t) => (t === 'large' ? 'default' : t === 'mid' ? 'secondary' : 'outline');

// Screen E — per-provider model registry: tier / context window / capabilities.
// Feeds the (tier x provider) -> model resolution and the auto-router.
export default function ModelsRegistry({ provider }) {
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null); // {mode, initial}
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [importing, setImporting] = useState(false);

  // Seed the registry from the models actually present on the provider's host.
  // Registry rows are what discovery and the auto-router resolve against, and for a
  // self-hosted provider they drift as models are pulled/removed on the box.
  // Existing rows are left untouched so admin-tuned tiers aren't clobbered.
  const handleImport = async () => {
    setImporting(true);
    try {
      const { data } = await listLlmLiveModels(provider.id);
      const live = Array.isArray(data) ? data : [];
      if (live.length === 0) {
        toast.info('No models reported by the host (it may be unreachable).');
        return;
      }
      const known = new Set(models.map((m) => m.name));
      const missing = live.filter((name) => !known.has(name));
      if (missing.length === 0) {
        toast.success('Registry already matches the host.');
        return;
      }
      // Imported rows default to the mid tier; the admin can retune per model.
      for (const name of missing) {
        await createLlmModel(provider.id, {
          provider_id: provider.id,
          name,
          tier: 'mid',
          enabled: true,
        });
      }
      toast.success(`Imported ${missing.length} model(s) from the host`);
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to import models from host'));
    } finally {
      setImporting(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await listLlmModels(provider.id);
      setModels(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load models'));
    } finally {
      setLoading(false);
    }
  }, [provider.id]);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setForm(blank);
    setDialog({ mode: 'add' });
  };
  const openEdit = (m) => {
    setForm({
      name: m.name,
      tier: m.tier || 'mid',
      context_window: m.context_window || '',
      reasoning: !!m.capabilities?.reasoning,
      vision: !!m.capabilities?.vision,
      enabled: !!m.enabled,
    });
    setDialog({ mode: 'edit', initial: m });
  };
  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error('Model name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        tier: form.tier,
        context_window: form.context_window === '' ? 0 : Number(form.context_window),
        capabilities: { reasoning: form.reasoning, vision: form.vision },
        enabled: form.enabled,
      };
      if (dialog.mode === 'add') {
        await createLlmModel(provider.id, { provider_id: provider.id, ...payload });
        toast.success('Model added');
      } else {
        await updateLlmModel(provider.id, dialog.initial.id, payload);
        toast.success('Model updated');
      }
      setDialog(null);
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to save model'));
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (m, next) => {
    try {
      await updateLlmModel(provider.id, m.id, { enabled: next });
      toast.success(next ? 'Model enabled' : 'Model disabled');
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to update model'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteLlmModel(provider.id, deleteTarget.id);
      toast.success('Model deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to delete model'));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Per-model metadata (tier, context window, capabilities) — the config-driven source for
          fallback model selection and auto-routing.
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleImport} disabled={importing}>
            {importing ? 'Importing…' : 'Import from host'}
          </Button>
          <Button size="sm" variant="outline" onClick={openAdd}>
            <Plus className="h-4 w-4 mr-1" /> Add model
          </Button>
        </div>
      </div>

      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead className="text-center">Tier</TableHead>
              <TableHead className="text-center">Context</TableHead>
              <TableHead className="text-center">Capabilities</TableHead>
              <TableHead className="text-center">Enabled</TableHead>
              <TableHead className="w-[90px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                  Loading models…
                </TableCell>
              </TableRow>
            )}
            {!loading && models.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                  No models registered. Add models so fallback/auto can resolve them by tier.
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              models.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">{m.name}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant={tierVariant(m.tier)}>{m.tier}</Badge>
                  </TableCell>
                  <TableCell className="text-center text-xs text-muted-foreground">
                    {m.context_window ? m.context_window.toLocaleString() : '—'}
                  </TableCell>
                  <TableCell className="text-center text-xs">
                    {m.capabilities?.reasoning && (
                      <Badge variant="secondary" className="mr-1">
                        reasoning
                      </Badge>
                    )}
                    {m.capabilities?.vision && <Badge variant="secondary">vision</Badge>}
                    {!m.capabilities?.reasoning && !m.capabilities?.vision && (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    <Switch checked={!!m.enabled} onCheckedChange={(v) => toggleEnabled(m, v)} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => openEdit(m)}
                        aria-label="Edit model"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() => setDeleteTarget(m)}
                        aria-label="Delete model"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog?.mode === 'add' ? 'Add model' : 'Edit model'}</DialogTitle>
            <DialogDescription>Model metadata used by fallback and auto-routing.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="model-name">Model name</Label>
              <Input
                id="model-name"
                placeholder="claude-sonnet-4-6"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Tier</Label>
                <Select value={form.tier} onValueChange={(v) => setField('tier', v)}>
                  <SelectTrigger showChevron>
                    <SelectValue placeholder="Tier" />
                  </SelectTrigger>
                  <SelectContent>
                    {TIERS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="model-ctx">Context window</Label>
                <Input
                  id="model-ctx"
                  type="number"
                  min="0"
                  placeholder="200000"
                  value={form.context_window}
                  onChange={(e) => setField('context_window', e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.reasoning}
                  onCheckedChange={(v) => setField('reasoning', v)}
                />
                Reasoning
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.vision} onCheckedChange={(v) => setField('vision', v)} />
                Vision
              </label>
              <label className="flex items-center gap-2 text-sm ml-auto">
                <Switch checked={form.enabled} onCheckedChange={(v) => setField('enabled', v)} />
                Enabled
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? 'Saving…' : dialog?.mode === 'add' ? 'Add model' : 'Save changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete model?"
        description={`Remove “${deleteTarget?.name}” from the registry.`}
        confirmText="Delete"
        onConfirm={handleDelete}
        variant="destructive"
      />
    </div>
  );
}

ModelsRegistry.propTypes = {
  provider: PropTypes.object.isRequired,
};
