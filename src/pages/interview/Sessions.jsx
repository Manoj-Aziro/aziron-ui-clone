import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Loader2, CalendarClock, Play, CheckCircle, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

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
import { Badge } from '@/components/ui/badge';

const STATUS_COLORS = {
  scheduled: 'bg-blue-100 text-blue-800',
  in_progress: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-700',
};

const INTERVIEW_TYPES = ['technical', 'behavioral', 'cultural_fit', 'system_design', 'hr'];

function SessionForm({ applications, plans, candidates, requisitions, onSave, onCancel, saving }) {
  const [form, setForm] = useState({
    application_id: '',
    plan_id: '',
    interview_type: 'technical',
    scheduled_at: '',
    notes: '',
  });
  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const appMap = Object.fromEntries(applications.map((a) => [a.id, a]));
  const candidateMap = Object.fromEntries(candidates.map((c) => [c.id, c]));
  const reqMap = Object.fromEntries(requisitions.map((r) => [r.id, r]));

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Label>Application *</Label>
        <select
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
          value={form.application_id}
          onChange={(e) => set('application_id', e.target.value)}
        >
          <option value="">Select application...</option>
          {applications.map((a) => {
            const cand = candidateMap[a.candidate_id];
            const req = reqMap[a.requisition_id];
            return (
              <option key={a.id} value={a.id}>
                {cand?.name || 'Unknown'} → {req?.title || 'Unknown'} ({a.status})
              </option>
            );
          })}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label>Interview Type *</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            value={form.interview_type}
            onChange={(e) => set('interview_type', e.target.value)}
          >
            {INTERVIEW_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label>Interview Plan (optional)</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            value={form.plan_id}
            onChange={(e) => set('plan_id', e.target.value)}
          >
            <option value="">None</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1 col-span-2">
          <Label>Scheduled At *</Label>
          <Input
            type="datetime-local"
            value={form.scheduled_at}
            onChange={(e) => set('scheduled_at', e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label>Notes</Label>
        <textarea
          className="flex min-h-[60px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm resize-none"
          value={form.notes}
          onChange={(e) => set('notes', e.target.value)}
          placeholder="Optional notes..."
        />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          onClick={() => onSave(form)}
          disabled={saving || !form.application_id || !form.scheduled_at}
        >
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Schedule
        </Button>
      </DialogFooter>
    </div>
  );
}

function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [applications, setApplications] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [requisitions, setRequisitions] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actioning, setActioning] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sessRes, appRes, candRes, reqRes, planRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSIONS, {
          params: { page: 1, limit: 100 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATIONS, {
          params: { page: 1, limit: 200 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATES, {
          params: { page: 1, limit: 200 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITIONS, {
          params: { page: 1, limit: 200 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.PLANS, { params: { page: 1, limit: 200 } }),
      ]);
      setSessions(sessRes.data?.data || sessRes.data || []);
      setApplications(appRes.data?.data || appRes.data || []);
      setCandidates(candRes.data?.data || candRes.data || []);
      setRequisitions(reqRes.data?.data || reqRes.data || []);
      setPlans(planRes.data?.data || planRes.data || []);
    } catch {
      toast.error('Failed to load sessions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const appMap = Object.fromEntries(applications.map((a) => [a.id, a]));
  const candidateMap = Object.fromEntries(candidates.map((c) => [c.id, c]));
  const reqMap = Object.fromEntries(requisitions.map((r) => [r.id, r]));

  const handleSave = async (form) => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        plan_id: form.plan_id || undefined,
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : undefined,
      };
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSIONS, payload);
      toast.success('Session scheduled');
      setDialogOpen(false);
      load();
    } catch {
      toast.error('Failed to schedule session');
    } finally {
      setSaving(false);
    }
  };

  const action = async (id, endpoint, successMsg) => {
    setActioning(id);
    try {
      await interviewApiClient.put(endpoint);
      toast.success(successMsg);
      load();
    } catch {
      toast.error('Action failed');
    } finally {
      setActioning(null);
    }
  };

  const filtered = sessions.filter((s) => {
    const app = appMap[s.application_id];
    const cand = app ? candidateMap[app.candidate_id] : null;
    const req = app ? reqMap[app.requisition_id] : null;
    const matchSearch =
      !search ||
      cand?.name?.toLowerCase().includes(search.toLowerCase()) ||
      req?.title?.toLowerCase().includes(search.toLowerCase()) ||
      s.interview_type?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || s.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground flex items-center gap-2">
            <CalendarClock className="h-7 w-7" /> Interview Sessions
          </h1>
          <p className="text-muted-foreground mt-1">Schedule and manage interview sessions</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> Schedule Session
        </Button>
      </header>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search candidate, role, type..."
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
              {s.replace('_', ' ')}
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
              <TableHead>Type</TableHead>
              <TableHead>Scheduled</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 6 }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                  No sessions found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((s) => {
                const app = appMap[s.application_id];
                const cand = app ? candidateMap[app.candidate_id] : null;
                const req = app ? reqMap[app.requisition_id] : null;
                const isActioning = actioning === s.id;
                return (
                  <TableRow key={s.id} className="hover:bg-muted/40">
                    <TableCell className="font-medium">{cand?.name || '—'}</TableCell>
                    <TableCell>{req?.title || '—'}</TableCell>
                    <TableCell className="text-sm">{s.interview_type?.replace('_', ' ')}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {s.scheduled_at
                        ? format(new Date(s.scheduled_at), 'dd MMM yyyy, HH:mm')
                        : '—'}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[s.status] || 'bg-gray-100 text-gray-600'}`}
                      >
                        {s.status?.replace('_', ' ')}
                      </span>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      {s.status === 'scheduled' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-yellow-700 border-yellow-300"
                          disabled={isActioning}
                          onClick={() =>
                            action(
                              s.id,
                              API_ENDPOINTS.INTERVIEW.SESSION_START(s.id),
                              'Session started'
                            )
                          }
                        >
                          {isActioning ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3 mr-1" />
                          )}
                          Start
                        </Button>
                      )}
                      {s.status === 'in_progress' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-green-700 border-green-300"
                          disabled={isActioning}
                          onClick={() =>
                            action(
                              s.id,
                              API_ENDPOINTS.INTERVIEW.SESSION_COMPLETE(s.id),
                              'Session completed'
                            )
                          }
                        >
                          {isActioning ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle className="h-3 w-3 mr-1" />
                          )}
                          Complete
                        </Button>
                      )}
                      {(s.status === 'scheduled' || s.status === 'in_progress') && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={isActioning}
                          onClick={() =>
                            action(
                              s.id,
                              API_ENDPOINTS.INTERVIEW.SESSION_CANCEL(s.id),
                              'Session cancelled'
                            )
                          }
                        >
                          {isActioning ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <XCircle className="h-3 w-3 mr-1" />
                          )}
                          Cancel
                        </Button>
                      )}
                      {(s.status === 'completed' || s.status === 'cancelled') && (
                        <span className="text-xs text-muted-foreground italic">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Schedule Interview Session</DialogTitle>
          </DialogHeader>
          <SessionForm
            applications={applications}
            plans={plans}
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

export default Sessions;
