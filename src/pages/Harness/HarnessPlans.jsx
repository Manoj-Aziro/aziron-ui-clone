import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, ListOrdered, Trash2 } from 'lucide-react';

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
import { harnessApi } from '@/services/harnessApiService';
import {
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  ProviderLabel,
} from '@/pages/Harness/HarnessShared';
import { asList, formatCount, formatUsd, getApiErrorMessage } from '@/pages/Harness/harnessFormat';

const EMPTY_STEP = { provider_id: '', model: '' };

const sortSteps = (steps) =>
  [...(steps ?? [])].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));

function PlanLadder({ steps, providers }) {
  const ordered = sortSteps(steps);
  if (ordered.length === 0) {
    return <p className="text-xs text-muted-foreground">Direct routing — no ladder steps.</p>;
  }

  const providerOf = (providerId) => providers.find((provider) => provider.id === providerId);

  return (
    <ol className="flex flex-col gap-1.5">
      {ordered.map((step, index) => {
        const provider = providerOf(step.provider_id);
        return (
          <li
            key={`${step.provider_id}-${step.model}-${index}`}
            className="flex items-center gap-3 rounded border bg-background px-3 py-2 text-xs"
          >
            <span className="w-5 font-mono tabular-nums text-muted-foreground">{index + 1}.</span>
            <ProviderLabel provider={provider?.type} name={provider?.name || step.provider_id} />
            <span className="font-mono">{step.model}</span>
            {index === 0 ? (
              <span className="ml-auto text-muted-foreground">primary</span>
            ) : (
              <span className="ml-auto text-muted-foreground">failover {index}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

PlanLadder.propTypes = {
  steps: PropTypes.arrayOf(PropTypes.object),
  providers: PropTypes.arrayOf(PropTypes.object),
};

function CreatePlanDialog({ providers, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [rateRpm, setRateRpm] = useState('');
  const [steps, setSteps] = useState([{ ...EMPTY_STEP }]);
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
    const filledSteps = steps.filter((step) => step.provider_id && step.model.trim());
    if (filledSteps.length === 0) {
      toast.error('Add at least one ladder step (provider + model)');
      return;
    }
    setLoading(true);
    try {
      await harnessApi.createPlan({
        name: name.trim(),
        budget_usd_month: budget ? Number(budget) : undefined,
        rate_rpm: rateRpm ? Number(rateRpm) : undefined,
        steps: filledSteps.map((step, index) => ({
          order: index + 1,
          provider_id: step.provider_id,
          model: step.model.trim(),
        })),
      });
      toast.success(`Plan "${name}" created`);
      onCreated();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to create the plan'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create plan</DialogTitle>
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
          </div>

          <div>
            <Label className="mb-1 block">Ladder steps — tried in order *</Label>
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
            {loading ? 'Creating…' : 'Create plan'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

CreatePlanDialog.propTypes = {
  providers: PropTypes.arrayOf(PropTypes.object),
  onClose: PropTypes.func,
  onCreated: PropTypes.func,
};

export default function HarnessPlans() {
  const [plans, setPlans] = useState([]);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [plansPayload, providersPayload] = await Promise.all([
        harnessApi.plans(),
        harnessApi.providers(),
      ]);
      setPlans(asList(plansPayload));
      setProviders(asList(providersPayload));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load plans.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ListOrdered className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Plans</h1>
        </div>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          + Create plan
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        A plan defines the fallback ladder, budget, and rate limits shared by the virtual keys
        attached to it.
      </p>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={load} />}
      {!loading && !error && plans.length === 0 && (
        <HarnessEmpty message="No plans yet. Create one to define a fallback ladder for virtual keys." />
      )}

      {!loading && !error && plans.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {plans.map((plan) => (
            <div key={plan.id} className="rounded-lg border bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold">{plan.name}</h2>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {plan.budget_usd_month != null
                    ? `${formatUsd(plan.budget_usd_month)} / month`
                    : 'no budget cap'}
                  {' · '}
                  {plan.rate_rpm != null ? `${formatCount(plan.rate_rpm)} rpm` : 'no rate limit'}
                </p>
              </div>
              <div className="mt-3">
                <PlanLadder steps={plan.steps} providers={providers} />
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <CreatePlanDialog
          providers={providers}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}
    </div>
  );
}
