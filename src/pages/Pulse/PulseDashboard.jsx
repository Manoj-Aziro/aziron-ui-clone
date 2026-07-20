import { useCallback, useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';

import { useHeaderActions } from '@/components/app-layout';
import PulseCommandPalette from '@/components/pulse/PulseCommandPalette';
import PulseWorkbench from '@/components/pulse/PulseWorkbench';
import PulseAttentionSection from '@/components/pulse/dashboard/PulseAttentionSection';
import PulseDashboardHeader from '@/components/pulse/dashboard/PulseDashboardHeader';
import { PulseDashboardSkeleton } from '@/components/pulse/dashboard/PulseDashboardSkeletons';
import PulseFleetSection from '@/components/pulse/dashboard/PulseFleetSection';
import PulseInboxSection from '@/components/pulse/dashboard/PulseInboxSection';
import PulseLiveStreamSection from '@/components/pulse/dashboard/PulseLiveStreamSection';
import {
  DRILLDOWNS,
  EMPTY_LIST,
  EMPTY_OBJECT,
  PULSE_QUERY_KEYS,
  formatNumber,
} from '@/components/pulse/dashboard/pulseDashboardData';
import { usePulseDashboardData } from '@/components/pulse/dashboard/usePulseDashboardData';
import { usePulseDashboardQueries } from '@/components/pulse/dashboard/usePulseDashboardQueries';
import { useViewportGate } from '@/components/pulse/dashboard/useViewportGate';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { emptyFilters } from '@/lib/pulse/filters';
import { testRunDefaults } from '@/lib/pulse/runDefaults';
import { PulseStartRunDialog } from '@/pages/Pulse/PulseStartRun';
import { isQueuedCommand, queuedCommandMessage } from '@/services/pulseCommandResult';
import { pulseApi } from '@/services/pulseApiService';

const initialIncidentForm = {
  title: '',
  body: '',
  repo_full_name: '',
  html_url: '',
};

export default function PulseDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setHideAppHeader } = useHeaderActions();
  const loadErrorRef = useRef(null);
  const drilldownErrorRef = useRef(null);
  const [incidentForm, setIncidentForm] = useState(initialIncidentForm);
  const [incidentSheetOpen, setIncidentSheetOpen] = useState(false);
  const [startRunOpen, setStartRunOpen] = useState(false);
  const [startingItem, setStartingItem] = useState(null);
  const [activityFilter, setActivityFilter] = useState('all');
  const [filters, setFilters] = useState(() => emptyFilters());
  const [view, setView] = useState('board');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [drilldown, setDrilldown] = useState(null);

  const { ref: fleetGateRef, isActive: isFleetActive } = useViewportGate();
  const { ref: attentionGateRef, isActive: isAttentionActive } = useViewportGate();
  const { ref: inboxGateRef, isActive: isInboxActive } = useViewportGate();
  const { ref: liveGateRef, isActive: isLiveActive } = useViewportGate();
  const {
    autonomy,
    autonomyQuery,
    connections,
    dashboard,
    dashboardQuery,
    fleet,
    flowRuns,
    inbox,
    isInitialLoading,
    isRefreshing,
    lastUpdated,
    repoIntelligence,
    sectionStates,
    sessions,
    testControlSettings,
    testRuns,
  } = usePulseDashboardQueries({
    inboxFilters: filters,
    isAttentionActive,
    isFleetActive,
    isInboxActive,
    isLiveActive,
  });

  const refreshPulseQueries = useCallback(
    (refetchType = 'active') =>
      queryClient.invalidateQueries({
        queryKey: ['pulse'],
        refetchType,
      }),
    [queryClient]
  );

  const manualRefresh = () => {
    refreshPulseQueries();
    dashboardQuery.refetch();
  };

  const { mutate: toggleAutonomyMutate, isPending: isSavingAutonomy } = useMutation({
    mutationFn: (patch) => pulseApi.updateAutonomy(patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: PULSE_QUERY_KEYS.autonomy, exact: true });
      const previous = queryClient.getQueryData(PULSE_QUERY_KEYS.autonomy);
      queryClient.setQueryData(PULSE_QUERY_KEYS.autonomy, (current) => ({
        ...((current && typeof current === 'object' ? current : EMPTY_OBJECT) || EMPTY_OBJECT),
        ...patch,
      }));
      return { previous };
    },
    onError: (error, _patch, context) => {
      queryClient.setQueryData(PULSE_QUERY_KEYS.autonomy, context?.previous ?? null);
      toast.error(error.message || 'Failed to update Auto Mode');
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(PULSE_QUERY_KEYS.autonomy, saved);
    },
    onSettled: () => refreshPulseQueries(),
  });

  const { mutateAsync: syncInboxAsync, isPending: isSyncingInbox } = useMutation({
    mutationFn: async (repos) => {
      const results = await Promise.allSettled(
        repos.map((repo) => pulseApi.backfillInbox(repo.id))
      );
      return results.reduce(
        (summary, result) => {
          if (result.status === 'fulfilled') {
            summary.inserted += result.value?.inserted || 0;
            summary.updated += result.value?.updated || 0;
            return summary;
          }
          summary.failed += 1;
          return summary;
        },
        { inserted: 0, updated: 0, failed: 0 }
      );
    },
  });

  const { mutateAsync: stopAllSessionsAsync, isPending: isStoppingAllSessions } = useMutation({
    mutationFn: () => pulseApi.cancelAllSessions(),
  });

  const { mutateAsync: calibrateAsync, isPending: isCalibrating } = useMutation({
    mutationFn: () => pulseApi.calibrateRiskModel(),
  });

  const runDefaults = testRunDefaults({ settings: testControlSettings, fleet });

  const { mutateAsync: startInboxAsync } = useMutation({
    mutationFn: async ({ item, type }) => {
      if (type === 'run_ut') {
        return pulseApi.createTestRun({
          triggerSource: 'manual',
          source: {
            type: 'pr',
            repoId: item.git_connection_id || '',
            prUrl: item.html_url,
          },
          scope: {
            unit: true,
            e2e: false,
          },
          selectionMode: 'pulse_selected',
          riskBudget: runDefaults.riskBudget,
          includeQuarantined: runDefaults.includeQuarantined,
          runtime: {
            pool: runDefaults.runtimePool,
            runnerCount: runDefaults.runnerCount,
          },
          metadata: {
            entryPoint: 'pulse_inbox_run_ut',
            inboxItemId: item.id,
            repoFullName: item.repo_full_name,
            fleetLeaseRequested: true,
          },
        });
      }

      const payload = {
        inbox_item_id: item.id,
        ...(type === 'pr_review' ? { force: true } : {}),
      };
      if (type === 'pr_review') return pulseApi.startPRReview(payload);
      if (type === 'rca') return pulseApi.startRCA(payload);
      return pulseApi.startFix({
        ...payload,
        git_connection_id: item.git_connection_id || undefined,
        issue_url: item.html_url,
        repo_url: item.repo_url,
        provision_pod: Boolean(item.git_connection_id),
      });
    },
  });

  const { mutateAsync: createIncidentAsync, isPending: isCreatingIncident } = useMutation({
    mutationFn: (payload) => pulseApi.createInboxItem(payload),
  });

  useEffect(() => {
    setHideAppHeader(true);
    return () => setHideAppHeader(false);
  }, [setHideAppHeader]);

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && (event.key === 'k' || event.key === 'K')) {
        event.preventDefault();
        setCmdOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadError = dashboardQuery.error;

  useEffect(() => {
    if (!loadError || loadErrorRef.current === loadError) return;
    loadErrorRef.current = loadError;
    toast.error(loadError.message || 'Failed to load Pulse');
  }, [loadError]);

  const openDrilldown = useCallback((key) => {
    if (!DRILLDOWNS[key]) return;
    setDrilldown(key);
  }, []);

  const calibrate = useCallback(async () => {
    if (isCalibrating) return;
    try {
      const result = await calibrateAsync();
      const recallPct =
        result?.estate_recall != null ? `${Math.round(result.estate_recall * 100)}% recall` : null;
      if (result?.repos_calibrated > 0) {
        toast.success(
          `Calibrated ${result.repos_calibrated} repo${result.repos_calibrated === 1 ? '' : 's'}${
            recallPct ? ` · ${recallPct}` : ''
          }`
        );
      } else {
        toast.message('Not enough labelled run history yet', {
          description: `${formatNumber(result?.labelled_runs || 0)} labelled changes · need ${
            result?.min_labels ?? 5
          } faulty per repo to calibrate.`,
        });
      }
      await refreshPulseQueries();
    } catch (error) {
      toast.error(error.message || 'Calibration failed');
    }
  }, [calibrateAsync, isCalibrating, refreshPulseQueries]);

  const drilldownConfig = drilldown ? DRILLDOWNS[drilldown] : null;
  // The inbox drilldown shares its query key/shape with usePulseDashboardQueries' plain
  // inboxQuery (to reuse already-loaded data), so it stays on useQuery. Session drilldowns
  // get their own paginated key and use useInfiniteQuery. Both hooks run on every render
  // (gated by `enabled`) since hooks can't be called conditionally.
  const isInboxDrilldown = drilldownConfig?.kind === 'inbox';
  const isSessionDrilldown = drilldownConfig?.kind === 'session';

  const inboxDrilldownQuery = useQuery({
    queryKey: isInboxDrilldown
      ? drilldownConfig.queryKey
      : ['pulse', 'dashboard', 'drilldown', 'idle-inbox'],
    queryFn: isInboxDrilldown ? drilldownConfig.queryFn : () => Promise.resolve(null),
    enabled: isInboxDrilldown,
    select: isInboxDrilldown ? drilldownConfig.selectRows : undefined,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnMount: false,
  });

  const sessionDrilldownQuery = useInfiniteQuery({
    queryKey: isSessionDrilldown
      ? drilldownConfig.queryKey
      : ['pulse', 'dashboard', 'drilldown', 'idle-session'],
    queryFn: isSessionDrilldown ? drilldownConfig.queryFn : () => Promise.resolve(null),
    getNextPageParam: isSessionDrilldown ? drilldownConfig.getNextPageParam : () => undefined,
    initialPageParam: 0,
    enabled: isSessionDrilldown,
    select: isSessionDrilldown ? drilldownConfig.selectRows : undefined,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnMount: false,
  });

  const activeDrilldownQuery = isSessionDrilldown ? sessionDrilldownQuery : inboxDrilldownQuery;
  const drilldownRows = activeDrilldownQuery.data;
  const drilldownError = activeDrilldownQuery.error;
  const isDrilldownFetching = activeDrilldownQuery.isFetching;
  const isDrilldownPending = activeDrilldownQuery.isPending;
  const fetchNextDrilldownPage = sessionDrilldownQuery.fetchNextPage;
  const hasMoreDrilldownRows = isSessionDrilldown && sessionDrilldownQuery.hasNextPage;
  const isFetchingMoreDrilldownRows =
    isSessionDrilldown && sessionDrilldownQuery.isFetchingNextPage;

  useEffect(() => {
    if (!drilldownError || drilldownErrorRef.current === drilldownError) return;
    drilldownErrorRef.current = drilldownError;
    toast.error(drilldownError.message || 'Failed to load details');
  }, [drilldownError]);

  const toggleAutonomy = useCallback(
    (patch) => {
      if (!autonomy) return;
      toggleAutonomyMutate(patch);
    },
    [autonomy, toggleAutonomyMutate]
  );

  const syncInbox = useCallback(async () => {
    if (isSyncingInbox) return;
    const repos = connections.filter((connection) => connection.id);
    if (repos.length === 0) {
      toast.info('Link a repository first to sync its PRs and issues.');
      return;
    }
    const toastId = toast.loading(
      `Syncing ${repos.length} ${repos.length === 1 ? 'repo' : 'repos'} from GitHub…`
    );
    try {
      const { inserted, updated, failed } = await syncInboxAsync(repos);
      if (failed === repos.length) {
        toast.error('Inbox sync failed — check repo access and tokens.', { id: toastId });
      } else {
        const parts = [`${inserted} new`, `${updated} refreshed`];
        if (failed) parts.push(`${failed} repo${failed === 1 ? '' : 's'} failed`);
        toast.success(`Inbox synced — ${parts.join(', ')}.`, { id: toastId });
      }
      await refreshPulseQueries();
    } catch (error) {
      toast.error(error.message || 'Inbox sync failed — check repo access and tokens.', {
        id: toastId,
      });
    }
  }, [connections, isSyncingInbox, refreshPulseQueries, syncInboxAsync]);

  const stopAllSessions = useCallback(async () => {
    if (isStoppingAllSessions) return;
    try {
      const result = await stopAllSessionsAsync();
      toast.success(`Stopped ${result?.stopped ?? 0} session${result?.stopped === 1 ? '' : 's'}.`);
      await refreshPulseQueries();
    } catch (error) {
      toast.error(error.message || 'Failed to stop sessions.');
    }
  }, [isStoppingAllSessions, refreshPulseQueries, stopAllSessionsAsync]);

  const startFromInbox = useCallback(
    async (item, type) => {
      setStartingItem(`${item.id}:${type}`);
      try {
        if (type === 'run_ut') {
          if (!item.html_url) {
            toast.error('This PR is missing a GitHub URL.');
            return;
          }
          const bundle = await startInboxAsync({ item, type });
          const runId = bundle?.run?.id || bundle?.id;
          toast.success('Unit-test run queued from Fleet');
          queryClient.invalidateQueries({ queryKey: ['pulse'], refetchType: 'none' });
          if (runId) navigate(`/pulse/runs/${runId}`);
          return;
        }
        const session = await startInboxAsync({ item, type });
        queryClient.invalidateQueries({ queryKey: ['pulse'], refetchType: 'none' });
        // Command control queues the work and creates the session later, so there is nothing to
        // navigate to yet — reading ids here produced /pulse/sessions/undefined.
        if (isQueuedCommand(session)) {
          toast.success(queuedCommandMessage(session, 'Pulse run'));
        } else if (session?.flow_run_id) {
          toast.success('Multi-mode fix flow started');
          navigate(`/pulse/flows/${session.flow_definition_id}/runs/${session.flow_run_id}`);
        } else if (session?.id) {
          toast.success('Pulse session created');
          navigate(`/pulse/sessions/${session.id}`);
        } else {
          toast.success('Pulse run started');
        }
      } catch (error) {
        toast.error(error.message || 'Failed to start session');
      } finally {
        setStartingItem(null);
      }
    },
    [navigate, queryClient, startInboxAsync]
  );

  const createIncident = async (event) => {
    event.preventDefault();
    try {
      await createIncidentAsync({
        ...incidentForm,
        item_type: 'incident',
        labels: ['manual'],
      });
      toast.success('Incident added');
      setIncidentForm(initialIncidentForm);
      setIncidentSheetOpen(false);
      await refreshPulseQueries();
    } catch (error) {
      toast.error(error.message || 'Failed to add incident');
    }
  };

  const updateIncident = (field, value) => {
    setIncidentForm((current) => ({ ...current, [field]: value }));
  };

  const {
    activityFilterChips,
    activityRows,
    attentionItems,
    filteredInbox,
    fleetStats,
    groups,
    hasRunningSessions,
    openBacklog,
    repoFilterOptions,
    repoStatusByName,
    sessionByItemId,
    sortedFiltered,
    visibleActivityRows,
  } = usePulseDashboardData({
    activityFilter,
    connections,
    dashboard,
    filters,
    fleet,
    flowRuns,
    inbox,
    isCalibrating,
    onCalibrate: calibrate,
    onOpenDrilldown: openDrilldown,
    onStartFromInbox: startFromInbox,
    repoIntelligence,
    sessions,
    testRuns,
  });

  const readyRepos = repoIntelligence.filter((repo) => repo.status === 'ready').length;

  return (
    <div className="pulse-root flex min-h-full flex-col bg-background text-foreground">
      <PulseDashboardHeader
        autonomy={autonomy}
        autonomyLoading={autonomyQuery.isPending && !autonomy}
        connectionsCount={connections.length}
        isRefreshing={isRefreshing}
        isSavingAutonomy={isSavingAutonomy}
        isSyncingInbox={isSyncingInbox}
        lastUpdated={lastUpdated}
        onManageRepos={() => navigate('/pulse/settings/repositories')}
        onNewIncident={() => setIncidentSheetOpen(true)}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onRefresh={manualRefresh}
        onStartRun={() => setStartRunOpen(true)}
        onSyncInbox={syncInbox}
        onToggleAutonomy={toggleAutonomy}
        openBacklog={openBacklog}
        readyRepos={readyRepos}
      />

      {isInitialLoading ? (
        <PulseDashboardSkeleton />
      ) : (
        <div className="pulse-grid flex-1 px-5 py-5">
          <div className="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-5">
              <PulseFleetSection
                error={sectionStates.fleet.error}
                loading={sectionStates.fleet.loading}
                stats={fleetStats}
                viewportRef={fleetGateRef}
              />

              <PulseAttentionSection
                error={sectionStates.attention.error}
                items={attentionItems}
                loading={sectionStates.attention.loading}
                onOpenInboxDrilldown={() => openDrilldown('open_inbox')}
                viewportRef={attentionGateRef}
              />

              <PulseInboxSection
                connections={connections}
                error={sectionStates.inbox.error}
                filteredInbox={filteredInbox}
                filters={filters}
                groups={groups}
                inbox={inbox}
                isSyncingInbox={isSyncingInbox}
                loading={sectionStates.inbox.loading}
                onManageRepos={() => navigate('/pulse/settings/repositories')}
                onStartFromInbox={startFromInbox}
                onSyncInbox={syncInbox}
                onViewChange={setView}
                onViewSession={(session) => navigate(`/pulse/sessions/${session.id}`)}
                repoFilterOptions={repoFilterOptions}
                repoStatusByName={repoStatusByName}
                sessionByItemId={sessionByItemId}
                setFilters={setFilters}
                sortedFiltered={sortedFiltered}
                startingItem={startingItem}
                view={view}
                viewportRef={inboxGateRef}
              />
            </div>

            <PulseLiveStreamSection
              activityFilter={activityFilter}
              activityFilterChips={activityFilterChips}
              activityRows={activityRows}
              error={sectionStates.live.error}
              hasRunningSessions={hasRunningSessions}
              isStoppingAllSessions={isStoppingAllSessions}
              loading={sectionStates.live.loading}
              onActivityFilterChange={setActivityFilter}
              onStopAllSessions={stopAllSessions}
              viewportRef={liveGateRef}
              visibleActivityRows={visibleActivityRows}
            />
          </div>
        </div>
      )}

      <Sheet open={incidentSheetOpen} onOpenChange={setIncidentSheetOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>New Incident</SheetTitle>
            <SheetDescription>
              Log an incident manually to trigger RCA and fix workflows.
            </SheetDescription>
          </SheetHeader>
          <form className="mt-4 grid gap-3" onSubmit={createIncident}>
            <Input
              value={incidentForm.title}
              onChange={(event) => updateIncident('title', event.target.value)}
              placeholder="Incident title"
              required
            />
            <Input
              value={incidentForm.repo_full_name}
              onChange={(event) => updateIncident('repo_full_name', event.target.value)}
              placeholder="org/repo"
            />
            <Input
              value={incidentForm.html_url}
              onChange={(event) => updateIncident('html_url', event.target.value)}
              placeholder="Source URL"
            />
            <Textarea
              value={incidentForm.body}
              onChange={(event) => updateIncident('body', event.target.value)}
              placeholder="Impact, symptoms, logs, or customer signal"
              rows={4}
            />
            <Button type="submit" disabled={isCreatingIncident}>
              <Plus className="h-4 w-4" />
              Add Incident
            </Button>
          </form>
        </SheetContent>
      </Sheet>

      <PulseWorkbench
        open={Boolean(drilldown)}
        onOpenChange={(open) => {
          if (!open) setDrilldown(null);
        }}
        config={drilldownConfig}
        rows={drilldownRows || EMPTY_LIST}
        loading={isDrilldownPending || (isDrilldownFetching && !isFetchingMoreDrilldownRows)}
        hasMore={hasMoreDrilldownRows}
        isLoadingMore={isFetchingMoreDrilldownRows}
        onLoadMore={fetchNextDrilldownPage}
        startingItem={startingItem}
        onStart={startFromInbox}
      />

      <PulseStartRunDialog open={startRunOpen} onOpenChange={setStartRunOpen} />

      {cmdOpen ? (
        <PulseCommandPalette
          open
          onOpenChange={setCmdOpen}
          inbox={inbox}
          sessions={sessions}
          connections={connections}
          onOpenItem={(item) => {
            if (item.html_url) window.open(item.html_url, '_blank', 'noopener');
          }}
          onOpenSession={(session) => navigate(`/pulse/sessions/${session.id}`)}
          onFilterRepo={(repo) => {
            setView('board');
            setFilters((current) => ({ ...current, repos: new Set([repo]) }));
          }}
        />
      ) : null}
    </div>
  );
}
