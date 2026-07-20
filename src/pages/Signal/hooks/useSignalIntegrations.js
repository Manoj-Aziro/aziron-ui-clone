import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// Source configuration, canonical health, historical overview counts, delivery
// routing, and AWS onboarding are independent last-known-good snapshots. The
// hook polls every 2500ms while visible; mutations call reload() afterwards.

const POLL_MS = 2500;

function sourceKey(source) {
  return source?.key || source?.source || source?.name || '';
}

function normalizeSourceHealth(response) {
  const payload = Array.isArray(response)
    ? response
    : response?.sources || response?.source_health || [];
  if (Array.isArray(payload)) return payload.filter((source) => sourceKey(source));
  if (!payload || typeof payload !== 'object') return [];
  return Object.entries(payload).map(([key, value]) => ({
    key,
    ...(value && typeof value === 'object' ? value : {}),
  }));
}

// Configuration and health are deliberately kept as separate last-known-good
// snapshots. The merged rows make the backend health state authoritative while
// preserving configuration-only fields used by the setup controls.
export function mergeIntegrationSources(configuredSources, healthSources) {
  const configurations = Array.isArray(configuredSources) ? configuredSources : [];
  const health = Array.isArray(healthSources) ? healthSources : [];
  const healthByKey = new Map(health.map((item) => [sourceKey(item), item]));
  const configuredKeys = new Set(configurations.map(sourceKey));
  const rows = configurations.map((source) => ({
    ...source,
    health: healthByKey.get(sourceKey(source)) || null,
  }));

  // If configuration is temporarily unavailable, source health still provides
  // enough identity to keep the operational read surface visible.
  health.forEach((item) => {
    const key = sourceKey(item);
    if (configuredKeys.has(key)) return;
    rows.push({
      key,
      name: item.name || key,
      kind: item.kind || 'alerts',
      enabled: item.enabled !== false,
      description: 'Configuration details are temporarily unavailable.',
      configurationUnavailable: true,
      health: item,
    });
  });
  return rows;
}

export function useSignalIntegrations({ admin = false } = {}) {
  const loadSeq = useRef(0);
  const hasSources = useRef(false);
  const [configuredSources, setConfiguredSources] = useState([]);
  const [sourceHealth, setSourceHealth] = useState([]);
  const [delivery, setDelivery] = useState(null);
  const [awsStack, setAwsStack] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [optionalErrors, setOptionalErrors] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      const seq = loadSeq.current + 1;
      loadSeq.current = seq;
      if (!quiet) setLoading(true);

      const [sourcesResult, healthResult, deliveryResult, overviewResult, awsResult] =
        await Promise.allSettled([
          signalApi.integrations(),
          signalApi.sourceHealth(),
          signalApi.delivery(),
          signalApi.overview(),
          admin ? signalApi.awsStack() : Promise.resolve(null),
        ]);
      if (loadSeq.current !== seq) return;

      if (sourcesResult.status === 'fulfilled') {
        const nextSources = Array.isArray(sourcesResult.value)
          ? sourcesResult.value
          : sourcesResult.value?.sources || [];
        hasSources.current = true;
        setConfiguredSources(nextSources);
        setError(null);
        setLastUpdated(new Date());
      } else {
        setError(sourcesResult.reason);
        if (!quiet && !hasSources.current) {
          toast.error(sourcesResult.reason?.message || 'Failed to load integrations');
        }
      }

      const nextOptionalErrors = [];
      if (healthResult.status === 'fulfilled') {
        setSourceHealth(normalizeSourceHealth(healthResult.value));
      } else {
        nextOptionalErrors.push('source health');
      }
      if (deliveryResult.status === 'fulfilled') setDelivery(deliveryResult.value || {});
      else nextOptionalErrors.push('delivery');
      if (overviewResult.status === 'fulfilled') setOverview(overviewResult.value || {});
      else nextOptionalErrors.push('source statistics');
      if (awsResult.status === 'fulfilled') setAwsStack(awsResult.value || null);
      else if (admin) nextOptionalErrors.push('AWS onboarding');
      setOptionalErrors(nextOptionalErrors);
      setLoading(false);
    },
    [admin]
  );

  useEffect(() => {
    const first = window.setTimeout(() => load(), 0);
    const id = window.setInterval(() => {
      if (!document.hidden) load({ quiet: true });
    }, POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [load]);

  const reload = useCallback(() => load({ quiet: true }), [load]);

  // Per-source ingest stats keyed by source key, from the overview snapshot.
  const sourceStats = overview?.sources || {};
  const sources = useMemo(
    () => mergeIntegrationSources(configuredSources, sourceHealth),
    [configuredSources, sourceHealth]
  );

  return {
    sources,
    delivery,
    awsStack,
    overview,
    sourceHealth,
    sourceStats,
    loading,
    error,
    optionalErrors,
    lastUpdated,
    reload,
  };
}

export default useSignalIntegrations;
