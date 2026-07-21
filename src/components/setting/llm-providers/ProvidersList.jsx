import { useState } from 'react';
import PropTypes from 'prop-types';
import { Plus, Trash2, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  createLlmProvider,
  updateLlmProvider,
  deleteLlmProvider,
} from '@/services/llmProvidersService';
import { errMsg } from './utils';

const emptyForm = {
  name: '',
  display_name: '',
  base_url: '',
  has_cli: false,
  requires_api_key: true,
  enabled: true,
};

// Screen A — global LLM providers list. Super-admin can add a provider, toggle
// enabled, view per-org key counts, and drill into a provider's detail/keys.
export default function ProvidersList({ providers, loading, selectedId, onSelect, onChanged }) {
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleAdd = async () => {
    if (!form.name.trim()) {
      toast.error('Provider name is required');
      return;
    }
    setSaving(true);
    try {
      await createLlmProvider({
        name: form.name.trim(),
        display_name: form.display_name.trim() || form.name.trim(),
        base_url: form.base_url.trim(),
        has_cli: form.has_cli,
        requires_api_key: form.requires_api_key,
        enabled: form.enabled,
      });
      toast.success('Provider created');
      setAddOpen(false);
      setForm(emptyForm);
      onChanged?.();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to create provider'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (provider, next) => {
    try {
      await updateLlmProvider(provider.id, { enabled: next });
      toast.success(next ? 'Provider enabled' : 'Provider disabled');
      onChanged?.();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to update provider'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteLlmProvider(deleteTarget.id);
      toast.success('Provider deleted');
      setDeleteTarget(null);
      onChanged?.();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to delete provider'));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">Providers</h3>
        <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4 mr-1" /> Add provider
        </Button>
      </div>

      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Base URL</TableHead>
              <TableHead className="text-center">CLI</TableHead>
              <TableHead className="text-center">Keys</TableHead>
              <TableHead className="text-center">Enabled</TableHead>
              <TableHead className="w-[120px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                  Loading providers…
                </TableCell>
              </TableRow>
            )}
            {!loading && providers.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                  No providers configured yet. Click “Add provider” to create one.
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              providers.map((p) => (
                <TableRow key={p.id} className={selectedId === p.id ? 'bg-muted/50' : ''}>
                  <TableCell>
                    <div className="font-medium">{p.display_name || p.name}</div>
                    <div className="text-xs text-muted-foreground">{p.name}</div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-[220px] truncate">
                    {p.base_url || <span className="italic">default</span>}
                  </TableCell>
                  <TableCell className="text-center">
                    {p.requires_api_key === false ? (
                      <Badge variant="outline">Keyless</Badge>
                    ) : p.has_cli ? (
                      <Badge variant="secondary">CLI</Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">{p.key_count ?? 0}</TableCell>
                  <TableCell className="text-center">
                    <Switch
                      checked={!!p.enabled}
                      onCheckedChange={(v) => handleToggleEnabled(p, v)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => onSelect?.(p)}>
                        Manage <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => setDeleteTarget(p)}
                        aria-label="Delete provider"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>

      {/* Add provider dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add provider</DialogTitle>
            <DialogDescription>
              Register a global LLM provider. Keys and per-org settings are configured after
              creation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="prov-name">Name (lowercase id)</Label>
              <Input
                id="prov-name"
                placeholder="anthropic"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Lowercase identifier, e.g. anthropic, openai, grok, ollama.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prov-display">Display name</Label>
              <Input
                id="prov-display"
                placeholder="Anthropic"
                value={form.display_name}
                onChange={(e) => setField('display_name', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prov-url">Base URL (optional)</Label>
              <Input
                id="prov-url"
                placeholder="https://api.anthropic.com/v1"
                value={form.base_url}
                onChange={(e) => setField('base_url', e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
              <div>
                <Label>Requires API key</Label>
                <p className="text-xs text-muted-foreground">
                  Turn off for keyless local providers (Ollama, LM Studio, vLLM). Keyless providers
                  are available to every org with no credentials.
                </p>
              </div>
              <Switch
                checked={form.requires_api_key}
                onCheckedChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    requires_api_key: v,
                    // A keyless provider has no credential tiers, CLI included.
                    has_cli: v ? f.has_cli : false,
                  }))
                }
              />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
              <div>
                <Label>Has CLI tier</Label>
                <p className="text-xs text-muted-foreground">
                  Provider supports a CLI credential tier.
                </p>
              </div>
              <Switch
                checked={form.has_cli}
                disabled={!form.requires_api_key}
                onCheckedChange={(v) => setField('has_cli', v)}
              />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
              <div>
                <Label>Enabled</Label>
                <p className="text-xs text-muted-foreground">
                  Provider is selectable at request time.
                </p>
              </div>
              <Switch checked={form.enabled} onCheckedChange={(v) => setField('enabled', v)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleAdd} disabled={saving}>
              {saving ? 'Creating…' : 'Create provider'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete provider?"
        description={`This removes “${deleteTarget?.display_name || deleteTarget?.name}” and all its keys and per-org config. This cannot be undone.`}
        confirmText="Delete"
        onConfirm={handleDelete}
        variant="destructive"
      />
    </div>
  );
}

ProvidersList.propTypes = {
  providers: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  selectedId: PropTypes.string,
  onSelect: PropTypes.func,
  onChanged: PropTypes.func,
};
