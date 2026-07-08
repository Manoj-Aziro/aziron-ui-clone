import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  BrainCircuit,
  Database,
  Filter,
  GitFork,
  History,
  Network,
  Scale,
  Target,
} from 'lucide-react';

import { InlineParts, PrLink } from '@/components/pulse/test-control/PulseTestControlPrimitives';
import { LIVE_QUERY_OPTIONS } from '@/components/pulse/dashboard/pulseDashboardData';
import { pulseApi } from '@/services/pulseApiService';

export const PAGE_META = {
  signalchain: {
    title: 'SignalChain',
    subtitle: 'Impact -> Risk -> Selector -> Flake -> Auditor, with loopback re-execution',
    icon: GitFork,
  },
  selection: {
    title: 'Selection',
    subtitle: 'Review what changed, which tests Pulse picked, and what QA should check next',
    icon: Filter,
  },
  'change-graph': {
    title: 'Change graph',
    subtitle: 'PR -> changed symbols -> dependent modules -> candidate suites',
    icon: Network,
  },
  coverage: {
    title: 'Coverage',
    subtitle: 'Retained coverage, changed-line coverage, mutation lift, and Sonar attestation',
    icon: Target,
  },
  flake: {
    title: 'Flake docket',
    subtitle: 'Per-repo flaky test state, quarantine decisions, and fix PR queue',
    icon: Scale,
  },
  'risk-model': {
    title: 'Risk model',
    subtitle: 'Per-repo P(fail) features, calibration, drift, and retrain history',
    icon: BrainCircuit,
  },
  'code-intelligence': {
    title: 'Code intelligence',
    subtitle: 'Symbol graph, multi-repo dependencies, changed symbols, and impacted tests',
    icon: Database,
  },
  'shadow-replay': {
    title: 'Shadow replay',
    subtitle: '100 merge replay: Pulse selected set vs full-suite outcome',
    icon: History,
  },
};

export const OPTIONAL_RUN_READ_OPTIONS = { skipUnauthorizedLogout: true };

export function pageKeyFromPath(pathname) {
  if (pathname.includes('/flow')) return 'signalchain';
  if (pathname.includes('/signalchain')) return 'signalchain';
  if (pathname.includes('/selection')) return 'selection';
  if (pathname.includes('/change-graph')) return 'change-graph';
  if (pathname.includes('/coverage')) return 'coverage';
  if (pathname.includes('/flake')) return 'flake';
  if (pathname.includes('/risk-model')) return 'risk-model';
  if (pathname.includes('/code-intel')) return 'code-intelligence';
  if (pathname.includes('/code-intelligence')) return 'code-intelligence';
  if (pathname.includes('/shadow-replay')) return 'shadow-replay';
  return 'signalchain';
}

function formatSignalCount(value, fallback = 'unavailable') {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString() : fallback;
}

function runSubtitleLensKey(pageKey) {
  if (pageKey === 'risk-model') return 'risk';
  if (pageKey === 'code-intelligence') return 'code-intel';
  if (pageKey === 'shadow-replay') return 'shadow';
  return pageKey;
}

function enrichRunLensData(data, bundle) {
  if (!data || !bundle) return data;
  const run = bundle.run || bundle;
  if (!run || typeof run !== 'object') return data;
  return {
    ...data,
    pr_number: data.pr_number ?? run.pr_number,
    pr_url: data.pr_url || run.pr_url,
    pr_title: data.pr_title || run.pr_title,
    repo_full_name: data.repo_full_name || run.repo_full_name || run.repo,
  };
}

function needsRunMetadataBundle(data, lensKey) {
  if (!data || typeof data !== 'object') return true;
  if (lensKey === 'change-graph' && data.pr_number != null) return false;
  return data.pr_number != null && !data.pr_url && !data.repo_full_name && !data.repo;
}

async function enrichWithOptionalRunMetadata(run, data, lensKey) {
  if (!needsRunMetadataBundle(data, lensKey)) return data;
  const bundle = await pulseApi.testRun(run, OPTIONAL_RUN_READ_OPTIONS).catch(() => null);
  return enrichRunLensData(data, bundle);
}

export function useRunLens(lensKey, estateKey, { optionalRunRead = false } = {}) {
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const run = params.get('run');
  const shouldFetch = Boolean(run || estateKey);
  const queryKey = useMemo(() => {
    if (run) return ['pulse', 'test-control', 'run-lens', run, lensKey, optionalRunRead];
    if (estateKey) return ['pulse', 'test-control', 'estate-lens', estateKey];
    return ['pulse', 'test-control', 'idle', lensKey, optionalRunRead];
  }, [estateKey, lensKey, optionalRunRead, run]);

  const query = useQuery({
    queryKey,
    enabled: shouldFetch,
    queryFn: async () => {
      try {
        if (!run) return await pulseApi.testControlLens(estateKey);
        const data = await pulseApi.runLens(
          run,
          lensKey,
          optionalRunRead ? OPTIONAL_RUN_READ_OPTIONS : undefined
        );
        return await enrichWithOptionalRunMetadata(run, data, lensKey);
      } catch {
        return null;
      }
    },
    ...LIVE_QUERY_OPTIONS,
  });

  const refresh = useCallback(() => {
    if (!shouldFetch) return;
    queryClient.invalidateQueries({
      queryKey,
      exact: true,
      refetchType: 'active',
    });
  }, [queryClient, queryKey, shouldFetch]);

  return {
    data: query.data ?? null,
    loading: shouldFetch && query.isPending,
    run,
    estate: !run && Boolean(estateKey && query.data),
    refresh,
  };
}

export function useRunPageSubtitle(lensKey, fallbackSubtitle) {
  const apiLensKey = runSubtitleLensKey(lensKey);
  const { data, run } = useRunLens(apiLensKey, undefined, { optionalRunRead: true });

  return useMemo(() => {
    if (!run || !data) return fallbackSubtitle;
    if (data.pr_number == null && data.selected == null) return fallbackSubtitle;

    const pr =
      data.pr_number != null ? (
        <PrLink key="pr" data={data} label={`PR ${data.pr_number}`} />
      ) : null;

    if (lensKey === 'selection') {
      const changed =
        data.changed_files == null
          ? 'changed files unavailable'
          : `${formatSignalCount(data.changed_files)} files changed`;
      const selected =
        data.selected == null && data.total_unit == null
          ? 'unit test selection unavailable'
          : `${formatSignalCount(data.selected)} of ${formatSignalCount(
              data.total_unit
            )} unit tests selected`;
      const parts = [pr, changed, selected].filter(Boolean);
      return <InlineParts parts={parts} />;
    }

    if (lensKey !== 'signalchain') {
      return pr ? <InlineParts parts={[pr, fallbackSubtitle]} /> : fallbackSubtitle;
    }

    const ranked =
      data.selected == null && data.candidates == null
        ? 'ranked tests unavailable'
        : `${formatSignalCount(data.selected)} of ${formatSignalCount(data.candidates)} ranked`;
    const loopbacks = Array.isArray(data.loopbacks) ? data.loopbacks.length : null;
    const parts = [
      pr,
      ranked,
      loopbacks == null
        ? 'loopbacks unavailable'
        : loopbacks === 1
          ? '1 loopback fired'
          : `${loopbacks} loopbacks fired`,
    ].filter(Boolean);
    return <InlineParts parts={parts} />;
  }, [data, fallbackSubtitle, lensKey, run]);
}
