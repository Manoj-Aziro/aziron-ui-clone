import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, FileText, Plus, RefreshCw, Save, Sparkles, ThumbsUp } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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
  normalizeList,
} from './detailHelpers';
import { apiErrorMessage } from './interviewErrors';

function stringify(value) {
  return JSON.stringify(value || [], null, 2);
}

function parseJSONField(value, field) {
  try {
    return JSON.parse(value || '[]');
  } catch {
    throw new Error(`${field} must be valid JSON`);
  }
}

function ApplicationDetail() {
  const { id } = useParams();
  const [application, setApplication] = useState(null);
  const [candidate, setCandidate] = useState(null);
  const [requisition, setRequisition] = useState(null);
  const [focusAreas, setFocusAreas] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const [focusForm, setFocusForm] = useState({
    title: '',
    competency: '',
    expected_evidence: '',
    priority: 3,
  });
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planDraft, setPlanDraft] = useState({
    title: '',
    questions: '[]',
    rubric: '{}',
    claim_coverage: '[]',
  });

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === selectedPlanId) || plans[0],
    [plans, selectedPlanId]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const appRes = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATION(id));
      const app = appRes.data;
      const [candidateRes, requisitionRes, focusRes, plansRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATE(app.candidate_id)),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITION(app.requisition_id)),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATION_FOCUS_AREAS(id)),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.PLANS, { params: { page: 1, limit: 250 } }),
      ]);
      setApplication(app);
      setCandidate(candidateRes.data);
      setRequisition(requisitionRes.data);
      setFocusAreas(normalizeList(focusRes));
      setPlans(normalizeList(plansRes).filter((plan) => plan.application_id === id));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load application'));
      setApplication(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!selectedPlan) return;
    setSelectedPlanId(selectedPlan.id);
    setPlanDraft({
      title: selectedPlan.title || '',
      questions: stringify(selectedPlan.question_plan || selectedPlan.questions),
      rubric: JSON.stringify(selectedPlan.rubric || {}, null, 2),
      claim_coverage: stringify(selectedPlan.claim_coverage),
    });
  }, [selectedPlan]);

  const runPrecheck = async () => {
    setActioning('precheck');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.APPLICATION_PRECHECK(id));
      toast.success('Precheck refreshed');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to run precheck'));
    } finally {
      setActioning('');
    }
  };

  const addFocusArea = async () => {
    if (!focusForm.title.trim()) return;
    setActioning('focus');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.APPLICATION_FOCUS_AREAS(id), focusForm);
      toast.success('Focus area added');
      setFocusForm({ title: '', competency: '', expected_evidence: '', priority: 3 });
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to add focus area'));
    } finally {
      setActioning('');
    }
  };

  const generatePlan = async () => {
    setActioning('generate-plan');
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.APPLICATION_GENERATE_PLAN(id)
      );
      toast.success('Interview plan generated');
      await load();
      setSelectedPlanId(res.data?.id || '');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to generate plan'));
    } finally {
      setActioning('');
    }
  };

  const savePlan = async () => {
    if (!selectedPlan) return;
    setActioning('save-plan');
    try {
      await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.PLAN(selectedPlan.id), {
        title: planDraft.title,
        question_plan: parseJSONField(planDraft.questions, 'Questions'),
        rubric: parseJSONField(planDraft.rubric, 'Rubric'),
        claim_coverage: parseJSONField(planDraft.claim_coverage, 'Claim coverage'),
      });
      toast.success('Plan saved');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, error.message || 'Failed to save plan'));
    } finally {
      setActioning('');
    }
  };

  const approvePlan = async () => {
    if (!selectedPlan) return;
    setActioning('approve-plan');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.PLAN_APPROVE(selectedPlan.id));
      toast.success('Plan approved');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to approve plan'));
    } finally {
      setActioning('');
    }
  };

  if (loading) return <LoadingDetail rows={8} />;
  if (!application) return <EmptyDetail title="Application not found" />;

  return (
    <DetailShell
      backTo="/interview/applications"
      backLabel="Applications"
      title={`${candidate?.name || 'Candidate'} → ${requisition?.title || 'Role'}`}
      subtitle={`Application status: ${formatLabel(application.status || application.stage)}`}
      icon={FileText}
      actions={
        <>
          <Button asChild variant="outline">
            <Link to={`/interview/candidates/${application.candidate_id}`}>Candidate</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={`/interview/requisitions/${application.requisition_id}`}>Requisition</Link>
          </Button>
          <ActionButton loading={actioning === 'precheck'} icon={RefreshCw} onClick={runPrecheck}>
            Precheck
          </ActionButton>
        </>
      }
    >
      <InfoGrid
        items={[
          { label: 'Stage', value: application.stage || application.status },
          { label: 'Precheck score', value: application.precheck_score ?? 'Not run' },
          { label: 'Candidate', value: candidate?.email },
          { label: 'Requisition', value: requisition?.department },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <JsonBlock title="Precheck Summary" value={application.precheck_summary} />
        <TextBlock
          title="Preparation Summary"
          value={[
            ...(application.precheck_summary?.strengths || []).map((item) => `Strength: ${item}`),
            ...(application.precheck_summary?.gaps || []).map((item) => `Gap: ${item}`),
            ...(application.precheck_summary?.unclear_claims || []).map(
              (item) => `Unclear: ${item}`
            ),
          ].join('\n')}
          empty="Run precheck to generate a preparation summary."
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Focus Areas</CardTitle>
            <CardDescription>Recruiter and panelist focus for the interview plan</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {focusAreas.length === 0 ? (
              <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
                No focus areas yet.
              </div>
            ) : (
              focusAreas.map((focus) => (
                <div key={focus.id} className="rounded-md border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{focus.title}</div>
                      <div className="mt-1 text-sm text-muted-foreground">
                        {focus.expected_evidence || 'No evidence expectation provided.'}
                      </div>
                    </div>
                    <Badge variant="outline">P{focus.priority}</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Add Focus Area</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              placeholder="AWS production depth"
              value={focusForm.title}
              onChange={(event) => setFocusForm((form) => ({ ...form, title: event.target.value }))}
            />
            <Input
              placeholder="Competency"
              value={focusForm.competency}
              onChange={(event) =>
                setFocusForm((form) => ({ ...form, competency: event.target.value }))
              }
            />
            <Textarea
              placeholder="Expected evidence"
              value={focusForm.expected_evidence}
              onChange={(event) =>
                setFocusForm((form) => ({ ...form, expected_evidence: event.target.value }))
              }
            />
            <Input
              type="number"
              min="1"
              max="5"
              value={focusForm.priority}
              onChange={(event) =>
                setFocusForm((form) => ({ ...form, priority: Number(event.target.value) }))
              }
            />
            <ActionButton
              className="w-full"
              loading={actioning === 'focus'}
              icon={Plus}
              onClick={addFocusArea}
              disabled={!focusForm.title.trim()}
            >
              Add
            </ActionButton>
          </CardContent>
        </Card>
      </div>

      <Card hoverable={false} className="rounded-lg">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Plan Builder</CardTitle>
              <CardDescription>
                Edit generated questions, rubric, and claim coverage before approval
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <ActionButton
                variant="outline"
                loading={actioning === 'generate-plan'}
                icon={Sparkles}
                onClick={generatePlan}
              >
                Generate
              </ActionButton>
              <ActionButton
                variant="outline"
                loading={actioning === 'save-plan'}
                icon={Save}
                onClick={savePlan}
                disabled={!selectedPlan}
              >
                Save
              </ActionButton>
              <ActionButton
                loading={actioning === 'approve-plan'}
                icon={ThumbsUp}
                onClick={approvePlan}
                disabled={!selectedPlan || selectedPlan.status === 'approved'}
              >
                Approve
              </ActionButton>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {plans.length > 0 && (
            <select
              className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              value={selectedPlan?.id || ''}
              onChange={(event) => setSelectedPlanId(event.target.value)}
            >
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.title} ({plan.status})
                </option>
              ))}
            </select>
          )}
          {!selectedPlan ? (
            <div className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
              Generate a plan to start editing.
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="space-y-2">
                <Input
                  value={planDraft.title}
                  onChange={(event) =>
                    setPlanDraft((draft) => ({ ...draft, title: event.target.value }))
                  }
                />
                <Textarea
                  className="min-h-[360px] font-mono text-xs"
                  value={planDraft.questions}
                  onChange={(event) =>
                    setPlanDraft((draft) => ({ ...draft, questions: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Textarea
                  className="min-h-[172px] font-mono text-xs"
                  value={planDraft.rubric}
                  onChange={(event) =>
                    setPlanDraft((draft) => ({ ...draft, rubric: event.target.value }))
                  }
                />
                <Textarea
                  className="min-h-[172px] font-mono text-xs"
                  value={planDraft.claim_coverage}
                  onChange={(event) =>
                    setPlanDraft((draft) => ({ ...draft, claim_coverage: event.target.value }))
                  }
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <PillList title="Candidate Claims" items={candidate?.experience_claims} />
        <PillList title="JD Must-Haves" items={requisition?.must_have_criteria} />
        <TextBlock title="Candidate CV" value={candidate?.cv_text} />
        <TextBlock title="Job Description" value={requisition?.jd_text} />
      </div>
    </DetailShell>
  );
}

export default ApplicationDetail;
