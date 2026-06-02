import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Loader2, FileText } from 'lucide-react';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

const STATUS_COLORS = {
  applied: 'bg-blue-100 text-blue-800',
  screening: 'bg-yellow-100 text-yellow-800',
  interviewing: 'bg-purple-100 text-purple-800',
  offer: 'bg-green-100 text-green-800',
  hired: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  withdrawn: 'bg-gray-100 text-gray-600',
};

function ApplicationForm({ candidates, requisitions, onSave, onCancel, saving }) {
  const [form, setForm] = useState({ candidate_id: '', requisition_id: '' });
  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Label>Candidate *</Label>
        <select
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
          value={form.candidate_id}
          onChange={(e) => set('candidate_id', e.target.value)}
        >
          <option value="">Select candidate...</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.email})
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <Label>Requisition *</Label>
        <select
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
          value={form.requisition_id}
          onChange={(e) => set('requisition_id', e.target.value)}
        >
          <option value="">Select requisition...</option>
          {requisitions
            .filter((r) => r.status === 'open')
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} ({r.department || 'N/A'})
              </option>
            ))}
        </select>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          onClick={() => onSave(form)}
          disabled={saving || !form.candidate_id || !form.requisition_id}
        >
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Submit Application
        </Button>
      </DialogFooter>
    </div>
  );
}

function Applications() {
  const [applications, setApplications] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [requisitions, setRequisitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [appRes, candRes, reqRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATIONS, {
          params: { page: 1, limit: 100 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATES, {
          params: { page: 1, limit: 200 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITIONS, {
          params: { page: 1, limit: 200 },
        }),
      ]);
      setApplications(appRes.data?.data || appRes.data || []);
      setCandidates(candRes.data?.data || candRes.data || []);
      setRequisitions(reqRes.data?.data || reqRes.data || []);
    } catch {
      toast.error('Failed to load applications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const candidateMap = Object.fromEntries(candidates.map((c) => [c.id, c]));
  const requisitionMap = Object.fromEntries(requisitions.map((r) => [r.id, r]));

  const handleSave = async (form) => {
    setSaving(true);
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.APPLICATIONS, form);
      toast.success('Application submitted');
      setDialogOpen(false);
      load();
    } catch {
      toast.error('Failed to submit application');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.APPLICATION(id), { status });
      toast.success('Status updated');
      load();
    } catch {
      toast.error('Failed to update status');
    }
  };

  const filtered = applications.filter((a) => {
    const cand = candidateMap[a.candidate_id];
    const req = requisitionMap[a.requisition_id];
    const matchSearch =
      !search ||
      cand?.name?.toLowerCase().includes(search.toLowerCase()) ||
      req?.title?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || a.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground flex items-center gap-2">
            <FileText className="h-7 w-7" /> Applications
          </h1>
          <p className="text-muted-foreground mt-1">
            Track candidate applications across requisitions
          </p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> New Application
        </Button>
      </header>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by candidate or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          {Object.keys(STATUS_COLORS).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Candidate</TableHead>
              <TableHead>Requisition</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Applied</TableHead>
              <TableHead className="text-right">Update Status</TableHead>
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
                  No applications found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((app) => {
                const cand = candidateMap[app.candidate_id];
                const req = requisitionMap[app.requisition_id];
                return (
                  <TableRow key={app.id} className="hover:bg-muted/40">
                    <TableCell className="font-medium">{cand?.name || app.candidate_id}</TableCell>
                    <TableCell>{req?.title || app.requisition_id}</TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[app.status] || 'bg-gray-100 text-gray-600'}`}
                      >
                        {app.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {app.created_at ? new Date(app.created_at).toLocaleDateString() : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <select
                        className="h-8 rounded-md border border-input bg-transparent px-2 py-0 text-xs"
                        value={app.status}
                        onChange={(e) => updateStatus(app.id, e.target.value)}
                      >
                        {Object.keys(STATUS_COLORS).map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New Application</DialogTitle>
          </DialogHeader>
          <ApplicationForm
            candidates={candidates}
            requisitions={requisitions}
            onSave={handleSave}
            onCancel={() => setDialogOpen(false)}
            saving={saving}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default Applications;
