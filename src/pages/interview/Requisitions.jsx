import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Loader2, Briefcase, Check, ChevronsUpDown, UploadCloud } from 'lucide-react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

import interviewApiClient from '@/lib/interviewApiClient';
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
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
import { apiErrorMessage } from './interviewErrors';
import { PaginationFooter, SortSelect, normalizePagedResponse, pageParams } from './listControls';

const STATUS_COLORS = {
  open: 'bg-green-100 text-green-800',
  closed: 'bg-gray-100 text-gray-600',
  on_hold: 'bg-yellow-100 text-yellow-800',
};

const INTERVIEWED_STAGES = new Set(['interviewed', 'scorecard_ready', 'reviewed']);
const SCORECARD_READY_STAGES = new Set(['scorecard_ready', 'reviewed']);
const LOADING_ROWS = [
  'requisition-loading-row-1',
  'requisition-loading-row-2',
  'requisition-loading-row-3',
  'requisition-loading-row-4',
  'requisition-loading-row-5',
];
const LOADING_CELLS = [
  'title',
  'department',
  'location',
  'screening-pipeline',
  'status',
  'actions',
];

const isMNHRequisition = (req) => req?.external_source === 'mynexthire';

// Screening pipeline chips, grouped client-side from one applications fetch.
function PipelineChips({ stats }) {
  if (!stats || stats.total === 0) {
    return <span className="text-xs text-muted-foreground">No applications</span>;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant="outline" className="font-normal">
        {stats.total} app{stats.total > 1 ? 's' : ''}
      </Badge>
      <Badge variant="outline" className="border-amber-200 bg-amber-50 font-normal text-amber-800">
        {stats.interviewed} interviewed
      </Badge>
      <Badge
        variant="outline"
        className="border-emerald-200 bg-emerald-50 font-normal text-emerald-700"
      >
        {stats.scorecardReady} scorecard-ready
      </Badge>
    </div>
  );
}

PipelineChips.propTypes = {
  stats: PropTypes.shape({
    total: PropTypes.number,
    interviewed: PropTypes.number,
    scorecardReady: PropTypes.number,
  }),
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

CreatableCombobox.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  options: PropTypes.arrayOf(PropTypes.string),
  placeholder: PropTypes.string,
  disabled: PropTypes.bool,
};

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
      // handled below
    }

    toast.error('Failed to extract text from the file');
    setJdUploading(false);
  };

  const handleDeptChange = (v) => {
    const isNew = !SEED_DEPARTMENTS.includes(v) && !allRequisitions.some((r) => r.department === v);
    if (isNew) setCustomDepts((prev) => [...new Set([...prev, v])]);
    set('department', v);
  };

  const renderDescriptionContent = () => {
    if (jdUploading) {
      return <Skeleton className="h-36 w-full" />;
    }

    if (descMode === 'edit') {
      return (
        <div className="min-h-[9rem] rounded-md border border-input overflow-hidden">
          <CellEditor
            value={form.description}
            onChange={(v) => set('description', v)}
            language="markdown"
          />
        </div>
      );
    }

    return (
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
    );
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

        {renderDescriptionContent()}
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

const requisitionShape = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  title: PropTypes.string,
  department: PropTypes.string,
  location: PropTypes.string,
  description: PropTypes.string,
  status: PropTypes.string,
  external_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  external_source: PropTypes.string,
});

RequisitionForm.propTypes = {
  initial: requisitionShape,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  saving: PropTypes.bool.isRequired,
  allRequisitions: PropTypes.arrayOf(requisitionShape),
};

// ── Page ──────────────────────────────────────────────────────────────────────
function Requisitions() {
  const [requisitions, setRequisitions] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pipelineByReq, setPipelineByReq] = useState({});

  // One applications fetch, grouped client-side per requisition for the pipeline chips.
  // Fail-soft: the list still renders without chips if applications cannot be loaded.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATIONS, {
          params: { page: 1, limit: 250 },
        });
        const rows = normalizePagedResponse(res.data).rows;
        const grouped = {};
        rows.forEach((app) => {
          if (!app.requisition_id) return;
          const stats = (grouped[app.requisition_id] ||= {
            total: 0,
            interviewed: 0,
            scorecardReady: 0,
          });
          stats.total += 1;
          const stage = app.stage || app.status;
          if (INTERVIEWED_STAGES.has(stage)) stats.interviewed += 1;
          if (SCORECARD_READY_STAGES.has(stage)) stats.scorecardReady += 1;
        });
        if (!cancelled) setPipelineByReq(grouped);
      } catch {
        // chips are an enhancement only
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITIONS, {
        params: pageParams({ page, search, status: statusFilter, sortBy, sortDir }),
      });
      const parsed = normalizePagedResponse(res.data);
      setRequisitions(parsed.rows);
      setMeta(parsed.meta);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load requisitions'));
    } finally {
      setLoading(false);
    }
  }, [page, search, sortBy, sortDir, statusFilter]);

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
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save requisition'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!globalThis.window.confirm('Delete this requisition?')) return;
    try {
      await interviewApiClient.delete(API_ENDPOINTS.INTERVIEW.REQUISITION(id));
      toast.success('Deleted');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to delete'));
    }
  };

  const renderRequisitionActions = (req, mnh) => {
    if (mnh) {
      return <span className="text-xs text-muted-foreground">Read-only</span>;
    }

    return (
      <>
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
      </>
    );
  };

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
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
        <select
          className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
        >
          <option value="">All statuses</option>
          {Object.keys(STATUS_COLORS).map((status) => (
            <option key={status} value={status}>
              {status.replace('_', ' ')}
            </option>
          ))}
        </select>
        <SortSelect
          value={sortBy}
          onChange={(value) => {
            setPage(1);
            setSortBy(value);
          }}
          options={[
            { value: 'created_at', label: 'Newest' },
            { value: 'title', label: 'Title' },
            { value: 'department', label: 'Department' },
            { value: 'status', label: 'Status' },
          ]}
        />
        <SortSelect
          value={sortDir}
          onChange={(value) => {
            setPage(1);
            setSortDir(value);
          }}
          options={[
            { value: 'desc', label: 'Desc' },
            { value: 'asc', label: 'Asc' },
          ]}
        />
      </div>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Screening pipeline</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading &&
              LOADING_ROWS.map((rowKey) => (
                <TableRow key={rowKey}>
                  {LOADING_CELLS.map((cellKey) => (
                    <TableCell key={cellKey}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {!loading && requisitions.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                  No requisitions found.
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              requisitions.length !== 0 &&
              requisitions.map((req) => {
                const mnh = isMNHRequisition(req);
                return (
                  <TableRow key={req.id} className="hover:bg-muted/40">
                    <TableCell className="font-medium">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link className="hover:underline" to={`/interview/requisitions/${req.id}`}>
                          {req.title}
                        </Link>
                        {mnh && (
                          <Badge
                            variant="outline"
                            className="border-blue-200 bg-blue-50 font-normal text-blue-700"
                          >
                            Synced from MyNextHire
                          </Badge>
                        )}
                      </div>
                      {mnh && req.external_id && (
                        <div className="mt-0.5 font-mono text-xs font-normal text-muted-foreground">
                          {req.external_id}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{req.department || '—'}</TableCell>
                    <TableCell>{req.location || '—'}</TableCell>
                    <TableCell>
                      <PipelineChips stats={pipelineByReq[req.id]} />
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[req.status] || 'bg-gray-100 text-gray-600'}`}
                      >
                        {req.status?.replace('_', ' ')}
                      </span>
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button asChild size="sm" variant="ghost">
                        <Link to={`/interview/requisitions/${req.id}`}>View</Link>
                      </Button>
                      {renderRequisitionActions(req, mnh)}
                    </TableCell>
                  </TableRow>
                );
              })}
          </TableBody>
        </Table>
        <PaginationFooter meta={meta} onPageChange={setPage} label="requisitions" />
      </div>

      <p className="text-xs text-muted-foreground">
        Requisitions synced from MyNextHire are read-only mirrors — create, edit and approvals
        happen in MyNextHire. Only finalized scorecards are pushed back. Manual requisitions remain
        editable here.
      </p>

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
