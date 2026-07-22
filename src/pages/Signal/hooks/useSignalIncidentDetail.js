import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { normalizeResponsePlan, responsePlanBaseline } from '@/lib/signal/responsePlan';
import {
  buildResolutionOutcomePayload,
  normalizeResolutionLearning,
} from '@/lib/signal/resolutionLearning';
import { signalApi } from '@/services/signalApiService';

// Signal is a live incident view — poll at 2500ms (paused when the tab is hidden).
const POLL_MS = 2500;

const revision = (plan) => {
  const value = Number(plan?.revision);
  return Number.isFinite(value) ? value : null;
};

const shouldApplyPlan = (candidate, current) => {
  if (!candidate) return false;
  if (!current) return true;
  if (
    candidate.incident_id &&
    current.incident_id &&
    candidate.incident_id !== current.incident_id
  ) {
    return true;
  }

  const candidatePreview = candidate.preview;
  const currentPreview = current.preview;
  const candidateBaseline = responsePlanBaseline(candidate);
  const currentBaseline = responsePlanBaseline(current);

  // A GET preview is a fresh derivation based on the named durable revision,
  // not revision zero competing with that durable record. Prefer it when its
  // baseline is at least as current. A durable POST refresh supersedes a
  // preview only when it advances beyond that preview's baseline.
  if (candidatePreview && !currentPreview) {
    if (candidateBaseline < currentBaseline) return false;
    if (candidateBaseline > currentBaseline) return true;
    const candidateGeneratedAt = Date.parse(candidate.generated_at || '');
    const currentGeneratedAt = Date.parse(current.generated_at || '');
    return !(
      Number.isFinite(candidateGeneratedAt) &&
      Number.isFinite(currentGeneratedAt) &&
      candidateGeneratedAt < currentGeneratedAt
    );
  } else if (!candidatePreview && currentPreview) {
    if (candidateBaseline <= currentBaseline) return false;
    return true;
  } else if (candidatePreview && currentPreview) {
    if (candidateBaseline < currentBaseline) return false;
    if (candidateBaseline > currentBaseline) return true;
  }

  const candidateRevision = revision(candidate);
  const currentRevision = revision(current);
  if (candidateRevision !== null && currentRevision !== null) {
    if (candidateRevision < currentRevision) return false;
    if (candidateRevision > currentRevision) return true;
  } else if (candidateRevision === null && currentRevision !== null) {
    return false;
  } else if (candidateRevision !== null && currentRevision === null) {
    return true;
  }

  const candidateGeneratedAt = Date.parse(candidate.generated_at || '');
  const currentGeneratedAt = Date.parse(current.generated_at || '');
  if (
    Number.isFinite(candidateGeneratedAt) &&
    Number.isFinite(currentGeneratedAt) &&
    candidateGeneratedAt < currentGeneratedAt
  ) {
    return false;
  }
  return true;
};

const decisionPackIsPreview = (pack) => pack?.preview !== false;

const decisionPackBaseline = (pack) => {
  const value = Number(decisionPackIsPreview(pack) ? pack?.based_on_revision : pack?.revision);
  return Number.isFinite(value) && value >= 0 ? value : 0;
};

const shouldApplyDecisionPack = (candidate, current) => {
  if (!candidate || typeof candidate !== 'object') return false;
  if (!current) return true;
  if (
    candidate.incident_id &&
    current.incident_id &&
    candidate.incident_id !== current.incident_id
  ) {
    return true;
  }

  const candidatePreview = decisionPackIsPreview(candidate);
  const currentPreview = decisionPackIsPreview(current);
  const candidateBaseline = decisionPackBaseline(candidate);
  const currentBaseline = decisionPackBaseline(current);

  // A GET may derive a preview from the latest incident facts while a durable
  // pack still exists. Prefer that preview at the same baseline, but never let
  // a late preview replace a newer POST-created revision.
  if (candidatePreview && !currentPreview) {
    if (candidateBaseline < currentBaseline) return false;
    if (candidateBaseline > currentBaseline) return true;
  } else if (!candidatePreview && currentPreview) {
    if (candidateBaseline <= currentBaseline) return false;
    return true;
  } else if (candidateBaseline < currentBaseline) {
    return false;
  } else if (candidateBaseline > currentBaseline) {
    return true;
  }

  const candidateGeneratedAt = Date.parse(candidate.generated_at || '');
  const currentGeneratedAt = Date.parse(current.generated_at || '');
  return !(
    Number.isFinite(candidateGeneratedAt) &&
    Number.isFinite(currentGeneratedAt) &&
    candidateGeneratedAt < currentGeneratedAt
  );
};

// useSignalIncidentDetail — loads one incident via signalApi.incident(id) and
// exposes response-coordination actions. Actor identity is intentionally absent
// from payloads: the Signal API derives it from the authenticated JWT.
// Actions optimistically reload the incident so the state stepper, action row,
// and RCA ring reflect the new state immediately. A transient action error is
// surfaced inline (and auto-cleared) rather than only toasted, mirroring the
// prototype's actionErr behavior.
export function useSignalIncidentDetail(id) {
  const loadSeq = useRef(0);
  const planLoadSeq = useRef(0);
  const decisionPackLoadSeq = useRef(0);
  const learningLoadSeq = useRef(0);
  const responsePlanRef = useRef(null);
  const decisionPackRef = useRef(null);
  const resolutionLearningRef = useRef(null);
  const errTimer = useRef(null);
  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [postmortem, setPostmortem] = useState('');
  const [postmortemLoading, setPostmortemLoading] = useState(false);
  const [postmortemError, setPostmortemError] = useState(null);
  const [responsePlan, setResponsePlan] = useState(null);
  const [responsePlanHistory, setResponsePlanHistory] = useState([]);
  const [responsePlanLoading, setResponsePlanLoading] = useState(true);
  const [responsePlanError, setResponsePlanError] = useState(null);
  const [decisionPack, setDecisionPack] = useState(null);
  const [decisionPackHistory, setDecisionPackHistory] = useState([]);
  const [decisionPackLoading, setDecisionPackLoading] = useState(true);
  const [decisionPackError, setDecisionPackError] = useState(null);
  const [resolutionGate, setResolutionGate] = useState(null);
  const [resolutionLearning, setResolutionLearning] = useState(null);
  const [resolutionLearningLoading, setResolutionLearningLoading] = useState(true);
  const [resolutionLearningError, setResolutionLearningError] = useState(null);
  const [resolutionLearningLastUpdated, setResolutionLearningLastUpdated] = useState(null);

  const applyDecisionPack = useCallback((value) => {
    const pack = value?.pack || value?.decision_pack || null;
    const history = value?.history || value?.decision_pack_history || [];
    const current = decisionPackRef.current;
    if (!shouldApplyDecisionPack(pack, current)) return current;

    decisionPackRef.current = pack;
    setDecisionPack(pack);
    setDecisionPackHistory(Array.isArray(history) ? history : []);
    return pack;
  }, []);

  const applyResponsePlan = useCallback((value) => {
    const plan = normalizeResponsePlan(value?.plan || value?.response_plan || null);
    const history = value?.history || value?.response_plan_history || [];
    const current = responsePlanRef.current;
    if (!shouldApplyPlan(plan, current)) return current;

    // Same-revision responses may come from both the incident envelope and the
    // dedicated plan endpoint. Merge them so an embedded partial representation
    // cannot erase assurance fields already returned by the dedicated endpoint.
    const sameVersion =
      plan.preview === current?.preview &&
      responsePlanBaseline(plan) === responsePlanBaseline(current);
    const nextPlan = sameVersion ? { ...current, ...plan } : plan;
    responsePlanRef.current = nextPlan;
    setResponsePlan(nextPlan);
    setResponsePlanHistory(Array.isArray(history) ? history : []);
    setResolutionGate(nextPlan?.resolution_gate || null);
    return nextPlan;
  }, []);

  const applyResolutionGate = useCallback((gate) => {
    if (!gate) return;
    setResolutionGate(gate);
    if (!responsePlanRef.current) return;
    const nextPlan = { ...responsePlanRef.current, resolution_gate: gate };
    responsePlanRef.current = nextPlan;
    setResponsePlan(nextPlan);
  }, []);

  const applyResolutionLearning = useCallback((value) => {
    const learning = normalizeResolutionLearning(value);
    resolutionLearningRef.current = learning;
    setResolutionLearning(learning);
    setResolutionLearningLastUpdated(new Date());
    return learning;
  }, []);

  const loadResponsePlan = useCallback(
    async ({ quiet = false } = {}) => {
      if (!id) return null;
      const seq = planLoadSeq.current + 1;
      planLoadSeq.current = seq;
      if (!quiet) setResponsePlanLoading(true);
      try {
        const response = await signalApi.responsePlan(id);
        if (planLoadSeq.current !== seq) return null;
        const plan = applyResponsePlan(response);
        setResponsePlanError(null);
        return plan;
      } catch (err) {
        if (planLoadSeq.current !== seq) return null;
        // Response-plan availability must not blank the operational incident.
        // AiIncidentCommand retains its field-derived fallback in this state.
        setResponsePlanError(err);
        return null;
      } finally {
        if (planLoadSeq.current === seq && !quiet) setResponsePlanLoading(false);
      }
    },
    [applyResponsePlan, id]
  );

  const loadDecisionPack = useCallback(
    async ({ quiet = false } = {}) => {
      if (!id) return null;
      const seq = decisionPackLoadSeq.current + 1;
      decisionPackLoadSeq.current = seq;
      if (!quiet && !decisionPackRef.current) setDecisionPackLoading(true);
      try {
        const response = await signalApi.decisionPack(id);
        if (decisionPackLoadSeq.current !== seq) return null;
        const pack = applyDecisionPack(response);
        setDecisionPackError(null);
        return pack;
      } catch (err) {
        if (decisionPackLoadSeq.current !== seq) return null;
        // Decision-pack reasoning is optional and independently deployable.
        // Preserve the last-known-good pack and deterministic response plan.
        setDecisionPackError(err);
        return null;
      } finally {
        // A slow initial request may be superseded by the first quiet poll.
        // Whichever request is latest must settle the visible loading state;
        // otherwise an independently deployed 404 can leave this strip
        // displaying "Loading" forever while the response plan is usable.
        if (decisionPackLoadSeq.current === seq) setDecisionPackLoading(false);
      }
    },
    [applyDecisionPack, id]
  );

  const loadResolutionLearning = useCallback(
    async ({ quiet = false } = {}) => {
      if (!id) return null;
      const seq = learningLoadSeq.current + 1;
      learningLoadSeq.current = seq;
      if (!quiet && !resolutionLearningRef.current) setResolutionLearningLoading(true);
      try {
        const response = await signalApi.resolutionLearning(id);
        if (learningLoadSeq.current !== seq) return null;
        const learning = applyResolutionLearning(response);
        setResolutionLearningError(null);
        return learning;
      } catch (err) {
        if (learningLoadSeq.current !== seq) return null;
        // Learning is optional operational context. Keep the incident, plan,
        // and last successful learning snapshot visible without polling toasts.
        setResolutionLearningError(err);
        return null;
      } finally {
        if (learningLoadSeq.current === seq && !quiet) setResolutionLearningLoading(false);
      }
    },
    [applyResolutionLearning, id]
  );

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      if (!id) return;
      const seq = loadSeq.current + 1;
      loadSeq.current = seq;
      if (!quiet) setLoading(true);
      try {
        const res = await signalApi.incident(id);
        if (loadSeq.current !== seq) return;
        // The endpoint may return the incident directly or wrapped as { incident }.
        const nextIncident = res?.incident || res || null;
        setIncident(nextIncident);
        if (nextIncident?.response_plan) {
          applyResponsePlan({
            plan: nextIncident.response_plan,
            history: nextIncident.response_plan_history,
          });
        }
        if (nextIncident?.decision_pack) {
          applyDecisionPack({
            pack: nextIncident.decision_pack,
            history: nextIncident.decision_pack_history,
          });
        }
        setError(null);
        setLastUpdated(new Date());
      } catch (err) {
        if (loadSeq.current !== seq) return;
        setError(err);
        if (!quiet) toast.error(err.message || 'Failed to load incident');
      } finally {
        if (loadSeq.current === seq && !quiet) setLoading(false);
      }
    },
    [applyDecisionPack, applyResponsePlan, id]
  );

  useEffect(() => {
    decisionPackLoadSeq.current += 1;
    decisionPackRef.current = null;
    setDecisionPack(null);
    setDecisionPackHistory([]);
    setDecisionPackError(null);
    setDecisionPackLoading(true);
  }, [id]);

  useEffect(() => {
    // Prevent a previous incident's learning snapshot from flashing if the
    // router reuses this component while only the incident id changes.
    learningLoadSeq.current += 1;
    resolutionLearningRef.current = null;
    setResolutionLearning(null);
    setResolutionLearningError(null);
    setResolutionLearningLoading(true);
    setResolutionLearningLastUpdated(null);
  }, [id]);

  useEffect(() => {
    load();
    loadResponsePlan();
    loadDecisionPack();
    loadResolutionLearning();
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        load({ quiet: true });
        loadResponsePlan({ quiet: true });
        loadDecisionPack({ quiet: true });
        loadResolutionLearning({ quiet: true });
      }
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [load, loadDecisionPack, loadResolutionLearning, loadResponsePlan]);

  useEffect(() => () => window.clearTimeout(errTimer.current), []);

  const flashActionError = useCallback((message) => {
    setActionError(message);
    window.clearTimeout(errTimer.current);
    errTimer.current = window.setTimeout(() => setActionError(''), 6000);
  }, []);

  const ack = useCallback(async () => {
    if (!id) return;
    setPendingAction('ack');
    try {
      await signalApi.ackIncident(id);
      toast.success('Incident acknowledged');
    } catch (err) {
      flashActionError(err.message || 'Failed to ack incident');
      toast.error(err.message || 'Failed to ack incident');
    } finally {
      setPendingAction(null);
      load({ quiet: true });
    }
  }, [id, load, flashActionError]);

  const resolve = useCallback(async () => {
    if (!id) return { ok: false };
    setPendingAction('resolve');
    try {
      const response = await signalApi.resolveIncident(id);
      if (response?.resolution_gate) {
        applyResolutionGate(response.resolution_gate);
      }
      setActionError('');
      toast.success('Incident resolved');
      return { ok: true, response };
    } catch (err) {
      const payload = err.response?.data;
      if (
        err.response?.status === 409 &&
        payload?.error === 'resolution_evidence_required' &&
        payload?.resolution_gate
      ) {
        applyResolutionGate(payload.resolution_gate);
        flashActionError(payload.message || 'Recovery evidence is required before resolution');
        return { ok: false, blocked: true, resolutionGate: payload.resolution_gate };
      }
      const message = payload?.message || err.message || 'Failed to resolve incident';
      flashActionError(message);
      toast.error(message);
      return { ok: false, error: err };
    } finally {
      setPendingAction(null);
      load({ quiet: true });
    }
  }, [applyResolutionGate, flashActionError, id, load]);

  const overrideResolve = useCallback(
    async (reason) => {
      const normalizedReason = reason?.trim();
      if (!id || !normalizedReason) return { ok: false, validation: true };
      setPendingAction('resolve-override');
      try {
        const response = await signalApi.overrideResolveIncident(id, normalizedReason);
        if (response?.resolution_gate) {
          applyResolutionGate(response.resolution_gate);
        }
        setActionError('');
        toast.success('Incident resolved with an audited override');
        return { ok: true, response };
      } catch (err) {
        const message =
          err.response?.data?.message || err.message || 'Failed to override resolution';
        flashActionError(message);
        toast.error(message);
        return { ok: false, error: err };
      } finally {
        setPendingAction(null);
        load({ quiet: true });
      }
    },
    [applyResolutionGate, flashActionError, id, load]
  );

  const reopen = useCallback(
    async (reason) => {
      const normalizedReason = reason?.trim();
      if (!id || !normalizedReason) return { ok: false, validation: true };
      setPendingAction('reopen');
      try {
        const response = await signalApi.reopenIncident(id, normalizedReason);
        setActionError('');
        await Promise.all([
          load({ quiet: true }),
          loadResponsePlan({ quiet: true }),
          loadDecisionPack({ quiet: true }),
        ]);
        toast.success('Incident reopened for investigation');
        return { ok: true, response };
      } catch (err) {
        const message = err.response?.data?.message || err.message || 'Failed to reopen incident';
        flashActionError(message);
        toast.error(message);
        return { ok: false, error: err };
      } finally {
        setPendingAction(null);
      }
    },
    [flashActionError, id, load, loadDecisionPack, loadResponsePlan]
  );

  const assign = useCallback(
    async (owner) => {
      const normalizedOwner = owner?.trim();
      if (!id || !normalizedOwner) return false;
      setPendingAction('assign');
      try {
        await signalApi.assignIncident(id, normalizedOwner);
        setActionError('');
        toast.success(`Incident assigned to ${normalizedOwner}`);
        return true;
      } catch (err) {
        flashActionError(err.message || 'Failed to assign incident');
        toast.error(err.message || 'Failed to assign incident');
        return false;
      } finally {
        setPendingAction(null);
        load({ quiet: true });
      }
    },
    [flashActionError, id, load]
  );

  const addNote = useCallback(
    async (text) => {
      const normalizedText = text?.trim();
      if (!id || !normalizedText) return false;
      setPendingAction('note');
      try {
        await signalApi.addIncidentNote(id, normalizedText);
        setActionError('');
        toast.success('Incident note added');
        return true;
      } catch (err) {
        flashActionError(err.message || 'Failed to add incident note');
        toast.error(err.message || 'Failed to add incident note');
        return false;
      } finally {
        setPendingAction(null);
        load({ quiet: true });
      }
    },
    [flashActionError, id, load]
  );

  const addFeedback = useCallback(
    async (kind, note = '') => {
      const normalizedKind = String(kind || '')
        .trim()
        .toLowerCase();
      if (
        !id ||
        !['useful', 'false_positive', 'false_merge', 'false_split'].includes(normalizedKind)
      ) {
        return false;
      }
      setPendingAction('feedback');
      try {
        await signalApi.addIncidentFeedback(id, normalizedKind, String(note || '').trim());
        setActionError('');
        toast.success('Incident feedback recorded');
        return true;
      } catch (err) {
        flashActionError(err.message || 'Failed to record incident feedback');
        toast.error(err.message || 'Failed to record incident feedback');
        return false;
      } finally {
        setPendingAction(null);
        load({ quiet: true });
      }
    },
    [flashActionError, id, load]
  );

  const refreshEvidence = useCallback(async () => {
    if (!id) return false;
    setPendingAction('evidence');
    try {
      await signalApi.refreshIncidentEvidence(id);
      setActionError('');
      toast.success('Evidence refresh started');
      return true;
    } catch (err) {
      flashActionError(err.message || 'Failed to refresh evidence');
      toast.error(err.message || 'Failed to refresh evidence');
      return false;
    } finally {
      setPendingAction(null);
      load({ quiet: true });
      loadResponsePlan({ quiet: true });
      loadDecisionPack({ quiet: true });
    }
  }, [flashActionError, id, load, loadDecisionPack, loadResponsePlan]);

  // Human-approved remediation. Signal only executes an action the operator
  // clicked AND that an operator allowlisted server-side
  // (SIGNAL_REMEDIATE_CONFIG); everything else stays simulated. The backend
  // re-checks its own gates (change anchor, RCA confidence) and answers 409
  // when they fail, so the button's disabled state is a hint, never the
  // guarantee — surface the server's reason verbatim.
  const runAction = useCallback(
    async (name, opts = {}) => {
      const action = String(name || '').trim();
      if (!id || !action) return { ok: false, validation: true };
      setPendingAction(`action:${action}`);
      const acknowledgeWarnings = Boolean(opts.acknowledgeWarnings);
      try {
        // acknowledge_warnings carries the operator's explicit override of the
        // advisory gate warnings (RESOLVED state, sub-90 RCA, no anchor, …).
        // The backend re-evaluates the gates at dispatch and answers 409
        // warnings_unacknowledged when they are live and unacknowledged — that
        // is the pause point, not a failure.
        const run = await signalApi.runAction(id, action, {
          acknowledge_warnings: acknowledgeWarnings,
        });
        setActionError('');
        toast.success(
          acknowledgeWarnings
            ? `${action} dispatched with acknowledged warnings — Signal is verifying`
            : `${action} dispatched — Signal is verifying the outcome`
        );
        return { ok: true, run };
      } catch (err) {
        const data = err.response?.data;
        if (data?.code === 'warnings_unacknowledged') {
          // Not an error — the operator must acknowledge the warnings. Return
          // them so the card opens the confirm sheet; no toast, no red flash.
          return { ok: false, needsAck: true, warnings: data.warnings || [] };
        }
        const message = data?.error || err.message || `Failed to run ${action}`;
        flashActionError(message);
        toast.error(message);
        return { ok: false, message };
      } finally {
        setPendingAction(null);
        load({ quiet: true });
        loadResponsePlan({ quiet: true });
        loadDecisionPack({ quiet: true });
      }
    },
    [flashActionError, id, load, loadDecisionPack, loadResponsePlan]
  );

  // app_remediate per-op approval. Approve mints a single-use grant server-side
  // and executes exactly that op; deny records the refusal. Both reload the
  // incident so the op queue reflects the new state immediately.
  const resolveOp = useCallback(
    async (runId, opId, disposition) => {
      if (!id || !runId || !opId) return { ok: false };
      setPendingAction(`op:${opId}`);
      try {
        if (disposition === 'approve') {
          await signalApi.approveOp(id, runId, opId);
          toast.success('Operation approved and executed');
        } else {
          await signalApi.denyOp(id, runId, opId);
          toast.success('Operation denied');
        }
        setActionError('');
        return { ok: true };
      } catch (err) {
        const message = err.response?.data?.error || err.message || 'Failed to resolve operation';
        flashActionError(message);
        toast.error(message);
        return { ok: false, message };
      } finally {
        setPendingAction(null);
        load({ quiet: true });
      }
    },
    [flashActionError, id, load]
  );

  // AUTO MODE (P6): abort an armed auto-remediation before it fires.
  const abortAutoMode = useCallback(async () => {
    if (!id) return { ok: false };
    setPendingAction('auto-abort');
    try {
      await signalApi.abortAutoMode(id);
      toast.success('Auto-remediation aborted');
      setActionError('');
      return { ok: true };
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Failed to abort';
      flashActionError(message);
      toast.error(message);
      return { ok: false, message };
    } finally {
      setPendingAction(null);
      load({ quiet: true });
    }
  }, [flashActionError, id, load]);

  const refreshResponsePlan = useCallback(async () => {
    if (!id) return false;
    setPendingAction('response-plan');
    try {
      const response = await signalApi.refreshResponsePlan(id);
      applyResponsePlan(response);
      setResponsePlanError(null);
      setActionError('');
      await loadDecisionPack({ quiet: true });
      toast.success('Response plan refreshed');
      return true;
    } catch (err) {
      const message =
        err.response?.data?.message || err.message || 'Failed to refresh response plan';
      setResponsePlanError(err);
      flashActionError(message);
      toast.error(message);
      return false;
    } finally {
      setPendingAction(null);
    }
  }, [applyResponsePlan, flashActionError, id, loadDecisionPack]);

  const refreshDecisionPack = useCallback(async () => {
    if (!id) return false;
    const seq = decisionPackLoadSeq.current + 1;
    decisionPackLoadSeq.current = seq;
    setPendingAction('decision-pack');
    try {
      let response;
      try {
        response = await signalApi.refreshDecisionPack(id);
      } catch (err) {
        const payload = err.response?.data;
        const code = payload?.error || payload?.code;
        if (err.response?.status !== 409 || code !== 'response_plan_refresh_required') {
          throw err;
        }
        if (decisionPackLoadSeq.current !== seq) return false;

        // A decision pack is version-bound to a durable response plan. Resolve
        // this single, explicit precondition and retry once; never loop.
        const planResponse = await signalApi.refreshResponsePlan(id);
        if (decisionPackLoadSeq.current !== seq) return false;
        applyResponsePlan(planResponse);
        setResponsePlanError(null);
        response = await signalApi.refreshDecisionPack(id);
      }
      if (decisionPackLoadSeq.current !== seq) return false;
      const pack = applyDecisionPack(response);
      setDecisionPackError(null);
      setActionError('');
      toast.success(
        pack?.revision
          ? `AI decision pack revision ${pack.revision} recorded`
          : 'AI decision pack refreshed'
      );
      return true;
    } catch (err) {
      const message =
        err.response?.data?.message || err.message || 'Failed to refresh AI decision pack';
      setDecisionPackError(err);
      flashActionError(message);
      toast.error(message);
      return false;
    } finally {
      setPendingAction(null);
    }
  }, [applyDecisionPack, applyResponsePlan, flashActionError, id]);

  const reviewResponseDecision = useCallback(
    async (decisionID, disposition, note = '') => {
      if (!id || !decisionID || !['accepted', 'rejected', 'deferred'].includes(disposition)) {
        return false;
      }
      if (responsePlanRef.current?.preview !== false) {
        const message = 'Refresh the response plan before reviewing an ephemeral decision';
        flashActionError(message);
        toast.error(message);
        return false;
      }
      setPendingAction(`decision:${decisionID}`);
      try {
        await signalApi.reviewResponseDecision(id, decisionID, disposition, note.trim());
        setActionError('');
        toast.success(`Decision ${disposition}`);
        await Promise.all([loadResponsePlan({ quiet: true }), loadDecisionPack({ quiet: true })]);
        return true;
      } catch (err) {
        const message = err.response?.data?.message || err.message || 'Failed to review decision';
        flashActionError(message);
        toast.error(message);
        return false;
      } finally {
        setPendingAction(null);
      }
    },
    [flashActionError, id, loadDecisionPack, loadResponsePlan]
  );

  const recordResolutionOutcome = useCallback(
    async (value) => {
      if (!id) return { ok: false };
      const payload = buildResolutionOutcomePayload(value);
      if (!payload.root_cause || !payload.mitigation) {
        return { ok: false, validation: true };
      }
      setPendingAction('resolution-learning');
      try {
        const response = await signalApi.recordResolutionOutcome(id, payload);
        // Invalidate a quiet GET that may have started before this append.
        learningLoadSeq.current += 1;
        // The backend refreshes the evidence-backed response plan as part of
        // the same mutation. Apply it through the existing monotonic guard.
        applyResponsePlan(response);
        applyResolutionLearning(response);
        setResolutionLearningError(null);
        setActionError('');
        const verificationStatus = String(
          response?.outcome?.verification_status || ''
        ).toLowerCase();
        toast.success(
          verificationStatus === 'verified'
            ? 'Resolution outcome recorded and evidence-verified'
            : verificationStatus === 'contradicted'
              ? 'Resolution outcome recorded as contradicted operator context'
              : 'Resolution outcome recorded as operator-reported knowledge'
        );
        // Re-read the authoritative learning summary so prior-case policy and
        // eligibility are never inferred from the mutation response alone.
        await Promise.all([
          loadResolutionLearning({ quiet: true }),
          loadDecisionPack({ quiet: true }),
        ]);
        return { ok: true, response };
      } catch (err) {
        const message =
          err.response?.data?.message || err.message || 'Failed to record resolution outcome';
        flashActionError(message);
        toast.error(message);
        return { ok: false, error: err };
      } finally {
        setPendingAction(null);
      }
    },
    [
      applyResolutionLearning,
      applyResponsePlan,
      flashActionError,
      id,
      loadDecisionPack,
      loadResolutionLearning,
    ]
  );

  const loadPostmortem = useCallback(async () => {
    if (!id) return false;
    setPostmortemLoading(true);
    setPostmortemError(null);
    try {
      const markdown = await signalApi.postmortem(id);
      setPostmortem(typeof markdown === 'string' ? markdown : String(markdown ?? ''));
      return true;
    } catch (err) {
      setPostmortemError(err);
      toast.error(err.message || 'Failed to load postmortem');
      return false;
    } finally {
      setPostmortemLoading(false);
    }
  }, [id]);

  return {
    incident,
    loading,
    error,
    actionError,
    pendingAction,
    lastUpdated,
    postmortem,
    postmortemLoading,
    postmortemError,
    responsePlan,
    responsePlanHistory,
    responsePlanLoading,
    responsePlanError,
    decisionPack,
    decisionPackHistory,
    decisionPackLoading,
    decisionPackError,
    resolutionGate,
    resolutionLearning,
    resolutionLearningLoading,
    resolutionLearningError,
    resolutionLearningLastUpdated,
    ack,
    assign,
    addNote,
    addFeedback,
    refreshEvidence,
    runAction,
    resolveOp,
    abortAutoMode,
    refreshResponsePlan,
    refreshDecisionPack,
    reviewResponseDecision,
    recordResolutionOutcome,
    reloadResolutionLearning: () => loadResolutionLearning(),
    loadPostmortem,
    resolve,
    overrideResolve,
    reopen,
    reload: () =>
      Promise.all([
        load({ quiet: true }),
        loadResponsePlan({ quiet: true }),
        loadDecisionPack({ quiet: true }),
        loadResolutionLearning({ quiet: true }),
      ]),
  };
}

export default useSignalIncidentDetail;
