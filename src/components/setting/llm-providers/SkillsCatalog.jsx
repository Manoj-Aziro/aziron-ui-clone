import { useCallback, useEffect, useState } from 'react';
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
  listLlmSkills,
  createLlmSkill,
  updateLlmSkill,
  deleteLlmSkill,
} from '@/services/llmProvidersService';
import { errMsg } from './utils';

const TIERS = ['small', 'mid', 'large'];
const blank = {
  name: '',
  display_name: '',
  min_tier: 'small',
  needs_reasoning: false,
  needs_vision: false,
  prefers_large_context: false,
  enabled: true,
};

// Screen F (catalog) — global skill catalog that drives the auto-router. Each
// skill declares its minimum model tier and capability needs.
export default function SkillsCatalog() {
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null); // {mode, initial}
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await listLlmSkills();
      setSkills(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load skills'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setForm(blank);
    setDialog({ mode: 'add' });
  };
  const openEdit = (s) => {
    setForm({
      name: s.name,
      display_name: s.display_name || '',
      min_tier: s.min_tier || 'small',
      needs_reasoning: !!s.needs_reasoning,
      needs_vision: !!s.needs_vision,
      prefers_large_context: !!s.prefers_large_context,
      enabled: !!s.enabled,
    });
    setDialog({ mode: 'edit', initial: s });
  };
  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error('Skill name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        display_name: form.display_name.trim(),
        min_tier: form.min_tier,
        needs_reasoning: form.needs_reasoning,
        needs_vision: form.needs_vision,
        prefers_large_context: form.prefers_large_context,
        enabled: form.enabled,
      };
      if (dialog.mode === 'add') {
        await createLlmSkill({ name: form.name.trim(), ...payload });
        toast.success('Skill added');
      } else {
        await updateLlmSkill(dialog.initial.id, payload);
        toast.success('Skill updated');
      }
      setDialog(null);
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to save skill'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteLlmSkill(deleteTarget.id);
      toast.success('Skill deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to delete skill'));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Skills agents can be tagged with. Auto mode aggregates a selected agent&apos;s skills to
          pick a model tier and required capabilities.
        </p>
        <Button size="sm" variant="outline" onClick={openAdd}>
          <Plus className="h-4 w-4 mr-1" /> Add skill
        </Button>
      </div>

      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Skill</TableHead>
              <TableHead className="text-center">Min tier</TableHead>
              <TableHead className="text-center">Needs</TableHead>
              <TableHead className="text-center">Enabled</TableHead>
              <TableHead className="w-[90px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                  Loading skills…
                </TableCell>
              </TableRow>
            )}
            {!loading && skills.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                  No skills in the catalog.
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              skills.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">{s.display_name || s.name}</div>
                    <div className="text-xs text-muted-foreground">{s.name}</div>
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant="outline">{s.min_tier}</Badge>
                  </TableCell>
                  <TableCell className="text-center text-xs">
                    {s.needs_reasoning && (
                      <Badge variant="secondary" className="mr-1">
                        reasoning
                      </Badge>
                    )}
                    {s.needs_vision && (
                      <Badge variant="secondary" className="mr-1">
                        vision
                      </Badge>
                    )}
                    {s.prefers_large_context && <Badge variant="secondary">large-ctx</Badge>}
                    {!s.needs_reasoning && !s.needs_vision && !s.prefers_large_context && (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    {s.enabled ? (
                      <Badge variant="success">on</Badge>
                    ) : (
                      <Badge variant="inactive">off</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => openEdit(s)}
                        aria-label="Edit skill"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() => setDeleteTarget(s)}
                        aria-label="Delete skill"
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
            <DialogTitle>{dialog?.mode === 'add' ? 'Add skill' : 'Edit skill'}</DialogTitle>
            <DialogDescription>Skill policy used by the auto-router.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {dialog?.mode === 'add' && (
              <div className="space-y-1.5">
                <Label htmlFor="skill-name">Name (id)</Label>
                <Input
                  id="skill-name"
                  placeholder="coding"
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value)}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="skill-display">Display name</Label>
              <Input
                id="skill-display"
                placeholder="Coding"
                value={form.display_name}
                onChange={(e) => setField('display_name', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Minimum tier</Label>
              <Select value={form.min_tier} onValueChange={(v) => setField('min_tier', v)}>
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
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.needs_reasoning}
                  onCheckedChange={(v) => setField('needs_reasoning', v)}
                />
                Reasoning
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.needs_vision}
                  onCheckedChange={(v) => setField('needs_vision', v)}
                />
                Vision
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.prefers_large_context}
                  onCheckedChange={(v) => setField('prefers_large_context', v)}
                />
                Large context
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
              {saving ? 'Saving…' : dialog?.mode === 'add' ? 'Add skill' : 'Save changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete skill?"
        description={`Remove “${deleteTarget?.display_name || deleteTarget?.name}” from the catalog.`}
        confirmText="Delete"
        onConfirm={handleDelete}
        variant="destructive"
      />
    </div>
  );
}
