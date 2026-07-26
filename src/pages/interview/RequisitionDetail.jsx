import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Briefcase, RefreshCw, Trophy, UploadCloud } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import PropTypes from 'prop-types';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ActionButton,
  DetailShell,
  EmptyDetail,
  InfoGrid,
  JsonBlock,
  LoadingDetail,
  PillList,
  TextBlock,
  formatLabel,
} from './detailHelpers';
import { apiErrorMessage } from './interviewErrors';
import { normalizePagedResponse } from './listControls';

const PRECHECK_PASSED_STAGES = new Set([
  'ready_for_interview',
  'scheduled',
  'interviewed',
  'scorecard_ready',
  'reviewed',
]);
const INTERVIEWED_STAGES = new Set(['interviewed', 'scorecard_ready', 'reviewed']);

const STAGE_BADGE = {
  draft: 'bg-gray-100 text-gray-700',
  ready_for_interview: 'bg-blue-100 text-blue-800',
  scheduled: 'bg-purple-100 text-purple-800',
  interviewed: 'bg-yellow-100 text-yellow-800',
  scorecard_ready: 'bg-green-100 text-green-800',
  reviewed: 'bg-emerald-100 text-emerald-800',
  closed: 'bg-slate-100 text-slate-700',
};

const appStage = (app) => app.stage || app.status;

function KpiCard({ label, value, detail }) {
  return (
    <div className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="text-xs font-medium uppercase text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-foreground">{value}</div>
      {detail && <div className="mt-1 text-xs text-muted-foreground">{detail}</div>}
    </div>
  );
}

KpiCard.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.node,
  detail: PropTypes.node,
};

function FunnelBar({ label, value, total }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const width = value === 0 ? 0 : Math.max(8, pct);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          {value}
          {total > 0 && <span className="ml-2 font-mono text-xs">{pct}%</span>}
        </span>
      </div>
      <div className="h-5 rounded-md bg-muted">
        <div
          className="h-5 rounded-md bg-gradient-to-r from-blue-600 to-violet-600"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

FunnelBar.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.number.isRequired,
  total: PropTypes.number.isRequired,
};

function ScoreMeter({ score }) {
  if (score === null || score === undefined || score === '') {
    return <span className="text-xs text-muted-foreground">Not run</span>;
  }
  const value = Number(score) || 0;
  return (
    <div className="flex items-center gap-2">
      <Progress value={value} className="h-2 w-24" />
      <span className="font-mono text-xs font-semibold">{value}</span>
    </div>
  );
}

ScoreMeter.propTypes = {
  score: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

function RequisitionDetail() {
  const { id } = useParams();
  const [requisition, setRequisition] = useState(null);
  const [applications, setApplications] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITION(id));
      setRequisition(res.data);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load requisition'));
      setRequisition(null);
    } finally {
      setLoading(false);
    }
    // Screening data is an enhancement — degrade silently if either list fails.
    const listParams = { params: { page: 1, limit: 250 } };
    const [appsRes, candsRes] = await Promise.allSettled([
      interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATIONS, listParams),
      interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATES, listParams),
    ]);
    if (appsRes.status === 'fulfilled') {
      setApplications(normalizePagedResponse(appsRes.value.data).rows);
    }
    if (candsRes.status === 'fulfilled') {
      setCandidates(normalizePagedResponse(candsRes.value.data).rows);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const uploadJD = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    setActioning('upload');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.REQUISITION_JD_UPLOAD(id), formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('JD uploaded and extracted');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to upload JD'));
    } finally {
      setActioning('');
    }
  };

  const extract = async () => {
    setActioning('extract');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.REQUISITION_EXTRACT(id));
      toast.success('JD extraction refreshed');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to extract JD'));
    } finally {
      setActioning('');
    }
  };

  const candidateById = useMemo(
    () => Object.fromEntries(candidates.map((candidate) => [candidate.id, candidate])),
    [candidates]
  );

  const reqApplications = useMemo(
    () => applications.filter((app) => app.requisition_id === id),
    [applications, id]
  );

  const cockpit = useMemo(() => {
    const total = reqApplications.length;
    const precheckPassed = reqApplications.filter((app) =>
      PRECHECK_PASSED_STAGES.has(appStage(app))
    ).length;
    const interviewed = reqApplications.filter((app) =>
      INTERVIEWED_STAGES.has(appStage(app))
    ).length;
    const scorecardReady = reqApplications.filter((app) =>
      ['scorecard_ready', 'reviewed'].includes(appStage(app))
    ).length;
    const scores = reqApplications
      .map((app) => Number(app.precheck_score))
      .filter((score) => Number.isFinite(score) && score > 0);
    const avgScore = scores.length
      ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : null;
    const passRate = total > 0 ? Math.round((precheckPassed / total) * 100) : 0;
    return { total, precheckPassed, interviewed, scorecardReady, avgScore, passRate };
  }, [reqApplications]);

  const leaderboard = useMemo(
    () =>
      [...reqApplications].sort(
        (a, b) => (Number(b.precheck_score) || 0) - (Number(a.precheck_score) || 0)
      ),
    [reqApplications]
  );

  if (loading) return <LoadingDetail />;
  if (!requisition) return <EmptyDetail title="Requisition not found" />;

  const isMNH = requisition.external_source === 'mynexthire';
  const avgScoreDetail =
    cockpit.avgScore === null ? 'no precheck scores yet' : 'scored applications only';

  return (
    <DetailShell
      backTo="/interview/requisitions"
      backLabel="Requisitions"
      title={requisition.title || 'Requisition'}
      subtitle={`${requisition.department || 'No department'} · ${requisition.location || 'No location'}`}
      icon={Briefcase}
      actions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.pdf,.doc,.docx,.rtf"
            className="hidden"
            onChange={uploadJD}
          />
          <ActionButton
            variant="outline"
            loading={actioning === 'upload'}
            icon={UploadCloud}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload JD
          </ActionButton>
          <ActionButton loading={actioning === 'extract'} icon={RefreshCw} onClick={extract}>
            Extract
          </ActionButton>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="outline"
          className={
            requisition.status === 'open'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-slate-50 text-slate-700'
          }
        >
          {formatLabel(requisition.status)}
        </Badge>
        {isMNH && (
          <>
            <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">
              Synced from MyNextHire · read-only
            </Badge>
            {requisition.external_id && (
              <span className="font-mono text-xs text-muted-foreground">
                {requisition.external_id}
              </span>
            )}
          </>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Applications"
          value={cockpit.total}
          detail={isMNH ? 'from MyNextHire' : 'tracked here'}
        />
        <KpiCard
          label="Precheck passed"
          value={`${cockpit.precheckPassed}`}
          detail={`${cockpit.passRate}% of applications · stage ready-for-interview or later`}
        />
        <KpiCard
          label="Interviews done"
          value={cockpit.interviewed}
          detail={`${cockpit.scorecardReady} scorecard-ready`}
        />
        <KpiCard
          label="Avg precheck score"
          value={cockpit.avgScore ?? '—'}
          detail={avgScoreDetail}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" /> Screening Funnel
            </CardTitle>
            <CardDescription>
              Applications in, finalized scorecards pushed back — stages derived from synced
              applications
            </CardDescription>
          </CardHeader>
          <CardContent>
            {cockpit.total === 0 ? (
              <div className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
                No applications for this requisition yet.
              </div>
            ) : (
              <div className="space-y-4">
                <FunnelBar label="Applications" value={cockpit.total} total={cockpit.total} />
                <FunnelBar
                  label="Precheck passed"
                  value={cockpit.precheckPassed}
                  total={cockpit.total}
                />
                <FunnelBar label="Interviewed" value={cockpit.interviewed} total={cockpit.total} />
                <FunnelBar
                  label="Scorecard ready"
                  value={cockpit.scorecardReady}
                  total={cockpit.total}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {isMNH ? (
          <Card hoverable={false} className="rounded-lg">
            <CardHeader>
              <CardTitle>MyNextHire Record</CardTitle>
              <CardDescription>
                Source of truth — read-only mirror, refreshed on sync
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <InfoGrid
                items={[
                  { label: 'External ID', value: requisition.external_id },
                  { label: 'Source', value: formatLabel(requisition.external_source) },
                  { label: 'Status', value: formatLabel(requisition.status) },
                  {
                    label: 'Last synced',
                    value: requisition.updated_at
                      ? new Date(requisition.updated_at).toLocaleString()
                      : '—',
                  },
                ]}
              />
              <p className="rounded-md border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-900">
                Write-back: only finalized scorecards are pushed back to MyNextHire. Requisition
                data is never modified from this console.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card hoverable={false} className="rounded-lg">
            <CardHeader>
              <CardTitle>Record Details</CardTitle>
              <CardDescription>Manual requisition owned in this console</CardDescription>
            </CardHeader>
            <CardContent>
              <InfoGrid
                items={[
                  { label: 'Status', value: formatLabel(requisition.status) },
                  { label: 'Work mode', value: requisition.work_mode },
                  { label: 'Seniority', value: requisition.seniority },
                  { label: 'Source', value: requisition.source || 'Manual' },
                ]}
              />
            </CardContent>
          </Card>
        )}
      </div>

      <Card hoverable={false} className="rounded-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-4 w-4" /> Candidate Leaderboard
          </CardTitle>
          <CardDescription>
            Every application for this requisition with its screening state, ranked by precheck
            score
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {leaderboard.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No candidates in the pipeline for this requisition yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Candidate</TableHead>
                  <TableHead>Precheck score</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead className="text-right">Application</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leaderboard.map((app) => {
                  const candidate = candidateById[app.candidate_id];
                  const stage = appStage(app);
                  return (
                    <TableRow key={app.id} className="hover:bg-muted/40">
                      <TableCell className="font-medium">
                        {candidate?.name || 'Unknown candidate'}
                        {candidate?.email && (
                          <div className="text-xs font-normal text-muted-foreground">
                            {candidate.email}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <ScoreMeter score={app.precheck_score} />
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STAGE_BADGE[stage] || 'bg-gray-100 text-gray-600'}`}
                        >
                          {formatLabel(stage)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="ghost">
                          <Link to={`/interview/applications/${app.id}`}>Open application</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <PillList title="Required Skills" items={requisition.required_skills} />
        <PillList title="Preferred Skills" items={requisition.preferred_skills} />
        <PillList title="Responsibilities" items={requisition.responsibilities} />
        <PillList title="Must-Have Criteria" items={requisition.must_have_criteria} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <TextBlock
          title="JD Text"
          description={requisition.jd_file_name}
          value={requisition.jd_text || requisition.description}
        />
        <JsonBlock title="Structured JD" value={requisition.structured_jd} />
      </div>
    </DetailShell>
  );
}

export default RequisitionDetail;
