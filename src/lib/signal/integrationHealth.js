const SOURCE_STATES = {
  disabled: { label: 'disabled', tone: 'text-muted-foreground' },
  unconfigured: { label: 'unconfigured', tone: 'text-muted-foreground' },
  never_seen: { label: 'never seen', tone: 'text-muted-foreground' },
  receiving: { label: 'receiving', tone: 'text-success' },
  idle: { label: 'idle', tone: 'text-amber-600 dark:text-amber-400' },
  stale: { label: 'stale', tone: 'text-destructive' },
  rejecting: { label: 'rejecting', tone: 'text-destructive' },
  degraded: { label: 'degraded', tone: 'text-amber-600 dark:text-amber-400' },
};

function normalizedHealthState(health) {
  const explicit = String(health?.state || health?.status || '')
    .trim()
    .toLowerCase()
    .replaceAll('-', '_')
    .replaceAll(' ', '_');
  if (explicit === 'healthy') return 'receiving';
  return SOURCE_STATES[explicit] ? explicit : '';
}

// The cadence-aware backend health state is the only authority for receiving,
// idle, stale, rejecting, and degraded. Overview stats are historical activity
// and must never promote a source to receiving.
export function sourceState(source) {
  const healthState = normalizedHealthState(source?.health);
  if (healthState) return { state: healthState, ...SOURCE_STATES[healthState] };
  if (source?.health?.enabled === false) {
    return { state: 'disabled', ...SOURCE_STATES.disabled };
  }
  if (source?.health?.configured === false) {
    return { state: 'unconfigured', ...SOURCE_STATES.unconfigured };
  }
  if (!source?.enabled) return { state: 'disabled', ...SOURCE_STATES.disabled };
  return { state: 'degraded', ...SOURCE_STATES.degraded };
}

export function sourceActivity(source, stats) {
  const health = source?.health || {};
  return {
    count:
      stats?.count ??
      stats?.events ??
      stats?.accepted ??
      stats?.ingested ??
      health.accepted ??
      null,
    lastSeen:
      health.last_accepted ||
      health.last_success_at ||
      health.last_seen ||
      stats?.last_seen ||
      null,
    rejected: health.rejected ?? source?.rejected ?? 0,
  };
}
