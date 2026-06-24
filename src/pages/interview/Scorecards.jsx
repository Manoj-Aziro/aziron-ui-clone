import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { apiErrorMessage } from './interviewErrors';
import { PaginationFooter, SortSelect, normalizePagedResponse, pageParams } from './listControls';

const STATUS_VARIANT = {
  pending: 'secondary',
  reviewed: 'default',
  finalized: 'success',
};

function normalizeList(response) {
  return response?.data?.data || response?.data || [];
}

function formatLabel(value) {
  return String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function hasScore(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

function displayScore(evaluation) {
  if (hasScore(evaluation?.overall_score)) return `${evaluation.overall_score}/100`;
  return '—';
}

function ReviewStateBadge({ status }) {
  if (status === 'pending') {
    return (
      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
        Awaiting human review
      </Badge>
    );
  }
  return <Badge variant={STATUS_VARIANT[status] || 'secondary'}>{formatLabel(status)}</Badge>;
}

function getCalibrationSummary(evaluations) {
  const counts = { pending: 0, reviewed: 0, finalized: 0 };
  const scores = [];

  evaluations.forEach((evaluation) => {
    if (counts[evaluation.reviewer_status] !== undefined) {
      counts[evaluation.reviewer_status] += 1;
    }

    const score = Number(evaluation.overall_score);
    if (Number.isFinite(score) && score > 0) {
      scores.push(score);
    }
  });

  return {
    counts,
    avgScore: scores.length
      ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : null,
  };
}

const getCalibrationSegments = (counts) => [
  { key: 'pending', label: 'Awaiting review', value: counts.pending, color: 'bg-amber-500' },
  { key: 'reviewed', label: 'Reviewed', value: counts.reviewed, color: 'bg-blue-600' },
  { key: 'finalized', label: 'Finalized', value: counts.finalized, color: 'bg-emerald-600' },
];

// Calibration summary across the loaded evaluations (client-side).
function CalibrationCard({ evaluations }) {
  if (evaluations.length === 0) return null;
  const total = evaluations.length;
  const pct = (value) => Math.round((value / total) * 100);
  const { counts, avgScore } = getCalibrationSummary(evaluations);
  const segments = getCalibrationSegments(counts);
  return (
    <Card hoverable={false} className="rounded-lg">
      <CardContent className="flex flex-wrap items-center gap-6 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-emerald-200 text-lg font-bold">
            {avgScore ?? '—'}
          </div>
          <div>
            <div className="text-sm font-semibold">Calibration Summary</div>
            <div className="max-w-xs text-xs text-muted-foreground">
              Average overall score across {total} loaded scorecard{total > 1 ? 's' : ''}. Every AI
              draft requires human review before decisions are released.
            </div>
          </div>
        </div>
        <div className="min-w-[260px] flex-1 space-y-2">
          {segments.map((segment) => (
            <div key={segment.key} className="flex items-center gap-3 text-sm">
              <span className="w-32 shrink-0 text-muted-foreground">{segment.label}</span>
              <div className="h-2 flex-1 rounded-full bg-muted">
                <div
                  className={`h-2 rounded-full ${segment.color}`}
                  style={{ width: `${pct(segment.value)}%` }}
                />
              </div>
              <span className="w-16 shrink-0 text-right font-mono text-xs">
                {segment.value} · {pct(segment.value)}%
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function Scorecards() {
  const [evaluations, setEvaluations] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25 });
  const [applications, setApplications] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [requisitions, setRequisitions] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('updated_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [reviewNotes, setReviewNotes] = useState('');
  const [actioning, setActioning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [evalRes, appRes, candRes, reqRes, sessionRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.EVALUATIONS, {
          params: pageParams({
            page,
            search,
            sortBy,
            sortDir,
            extra: { reviewer_status: statusFilter || undefined },
          }),
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATIONS, {
          params: { page: 1, limit: 250 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATES, {
          params: { page: 1, limit: 250 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITIONS, {
          params: { page: 1, limit: 250 },
        }),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSIONS, {
          params: { page: 1, limit: 250 },
        }),
      ]);
      const parsed = normalizePagedResponse(evalRes.data);
      setEvaluations(parsed.rows);
      setMeta(parsed.meta);
      setApplications(normalizeList(appRes));
      setCandidates(normalizeList(candRes));
      setRequisitions(normalizeList(reqRes));
      setSessions(normalizeList(sessionRes));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load scorecards'));
    } finally {
      setLoading(false);
    }
  }, [page, search, sortBy, sortDir, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const applicationMap = useMemo(
    () => Object.fromEntries(applications.map((a) => [a.id, a])),
    [applications]
  );
  const candidateMap = useMemo(
    () => Object.fromEntries(candidates.map((c) => [c.id, c])),
    [candidates]
  );
  const requisitionMap = useMemo(
    () => Object.fromEntries(requisitions.map((r) => [r.id, r])),
    [requisitions]
  );
  const sessionMap = useMemo(() => Object.fromEntries(sessions.map((s) => [s.id, s])), [sessions]);

  const decorated = useMemo(
    () =>
      evaluations.map((evaluation) => {
        const app = applicationMap[evaluation.application_id];
        const scorecard = evaluation.scorecard || {};
        const candidate = candidateMap[app?.candidate_id] || candidateMap[scorecard.candidate_id];
        const requisition =
          requisitionMap[app?.requisition_id] || requisitionMap[scorecard.requisition_id];
        const session = sessionMap[evaluation.session_id];
        return { evaluation, app, candidate, requisition, session };
      }),
    [applicationMap, candidateMap, evaluations, requisitionMap, sessionMap]
  );

  const filtered = decorated;

  const selectedBundle =
    decorated.find(({ evaluation }) => evaluation.id === selectedId) || filtered[0] || decorated[0];
  const selected = selectedBundle?.evaluation;
  const scorecard = selected?.scorecard || {};
  const dimensions = Array.isArray(scorecard.dimensions) ? scorecard.dimensions : [];
  const evidence = Array.isArray(selected?.evidence) ? selected.evidence : [];
  const riskFlags = Array.isArray(selected?.risk_flags) ? selected.risk_flags : [];

  useEffect(() => {
    if (selected?.id && selected.id !== selectedId) {
      setSelectedId(selected.id);
    }
  }, [selected?.id, selectedId]);

  useEffect(() => {
    setReviewNotes(selected?.reviewer_notes || '');
  }, [selected?.id, selected?.reviewer_notes]);

  const reviewScorecard = async () => {
    if (!selected) return;
    setActioning(true);
    try {
      await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.EVALUATION_REVIEW(selected.id), {
        reviewer_status: 'reviewed',
        reviewer_notes: reviewNotes,
      });
      toast.success('Scorecard reviewed');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save review'));
    } finally {
      setActioning(false);
    }
  };

  const finalizeScorecard = async () => {
    if (!selected) return;
    setActioning(true);
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.EVALUATION_FINALIZE(selected.id), {
        notes: reviewNotes,
      });
      toast.success('Scorecard finalized');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to finalize scorecard'));
    } finally {
      setActioning(false);
    }
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground flex items-center gap-2">
            <ClipboardCheck className="h-7 w-7" /> Scorecard Review
          </h1>
          <p className="text-muted-foreground mt-1">
            Review evidence-backed interview scorecards before final decision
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

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search candidate, role, recommendation..."
            value={search}
            onChange={(event) => {
              setPage(1);
              setSearch(event.target.value);
            }}
          />
        </div>
        <select
          className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
          value={statusFilter}
          onChange={(event) => {
            setPage(1);
            setStatusFilter(event.target.value);
          }}
        >
          <option value="">All review states</option>
          <option value="pending">Pending</option>
          <option value="reviewed">Reviewed</option>
          <option value="finalized">Finalized</option>
        </select>
        <SortSelect
          value={sortBy}
          onChange={(value) => {
            setPage(1);
            setSortBy(value);
          }}
          options={[
            { value: 'updated_at', label: 'Recently updated' },
            { value: 'created_at', label: 'Created' },
            { value: 'overall_score', label: 'Score' },
            { value: 'recommendation', label: 'Recommendation' },
            { value: 'reviewer_status', label: 'Review state' },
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

      <CalibrationCard evaluations={evaluations} />

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Review Queue</CardTitle>
            <CardDescription>{meta.total} scorecards</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-20 w-full" />
              ))
            ) : filtered.length === 0 ? (
              <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                No scorecards found.
              </div>
            ) : (
              filtered.map(({ evaluation, candidate, requisition }) => {
                const active = evaluation.id === selected?.id;
                return (
                  <div
                    key={evaluation.id}
                    className={`w-full rounded-md border p-3 text-left transition ${active ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'}`}
                  >
                    <button
                      type="button"
                      className="w-full text-left"
                      onClick={() => setSelectedId(evaluation.id)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">
                            {candidate?.name || 'Unknown candidate'}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {requisition?.title || 'Unknown role'}
                          </div>
                        </div>
                        <ReviewStateBadge status={evaluation.reviewer_status} />
                      </div>
                      <div className="mt-3 flex items-center justify-between text-sm">
                        <span className="font-semibold">{displayScore(evaluation)}</span>
                        <span className="text-muted-foreground">
                          {formatLabel(evaluation.recommendation)}
                        </span>
                      </div>
                    </button>
                    <div className="mt-3 flex items-center justify-between">
                      <button
                        type="button"
                        className="text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => setSelectedId(evaluation.id)}
                      >
                        Preview
                      </button>
                      <Link
                        className="text-xs font-medium text-primary hover:underline"
                        to={`/interview/scorecards/${evaluation.id}`}
                      >
                        Open detail
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
          <PaginationFooter meta={meta} onPageChange={setPage} label="scorecards" />
        </Card>

        <div className="space-y-4">
          {!selected ? (
            <Card hoverable={false} className="rounded-lg">
              <CardContent className="p-10 text-center text-muted-foreground">
                Generate a scorecard from a completed session to review it here.
              </CardContent>
            </Card>
          ) : (
            <>
              <Card hoverable={false} className="rounded-lg">
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle>
                        {selectedBundle?.candidate?.name || 'Candidate'} -{' '}
                        {selectedBundle?.requisition?.title || 'Role'}
                      </CardTitle>
                      <CardDescription>
                        {selectedBundle?.session?.scheduled_at
                          ? new Date(selectedBundle.session.scheduled_at).toLocaleString()
                          : 'Session date unavailable'}
                      </CardDescription>
                    </div>
                    <div className="text-right">
                      <div className="text-3xl font-semibold">
                        {hasScore(selected.overall_score) ? selected.overall_score : '—'}
                      </div>
                      <div className="text-xs uppercase text-muted-foreground">Overall score</div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid gap-3 md:grid-cols-3">
                    <div className="rounded-md border p-3">
                      <div className="text-xs uppercase text-muted-foreground">Recommendation</div>
                      <div className="mt-1 font-medium">{formatLabel(selected.recommendation)}</div>
                    </div>
                    <div className="rounded-md border p-3">
                      <div className="text-xs uppercase text-muted-foreground">Confidence</div>
                      <div className="mt-1 font-medium">
                        {Math.round((selected.confidence || 0) * 100)}%
                      </div>
                    </div>
                    <div className="rounded-md border p-3">
                      <div className="text-xs uppercase text-muted-foreground">Review state</div>
                      <div className="mt-1 font-medium">
                        {formatLabel(selected.reviewer_status)}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold">Dimensions</h2>
                    {dimensions.map((dimension) => {
                      const percent = dimension.weight
                        ? Math.round((dimension.score / dimension.weight) * 100)
                        : 0;
                      return (
                        <div key={dimension.name} className="space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span>{formatLabel(dimension.name)}</span>
                            <span className="font-medium">
                              {dimension.score}/{dimension.weight}
                            </span>
                          </div>
                          <Progress value={percent} />
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card hoverable={false} className="rounded-lg">
                  <CardHeader>
                    <CardTitle>Evidence</CardTitle>
                    <CardDescription>Transcript snippets used for scoring</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {evidence.length === 0 ? (
                      <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
                        No transcript evidence was captured.
                      </div>
                    ) : (
                      evidence.slice(0, 12).map((item, index) => (
                        <div
                          key={`${item.term || 'evidence'}-${index}`}
                          className="rounded-md border p-3"
                        >
                          <div className="text-xs font-medium uppercase text-muted-foreground">
                            {formatLabel(item.term || 'Evidence')}
                          </div>
                          <p className="mt-1 text-sm leading-6">
                            {item.text || item.snippet || item.evidence}
                          </p>
                          {item.speaker && (
                            <div className="mt-2 text-xs text-muted-foreground">{item.speaker}</div>
                          )}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card hoverable={false} className="rounded-lg">
                  <CardHeader>
                    <CardTitle>Reviewer Decision</CardTitle>
                    <CardDescription>Human review is required before finalization</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {riskFlags.length > 0 && (
                      <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <ShieldAlert className="h-4 w-4" />
                          Risk flags
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {riskFlags.map((flag) => (
                            <Badge key={flag} variant="outline">
                              {formatLabel(flag)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    <Textarea
                      value={reviewNotes}
                      onChange={(event) => setReviewNotes(event.target.value)}
                      placeholder="Reviewer notes, override reason, or final decision context..."
                      className="min-h-[150px]"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="outline"
                        onClick={reviewScorecard}
                        disabled={actioning || selected.reviewer_status === 'finalized'}
                      >
                        {actioning ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                        )}
                        Mark Reviewed
                      </Button>
                      <Button
                        onClick={finalizeScorecard}
                        disabled={actioning || selected.reviewer_status === 'finalized'}
                      >
                        {actioning ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <ClipboardCheck className="mr-2 h-4 w-4" />
                        )}
                        Finalize
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default Scorecards;
