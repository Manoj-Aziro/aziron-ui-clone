import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Send, ShieldAlert } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import {
  ActionButton,
  DetailShell,
  EmptyDetail,
  InfoGrid,
  JsonBlock,
  LoadingDetail,
  TextBlock,
  formatLabel,
} from './detailHelpers';
import { apiErrorMessage } from './interviewErrors';

function ScorecardDetail() {
  const { id } = useParams();
  const [evaluation, setEvaluation] = useState(null);
  const [application, setApplication] = useState(null);
  const [candidate, setCandidate] = useState(null);
  const [requisition, setRequisition] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [finalRecommendation, setFinalRecommendation] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [atsPushResult, setATSPushResult] = useState(null);

  const scorecard = evaluation?.scorecard || {};
  const dimensions = useMemo(
    () => (Array.isArray(scorecard.dimensions) ? scorecard.dimensions : []),
    [scorecard.dimensions]
  );
  const evidence = Array.isArray(evaluation?.evidence) ? evaluation.evidence : [];
  const riskFlags = Array.isArray(evaluation?.risk_flags) ? evaluation.risk_flags : [];
  const hasExternalApplication = Boolean(application?.external_source && application?.external_id);
  const canPushToATS = evaluation?.reviewer_status === 'finalized' && hasExternalApplication;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const evaluationRes = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.EVALUATION(id));
      const nextEvaluation = evaluationRes.data;
      setEvaluation(nextEvaluation);
      setReviewNotes(nextEvaluation.reviewer_notes || '');
      setFinalRecommendation(nextEvaluation.recommendation || '');
      const appRes = await interviewApiClient.get(
        API_ENDPOINTS.INTERVIEW.APPLICATION(nextEvaluation.application_id)
      );
      const app = appRes.data;
      const [candidateRes, requisitionRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATE(app.candidate_id)),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITION(app.requisition_id)),
      ]);
      setApplication(app);
      setCandidate(candidateRes.data);
      setRequisition(requisitionRes.data);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load scorecard'));
      setEvaluation(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const review = async () => {
    setActioning('review');
    try {
      await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.EVALUATION_REVIEW(id), {
        reviewer_status: 'reviewed',
        reviewer_notes: reviewNotes,
      });
      toast.success('Scorecard reviewed');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to review scorecard'));
    } finally {
      setActioning('');
    }
  };

  const finalize = async () => {
    setActioning('finalize');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.EVALUATION_FINALIZE(id), {
        final_recommendation: finalRecommendation,
        override_reason: overrideReason,
        notes: reviewNotes,
      });
      toast.success('Scorecard finalized');
      await load();
    } catch (error) {
      toast.error(
        apiErrorMessage(
          error,
          'Failed to finalize. Review first and provide override reason when changing recommendation.'
        )
      );
    } finally {
      setActioning('');
    }
  };

  const pushToATS = async () => {
    setActioning('push-ats');
    setATSPushResult(null);
    try {
      const res = await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.EVALUATION_PUSH_ATS(id), {
        provider: application?.external_source,
      });
      setATSPushResult(res.data);
      toast.success('Scorecard pushed to ATS');
    } catch (error) {
      const message = apiErrorMessage(error, 'Failed to push scorecard to ATS');
      setATSPushResult({ status: 'failed', error: message });
      toast.error(message);
    } finally {
      setActioning('');
    }
  };

  if (loading) return <LoadingDetail rows={8} />;
  if (!evaluation) return <EmptyDetail title="Scorecard not found" />;

  return (
    <DetailShell
      backTo="/interview/scorecards"
      backLabel="Scorecards"
      title={`${candidate?.name || 'Candidate'} · ${requisition?.title || 'Role'}`}
      subtitle={`Recommendation: ${formatLabel(evaluation.recommendation)}`}
      icon={ClipboardCheck}
      actions={
        <>
          <Button asChild variant="outline">
            <Link to={`/interview/sessions/${evaluation.session_id}`}>Session</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={`/interview/applications/${evaluation.application_id}`}>Application</Link>
          </Button>
        </>
      }
    >
      <InfoGrid
        items={[
          { label: 'Overall score', value: `${evaluation.overall_score}/100` },
          { label: 'Confidence', value: `${Math.round((evaluation.confidence || 0) * 100)}%` },
          { label: 'Review state', value: formatLabel(evaluation.reviewer_status) },
          { label: 'Prompt', value: evaluation.prompt_version },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Score Dimensions</CardTitle>
            <CardDescription>Every score should be backed by transcript evidence.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {dimensions.length === 0 ? (
              <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
                No dimensions found.
              </div>
            ) : (
              dimensions.map((dimension) => {
                const percent = dimension.weight
                  ? Math.round((dimension.score / dimension.weight) * 100)
                  : 0;
                return (
                  <div key={dimension.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span>{formatLabel(dimension.name)}</span>
                      <span className="font-medium">
                        {dimension.score}/{dimension.weight}
                      </span>
                    </div>
                    <Progress value={percent} />
                    {dimension.rationale && (
                      <p className="text-xs text-muted-foreground">{dimension.rationale}</p>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Reviewer Decision</CardTitle>
            <CardDescription>Human review is mandatory before finalization.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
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
            <select
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              value={finalRecommendation}
              onChange={(event) => setFinalRecommendation(event.target.value)}
            >
              {['strong_yes', 'yes', 'maybe', 'no', 'insufficient_evidence'].map((item) => (
                <option key={item} value={item}>
                  {formatLabel(item)}
                </option>
              ))}
            </select>
            <Textarea
              value={reviewNotes}
              onChange={(event) => setReviewNotes(event.target.value)}
              placeholder="Reviewer notes..."
              className="min-h-[120px]"
            />
            <Textarea
              value={overrideReason}
              onChange={(event) => setOverrideReason(event.target.value)}
              placeholder="Override reason when changing recommendation..."
            />
            <div className="flex justify-end gap-2">
              <ActionButton
                variant="outline"
                loading={actioning === 'review'}
                icon={CheckCircle2}
                onClick={review}
                disabled={evaluation.reviewer_status === 'finalized'}
              >
                Mark Reviewed
              </ActionButton>
              <ActionButton
                loading={actioning === 'finalize'}
                icon={ClipboardCheck}
                onClick={finalize}
                disabled={evaluation.reviewer_status === 'finalized'}
              >
                Finalize
              </ActionButton>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card hoverable={false} className="rounded-lg">
        <CardHeader>
          <CardTitle>ATS Pushback</CardTitle>
          <CardDescription>External application synchronization</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <InfoGrid
            items={[
              {
                label: 'Source',
                value: application?.external_source
                  ? formatLabel(application.external_source)
                  : 'Manual',
              },
              { label: 'External ID', value: application?.external_id || '—' },
              {
                label: 'Finalized',
                value: evaluation.reviewer_status === 'finalized' ? 'Yes' : 'No',
              },
              { label: 'Push status', value: formatLabel(atsPushResult?.status || 'not pushed') },
            ]}
          />
          {atsPushResult?.error && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {atsPushResult.error}
            </div>
          )}
          {atsPushResult?.response && (
            <pre className="max-h-[260px] overflow-auto whitespace-pre-wrap rounded-md bg-muted p-4 text-xs leading-5">
              {JSON.stringify(atsPushResult.response, null, 2)}
            </pre>
          )}
          <div className="flex justify-end">
            <ActionButton
              loading={actioning === 'push-ats'}
              icon={Send}
              onClick={pushToATS}
              disabled={!canPushToATS}
            >
              Push to ATS
            </ActionButton>
          </div>
        </CardContent>
      </Card>

      <Card hoverable={false} className="rounded-lg">
        <CardHeader>
          <CardTitle>Evidence</CardTitle>
          <CardDescription>
            Transcript evidence snippets used by the scoring workflow
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 xl:grid-cols-2">
          {evidence.length === 0 ? (
            <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
              No evidence captured.
            </div>
          ) : (
            evidence.map((item, index) => (
              <div key={`${item.term || 'evidence'}-${index}`} className="rounded-md border p-3">
                <div className="text-xs font-medium uppercase text-muted-foreground">
                  {formatLabel(item.term || 'Evidence')}
                </div>
                <p className="mt-2 text-sm leading-6">
                  {item.text || item.snippet || item.summary || item.evidence}
                </p>
                {item.speaker && (
                  <div className="mt-2 text-xs text-muted-foreground">{item.speaker}</div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <JsonBlock title="Scorecard JSON" value={evaluation.scorecard} />
        <JsonBlock
          title="Model Metadata"
          value={{
            model_provider: evaluation.model_provider,
            model_version: evaluation.model_version,
            prompt_version: evaluation.prompt_version,
            session_id: evaluation.session_id,
            application_id: evaluation.application_id,
          }}
        />
        <TextBlock title="Candidate CV" value={candidate?.cv_text} />
        <TextBlock title="Job Description" value={requisition?.jd_text} />
      </div>
    </DetailShell>
  );
}

export default ScorecardDetail;
