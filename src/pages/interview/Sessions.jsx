import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Loader2,
  CalendarClock,
  Play,
  CheckCircle,
  XCircle,
  UploadCloud,
  ClipboardCheck,
  Video,
  ShieldCheck,
  MonitorPlay,
} from 'lucide-react';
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
import { apiErrorMessage } from './interviewErrors';
import { PaginationFooter, SortSelect, normalizePagedResponse, pageParams } from './listControls';

const STATUS_COLORS = {
  scheduled: 'bg-blue-100 text-blue-800',
  in_progress: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-700',
};

const CONSENT_COLORS = {
  granted: 'bg-green-100 text-green-800',
  denied: 'bg-red-100 text-red-700',
  revoked: 'bg-red-100 text-red-700',
  pending: 'bg-amber-100 text-amber-800',
};

const TRANSCRIPT_COLORS = {
  available: 'bg-green-100 text-green-800',
  pending: 'bg-amber-100 text-amber-800',
  missing: 'bg-gray-100 text-gray-700',
  purged: 'bg-gray-100 text-gray-700',
};

const INTERVIEW_TYPES = ['technical', 'behavioral', 'cultural_fit', 'system_design', 'hr'];

const humanize = (value) => String(value || '').replaceAll('_', ' ');

function openTeamsMeeting(joinUrl) {
  const url = String(joinUrl || '').trim();
  if (!url) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

function SessionForm({ applications, plans, candidates, requisitions, onSave, onCancel, saving }) {
  const [form, setForm] = useState({
    application_id: '',
    plan_id: '',
    interview_type: 'technical',
    scheduled_at: '',
    duration_minutes: 60,
    timezone: 'Asia/Kolkata',
    organizer_email: '',
    panelist_emails: '',
    observer_emails: '',
    notes: '',
  });
  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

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
        <div className="space-y-1">
          <Label>Duration (minutes)</Label>
          <Input
            type="number"
            min="15"
            step="15"
            value={form.duration_minutes}
            onChange={(e) => set('duration_minutes', e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label>Timezone</Label>
          <Input value={form.timezone} onChange={(e) => set('timezone', e.target.value)} />
        </div>
        <div className="space-y-1 col-span-2">
          <Label>Organizer Email</Label>
          <Input
            value={form.organizer_email}
            onChange={(e) => set('organizer_email', e.target.value)}
            placeholder="recruiter@example.com"
          />
        </div>
        <div className="space-y-1 col-span-2">
          <Label>Panelist Emails</Label>
          <Input
            value={form.panelist_emails}
            onChange={(e) => set('panelist_emails', e.target.value)}
            placeholder="panelist1@example.com, panelist2@example.com"
          />
        </div>
        <div className="space-y-1 col-span-2">
          <Label>Observer Emails</Label>
          <Input
            value={form.observer_emails}
            onChange={(e) => set('observer_emails', e.target.value)}
            placeholder="observer@example.com"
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
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25 });
  const [applications, setApplications] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [requisitions, setRequisitions] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('scheduled_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actioning, setActioning] = useState(null);
  const [transcriptTarget, setTranscriptTarget] = useState(null);
  const transcriptInputRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sessRes, appRes, candRes, reqRes, planRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSIONS, {
          params: pageParams({ page, search, status: statusFilter, sortBy, sortDir }),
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
      const parsed = normalizePagedResponse(sessRes.data);
      setSessions(parsed.rows);
      setMeta(parsed.meta);
      setApplications(appRes.data?.data || appRes.data || []);
      setCandidates(candRes.data?.data || candRes.data || []);
      setRequisitions(reqRes.data?.data || reqRes.data || []);
      setPlans(planRes.data?.data || planRes.data || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load sessions'));
    } finally {
      setLoading(false);
    }
  }, [page, search, sortBy, sortDir, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const appMap = Object.fromEntries(applications.map((a) => [a.id, a]));
  const candidateMap = Object.fromEntries(candidates.map((c) => [c.id, c]));
  const reqMap = Object.fromEntries(requisitions.map((r) => [r.id, r]));
  const liveSessions = sessions.filter((s) => s.status === 'in_progress');

  const handleSave = async (form) => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        plan_id: form.plan_id || undefined,
        duration_minutes: Number(form.duration_minutes) || 60,
        panelist_emails: form.panelist_emails,
        observer_emails: form.observer_emails,
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : undefined,
      };
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSIONS, payload);
      toast.success('Session scheduled');
      setDialogOpen(false);
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to schedule session'));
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
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setActioning(null);
    }
  };

  const startSession = async (session) => {
    const meetingOpened = openTeamsMeeting(session.teams_join_url || session.join_url);
    setActioning(session.id);
    try {
      const res = await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.SESSION_START(session.id));
      const joinUrl =
        res.data?.teams_join_url ||
        res.data?.join_url ||
        session.teams_join_url ||
        session.join_url;
      if (!meetingOpened && !openTeamsMeeting(joinUrl)) {
        toast.info('Session started. No Teams join URL is stored yet.');
      } else {
        toast.success('Session started and Teams opened');
      }
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to start session'));
    } finally {
      setActioning(null);
    }
  };

  const scheduleTeams = async (id) => {
    const joinUrl = window.prompt(
      'Paste an existing Teams join URL, or leave blank to let Microsoft Graph create and send the invite when configured.'
    );
    setActioning(id);
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_SCHEDULE_TEAMS(id),
        { join_url: joinUrl || '' }
      );
      const status = res.data?.teams_status || res.data?.status;
      if (
        res.status === 202 ||
        (status && !['graph_created', 'manual_setup_required'].includes(status))
      ) {
        toast.info(
          apiErrorMessage({ response: { data: res.data } }, 'Teams scheduling needs configuration')
        );
      } else {
        toast.success(
          status === 'graph_created' ? 'Teams calendar invite sent' : 'Teams details updated'
        );
      }
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update Teams details'));
    } finally {
      setActioning(null);
    }
  };

  const captureConsent = async (id) => {
    const notes = window.prompt('Consent notes or reference (optional):') || '';
    setActioning(id);
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSION_CONSENT(id), {
        consent_status: 'granted',
        method: 'manual',
        notes,
      });
      toast.success('Consent captured');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to capture consent'));
    } finally {
      setActioning(null);
    }
  };

  const chooseTranscript = (sessionId) => {
    setTranscriptTarget(sessionId);
    transcriptInputRef.current?.click();
  };

  const handleTranscriptUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !transcriptTarget) return;

    const formData = new FormData();
    formData.append('file', file);

    setActioning(transcriptTarget);
    try {
      await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_TRANSCRIPT_UPLOAD(transcriptTarget),
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        }
      );
      toast.success('Transcript uploaded');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to upload transcript'));
    } finally {
      setActioning(null);
      setTranscriptTarget(null);
    }
  };

  const generateScorecard = async (sessionId) => {
    setActioning(sessionId);
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSION_GENERATE_EVALUATION(sessionId));
      toast.success('Scorecard generated');
      load();
    } catch (error) {
      toast.error(
        apiErrorMessage(error, 'Failed to generate scorecard. Upload a transcript first.')
      );
    } finally {
      setActioning(null);
    }
  };

  const completeInterview = async (sessionId) => {
    setActioning(sessionId);
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_COMPLETE_INTERVIEW(sessionId),
        {}
      );
      if (res.data?.status === 'scorecard_ready') {
        toast.success('Interview completed and scorecard ready');
      } else {
        toast.info(res.data?.message || humanize(res.data?.status));
      }
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to complete interview workflow'));
    } finally {
      setActioning(null);
    }
  };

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
              {s.replace('_', ' ')}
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
            { value: 'scheduled_at', label: 'Scheduled' },
            { value: 'created_at', label: 'Created' },
            { value: 'status', label: 'Status' },
            { value: 'consent_status', label: 'Consent' },
            { value: 'transcript_status', label: 'Transcript' },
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

      {!loading && liveSessions.length > 0 && (
        <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 shadow-sm">
          {liveSessions.map((s) => {
            const app = appMap[s.application_id];
            const cand = app ? candidateMap[app.candidate_id] : null;
            const req = app ? reqMap[app.requisition_id] : null;
            return (
              <div key={s.id} className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                  LIVE
                </span>
                <span className="text-sm font-medium">
                  {cand?.name || 'Candidate'}
                  <span className="text-muted-foreground"> · {req?.title || 'Requisition'}</span>
                </span>
                <Button
                  size="sm"
                  className="ml-auto"
                  onClick={() => navigate(`/interview/sessions/${s.id}/monitor`)}
                >
                  <MonitorPlay className="mr-1 h-3 w-3" /> Monitor live
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-lg border bg-card shadow-sm">
        <input
          ref={transcriptInputRef}
          type="file"
          accept=".txt,.vtt,.srt,.md"
          className="hidden"
          onChange={handleTranscriptUpload}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Candidate</TableHead>
              <TableHead>Requisition</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Scheduled</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Consent</TableHead>
              <TableHead>Transcript</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 8 }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : sessions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                  No sessions found.
                </TableCell>
              </TableRow>
            ) : (
              sessions.map((s) => {
                const app = appMap[s.application_id];
                const cand = app ? candidateMap[app.candidate_id] : null;
                const req = app ? reqMap[app.requisition_id] : null;
                const isActioning = actioning === s.id;
                return (
                  <TableRow key={s.id} className="hover:bg-muted/40">
                    <TableCell className="font-medium">
                      <Link className="hover:underline" to={`/interview/sessions/${s.id}`}>
                        {cand?.name || '—'}
                      </Link>
                    </TableCell>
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
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${CONSENT_COLORS[s.consent_status] || 'bg-gray-100 text-gray-600'}`}
                      >
                        {humanize(s.consent_status) || 'pending'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TRANSCRIPT_COLORS[s.transcript_status] || 'bg-gray-100 text-gray-600'}`}
                      >
                        {humanize(s.transcript_status) || 'pending'}
                      </span>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button asChild size="sm" variant="ghost">
                        <Link to={`/interview/sessions/${s.id}`}>View</Link>
                      </Button>
                      {s.status === 'scheduled' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-yellow-700 border-yellow-300"
                          disabled={isActioning}
                          onClick={() => startSession(s)}
                        >
                          {isActioning ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3 mr-1" />
                          )}
                          Start
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isActioning}
                        onClick={() => scheduleTeams(s.id)}
                      >
                        <Video className="h-3 w-3 mr-1" />
                        Teams
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isActioning || s.consent_status === 'granted'}
                        onClick={() => captureConsent(s.id)}
                      >
                        <ShieldCheck className="h-3 w-3 mr-1" />
                        Consent
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isActioning || s.consent_status !== 'granted'}
                        onClick={() => chooseTranscript(s.id)}
                      >
                        <UploadCloud className="h-3 w-3 mr-1" />
                        Transcript
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={
                          isActioning ||
                          s.consent_status !== 'granted' ||
                          s.transcript_status !== 'available'
                        }
                        onClick={() => generateScorecard(s.id)}
                      >
                        <ClipboardCheck className="h-3 w-3 mr-1" />
                        Scorecard
                      </Button>
                      {s.status === 'in_progress' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(`/interview/sessions/${s.id}/monitor`)}
                        >
                          <MonitorPlay className="h-3 w-3 mr-1" />
                          Monitor
                        </Button>
                      )}
                      {s.status === 'in_progress' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-green-700 border-green-300"
                          disabled={isActioning}
                          onClick={() => completeInterview(s.id)}
                        >
                          {isActioning ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle className="h-3 w-3 mr-1" />
                          )}
                          Finish
                        </Button>
                      )}
                      {s.status === 'completed' && s.scorecard_status !== 'ready' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-green-700 border-green-300"
                          disabled={isActioning}
                          onClick={() => completeInterview(s.id)}
                        >
                          {isActioning ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle className="h-3 w-3 mr-1" />
                          )}
                          Finish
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
        <PaginationFooter meta={meta} onPageChange={setPage} label="sessions" />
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
