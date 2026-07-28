import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowUp,
  ListOrdered,
  PlayCircle,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import {
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  LadderStep,
  SeatBadge,
  TwoPanel,
} from '@/pages/Harness/HarnessShared';
import {
  aggregatePlanSteps,
  asList,
  formatCount,
  formatPercent,
  formatUsdAdaptive,
  getApiErrorMessage,
  toMap,
  CLI_PROVIDER_TYPES,
} from '@/pages/Harness/harnessFormat';

const EMPTY_STEP = { provider_id: '', model: '' };
const USAGE_WINDOW = 1000;
const POLL_MS = 10_000;
// Shared seat-type list — see harnessFormat.
const CLI_TYPES = CLI_PROVIDER_TYPES;

const sortSteps = (steps) =>
  [...(steps ?? [])].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));

// The gateway ladder is fixed policy: step 1 is primary, each later step is tried
// on 429 / 5xx / timeout / bad-key, and the tail is the last resort. We describe
// the position deterministically rather than inventing a per-step condition.
const failoverCondition = (index, total) => {
  if (total <= 1) return 'no fallback';
  if (index === 0) return 'primary route';
  if (index === total - 1) return 'last resort';
  return 'on 429 · 5xx · timeout';
};

// ---- Failover simulation (an interactive what-if, clearly labelled — not a
// ledger reading). Walks the ladder: primary fails, the next step wins. Emits a
// per-step state array ('active'|'fail'|'win'|'dim') the shared LadderStep renders.
const SIM_RESULT_TEXT = {
  active: 'trying…',
  fail: '429 rate_limited',
  win: '200 OK',
};

function useFailoverSim() {
  const [steps, setSteps] = useState(null); // array of 'active'|'fail'|'win'|'dim'|null
  const [outcome, setOutcome] = useState(null); // 'win' | 'exhausted' | null
  const [running, setRunning] = useState(false);
  const timers = useRef([]);

  const clear = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setSteps(null);
    setOutcome(null);
    setRunning(false);
  }, []);

  const run = useCallback((count) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (!count) return;
    setOutcome(null);
    setRunning(true);
    const snap = (overrides) => {
      const a = new Array(count).fill(null);
      for (let i = 2; i < count; i += 1) a[i] = 'dim';
      Object.entries(overrides).forEach(([k, v]) => {
        a[Number(k)] = v;
      });
      return a;
    };
    const push = (ms, fn) => timers.current.push(setTimeout(fn, ms));
    push(150, () => setSteps(snap({ 0: 'active' })));
    if (count > 1) {
      push(950, () => setSteps(snap({ 0: 'fail', 1: 'active' })));
      push(1950, () => {
        setSteps(snap({ 0: 'fail', 1: 'win' }));
        setOutcome('win');
        setRunning(false);
      });
    } else {
      push(1200, () => {
        setSteps(snap({ 0: 'fail' }));
        setOutcome('exhausted');
        setRunning(false);
      });
    }
  }, []);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return { steps, outcome, running, run, clear };
}

// ---- Ladder (detail panel) — composes the shared <LadderStep> rungs ---------
function PlanLadder({ steps, providersById, stepStats, sim }) {
  const ordered = sortSteps(steps);
  if (ordered.length === 0) {
    return (
      <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-center text-xs text-muted-foreground">
        Direct routing — this plan has no ladder steps.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {ordered.map((step, index) => {
        const provider = providersById.get(step.provider_id);
        const isCli = provider && CLI_TYPES.has(provider.type);
        // Stats key back to the plan's own step order (parsed from the ledger
        // trace "plan step N"), not the render position.
        const stat = stepStats?.get(Number(step.order));
        const served = stat?.served ?? 0;
        const successRatio = served > 0 ? stat.ok / served : null;
        const state = sim?.[index] ?? undefined;
        const result = state && SIM_RESULT_TEXT[state] ? `→ ${SIM_RESULT_TEXT[state]}` : undefined;
        const keyLabel = provider ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="truncate">{provider.name}</span>
            {isCli && <SeatBadge>seat</SeatBadge>}
          </span>
        ) : (
          step.provider_id
        );
        return (
          <LadderStep
            key={`${step.provider_id}-${step.model}-${index}`}
            order={index + 1}
            provider={provider?.type ?? step.provider_id}
            model={step.model}
            keyLabel={keyLabel}
            condition={failoverCondition(index, ordered.length)}
            served={served > 0 ? formatCount(served) : '—'}
            success={served > 0 ? formatPercent(successRatio) : undefined}
            state={state}
            result={result}
            first={index === 0}
            last={index === ordered.length - 1}
          />
        );
      })}
    </div>
  );
}

PlanLadder.propTypes = {
  steps: PropTypes.arrayOf(PropTypes.object),
  providersById: PropTypes.instanceOf(Map),
  stepStats: PropTypes.instanceOf(Map),
  sim: PropTypes.arrayOf(PropTypes.string),
};

// Compact plan KPI — the inline "label + value" tile of the prototype's
// .plan-kpis row (not a bordered StatTile card, which is for page headers).
function PlanKpi({ label, value }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums">{value}</div>
    </div>
  );
}

PlanKpi.propTypes = { label: PropTypes.string, value: PropTypes.node };

// ---- Detail panel ---------------------------------------------------------
function PlanDetail({ plan, providersById, stepStats, assignedKeys, planSpend, onEdit }) {
  const sim = useFailoverSim();
  const stepCount = (plan.steps ?? []).length;

  const budget =
    plan.budget_usd_month != null ? `${formatUsdAdaptive(plan.budget_usd_month)} / mo` : 'No cap';
  const rate = plan.rate_rpm != null ? `${formatCount(plan.rate_rpm)} rpm` : 'No limit';
  const tokenLimit = plan.token_limit != null ? `${formatCount(plan.token_limit)} tpm` : 'No limit';

  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{plan.name}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {assignedKeys.length} {assignedKeys.length === 1 ? 'key' : 'keys'} · {stepCount}{' '}
            {stepCount === 1 ? 'step' : 'steps'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={sim.running || stepCount === 0}
            onClick={() => sim.run(stepCount)}
          >
            <PlayCircle className="h-4 w-4" />
            {sim.outcome ? 'Replay' : 'Simulate failover'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => onEdit(plan)}>
            <SlidersHorizontal className="h-4 w-4" />
            Edit ladder
          </Button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-10 gap-y-3 border-y py-3">
        <PlanKpi label="Budget" value={budget} />
        <PlanKpi label="Rate limit" value={rate} />
        <PlanKpi label="Token limit" value={tokenLimit} />
        <PlanKpi label="Spend · month" value={formatUsdAdaptive(planSpend)} />
      </div>

      <div className="mt-4">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Fallback ladder — tried in order
        </div>
        <PlanLadder
          steps={plan.steps}
          providersById={providersById}
          stepStats={stepStats}
          sim={sim.steps}
        />
        {sim.outcome === 'win' && (
          <p className="mt-2 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            Simulation: primary failed with 429 — request served by the next ladder step, 0 dropped.
          </p>
        )}
        {sim.outcome === 'exhausted' && (
          <p className="mt-2 text-[11px] font-medium text-red-600 dark:text-red-400">
            Simulation: single step with no fallback — a 429 is returned straight to the caller.
          </p>
        )}
      </div>

      <div className="mt-4 rounded-lg border border-violet-500/25 bg-violet-500/[0.06] px-3.5 py-3 text-xs text-muted-foreground">
        <b className="font-semibold text-violet-600 dark:text-violet-400">No overlays active.</b>{' '}
        All traffic on this plan follows the ladder as-is. Per-user and per-group overlays are not
        configured on this gateway.
      </div>

      <div className="mt-4">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Assigned to
        </div>
        {assignedKeys.length === 0 ? (
          <p className="text-xs text-muted-foreground">No keys assigned to this plan yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {assignedKeys.map((key) => (
              <span
                key={key.id}
                className="rounded-full border bg-muted/50 px-2.5 py-1 text-[11px] text-muted-foreground"
              >
                key: <span className="font-medium text-foreground">{key.name}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

PlanDetail.propTypes = {
  plan: PropTypes.object,
  providersById: PropTypes.instanceOf(Map),
  stepStats: PropTypes.instanceOf(Map),
  assignedKeys: PropTypes.arrayOf(PropTypes.object),
  planSpend: PropTypes.number,
  onEdit: PropTypes.func,
};

// ---- Left list row --------------------------------------------------------
function PlanListItem({ plan, keyCount, spend, sharePct, active, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'rounded-lg border px-3 py-2.5 text-left transition-colors',
        active ? 'border-primary/30 bg-primary/[0.08]' : 'border-transparent hover:bg-muted/50'
      )}
    >
      <div className="truncate text-sm font-semibold">{plan.name}</div>
      <div className="mt-0.5 text-[11px] text-muted-foreground">
        {keyCount} {keyCount === 1 ? 'key' : 'keys'} · {formatUsdAdaptive(spend)} this month
      </div>
      {/* Real relative-spend density across plans — an empty track when the plan
          has no ledger spend, never a fabricated budget percentage. */}
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary/50" style={{ width: `${sharePct}%` }} />
      </div>
    </button>
  );
}

PlanListItem.propTypes = {
  plan: PropTypes.object,
  keyCount: PropTypes.number,
  spend: PropTypes.number,
  sharePct: PropTypes.number,
  active: PropTypes.bool,
  onSelect: PropTypes.func,
};

// ---- Create / edit plan dialog --------------------------------------------
// Without `plan` it creates (POST /plans). With `plan` it edits: fields are
// pre-filled from the plan and Save PATCHes /plans/{id}, fully replacing the
// ladder steps on the gateway.
function PlanDialog({ providers, plan, onClose, onSaved }) {
  const editing = Boolean(plan);
  const [name, setName] = useState(plan?.name ?? '');
  const [budget, setBudget] = useState(
    plan?.budget_usd_month != null ? String(plan.budget_usd_month) : ''
  );
  const [rateRpm, setRateRpm] = useState(plan?.rate_rpm != null ? String(plan.rate_rpm) : '');
  const [tokenLimit, setTokenLimit] = useState(
    plan?.token_limit != null ? String(plan.token_limit) : ''
  );
  const [steps, setSteps] = useState(() => {
    const existing = sortSteps(plan?.steps).map((step) => ({
      provider_id: step.provider_id,
      model: step.model ?? '',
    }));
    return existing.length > 0 ? existing : [{ ...EMPTY_STEP }];
  });
  const [loading, setLoading] = useState(false);

  const setStep = (index, field, value) =>
    setSteps((current) =>
      current.map((step, i) => (i === index ? { ...step, [field]: value } : step))
    );

  const addStep = () => setSteps((current) => [...current, { ...EMPTY_STEP }]);

  const removeStep = (index) => setSteps((current) => current.filter((_, i) => i !== index));

  const moveStep = (index, delta) =>
    setSteps((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast.error('Name is required');
      return;
    }
    const partial = steps.findIndex(
      (step) => Boolean(step.provider_id) !== Boolean(step.model.trim())
    );
    if (partial !== -1) {
      toast.error(`Step ${partial + 1} is incomplete — pick a provider and a model, or remove it`);
      return;
    }
    const filledSteps = steps.filter((step) => step.provider_id && step.model.trim());
    const editingDirectPlan = editing && (plan?.steps?.length ?? 0) === 0;
    if (filledSteps.length === 0 && !editingDirectPlan) {
      toast.error('Add at least one ladder step (provider + model)');
      return;
    }
    setLoading(true);
    const body = {
      name: name.trim(),
      budget_usd_month: budget ? Number(budget) : undefined,
      rate_rpm: rateRpm ? Number(rateRpm) : undefined,
      token_limit: tokenLimit ? Number(tokenLimit) : undefined,
      steps: filledSteps.map((step, index) => ({
        order: index + 1,
        provider_id: step.provider_id,
        model: step.model.trim(),
      })),
    };
    try {
      const saved = editing
        ? await harnessApi.updatePlan(plan.id, body)
        : await harnessApi.createPlan(body);
      toast.success(editing ? `Plan "${name}" updated` : `Plan "${name}" created`);
      onSaved(saved);
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, editing ? 'Failed to update the plan' : 'Failed to create the plan')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit plan — ${plan.name}` : 'Create plan'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label htmlFor="plan-name">Name *</Label>
            <Input
              id="plan-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. team-eng-default"
              className="mt-1"
            />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <Label htmlFor="plan-budget">Monthly budget (USD)</Label>
              <Input
                id="plan-budget"
                type="number"
                min="0"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="optional"
                className="mt-1"
              />
            </div>
            <div className="flex-1">
              <Label htmlFor="plan-rpm">Rate limit (rpm)</Label>
              <Input
                id="plan-rpm"
                type="number"
                min="0"
                value={rateRpm}
                onChange={(e) => setRateRpm(e.target.value)}
                placeholder="optional"
                className="mt-1"
              />
            </div>
            <div className="flex-1">
              <Label htmlFor="plan-tpm">Token limit (tpm)</Label>
              <Input
                id="plan-tpm"
                type="number"
                min="0"
                value={tokenLimit}
                onChange={(e) => setTokenLimit(e.target.value)}
                placeholder="optional"
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <Label className="mb-1 block">
              Ladder steps — tried in order {editing && (plan?.steps?.length ?? 0) === 0 ? '' : '*'}
            </Label>
            <p className="mb-2 text-xs text-muted-foreground">
              Step 1 is the primary route; each later step is tried when the previous one fails with
              429, 5xx, a timeout, or a bad provider key.
            </p>
            <div className="flex flex-col gap-2">
              {steps.map((step, index) => (
                <div key={index} className="flex items-center gap-2">
                  <span className="w-5 font-mono text-xs tabular-nums text-muted-foreground">
                    {index + 1}.
                  </span>
                  <select
                    aria-label={`Step ${index + 1} provider`}
                    className="w-44 rounded border border-input bg-background px-2 py-1.5 text-sm"
                    value={step.provider_id}
                    onChange={(e) => setStep(index, 'provider_id', e.target.value)}
                  >
                    <option value="">— provider —</option>
                    {providers.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.name} ({provider.type})
                      </option>
                    ))}
                  </select>
                  <Input
                    aria-label={`Step ${index + 1} model`}
                    value={step.model}
                    onChange={(e) => setStep(index, 'model', e.target.value)}
                    placeholder="model id, e.g. command-r-08-2024"
                    className="flex-1 font-mono text-xs"
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Move step ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => moveStep(index, -1)}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Move step ${index + 1} down`}
                    disabled={index === steps.length - 1}
                    onClick={() => moveStep(index, 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove step ${index + 1}`}
                    className="text-destructive hover:text-destructive"
                    disabled={steps.length === 1}
                    onClick={() => removeStep(index)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
            <Button size="sm" variant="outline" className="mt-2" onClick={addStep}>
              + Add step
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={loading}>
            {loading
              ? editing
                ? 'Saving…'
                : 'Creating…'
              : editing
                ? 'Save changes'
                : 'Create plan'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

PlanDialog.propTypes = {
  providers: PropTypes.arrayOf(PropTypes.object),
  plan: PropTypes.object,
  onClose: PropTypes.func,
  onSaved: PropTypes.func,
};

export default function HarnessPlans() {
  const [plans, setPlans] = useState([]);
  const [providers, setProviders] = useState([]);
  const [keys, setKeys] = useState([]);
  const [usage, setUsage] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editPlan, setEditPlan] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  // Keep a ref to the loader so the polling effect need not re-subscribe.
  const loadRef = useRef(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [plansPayload, providersPayload, keysPayload, usagePayload] = await Promise.all([
        harnessApi.plans(),
        harnessApi.providers(),
        harnessApi.keys(),
        harnessApi.usage({ limit: USAGE_WINDOW }),
      ]);
      const planList = asList(plansPayload);
      setPlans(planList);
      setProviders(asList(providersPayload));
      setKeys(asList(keysPayload));
      setUsage(asList(usagePayload));
      setSelectedId((current) =>
        current && planList.some((p) => p.id === current) ? current : (planList[0]?.id ?? null)
      );
      setError('');
    } catch (err) {
      if (!silent) setError(getApiErrorMessage(err, 'Failed to load plans.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  loadRef.current = load;

  useEffect(() => {
    load();
  }, [load]);

  // Visibility-aware 10s polling: never poll a hidden tab; refresh on return.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') loadRef.current?.({ silent: true });
    };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const providersById = useMemo(() => toMap(providers), [providers]);
  const keysById = useMemo(() => toMap(keys), [keys]);
  const planStepStats = useMemo(() => aggregatePlanSteps(usage, keysById), [usage, keysById]);

  // Real per-plan assigned keys + month spend, derived from the keys list.
  const keysByPlan = useMemo(() => {
    const map = new Map();
    for (const key of keys) {
      const list = map.get(key.plan_id) || [];
      list.push(key);
      map.set(key.plan_id, list);
    }
    return map;
  }, [keys]);

  const planSpend = useCallback(
    (planId) =>
      (keysByPlan.get(planId) ?? []).reduce((sum, k) => sum + (Number(k.spend_month_usd) || 0), 0),
    [keysByPlan]
  );

  const maxSpend = useMemo(
    () => plans.reduce((m, p) => Math.max(m, planSpend(p.id)), 0),
    [plans, planSpend]
  );

  const selectedPlan = plans.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ListOrdered className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Plans &amp; ladders</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!selectedPlan}
            onClick={() => setEditPlan(selectedPlan)}
          >
            Edit plan
          </Button>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            + New plan
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        A plan defines the fallback ladder, budget, and rate limits shared by the virtual keys
        attached to it. Served / success per step come from the request ledger.
      </p>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={() => load()} />}
      {!loading && !error && plans.length === 0 && (
        <HarnessEmpty message="No plans yet. Create one to define a fallback ladder for virtual keys." />
      )}

      {!loading && !error && plans.length > 0 && (
        <TwoPanel
          ratio="256px_1fr"
          list={
            <div className="flex flex-col gap-1 rounded-lg border bg-card p-1.5 shadow-sm">
              {plans.map((plan) => {
                const assigned = keysByPlan.get(plan.id) ?? [];
                const spend = planSpend(plan.id);
                return (
                  <PlanListItem
                    key={plan.id}
                    plan={plan}
                    keyCount={assigned.length}
                    spend={spend}
                    sharePct={maxSpend > 0 ? (spend / maxSpend) * 100 : 0}
                    active={plan.id === selectedId}
                    onSelect={() => setSelectedId(plan.id)}
                  />
                );
              })}
            </div>
          }
          detail={
            selectedPlan ? (
              <PlanDetail
                key={selectedPlan.id}
                plan={selectedPlan}
                providersById={providersById}
                stepStats={planStepStats.get(selectedPlan.id)}
                assignedKeys={keysByPlan.get(selectedPlan.id) ?? []}
                planSpend={planSpend(selectedPlan.id)}
                onEdit={setEditPlan}
              />
            ) : (
              <HarnessEmpty message="Select a plan to see its ladder." />
            )
          }
        />
      )}

      {showCreate && (
        <PlanDialog
          providers={providers}
          onClose={() => setShowCreate(false)}
          onSaved={(created) => {
            setShowCreate(false);
            // Select the plan we just created; load() keeps a selection that
            // exists in the refreshed list, so this survives the refetch.
            if (created?.id) setSelectedId(created.id);
            load();
          }}
        />
      )}

      {editPlan && (
        <PlanDialog
          plan={editPlan}
          providers={providers}
          onClose={() => setEditPlan(null)}
          onSaved={(saved) => {
            setEditPlan(null);
            // Refetch so the detail panel reflects the saved ladder.
            if (saved?.id) setSelectedId(saved.id);
            load();
          }}
        />
      )}
    </div>
  );
}
