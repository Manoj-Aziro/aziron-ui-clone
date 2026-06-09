import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  DatabaseZap,
  Download,
  FileText,
  GitBranch,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { API_ENDPOINTS } from '@/constants';
import interviewApiClient from '@/lib/interviewApiClient';
import { apiErrorMessage } from './interviewErrors';

const EMPTY_DASHBOARD = {
  requisitions: 0,
  candidates: 0,
  applications: 0,
  sessions: 0,
  pending_scorecards: 0,
  finalized: 0,
  dimensions: {},
};

const number = (value) => Number(value ?? 0);
const mapValue = (map, key) => number(map?.[key]);
const isEmptyObject = (value) => !value || Object.keys(value).length === 0;

function formatLabel(value) {
  if (!value) return 'Unknown';
  return String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDateTime(value) {
  if (!value) return 'Not yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not yet';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusPill({ status, tone = 'neutral' }) {
  const tones = {
    good: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    warn: 'border-amber-200 bg-amber-50 text-amber-800',
    bad: 'border-red-200 bg-red-50 text-red-700',
    neutral: 'border-slate-200 bg-slate-50 text-slate-700',
    info: 'border-blue-200 bg-blue-50 text-blue-700',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${tones[tone] || tones.neutral}`}
    >
      {status}
    </span>
  );
}

function MetricCard({ icon: Icon, label, value, detail, to, tone = 'info' }) {
  const toneClass =
    {
      info: 'bg-blue-50 text-blue-700',
      purple: 'bg-violet-50 text-violet-700',
      amber: 'bg-amber-50 text-amber-700',
      green: 'bg-emerald-50 text-emerald-700',
      slate: 'bg-slate-100 text-slate-700',
    }[tone] || 'bg-blue-50 text-blue-700';

  const content = (
    <div className="rounded-lg border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${toneClass}`}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-foreground">{value}</p>
            {detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}
          </div>
        </div>
        {to && <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />}
      </div>
    </div>
  );

  return to ? <Link to={to}>{content}</Link> : content;
}

function DistributionList({ title, data, emptyText }) {
  const entries = Object.entries(data || {}).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, value]) => sum + number(value), 0);

  return (
    <section className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        <span className="text-sm text-muted-foreground">{total}</span>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {entries.map(([key, value]) => {
            const pct = total > 0 ? Math.round((number(value) / total) * 100) : 0;
            return (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium">{formatLabel(key)}</span>
                  <span className="text-muted-foreground">{value}</span>
                </div>
                <div className="h-2 rounded-full bg-muted">
                  <div className="h-2 rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function SourceMix({ sourceMix }) {
  const requisitions = sourceMix?.requisitions || {};
  const candidates = sourceMix?.candidates || {};
  const applications = sourceMix?.applications || {};
  const rows = [
    {
      label: 'Requisitions',
      mynexthire: mapValue(requisitions, 'mynexthire'),
      manual: mapValue(requisitions, 'manual'),
    },
    {
      label: 'Candidates',
      mynexthire: mapValue(candidates, 'mynexthire'),
      manual: mapValue(candidates, 'manual'),
    },
    {
      label: 'Applications',
      mynexthire: mapValue(applications, 'mynexthire'),
      manual: mapValue(applications, 'manual'),
    },
  ];

  return (
    <section className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Source Mix</h2>
        <StatusPill status="MNH vs Manual" tone="info" />
      </div>
      <div className="space-y-4">
        {rows.map((row) => {
          const total = row.mynexthire + row.manual;
          const pct = total > 0 ? Math.round((row.mynexthire / total) * 100) : 0;
          return (
            <div key={row.label} className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{row.label}</span>
                <span className="text-muted-foreground">
                  {row.mynexthire} MNH / {row.manual} manual
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100">
                <div className="h-2 rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function MyNextHirePanel({ dashboard, actioning, syncResult, onSync }) {
  const mnh = dashboard.dimensions?.mynexthire || {};
  const counts = mnh.current_counts || {};
  const connector = mnh.connector || {};
  const configured = Boolean(mnh.configured);
  const lastSync = mnh.latest_sync || {};
  const hasSync = !isEmptyObject(lastSync);
  const tone = configured ? 'good' : 'warn';

  return (
    <section className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <DatabaseZap className="h-5 w-5" /> MyNextHire Intake
            </h2>
            <StatusPill status={configured ? 'Ready to sync' : 'Needs App Connect'} tone={tone} />
            <StatusPill
              status={formatLabel(connector.settings?.config_source || 'app_connect')}
              tone="neutral"
            />
            <StatusPill
              status={formatLabel(connector.auth_type || 'client_headers')}
              tone="neutral"
            />
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Imported MNH data appears here after a successful connector sync. Configure MyNextHire
            in App Connect, then preview and sync the intake here.
          </p>
          {!configured && mnh.blocked_reason && (
            <div className="mt-3 flex max-w-4xl items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{mnh.blocked_reason}</span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/settings/integration?app=mynexthire">
              <ShieldCheck className="mr-2 h-4 w-4" /> App Connect
            </Link>
          </Button>
          <Button
            variant="outline"
            disabled={!configured || actioning === 'preview'}
            onClick={() => onSync(true)}
          >
            {actioning === 'preview' ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Preview Sync
          </Button>
          <Button disabled={!configured || actioning === 'sync'} onClick={() => onSync(false)}>
            {actioning === 'sync' ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            Sync MNH Data
          </Button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          icon={Briefcase}
          label="MNH Requisitions"
          value={number(counts.requisitions)}
          tone="green"
        />
        <MetricCard
          icon={Users}
          label="MNH Candidates"
          value={number(counts.candidates)}
          tone="green"
        />
        <MetricCard
          icon={FileText}
          label="MNH Applications"
          value={number(counts.applications)}
          tone="green"
        />
        <MetricCard
          icon={GitBranch}
          label="Last Sync"
          value={hasSync ? formatLabel(lastSync.status) : 'Not run'}
          detail={formatDateTime(lastSync.started_at)}
          tone="slate"
        />
        <MetricCard
          icon={ClipboardList}
          label="Last Imported"
          value={hasSync ? number(lastSync.applications_imported) : 0}
          detail="applications"
          tone="slate"
        />
      </div>

      {syncResult && (
        <div className="mt-4 rounded-lg border bg-muted/30 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span className="font-medium">
              {syncResult.dry_run ? 'Preview completed' : 'Sync completed'}
            </span>
            <span className="text-muted-foreground">
              read {number(syncResult.records_read)}, applications{' '}
              {number(syncResult.applications_imported)}, candidates{' '}
              {number(syncResult.candidates_imported)}, requisitions{' '}
              {number(syncResult.requisitions_imported)}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

function RecentImports({ rows }) {
  return (
    <section className="rounded-lg border bg-card shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="text-base font-semibold">Recent MNH Applications</h2>
        <Link
          className="text-sm font-medium text-blue-700 hover:underline"
          to="/interview/applications"
        >
          View all
        </Link>
      </div>
      {rows.length === 0 ? (
        <div className="px-5 py-8 text-sm text-muted-foreground">
          No MyNextHire applications are loaded yet. Connect MyNextHire in App Connect, run Preview
          Sync, then Sync MNH Data.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/40 text-left text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-medium">Candidate</th>
                <th className="px-5 py-3 font-medium">Requisition</th>
                <th className="px-5 py-3 font-medium">Stage</th>
                <th className="px-5 py-3 font-medium">MNH ID</th>
                <th className="px-5 py-3 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="px-5 py-3">
                    <Link
                      className="font-medium hover:underline"
                      to={`/interview/applications/${row.id}`}
                    >
                      {row.candidate_name || 'Unknown candidate'}
                    </Link>
                    <div className="text-xs text-muted-foreground">{row.candidate_email}</div>
                  </td>
                  <td className="px-5 py-3">{row.requisition_title || 'Unknown requisition'}</td>
                  <td className="px-5 py-3">
                    <StatusPill status={formatLabel(row.stage || row.status)} tone="info" />
                  </td>
                  <td className="px-5 py-3 font-mono text-xs">{row.external_id || '-'}</td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {formatDateTime(row.updated_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function InterviewDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const [syncResult, setSyncResult] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.DASHBOARD);
      setDashboard({ ...EMPTY_DASHBOARD, ...(res.data || {}) });
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load dashboard'));
      setDashboard(EMPTY_DASHBOARD);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSync = async (dryRun) => {
    const mode = dryRun ? 'preview' : 'sync';
    setActioning(mode);
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.ATS_SYNC('mynexthire'),
        dryRun ? { dry_run: true } : {}
      );
      setSyncResult(res.data);
      toast.success(dryRun ? 'MyNextHire preview completed' : 'MyNextHire sync completed');
      await load();
    } catch (error) {
      toast.error(
        apiErrorMessage(error, dryRun ? 'MyNextHire preview failed' : 'MyNextHire sync failed')
      );
    } finally {
      setActioning('');
    }
  };

  const data = dashboard || EMPTY_DASHBOARD;
  const dimensions = data.dimensions || {};
  const recentImports = dimensions.recent_mynexthire_applications || [];

  const metrics = useMemo(
    () => [
      {
        icon: Briefcase,
        label: 'All Requisitions',
        value: number(data.requisitions),
        detail: `${mapValue(dimensions.source_mix?.requisitions, 'mynexthire')} from MNH`,
        to: '/interview/requisitions',
        tone: 'info',
      },
      {
        icon: Users,
        label: 'All Candidates',
        value: number(data.candidates),
        detail: `${mapValue(dimensions.source_mix?.candidates, 'mynexthire')} from MNH`,
        to: '/interview/candidates',
        tone: 'green',
      },
      {
        icon: FileText,
        label: 'Applications',
        value: number(data.applications),
        detail: `${mapValue(dimensions.applications_by_stage, 'ready_for_interview')} ready`,
        to: '/interview/applications',
        tone: 'purple',
      },
      {
        icon: CalendarClock,
        label: 'Sessions',
        value: number(data.sessions),
        detail: `${mapValue(dimensions.sessions_by_status, 'scheduled')} scheduled`,
        to: '/interview/sessions',
        tone: 'amber',
      },
      {
        icon: ClipboardList,
        label: 'Pending Scorecards',
        value: number(data.pending_scorecards),
        detail: `${number(data.finalized)} finalized`,
        to: '/interview/scorecards',
        tone: 'slate',
      },
    ],
    [data, dimensions]
  );

  if (loading && !dashboard) {
    return (
      <section className="flex min-h-[360px] items-center justify-center px-4 py-6">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6 lg:px-8">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-3xl font-semibold text-foreground">
            <ClipboardList className="h-7 w-7" /> Talent Assurance
          </h1>
          <p className="text-muted-foreground">
            Monitor MyNextHire intake, candidate flow, interview readiness, and scorecard work.
          </p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          Refresh
        </Button>
      </header>

      <MyNextHirePanel
        dashboard={data}
        actioning={actioning}
        syncResult={syncResult}
        onSync={handleSync}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {metrics.map((metric) => (
          <MetricCard key={metric.label} {...metric} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <SourceMix sourceMix={dimensions.source_mix} />
        <DistributionList
          title="Application Stages"
          data={dimensions.applications_by_stage}
          emptyText="No applications loaded."
        />
        <DistributionList
          title="Session Consent"
          data={dimensions.sessions_by_consent}
          emptyText="No interview sessions loaded."
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(360px,1fr)]">
        <RecentImports rows={recentImports} />
        <DistributionList
          title="Session Status"
          data={dimensions.sessions_by_status}
          emptyText="No session activity yet."
        />
      </div>
    </section>
  );
}

export default InterviewDashboard;
