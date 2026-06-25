const VALID_RISK_BUDGETS = new Set(['safe', 'balanced', 'aggressive']);

export const SERVER_TEST_RUN_DEFAULTS = {
  riskBudget: 'balanced',
  includeQuarantined: false,
  runtimePool: 'k8s-pr-pipelines',
  runnerCount: 4,
  maxRunnerCount: 64,
  rolloutMode: 'shadow',
};

const objectOrEmpty = (value) => (value && typeof value === 'object' ? value : {});

export function normalizeTestControlSettings(value) {
  const obj = objectOrEmpty(value);
  return objectOrEmpty(obj.settings || obj);
}

function firstString(...values) {
  for (const value of values) {
    const text = String(value || '').trim();
    if (text) return text;
  }
  return '';
}

function numberValue(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function boolValue(value, fallback) {
  if (typeof value === 'boolean') return value;
  return fallback;
}

function clampInt(value, min, max, fallback) {
  const n = numberValue(value);
  const v = n == null ? fallback : Math.round(n);
  return Math.max(min, Math.min(max, v));
}

export function normalizeRiskBudget(value, fallback = SERVER_TEST_RUN_DEFAULTS.riskBudget) {
  const text = String(value || '')
    .trim()
    .toLowerCase();
  return VALID_RISK_BUDGETS.has(text) ? text : fallback;
}

export function runtimePoolsFrom(settingsInput, fleetInput) {
  const settings = normalizeTestControlSettings(settingsInput);
  const fleet = objectOrEmpty(fleetInput);
  const runtime = objectOrEmpty(settings.runtime);
  const fleetRuntime = objectOrEmpty(fleet.runtime);
  const raw = [
    ...(Array.isArray(runtime.pools) ? runtime.pools : []),
    ...(Array.isArray(settings.runtime_pools) ? settings.runtime_pools : []),
    ...(Array.isArray(fleetRuntime.pools) ? fleetRuntime.pools : []),
    ...(Array.isArray(fleet.pools) ? fleet.pools : []),
    runtime.pool,
    settings.runtime_pool,
    SERVER_TEST_RUN_DEFAULTS.runtimePool,
  ];
  return [...new Set(raw.map((pool) => String(pool || '').trim()).filter(Boolean))];
}

export function fleetCapacity(fleetInput) {
  const fleet = objectOrEmpty(fleetInput);
  const runners = Array.isArray(fleet.runners) ? fleet.runners : [];
  const cap = objectOrEmpty(fleet.capacity);
  const slotsTotal =
    numberValue(cap.slots_total) ??
    runners.reduce((sum, runner) => sum + (numberValue(runner.max_jobs) || 0), 0);
  const slotsBusy =
    numberValue(cap.slots_busy) ??
    runners.reduce((sum, runner) => sum + (numberValue(runner.jobs) || 0), 0);
  const slotsFree = numberValue(cap.slots_free) ?? Math.max(slotsTotal - slotsBusy, 0);
  const runnersReady =
    numberValue(cap.runners_ready) ??
    runners.filter((runner) => runner.status === 'ready' && !(numberValue(runner.jobs) || 0))
      .length;
  const runnersBusy =
    numberValue(cap.runners_busy) ??
    runners.filter((runner) => (numberValue(runner.jobs) || 0) > 0).length;
  const runnersLive =
    numberValue(fleet.runners_live) ??
    (runners.length ? runners.length : numberValue(cap.runners_live) || 0);
  return { slotsTotal, slotsBusy, slotsFree, runnersReady, runnersBusy, runnersLive };
}

export function maxRunnerCountFrom(settingsInput, fleetInput) {
  const settings = normalizeTestControlSettings(settingsInput);
  const runtime = objectOrEmpty(settings.runtime);
  const configured =
    numberValue(runtime.max_runner_count) ??
    numberValue(runtime.runner_max) ??
    numberValue(settings.max_runner_count) ??
    SERVER_TEST_RUN_DEFAULTS.maxRunnerCount;
  const { slotsFree } = fleetCapacity(fleetInput);
  const liveCap = slotsFree > 0 ? slotsFree : configured;
  return Math.max(1, Math.min(configured, liveCap, SERVER_TEST_RUN_DEFAULTS.maxRunnerCount));
}

export function testRunDefaults({
  settings: settingsInput,
  fleet,
  repoFullName,
  selectedTestCount,
} = {}) {
  const settings = normalizeTestControlSettings(settingsInput);
  const risk = objectOrEmpty(settings.risk_budget);
  const selection = objectOrEmpty(settings.selection);
  const runtime = objectOrEmpty(settings.runtime);
  const pools = runtimePoolsFrom(settings, fleet);
  const maxRunnerCount = maxRunnerCountFrom(settings, fleet);
  const desiredRunnerCount =
    numberValue(runtime.runner_count) ??
    numberValue(settings.runner_count) ??
    SERVER_TEST_RUN_DEFAULTS.runnerCount;
  const selectionCap = numberValue(selectedTestCount);
  const runnerCap =
    selectionCap && selectionCap > 0 ? Math.min(maxRunnerCount, selectionCap) : maxRunnerCount;
  const repoRollout = repoFullName ? objectOrEmpty(settings.rollout)[repoFullName] : '';

  return {
    riskBudget: normalizeRiskBudget(
      firstString(
        risk.default_budget,
        risk.default,
        risk.mode,
        settings.default_risk_budget,
        settings.risk_budget_default,
        settings.risk_budget
      )
    ),
    includeQuarantined: boolValue(
      selection.include_quarantined ?? settings.include_quarantined ?? settings.includeQuarantined,
      SERVER_TEST_RUN_DEFAULTS.includeQuarantined
    ),
    runtimePool: firstString(
      runtime.pool,
      settings.runtime_pool,
      pools[0],
      SERVER_TEST_RUN_DEFAULTS.runtimePool
    ),
    runtimePools: pools,
    runnerCount: clampInt(desiredRunnerCount, 1, runnerCap, SERVER_TEST_RUN_DEFAULTS.runnerCount),
    maxRunnerCount,
    rolloutMode: firstString(
      repoRollout,
      settings.rollout_mode,
      SERVER_TEST_RUN_DEFAULTS.rolloutMode
    ),
  };
}

export function rolloutLabel(mode) {
  const text = String(mode || SERVER_TEST_RUN_DEFAULTS.rolloutMode)
    .trim()
    .toLowerCase();
  if (text === 'enforce') return 'enforce';
  if (text === 'advisory') return 'advisory';
  if (text === 'warming') return 'warming';
  return 'shadow';
}

export function rolloutDetail(mode) {
  const label = rolloutLabel(mode);
  if (label === 'enforce') return 'Pulse selection gates the build';
  if (label === 'advisory') return 'selection posted, full suite still runs';
  if (label === 'warming') return 'collecting baseline evidence';
  return 'observe only';
}

export function selectionPreviewLabel(selectionMode) {
  return selectionMode === 'full_suite' ? 'full requested suite' : 'selection preview unavailable';
}

export function runtimeStatusLabel(fleetInput) {
  const cap = fleetCapacity(fleetInput);
  if (!fleetInput) return { value: 'unavailable', note: 'fleet API unavailable', live: false };
  if (cap.runnersLive <= 0)
    return { value: 'warm pool offline', note: 'no live runners', live: false };
  return {
    value: `${cap.slotsFree} free slot${cap.slotsFree === 1 ? '' : 's'}`,
    note: `${cap.runnersReady} ready · ${cap.runnersBusy} busy · ${cap.slotsTotal} total`,
    live: cap.slotsFree > 0,
  };
}
