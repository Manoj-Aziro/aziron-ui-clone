import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Loader2, FileText } from 'lucide-react';
import PropTypes from 'prop-types';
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
import { apiErrorMessage } from './interviewErrors';
import { PaginationFooter, SortSelect, normalizePagedResponse, pageParams } from './listControls';

const STATUS_COLORS = {
  draft: 'bg-gray-100 text-gray-700',
  ready_for_interview: 'bg-blue-100 text-blue-800',
  scheduled: 'bg-purple-100 text-purple-800',
  interviewed: 'bg-yellow-100 text-yellow-800',
  scorecard_ready: 'bg-green-100 text-green-800',
  reviewed: 'bg-emerald-100 text-emerald-800',
  closed: 'bg-slate-100 text-slate-700',
};

const APPLICATION_SKELETON_ROWS = [
  'application-skeleton-row-1',
  'application-skeleton-row-2',
  'application-skeleton-row-3',
  'application-skeleton-row-4',
  'application-skeleton-row-5',
];

const APPLICATION_SKELETON_CELLS = [
  'candidate',
  'requisition',
  'status',
  'applied',
  'precheck',
  'actions',
];

const idPropType = PropTypes.oneOfType([PropTypes.string, PropTypes.number]);

function formatPrecheckToast(score) {
  if (score === null || score === undefined) {
    return 'Precheck refreshed';
  }

  return `Precheck score: ${score}`;
}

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

ApplicationForm.propTypes = {
  candidates: PropTypes.arrayOf(
    PropTypes.shape({
      email: PropTypes.string,
      id: idPropType.isRequired,
      name: PropTypes.string,
    })
  ).isRequired,
  onCancel: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  requisitions: PropTypes.arrayOf(
    PropTypes.shape({
      department: PropTypes.string,
      id: idPropType.isRequired,
      status: PropTypes.string,
      title: PropTypes.string,
    })
  ).isRequired,
  saving: PropTypes.bool.isRequired,
};

function Applications() {
  const [applications, setApplications] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25 });
  const [candidates, setCandidates] = useState([]);
  const [requisitions, setRequisitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actioning, setActioning] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [appRes, candRes, reqRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATIONS, {
          params: pageParams({ page, search, status: statusFilter, sortBy, sortDir }),
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATES, {
          params: { page: 1, limit: 200 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITIONS, {
          params: { page: 1, limit: 200 },
        }),
      ]);
      const parsed = normalizePagedResponse(appRes.data);
      setApplications(parsed.rows);
      setMeta(parsed.meta);
      setCandidates(candRes.data?.data || candRes.data || []);
      setRequisitions(reqRes.data?.data || reqRes.data || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load applications'));
    } finally {
      setLoading(false);
    }
  }, [page, search, sortBy, sortDir, statusFilter]);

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
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to submit application'));
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.APPLICATION(id), { status });
      toast.success('Status updated');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update status'));
    }
  };

  const runPrecheck = async (id) => {
    setActioning(`precheck:${id}`);
    try {
      const res = await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.APPLICATION_PRECHECK(id));
      const score = res.data?.score ?? res.data?.precheck_score;
      toast.success(formatPrecheckToast(score));
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to run precheck'));
    } finally {
      setActioning(null);
    }
  };

  const generatePlan = async (id) => {
    setActioning(`plan:${id}`);
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.APPLICATION_GENERATE_PLAN(id));
      toast.success('Interview plan generated');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to generate interview plan'));
    } finally {
      setActioning(null);
    }
  };

  let tableRows;
  if (loading) {
    tableRows = APPLICATION_SKELETON_ROWS.map((rowKey) => (
      <TableRow key={rowKey}>
        {APPLICATION_SKELETON_CELLS.map((cellKey) => (
          <TableCell key={`${rowKey}-${cellKey}`}>
            <Skeleton className="h-4 w-full" />
          </TableCell>
        ))}
      </TableRow>
    ));
  } else if (applications.length === 0) {
    tableRows = (
      <TableRow>
        <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
          No applications found.
        </TableCell>
      </TableRow>
    );
  } else {
    tableRows = applications.map((app) => {
      const cand = candidateMap[app.candidate_id];
      const req = requisitionMap[app.requisition_id];
      return (
        <TableRow key={app.id} className="hover:bg-muted/40">
          <TableCell className="font-medium">
            <Link className="hover:underline" to={`/interview/applications/${app.id}`}>
              {cand?.name || app.candidate_id}
            </Link>
          </TableCell>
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
          <TableCell>{app.precheck_score ?? '—'}</TableCell>
          <TableCell className="text-right space-x-1">
            <Button asChild size="sm" variant="ghost">
              <Link to={`/interview/applications/${app.id}`}>View</Link>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={actioning === `precheck:${app.id}`}
              onClick={() => runPrecheck(app.id)}
            >
              {actioning === `precheck:${app.id}` && (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              )}
              Precheck
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={actioning === `plan:${app.id}`}
              onClick={() => generatePlan(app.id)}
            >
              {actioning === `plan:${app.id}` && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
              Plan
            </Button>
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
    });
  }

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
          {Object.keys(STATUS_COLORS).map((s) => (
            <option key={s} value={s}>
              {s}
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
            { value: 'candidate', label: 'Candidate' },
            { value: 'requisition', label: 'Role' },
            { value: 'precheck_score', label: 'Precheck' },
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
              <TableHead>Candidate</TableHead>
              <TableHead>Requisition</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Applied</TableHead>
              <TableHead>Precheck</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>{tableRows}</TableBody>
        </Table>
        <PaginationFooter meta={meta} onPageChange={setPage} label="applications" />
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
