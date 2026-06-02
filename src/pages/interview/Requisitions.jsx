import { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, Search, Loader2, Briefcase, Check, ChevronsUpDown, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

import interviewApiClient from '@/lib/interviewApiClient';
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { CellEditor } from '@/components/notebooks/cell/CellEditor';

const STATUS_COLORS = {
  open: 'bg-green-100 text-green-800',
  closed: 'bg-gray-100 text-gray-600',
  on_hold: 'bg-yellow-100 text-yellow-800',
};

const SEED_DEPARTMENTS = [
  'Engineering',
  'HR',
  'Finance',
  'Sales',
  'Marketing',
  'Operations',
  'Legal',
  'Design',
  'Product',
  'Talent Acquisition',
];

// ── Creatable Combobox ────────────────────────────────────────────────────────
function CreatableCombobox({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = query.trim()
    ? options.filter((o) => o.toLowerCase().includes(query.toLowerCase()))
    : options;

  const exactMatch = options.some((o) => o.toLowerCase() === query.toLowerCase());

  const handleSelect = (opt) => {
    onChange(opt);
    setOpen(false);
    setQuery('');
  };

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="flex h-9 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={value ? 'text-foreground' : 'text-muted-foreground'}>
            {value || placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-0 min-w-[220px]" align="start">
        <div className="border-b p-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or type to create..."
            className="h-8"
            autoFocus
          />
        </div>
        <div className="max-h-56 overflow-y-auto p-1">
          {!exactMatch && query.trim() && (
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-muted text-left"
              onClick={() => handleSelect(query.trim())}
            >
              <Plus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span>Create &ldquo;{query.trim()}&rdquo;</span>
            </button>
          )}
          {filtered.map((opt) => (
            <button
              key={opt}
              type="button"
              className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-muted text-left"
              onClick={() => handleSelect(opt)}
            >
              <Check
                className={`h-4 w-4 shrink-0 ${value === opt ? 'opacity-100 text-primary' : 'opacity-0'}`}
              />
              {opt}
            </button>
          ))}
          {filtered.length === 0 && !query.trim() && (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">
              No options. Start typing to create.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ── Requisition Form ──────────────────────────────────────────────────────────
function RequisitionForm({ initial, onSave, onCancel, saving, allRequisitions = [] }) {
  const [form, setForm] = useState(
    initial
      ? { ...initial }
      : { title: '', department: '', location: '', description: '', status: 'open' }
  );
  const [descMode, setDescMode] = useState('edit');
  const [jdUploading, setJdUploading] = useState(false);
  const [customDepts, setCustomDepts] = useState([]);
  const jdInputRef = useRef(null);

  const set = (field, val) => setForm((f) => ({ ...f, [field]: val }));

  const titleOptions = [...new Set(allRequisitions.map((r) => r.title).filter(Boolean))];
  const deptOptions = [
    ...new Set([
      ...SEED_DEPARTMENTS,
      ...allRequisitions.map((r) => r.department).filter(Boolean),
      ...customDepts,
    ]),
  ];

  const handleJdUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setJdUploading(true);

    const formData = new FormData();
    formData.append('file', file);

    // Primary: Aziron Go service
    try {
      const res = await apiClient.post(API_ENDPOINTS.FILES.EXTRACT_TEXT, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const text = res.data?.text || '';
      if (text.trim()) {
        set('description', text);
        setDescMode('preview');
        setJdUploading(false);
        return;
      }
    } catch {
      // fall through to docling fallback
    }

    // Fallback: Docling direct (dev only)
    try {
      const fallbackData = new FormData();
      fallbackData.append('file', file);
      const res = await fetch('http://localhost:8000/api/v1/extract', {
        method: 'POST',
        body: fallbackData,
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.text || '';
        if (text.trim()) {
          set('description', text);
          setDescMode('preview');
          setJdUploading(false);
          return;
        }
      }
    } catch {
      // both paths failed
    }

    toast.error('Failed to extract text from the file');
    setJdUploading(false);
  };

  const handleDeptChange = (v) => {
    const isNew = !SEED_DEPARTMENTS.includes(v) && !allRequisitions.some((r) => r.department === v);
    if (isNew) setCustomDepts((prev) => [...new Set([...prev, v])]);
    set('department', v);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label>Title *</Label>
          <CreatableCombobox
            value={form.title}
            onChange={(v) => set('title', v)}
            options={titleOptions}
            placeholder="e.g. Senior Go Developer"
          />
        </div>
        <div className="space-y-1">
          <Label>Department</Label>
          <CreatableCombobox
            value={form.department}
            onChange={handleDeptChange}
            options={deptOptions}
            placeholder="Engineering"
          />
        </div>
        <div className="space-y-1">
          <Label>Location</Label>
          <Input
            value={form.location}
            onChange={(e) => set('location', e.target.value)}
            placeholder="Remote / Mumbai"
          />
        </div>
        <div className="space-y-1">
          <Label>Status</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            value={form.status}
            onChange={(e) => set('status', e.target.value)}
          >
            <option value="open">Open</option>
            <option value="on_hold">On Hold</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Label>Description</Label>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant={descMode === 'edit' ? 'default' : 'ghost'}
              className="h-6 px-2 text-xs"
              onClick={() => setDescMode('edit')}
              disabled={jdUploading}
            >
              Edit
            </Button>
            <Button
              type="button"
              size="sm"
              variant={descMode === 'preview' ? 'default' : 'ghost'}
              className="h-6 px-2 text-xs"
              onClick={() => setDescMode('preview')}
              disabled={jdUploading}
            >
              Preview
            </Button>
            <input
              ref={jdInputRef}
              type="file"
              accept=".txt,.pdf,.doc,.docx"
              className="hidden"
              onChange={handleJdUpload}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 px-2 text-xs ml-2"
              onClick={() => jdInputRef.current?.click()}
              disabled={jdUploading}
            >
              {jdUploading ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <UploadCloud className="mr-1 h-3 w-3" />
              )}
              {jdUploading ? 'Extracting...' : 'Upload JD'}
            </Button>
          </div>
        </div>

        {jdUploading ? (
          <Skeleton className="h-36 w-full" />
        ) : descMode === 'edit' ? (
          <div className="min-h-[9rem] rounded-md border border-input overflow-hidden">
            <CellEditor
              value={form.description}
              onChange={(v) => set('description', v)}
              language="markdown"
            />
          </div>
        ) : (
          <div className="min-h-[9rem] rounded-md border border-input px-3 py-2 prose prose-sm dark:prose-invert max-w-none overflow-auto">
            {form.description ? (
              <div
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(marked.parse(form.description)),
                }}
              />
            ) : (
              <p className="text-muted-foreground text-sm italic m-0">
                No description — switch to Edit to add content.
              </p>
            )}
          </div>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={() => onSave(form)} disabled={saving || !form.title.trim()}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save
        </Button>
      </DialogFooter>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
function Requisitions() {
  const [requisitions, setRequisitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITIONS, {
        params: { page: 1, limit: 100 },
      });
      setRequisitions(res.data?.data || res.data || []);
    } catch {
      toast.error('Failed to load requisitions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditTarget(null);
    setDialogOpen(true);
  };
  const openEdit = (req) => {
    setEditTarget(req);
    setDialogOpen(true);
  };

  const handleSave = async (form) => {
    setSaving(true);
    try {
      if (editTarget) {
        await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.REQUISITION(editTarget.id), form);
        toast.success('Requisition updated');
      } else {
        await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.REQUISITIONS, form);
        toast.success('Requisition created');
      }
      setDialogOpen(false);
      load();
    } catch {
      toast.error('Failed to save requisition');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this requisition?')) return;
    try {
      await interviewApiClient.delete(API_ENDPOINTS.INTERVIEW.REQUISITION(id));
      toast.success('Deleted');
      load();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const filtered = requisitions.filter(
    (r) =>
      r.title?.toLowerCase().includes(search.toLowerCase()) ||
      r.department?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground flex items-center gap-2">
            <Briefcase className="h-7 w-7" /> Requisitions
          </h1>
          <p className="text-muted-foreground mt-1">Manage open job requisitions</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> New Requisition
        </Button>
      </header>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by title or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 5 }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                  No requisitions found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((req) => (
                <TableRow key={req.id} className="hover:bg-muted/40">
                  <TableCell className="font-medium">{req.title}</TableCell>
                  <TableCell>{req.department || '—'}</TableCell>
                  <TableCell>{req.location || '—'}</TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[req.status] || 'bg-gray-100 text-gray-600'}`}
                    >
                      {req.status?.replace('_', ' ')}
                    </span>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(req)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => handleDelete(req.id)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editTarget ? 'Edit Requisition' : 'New Requisition'}</DialogTitle>
          </DialogHeader>
          <RequisitionForm
            initial={editTarget}
            onSave={handleSave}
            onCancel={() => setDialogOpen(false)}
            saving={saving}
            allRequisitions={requisitions}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default Requisitions;
