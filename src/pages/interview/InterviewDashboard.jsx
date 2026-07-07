import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  DatabaseZap,
  Download,
  Eye,
  FileText,
  FileWarning,
  GitBranch,
  Inbox,
  ListChecks,
  Loader2,
  Radio,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { API_ENDPOINTS } from '@/constants';
import interviewApiClient from '@/lib/interviewApiClient';
import { apiErrorMessage } from './interviewErrors';
import { normalizePagedResponse } from './listControls';

const EMPTY_DASHBOARD = {
  requisitions: 0,
  candidates: 0,
  applications: 0,
  sessions: 0,
  pending_scorecards: 0,
  finalized: 0,
  dimensions: {},
};

// Application stages that mean the candidate cleared the AI precheck.
const PRECHECK_PASSED_STAGES = [
  'ready_for_interview',
  'scheduled',
  'interviewed',
  'scorecard_ready',
  'reviewed',
];

const EMPTY_OPS = {
  sessions: [],
  evaluations: [],
  applications: [],
  candidates: [],
  requisitions: [],
  auditEvents: null,
  totals: {},
  loaded: false,
};

const number = (value) => Number(value ?? 0);
const mapValue = (map, key) => number(map?.[key]);
const isEmptyObject = (value) => !value || Object.keys(value).length === 0;
const sourceMixPropType = PropTypes.shape({
  requisitions: PropTypes.object,
  candidates: PropTypes.object,
  applications: PropTypes.object,
});
const syncResultPropType = PropTypes.shape({
  dry_run: PropTypes.bool,
  records_read: PropTypes.number,
  applications_imported: PropTypes.number,
  candidates_imported: PropTypes.number,
  requisitions_imported: PropTypes.number,
});
const dashboardPropType = PropTypes.shape({
  dimensions: PropTypes.shape({
    mynexthire: PropTypes.shape({
      configured: PropTypes.bool,
      blocked_reason: PropTypes.string,
      current_counts: PropTypes.object,
      latest_sync: PropTypes.object,
      connector: PropTypes.shape({
        auth_type: PropTypes.string,
        settings: PropTypes.shape({
          config_source: PropTypes.string,
        }),
      }),
    }),
  }),
});
const recentImportRowPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  candidate_name: PropTypes.string,
  candidate_email: PropTypes.string,
  requisition_title: PropTypes.string,
  stage: PropTypes.string,
  status: PropTypes.string,
  external_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  updated_at: PropTypes.string,
});
const screeningPropType = PropTypes.shape({
  applicationsTotal: PropTypes.number,
  precheckPassed: PropTypes.number,
  interviewsDone: PropTypes.number,
  finalized: PropTypes.number,
  pushedToMNH: PropTypes.number,
});
const applicationLookupPropType = PropTypes.objectOf(
  PropTypes.shape({
    candidate_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    requisition_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  })
);
const candidateLookupPropType = PropTypes.objectOf(
  PropTypes.shape({
    name: PropTypes.string,
  })
);
const requisitionLookupPropType = PropTypes.objectOf(
  PropTypes.shape({
    title: PropTypes.string,
  })
);
const liveSessionPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  application_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  session_type: PropTypes.string,
});
const reviewQueuePropType = PropTypes.shape({
  pending: PropTypes.number,
  reviewed: PropTypes.number,
  finalized: PropTypes.number,
  oldestPendingDays: PropTypes.number,
});
const attentionItemPropType = PropTypes.shape({
  title: PropTypes.string,
  detail: PropTypes.node,
  tone: PropTypes.string,
  to: PropTypes.string,
  linkLabel: PropTypes.node,
});

function formatLabel(value) {
  if (!value) return 'Unknown';
  return String(value)
    .replaceAll('_', ' ')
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
StatusPill.propTypes = {
  status: PropTypes.node,
  tone: PropTypes.string,
};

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
MetricCard.propTypes = {
  icon: PropTypes.elementType,
  label: PropTypes.node,
  value: PropTypes.node,
  detail: PropTypes.node,
  to: PropTypes.string,
  tone: PropTypes.string,
};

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
DistributionList.propTypes = {
  title: PropTypes.node,
  data: PropTypes.object,
  emptyText: PropTypes.node,
};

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
SourceMix.propTypes = {
  sourceMix: sourceMixPropType,
};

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
MyNextHirePanel.propTypes = {
  dashboard: dashboardPropType,
  actioning: PropTypes.string,
  syncResult: syncResultPropType,
  onSync: PropTypes.func,
};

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
RecentImports.propTypes = {
  rows: PropTypes.arrayOf(recentImportRowPropType),
};

function FunnelRow({ label, value, total, note }) {
  const numeric = Number.isFinite(Number(value)) && value !== null ? number(value) : null;
  const pct = numeric === null || total <= 0 ? 0 : Math.round((numeric / total) * 100);
  const width = numeric === null || numeric === 0 ? 0 : Math.max(8, pct);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          {numeric === null ? '—' : numeric}
          {numeric !== null && total > 0 && <span className="ml-2 font-mono text-xs">{pct}%</span>}
        </span>
      </div>
      <div className="h-5 rounded-md bg-muted">
        <div
          className="flex h-5 items-center rounded-md bg-gradient-to-r from-blue-600 to-violet-600 px-2 text-xs font-semibold text-white"
          style={{ width: `${width}%` }}
        />
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
FunnelRow.propTypes = {
  label: PropTypes.node,
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  total: PropTypes.number,
  note: PropTypes.node,
};

function ScreeningFunnelCard({ screening }) {
  const { applicationsTotal, precheckPassed, interviewsDone, finalized, pushedToMNH } = screening;
  return (
    <section className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ListChecks className="h-4 w-4" /> Screening Funnel
        </h2>
        <Link
          className="text-sm font-medium text-blue-700 hover:underline"
          to="/interview/requisitions"
        >
          View requisitions
        </Link>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        MNH applications in, finalized scorecards pushed back. Steps are derived live from synced
        records.
      </p>
      {applicationsTotal === 0 ? (
        <div className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
          No applications synced yet. Run a MyNextHire sync to populate the screening funnel.
        </div>
      ) : (
        <div className="space-y-4">
          <FunnelRow
            label="Applications (MNH)"
            value={applicationsTotal}
            total={applicationsTotal}
          />
          <FunnelRow
            label="Precheck passed"
            value={precheckPassed}
            total={applicationsTotal}
            note="Derived: applications at stage ready-for-interview or later"
          />
          <FunnelRow
            label="Interviews done"
            value={interviewsDone}
            total={applicationsTotal}
            note="Completed interview sessions"
          />
          <FunnelRow label="Scorecards finalized" value={finalized} total={applicationsTotal} />
          <FunnelRow
            label="Pushed to MNH"
            value={pushedToMNH}
            total={applicationsTotal}
            note={
              pushedToMNH === null
                ? 'Derived from ATS push audit events — audit access required'
                : 'Derived: scorecard push events in the audit log'
            }
          />
        </div>
      )}
    </section>
  );
}
ScreeningFunnelCard.propTypes = {
  screening: screeningPropType,
};

function LiveNowStrip({ liveSessions, applicationById, candidateById, requisitionById }) {
  if (liveSessions.length === 0) return null;
  return (
    <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-emerald-700">
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          {liveSessions.length} interview{liveSessions.length > 1 ? 's' : ''} live now
        </span>
        <div className="flex flex-1 flex-col gap-2">
          {liveSessions.slice(0, 3).map((session) => {
            const app = applicationById[session.application_id];
            const candidate = candidateById[app?.candidate_id];
            const requisition = requisitionById[app?.requisition_id];
            return (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm text-emerald-900"
              >
                <span>
                  <span className="font-semibold">{candidate?.name || 'Candidate'}</span>
                  {requisition?.title ? ` · ${requisition.title}` : ''}
                  {session.session_type ? ` · ${formatLabel(session.session_type)}` : ''}
                </span>
                <span className="flex gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link to={`/interview/sessions/${session.id}`}>Session</Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link to={`/interview/sessions/${session.id}/monitor`}>
                      <Eye className="mr-2 h-4 w-4" /> Monitor live
                    </Link>
                  </Button>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
LiveNowStrip.propTypes = {
  liveSessions: PropTypes.arrayOf(liveSessionPropType),
  applicationById: applicationLookupPropType,
  candidateById: candidateLookupPropType,
  requisitionById: requisitionLookupPropType,
};

function ReviewQueueCard({ reviewQueue }) {
  const { pending, reviewed, finalized, oldestPendingDays } = reviewQueue;
  const total = pending + reviewed + finalized;
  if (total === 0) return null;
  const bar = (value, color) => (
    <div className="h-2 rounded-full bg-muted">
      <div
        className={`h-2 rounded-full ${color}`}
        style={{ width: `${total > 0 ? Math.round((value / total) * 100) : 0}%` }}
      />
    </div>
  );
  return (
    <section className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Inbox className="h-4 w-4" /> Review Queue
        </h2>
        <Link
          className="text-sm font-medium text-blue-700 hover:underline"
          to="/interview/scorecards"
        >
          Open review queue
        </Link>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">Human review due on AI scorecards</p>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold">{pending}</span>
        <span className="text-sm text-muted-foreground">awaiting human review</span>
      </div>
      {oldestPendingDays !== null && pending > 0 && (
        <p className="mt-1 flex items-center gap-1 text-xs text-amber-700">
          <Clock className="h-3.5 w-3.5" /> Oldest pending scorecard waiting{' '}
          {oldestPendingDays === 0 ? 'less than a day' : `${oldestPendingDays}d`}
        </p>
      )}
      <div className="mt-4 space-y-3 text-sm">
        <div className="space-y-1">
          <div className="flex justify-between">
            <span>Pending</span>
            <span className="text-muted-foreground">{pending}</span>
          </div>
          {bar(pending, 'bg-amber-500')}
        </div>
        <div className="space-y-1">
          <div className="flex justify-between">
            <span>Reviewed</span>
            <span className="text-muted-foreground">{reviewed}</span>
          </div>
          {bar(reviewed, 'bg-blue-600')}
        </div>
        <div className="space-y-1">
          <div className="flex justify-between">
            <span>Finalized</span>
            <span className="text-muted-foreground">{finalized}</span>
          </div>
          {bar(finalized, 'bg-emerald-600')}
        </div>
      </div>
      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        Policy: every AI scorecard requires human review before any decision is released.
      </p>
    </section>
  );
}
ReviewQueueCard.propTypes = {
  reviewQueue: reviewQueuePropType,
};

function NeedsAttentionCard({ items }) {
  if (items.length === 0) return null;
  const iconFor = {
    warn: <AlertTriangle className="h-4 w-4 text-amber-600" />,
    bad: <FileWarning className="h-4 w-4 text-red-600" />,
    info: <Clock className="h-4 w-4 text-blue-600" />,
  };
  return (
    <section className="rounded-lg border bg-card p-5 shadow-sm">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <AlertTriangle className="h-4 w-4" /> Needs Attention
      </h2>
      <p className="mb-3 mt-1 text-xs text-muted-foreground">
        Operational alerts across the screening pipeline
      </p>
      <div className="divide-y">
        {items.map((item) => (
          <div key={item.title} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
            <span className="mt-0.5 shrink-0">{iconFor[item.tone] || iconFor.info}</span>
            <div className="min-w-0">
              <div className="text-sm font-medium">{item.title}</div>
              {item.detail && <div className="text-xs text-muted-foreground">{item.detail}</div>}
              {item.to && (
                <Link
                  className="mt-1 inline-block text-xs font-medium text-blue-700 hover:underline"
                  to={item.to}
                >
                  {item.linkLabel || 'Review'}
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
NeedsAttentionCard.propTypes = {
  items: PropTypes.arrayOf(attentionItemPropType),
};

function InterviewDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const [syncResult, setSyncResult] = useState(null);
  const [ops, setOps] = useState(EMPTY_OPS);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.DASHBOARD);
      setDashboard({ ...EMPTY_DASHBOARD, ...res.data });
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load dashboard'));
      setDashboard(EMPTY_DASHBOARD);
    } finally {
      setLoading(false);
    }
  }, []);

  // Screening operations data (funnel, live sessions, review queue, alerts).
  // Fail-soft on purpose: each list degrades independently and cards hide when empty.
  const loadOps = useCallback(async () => {
    const listParams = { params: { page: 1, limit: 250 } };
    const [sessionsRes, evaluationsRes, applicationsRes, candidatesRes, requisitionsRes, auditRes] =
      await Promise.allSettled([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSIONS, listParams),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.EVALUATIONS, listParams),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATIONS, listParams),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATES, listParams),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITIONS, listParams),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.AUDIT),
      ]);
    const pick = (settled) =>
      settled.status === 'fulfilled' ? normalizePagedResponse(settled.value.data) : null;
    const sessions = pick(sessionsRes);
    const evaluations = pick(evaluationsRes);
    const applications = pick(applicationsRes);
    const candidates = pick(candidatesRes);
    const requisitions = pick(requisitionsRes);
    const audit = pick(auditRes);
    setOps({
      sessions: sessions?.rows || [],
      evaluations: evaluations?.rows || [],
      applications: applications?.rows || [],
      candidates: candidates?.rows || [],
      requisitions: requisitions?.rows || [],
      auditEvents: audit ? audit.rows : null,
      totals: {
        sessions: sessions?.meta.total ?? 0,
        evaluations: evaluations?.meta.total ?? 0,
        applications: applications?.meta.total ?? 0,
        candidates: candidates?.meta.total ?? 0,
        requisitions: requisitions?.meta.total ?? 0,
      },
      loaded: true,
    });
  }, []);

  useEffect(() => {
    load();
    loadOps();
  }, [load, loadOps]);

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
      await Promise.all([load(), loadOps()]);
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

  const applicationById = useMemo(
    () => Object.fromEntries(ops.applications.map((app) => [app.id, app])),
    [ops.applications]
  );
  const candidateById = useMemo(
    () => Object.fromEntries(ops.candidates.map((candidate) => [candidate.id, candidate])),
    [ops.candidates]
  );
  const requisitionById = useMemo(
    () => Object.fromEntries(ops.requisitions.map((requisition) => [requisition.id, requisition])),
    [ops.requisitions]
  );

  const liveSessions = useMemo(
    () => ops.sessions.filter((session) => session.status === 'in_progress'),
    [ops.sessions]
  );

  const screening = useMemo(() => {
    const byStage = dimensions.applications_by_stage || {};
    const appStage = (app) => app.stage || app.status;
    const applicationsTotal = number(data.applications) || ops.totals.applications || 0;
    const precheckPassed = !isEmptyObject(byStage)
      ? PRECHECK_PASSED_STAGES.reduce((sum, stage) => sum + mapValue(byStage, stage), 0)
      : ops.applications.filter((app) => PRECHECK_PASSED_STAGES.includes(appStage(app))).length;
    const sessionsByStatus = dimensions.sessions_by_status || {};
    const interviewsDone = !isEmptyObject(sessionsByStatus)
      ? mapValue(sessionsByStatus, 'completed')
      : ops.sessions.filter((session) => session.status === 'completed').length;
    const finalized =
      number(data.finalized) ||
      ops.evaluations.filter((evaluation) => evaluation.reviewer_status === 'finalized').length;
    const pushedToMNH =
      ops.auditEvents === null
        ? null
        : new Set(
            ops.auditEvents
              .filter(
                (event) =>
                  event.action === 'ats.scorecard_push' && event?.metadata?.status !== 'failed'
              )
              .map((event) => event.resource_id || event.id)
          ).size;
    return { applicationsTotal, precheckPassed, interviewsDone, finalized, pushedToMNH };
  }, [data, dimensions, ops]);

  const reviewQueue = useMemo(() => {
    const counts = { pending: 0, reviewed: 0, finalized: 0 };
    ops.evaluations.forEach((evaluation) => {
      if (counts[evaluation.reviewer_status] !== undefined) counts[evaluation.reviewer_status] += 1;
    });
    const pending = Math.max(number(data.pending_scorecards), counts.pending);
    const pendingTimes = ops.evaluations
      .filter((evaluation) => evaluation.reviewer_status === 'pending')
      .map((evaluation) => new Date(evaluation.created_at).getTime())
      .filter(Number.isFinite);
    const oldestPendingDays = pendingTimes.length
      ? Math.max(0, Math.floor((Date.now() - Math.min(...pendingTimes)) / 86400000))
      : null;
    return { pending, reviewed: counts.reviewed, finalized: counts.finalized, oldestPendingDays };
  }, [data.pending_scorecards, ops.evaluations]);

  const attentionItems = useMemo(() => {
    const items = [];
    const consentPending = ops.sessions.filter(
      (session) =>
        session.consent_status === 'pending' &&
        ['scheduled', 'in_progress'].includes(session.status)
    );
    if (consentPending.length > 0) {
      const names = consentPending
        .map((session) => {
          const app = applicationById[session.application_id];
          return candidateById[app?.candidate_id]?.name;
        })
        .filter(Boolean);
      items.push({
        tone: 'warn',
        title: `Consent pending on ${consentPending.length} upcoming session${consentPending.length > 1 ? 's' : ''}`,
        detail: names.length
          ? `${names.slice(0, 3).join(', ')} — sessions cannot start until consent is granted`
          : 'Sessions cannot start until consent is granted',
        to: '/interview/sessions',
        linkLabel: 'Open sessions',
      });
    }
    const parseGaps = ops.candidates.filter(
      (candidate) => (candidate.cv_file_name || candidate.resume_url) && !candidate.cv_text
    );
    if (parseGaps.length > 0) {
      items.push({
        tone: 'bad',
        title: `CV text missing for ${parseGaps.length} candidate${parseGaps.length > 1 ? 's' : ''}`,
        detail: `${parseGaps
          .slice(0, 3)
          .map((candidate) => candidate.name)
          .filter(Boolean)
          .join(', ')} — re-upload or re-extract so precheck is not blind`,
        to: '/interview/candidates',
        linkLabel: 'Open candidates',
      });
    }
    const appCountByRequisition = {};
    ops.applications.forEach((app) => {
      if (!app.requisition_id) return;
      appCountByRequisition[app.requisition_id] =
        (appCountByRequisition[app.requisition_id] || 0) + 1;
    });
    const staleRequisitions = ops.requisitions.filter(
      (requisition) => requisition.status === 'open' && !appCountByRequisition[requisition.id]
    );
    if (staleRequisitions.length > 0) {
      items.push({
        tone: 'info',
        title: `${staleRequisitions.length} open requisition${staleRequisitions.length > 1 ? 's' : ''} with no applications`,
        detail: staleRequisitions
          .slice(0, 3)
          .map((requisition) => requisition.title)
          .filter(Boolean)
          .join(', '),
        to: '/interview/requisitions',
        linkLabel: 'Open requisitions',
      });
    }
    return items;
  }, [applicationById, candidateById, ops]);

  const metrics = useMemo(
    () => [
      {
        icon: Briefcase,
        label: 'All Requisitions',
        value: number(data.requisitions) || ops.totals.requisitions || 0,
        detail: `${mapValue(dimensions.source_mix?.requisitions, 'mynexthire')} from MNH`,
        to: '/interview/requisitions',
        tone: 'info',
      },
      {
        icon: Users,
        label: 'All Candidates',
        value: number(data.candidates) || ops.totals.candidates || 0,
        detail: `${mapValue(dimensions.source_mix?.candidates, 'mynexthire')} from MNH`,
        to: '/interview/candidates',
        tone: 'green',
      },
      {
        icon: FileText,
        label: 'Applications',
        value: number(data.applications) || ops.totals.applications || 0,
        detail: `${mapValue(dimensions.applications_by_stage, 'ready_for_interview')} ready`,
        to: '/interview/applications',
        tone: 'purple',
      },
      {
        icon: CalendarClock,
        label: 'Interview Sessions',
        value: number(data.sessions) || ops.totals.sessions || 0,
        detail: `${mapValue(dimensions.sessions_by_status, 'scheduled')} scheduled`,
        to: '/interview/sessions',
        tone: 'amber',
      },
      {
        icon: ClipboardList,
        label: 'Pending Scorecards',
        value: Math.max(number(data.pending_scorecards), reviewQueue.pending),
        detail: `${number(data.finalized)} finalized`,
        to: '/interview/scorecards',
        tone: 'slate',
      },
    ],
    [data, dimensions, ops.totals, reviewQueue.pending]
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
            <span className="sr-only">interview management</span>
          </h1>
          <p className="text-muted-foreground">
            Monitor MyNextHire intake, candidate flow, interview readiness, and scorecard work.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            load();
            loadOps();
          }}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          Refresh
        </Button>
      </header>

      <LiveNowStrip
        liveSessions={liveSessions}
        applicationById={applicationById}
        candidateById={candidateById}
        requisitionById={requisitionById}
      />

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
        <ScreeningFunnelCard screening={screening} />
        <ReviewQueueCard reviewQueue={reviewQueue} />
        <NeedsAttentionCard items={attentionItems} />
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
