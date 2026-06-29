import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Search, X } from 'lucide-react';

import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import { AgentUnpublishDialog } from '@/components/agent/AgentUnpublishDialog';
import { useAgentSidebar } from '@/components/app-layout/useAgentSidebar';
import { ForkAssetModal } from '@/components/marketplace/fork-asset-modal';
import { MarketplacePrecheckModal } from '@/components/marketplace/marketplace-precheck-modal';
import { MarketplaceAgentCard } from '@/components/marketplace/marketplace-agent-card';
import { MarketplaceFlowCard } from '@/components/marketplace/marketplace-flow-card';
import { MarketplaceSkillCard } from '@/components/marketplace/marketplace-skill-card';
import { MarketplaceToolbar } from '@/components/marketplace/marketplace-toolbar';
import azironSkills from '@/data/aziron-skills.json';
import StickToBottom from '@/components/stick-to-bottom';
import { useSlashFocus } from '@/hooks/use-slash-focus';
import { ResizableLayout } from '@/layouts/resize-layout';
import { appRoutes } from '@/lib/routes';
import {
  forkMarketplaceAgent,
  forkMarketplaceFlow,
  getMarketplaceAssets,
  unpublishAgent,
  unpublishFlow,
} from '@/services/apiService';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const SEARCH_DEBOUNCE_MS = 400;

function toPositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);

  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }

  return parsed;
}

function clampLimit(value) {
  return Math.min(Math.max(value, 1), MAX_LIMIT);
}

function normalizeOnly(value) {
  if (value === 'agent' || value === 'flows' || value === 'skills') {
    return value;
  }

  return 'all';
}

function normalizeCategory(value) {
  return String(value || '').trim();
}

function matchesSkill(skill, query) {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return true;
  }

  return [skill?.name, skill?.description, skill?.category, skill?.id]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(normalizedQuery));
}

function resolveListApiMessage(error, t) {
  const status = error?.response?.status;

  if (status === 400) {
    return t('errors.list400');
  }

  if (status === 401) {
    return t('errors.list401');
  }

  if (status === 403) {
    return t('errors.list403');
  }

  if (status === 404) {
    return t('errors.list404');
  }

  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    t('errors.listFallback')
  );
}

function resolveForkApiMessage(error, t) {
  const status = error?.response?.status;

  if (status === 400) {
    return t('errors.fork400');
  }

  if (status === 401) {
    return t('errors.fork401');
  }

  if (status === 403) {
    return t('errors.fork403');
  }

  if (status === 404) {
    return t('errors.fork404');
  }

  if (status === 409) {
    return t('errors.fork409');
  }

  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    t('errors.forkFallback')
  );
}

function getCombinedCount(metaBucket, fallbackA = 0, fallbackB = 0) {
  const fromMeta = Number(metaBucket?.combined);

  if (Number.isFinite(fromMeta)) {
    return fromMeta;
  }

  const fromAgents = Number(metaBucket?.agents);
  const fromFlows = Number(metaBucket?.flows);

  if (Number.isFinite(fromAgents) || Number.isFinite(fromFlows)) {
    return (
      (Number.isFinite(fromAgents) ? fromAgents : fallbackA) +
      (Number.isFinite(fromFlows) ? fromFlows : fallbackB)
    );
  }

  return fallbackA + fallbackB;
}

function applyMarketplaceQueryParams(draft, nextValues, currentQuery) {
  const nextOnly = normalizeOnly(nextValues.only ?? currentQuery.only);
  const nextSearch = (nextValues.search ?? currentQuery.search).trim();
  const nextCategory = normalizeCategory(nextValues.category ?? currentQuery.category);
  const nextOffset = toPositiveInt(nextValues.offset ?? currentQuery.offset, 0);
  const nextLimit = clampLimit(
    toPositiveInt(nextValues.limit ?? currentQuery.limit, DEFAULT_LIMIT) || DEFAULT_LIMIT
  );

  if (nextOnly === 'all') {
    draft.delete('only');
  } else {
    draft.set('only', nextOnly);
  }

  if (nextSearch) {
    draft.set('search', nextSearch);
  } else {
    draft.delete('search');
  }

  if (nextOnly === 'skills' && nextCategory) {
    draft.set('category', nextCategory);
  } else {
    draft.delete('category');
  }

  draft.set('limit', String(nextLimit));
  draft.set('offset', String(nextOffset));
  return draft;
}

function mergeMarketplaceItems(currentItems, incomingItems) {
  const existingIds = new Set(currentItems.map((item) => String(item?.id)));
  const uniqueIncoming = incomingItems.filter((item) => !existingIds.has(String(item?.id)));
  return [...currentItems, ...uniqueIncoming];
}

export default function Marketplace() {
  const { t } = useTranslation('marketplace');
  const navigate = useNavigate();
  const { selectedAgent, selectAgent, clearAgentSelection } = useAgentSidebar();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchInputRef = useRef(null);
  const previousQuerySignatureRef = useRef('');

  const urlOnly = normalizeOnly(searchParams.get('only'));
  const urlSearch = searchParams.get('search') || '';
  const urlCategory = normalizeCategory(searchParams.get('category'));
  const urlOffset = toPositiveInt(searchParams.get('offset'), 0);
  const urlLimit = clampLimit(
    toPositiveInt(searchParams.get('limit'), DEFAULT_LIMIT) || DEFAULT_LIMIT
  );

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [agents, setAgents] = useState([]);
  const [flows, setFlows] = useState([]);
  const [metadata, setMetadata] = useState(null);
  const [forkTarget, setForkTarget] = useState(null);
  const [forkError, setForkError] = useState('');
  const [forkSubmitting, setForkSubmitting] = useState(false);
  const [precheckContext, setPrecheckContext] = useState(null);
  const [unpublishTarget, setUnpublishTarget] = useState(null);
  const [unpublishBusy, setUnpublishBusy] = useState(false);
  const precheckResolverRef = useRef(null);

  const querySignature = `${urlOnly}|${urlSearch}|${urlLimit}`;

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const updateQuery = useCallback(
    (nextValues, options = { replace: false }) => {
      setSearchParams((previous) => {
        const draft = new URLSearchParams(previous);
        return applyMarketplaceQueryParams(draft, nextValues, {
          only: urlOnly,
          search: urlSearch,
          offset: urlOffset,
          limit: urlLimit,
          category: urlCategory,
        });
      }, options);
    },
    [setSearchParams, urlCategory, urlLimit, urlOffset, urlOnly, urlSearch]
  );

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed !== urlSearch) {
        updateQuery({ search: trimmed, offset: 0 }, { replace: true });
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(handle);
    };
  }, [searchInput, updateQuery, urlSearch]);

  useSlashFocus(searchInputRef);

  useEffect(() => {
    let cancelled = false;

    async function loadMarketplace() {
      if (urlOnly === 'skills') {
        setIsLoading(false);
        setError('');
        setAgents([]);
        setFlows([]);
        setMetadata(null);
        previousQuerySignatureRef.current = querySignature;
        return;
      }

      setIsLoading(true);
      setError('');

      try {
        const response = await getMarketplaceAssets({
          search: urlSearch,
          limit: urlLimit,
          offset: urlOffset,
          only: urlOnly === 'all' ? undefined : urlOnly,
        });

        if (cancelled) {
          return;
        }

        const payload = response?.data || {};
        const nextAgents = Array.isArray(payload.agents) ? payload.agents : [];
        const nextFlows = Array.isArray(payload.flows) ? payload.flows : [];
        const nextMeta =
          payload.metadata && typeof payload.metadata === 'object' ? payload.metadata : {};

        const queryChanged = previousQuerySignatureRef.current !== querySignature;
        const shouldReplace = urlOffset === 0 || queryChanged;

        setAgents((current) =>
          shouldReplace ? nextAgents : mergeMarketplaceItems(current, nextAgents)
        );
        setFlows((current) =>
          shouldReplace ? nextFlows : mergeMarketplaceItems(current, nextFlows)
        );
        setMetadata(nextMeta);
        previousQuerySignatureRef.current = querySignature;
      } catch (fetchError) {
        if (!cancelled) {
          if (urlOffset === 0) {
            setAgents([]);
            setFlows([]);
          }
          setMetadata(null);
          setError(resolveListApiMessage(fetchError, t));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadMarketplace();

    return () => {
      cancelled = true;
    };
  }, [querySignature, t, urlLimit, urlOffset, urlOnly, urlSearch]);

  const skillCategories = useMemo(
    () => (Array.isArray(azironSkills.categories) ? azironSkills.categories : []),
    []
  );

  const filteredSkills = useMemo(() => {
    if (urlOnly !== 'skills') {
      return [];
    }

    const skills = Array.isArray(azironSkills.skills) ? azironSkills.skills : [];
    const category = urlCategory.toLowerCase();

    return skills.filter((skill) => {
      const categoryMatches = !category || String(skill?.category || '').toLowerCase() === category;
      return categoryMatches && matchesSkill(skill, urlSearch);
    });
  }, [urlCategory, urlOnly, urlSearch]);

  const displayedSkills = useMemo(() => {
    if (urlOnly !== 'skills') {
      return [];
    }

    return filteredSkills;
  }, [filteredSkills, urlOnly]);

  const totalCombined = useMemo(
    () =>
      urlOnly === 'skills'
        ? filteredSkills.length
        : getCombinedCount(metadata?.totals, agents.length, flows.length),
    [agents.length, filteredSkills.length, flows.length, metadata?.totals, urlOnly]
  );

  const loadedCombined = useMemo(
    () => (urlOnly === 'skills' ? displayedSkills.length : agents.length + flows.length),
    [agents.length, displayedSkills.length, flows.length, urlOnly]
  );

  const returnedCombined = useMemo(
    () =>
      urlOnly === 'skills'
        ? displayedSkills.length
        : getCombinedCount(metadata?.returned, agents.length, flows.length),
    [agents.length, displayedSkills.length, flows.length, metadata?.returned, urlOnly]
  );

  const hasNext = urlOnly !== 'skills' && loadedCombined < totalCombined;

  const loadMore = useCallback(() => {
    if (isLoading || !hasNext) {
      return;
    }

    updateQuery({ offset: urlOffset + returnedCombined }, { replace: true });
  }, [hasNext, isLoading, returnedCombined, updateQuery, urlOffset]);

  const handleResultsScroll = useCallback(
    (event) => {
      const element = event.currentTarget;

      if (!element) {
        return;
      }

      const distanceToBottom = element.scrollHeight - (element.scrollTop + element.clientHeight);

      if (distanceToBottom <= 120) {
        loadMore();
      }
    },
    [loadMore]
  );

  const summaryText = useMemo(() => {
    if (isLoading) {
      return t('results.loading');
    }

    const visibleTypeLabel =
      urlOnly === 'agent'
        ? t('results.agents')
        : urlOnly === 'flows'
          ? t('results.flows')
          : urlOnly === 'skills'
            ? t('results.skills')
            : t('results.assets');

    if (totalCombined === 0) {
      return t('results.noneFound', { type: visibleTypeLabel });
    }

    const start = 1;
    const end = Math.min(loadedCombined, totalCombined);

    return t('results.summary', {
      start,
      end,
      total: totalCombined,
      type: visibleTypeLabel,
    });
  }, [isLoading, loadedCombined, t, totalCombined, urlOnly]);

  const displayedItems = useMemo(() => {
    const mode = normalizeOnly(urlOnly);

    const taggedAgents =
      mode === 'all' || mode === 'agent' ? agents.map((item) => ({ ...item, _kind: 'agent' })) : [];

    const taggedFlows =
      mode === 'all' || mode === 'flows' ? flows.map((item) => ({ ...item, _kind: 'flows' })) : [];

    const taggedSkills =
      mode === 'skills' ? displayedSkills.map((item) => ({ ...item, _kind: 'skills' })) : [];

    return [...taggedAgents, ...taggedFlows, ...taggedSkills];
  }, [agents, displayedSkills, flows, urlOnly]);

  const activeChips = useMemo(() => {
    const chips = [];

    if (urlOnly !== 'all') {
      chips.push({
        id: 'mode',
        label:
          urlOnly === 'agent'
            ? t('toolbar.agents')
            : urlOnly === 'skills'
              ? t('toolbar.skills')
              : t('toolbar.flows'),
        onRemove: () => updateQuery({ only: 'all', offset: 0 }),
      });
    }

    if (urlSearch) {
      chips.push({
        id: 'search',
        label: `"${urlSearch}"`,
        onRemove: () => {
          setSearchInput('');
          updateQuery({ search: '', offset: 0 });
        },
      });
    }

    if (urlOnly === 'skills' && urlCategory) {
      chips.push({
        id: 'category',
        label: urlCategory,
        onRemove: () => updateQuery({ category: '', offset: 0 }),
      });
    }

    return chips;
  }, [setSearchInput, t, updateQuery, urlCategory, urlOnly, urlSearch]);

  const hasFilters = activeChips.length > 0;

  const settlePrecheck = useCallback((isAllowed) => {
    const resolver = precheckResolverRef.current;
    precheckResolverRef.current = null;
    setPrecheckContext(null);

    if (typeof resolver === 'function') {
      resolver(isAllowed);
    }
  }, []);

  const openPrecheckGate = useCallback(({ action, asset, message = '' }) => {
    if (!asset?.id) {
      return Promise.resolve(false);
    }

    // If a precheck is already in flight, cancel it and log for debugging
    if (precheckResolverRef.current) {
      console.warn('[Marketplace] Cancelling previous precheck gate before opening a new one.');
      precheckResolverRef.current(false); // Cancel previous
      precheckResolverRef.current = null;
    }

    return new Promise((resolve) => {
      precheckResolverRef.current = resolve;
      setPrecheckContext({
        action,
        asset: {
          id: asset.id,
          name: asset.name || '',
          type: String(asset.type || '').toLowerCase() === 'flow' ? 'flow' : 'agent',
        },
        executeMessage: typeof message === 'string' ? message : '',
      });
    });
  }, []);

  const handleOpenFork = async (asset, type) => {
    if (type === 'agent') {
      const canProceed = await openPrecheckGate({
        action: 'fork',
        asset: {
          ...asset,
          type: 'agent',
        },
      });

      if (!canProceed) {
        return;
      }
    }

    setForkError('');
    setForkTarget({
      id: asset.id,
      name: asset.name || '',
      description: asset.description || '',
      type,
    });
  };

  const handleOpenAgentWithPrecheck = useCallback(
    async (agent) => {
      if (!agent?.id) {
        return;
      }

      const canProceed = await openPrecheckGate({
        action: 'execute',
        asset: {
          ...agent,
          type: 'agent',
        },
      });

      if (!canProceed) {
        return;
      }

      selectAgent(agent);
    },
    [openPrecheckGate, selectAgent]
  );

  const handleOpenFlow = useCallback(
    async (flow) => {
      if (!flow?.id) {
        return;
      }

      const canProceed = await openPrecheckGate({
        action: 'execute',
        asset: {
          ...flow,
          type: 'flow',
        },
      });

      if (!canProceed) {
        return;
      }

      const flowSummary = {
        id: flow.id,
        name: flow.name,
        description: flow.description,
        latest_version: flow.latest_version,
        latestVersion: flow.latestVersion,
        version: flow.version,
      };

      navigate(appRoutes.flowEdit(flow.id), {
        state: { flowData: flowSummary, pageMode: 'edit', from: 'marketplace' },
      });
    },
    [navigate, openPrecheckGate]
  );

  useEffect(() => {
    return () => {
      if (precheckResolverRef.current) {
        precheckResolverRef.current(false);
        precheckResolverRef.current = null;
      }
    };
  }, []);

  const handleUnpublish = useCallback((asset, type) => {
    setUnpublishTarget({ asset, type });
  }, []);

  const handleConfirmUnpublish = useCallback(async () => {
    if (!unpublishTarget) return;
    const { asset, type } = unpublishTarget;
    setUnpublishBusy(true);
    try {
      if (type === 'agent') {
        await unpublishAgent(asset.id);
        setAgents((prev) => prev.filter((a) => String(a.id) !== String(asset.id)));
      } else {
        await unpublishFlow(asset.id);
        setFlows((prev) => prev.filter((f) => String(f.id) !== String(asset.id)));
      }
      toast.success(t('toast.unpublishSuccess', 'Unpublished successfully.'));
      setUnpublishTarget(null);
    } catch (error) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        t('toast.unpublishError', 'Failed to unpublish.');
      toast.error(msg);
    } finally {
      setUnpublishBusy(false);
    }
  }, [t, unpublishTarget]);

  const handleSubmitFork = async ({ name, description }) => {
    if (!forkTarget?.id) {
      return;
    }

    setForkSubmitting(true);
    setForkError('');

    try {
      const response =
        forkTarget.type === 'agent'
          ? await forkMarketplaceAgent(forkTarget.id, { name, description })
          : await forkMarketplaceFlow(forkTarget.id, { name, description });

      const payload = response?.data || response;
      const nextId = payload?.id;

      if (!nextId) {
        throw new Error(t('errors.forkMissingId'));
      }

      setForkTarget(null);
      toast.success(t('toast.forkSuccess'));

      if (forkTarget.type === 'agent') {
        navigate(appRoutes.agentEdit(nextId));
        return;
      }

      navigate(appRoutes.flowEdit(nextId), {
        state: { flowOpenIntent: 'edit', from: 'marketplace' },
      });
    } catch (submitError) {
      setForkError(resolveForkApiMessage(submitError, t));
    } finally {
      setForkSubmitting(false);
    }
  };

  const isSidebarOpen = Boolean(selectedAgent);

  return (
    <ResizableLayout>
      <ResizableLayout.LeftPanel>
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
          <header className="relative shrink-0 overflow-hidden border-b border-border bg-card px-4 py-8 sm:px-6 sm:py-10">
            <div
              className="pointer-events-none absolute -right-20 -top-12 size-[400px] rounded-full bg-primary/10 blur-3xl"
              aria-hidden
            />
            <div
              className="pointer-events-none absolute -bottom-20 -left-12 size-[300px] rounded-full bg-cyan-500/10 blur-3xl"
              aria-hidden
            />

            <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-8 text-center">
              <div className="mx-auto w-full max-w-2xl space-y-3">
                <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
                  {t('hero.title')}
                </h1>
                <p className="text-pretty text-sm text-muted-foreground sm:text-base">
                  {t('hero.subtitle')}
                </p>
                <p className="text-xs text-muted-foreground sm:text-sm">
                  {t('hero.press') ? `${t('hero.press')} ` : ''}
                  <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                    /
                  </kbd>{' '}
                  {t('hero.jumpToSearch')}
                </p>
              </div>

              <div className="relative w-full max-w-xl shrink-0">
                <Search
                  className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground sm:left-5"
                  aria-hidden
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder={t('search.placeholder')}
                  aria-label={t('search.aria')}
                  className="h-12 w-full rounded-full border border-border bg-background pl-12 pr-12 text-base shadow-md outline-none ring-offset-background transition-shadow focus-visible:shadow-lg focus-visible:ring-2 focus-visible:ring-primary/35 sm:h-14 sm:pl-14 sm:pr-14"
                  autoComplete="off"
                  enterKeyHint="search"
                />
                {searchInput ? (
                  <button
                    type="button"
                    aria-label={t('search.clear')}
                    onClick={() => setSearchInput('')}
                    className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:right-4"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                ) : null}
              </div>

              <MarketplaceToolbar
                mode={urlOnly}
                onModeChange={(nextMode) =>
                  updateQuery({ only: nextMode, category: '', offset: 0 })
                }
              />

              {urlOnly === 'skills' ? (
                <div
                  className="flex w-full max-w-5xl flex-wrap items-center justify-center gap-2"
                  aria-label={t('skillFilters.aria')}
                >
                  {skillCategories.map((category) => {
                    const isAll = category === 'All';
                    const active = isAll ? !urlCategory : urlCategory === category;

                    return (
                      <button
                        key={category}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updateQuery({
                            category: isAll ? '' : category,
                            offset: 0,
                          })
                        }
                        className={[
                          'inline-flex min-h-8 items-center rounded-full border px-3 py-1 text-[11px] font-medium transition-colors',
                          active
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-border bg-background/80 text-muted-foreground hover:bg-muted hover:text-foreground',
                        ].join(' ')}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </header>

          <div className="flex min-h-0 flex-1 overflow-hidden">
            <main
              id="marketplace-results"
              className="flex min-w-0 flex-1 flex-col overflow-hidden"
              aria-label="Marketplace search results"
            >
              <div
                className="flex-1 overflow-y-auto scroll-smooth"
                onScroll={handleResultsScroll}
                data-testid="marketplace-scroll-container"
              >
                <div className="mx-auto max-w-6xl px-4 py-5 pb-20 md:px-5">
                  {error ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                    >
                      {error}
                    </div>
                  ) : null}

                  {!error ? (
                    <div className="flex flex-wrap items-center gap-2 py-3">
                      <span
                        className="text-xs text-muted-foreground"
                        aria-live="polite"
                        aria-atomic="true"
                      >
                        {t('results.count', { count: loadedCombined })}
                      </span>

                      {activeChips.map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          aria-label={t('filters.remove', { label: chip.label })}
                          onClick={chip.onRemove}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-muted/50 px-2.5 py-1.5 text-xs text-foreground transition-colors hover:bg-muted"
                        >
                          {chip.label}
                          <X className="size-3 text-muted-foreground" aria-hidden />
                        </button>
                      ))}

                      {hasFilters ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchInput('');
                            updateQuery({ only: 'all', search: '', category: '', offset: 0 });
                          }}
                          className="min-h-9 text-xs text-muted-foreground underline-offset-2 hover:underline"
                        >
                          {t('filters.clearAll')}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {!error && !isLoading && loadedCombined === 0 ? (
                    <div
                      className="mt-10 flex flex-col items-center gap-4 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center"
                      role="status"
                    >
                      <div className="flex size-16 items-center justify-center rounded-full bg-muted">
                        <Search className="size-7 text-muted-foreground" aria-hidden />
                      </div>
                      <p className="text-base font-medium text-foreground">
                        {urlSearch
                          ? t('empty.noResults', { query: urlSearch })
                          : t('empty.noAssets')}
                      </p>
                      <p className="max-w-sm text-sm text-muted-foreground">{t('empty.hint')}</p>
                    </div>
                  ) : null}

                  {!error && (isLoading || loadedCombined > 0) ? (
                    <ul
                      className="grid list-none items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3"
                      role="list"
                    >
                      {isLoading && urlOffset === 0
                        ? Array.from({ length: 9 }).map((_, index) => (
                            <li key={`marketplace-skeleton-${index}`} className="min-h-0 h-full">
                              <div className="h-[17.5rem] animate-pulse rounded-xl border border-border bg-muted/50" />
                            </li>
                          ))
                        : displayedItems.map((item) => (
                            <li key={`${item._kind}-${item.id}`} className="min-h-0 h-full">
                              {item._kind === 'agent' ? (
                                <MarketplaceAgentCard
                                  agent={item}
                                  onFork={handleOpenFork}
                                  onUnpublish={handleUnpublish}
                                  onSelect={handleOpenAgentWithPrecheck}
                                />
                              ) : item._kind === 'flows' ? (
                                <MarketplaceFlowCard
                                  flow={item}
                                  onFork={handleOpenFork}
                                  onUnpublish={handleUnpublish}
                                  onSelect={handleOpenFlow}
                                />
                              ) : (
                                <MarketplaceSkillCard skill={item} />
                              )}
                            </li>
                          ))}
                      {isLoading && urlOffset > 0
                        ? Array.from({ length: 3 }).map((_, index) => (
                            <li
                              key={`marketplace-load-more-skeleton-${index}`}
                              className="min-h-0 h-full"
                            >
                              <div className="h-[17.5rem] animate-pulse rounded-xl border border-border bg-muted/50" />
                            </li>
                          ))
                        : null}
                    </ul>
                  ) : null}

                  {!error && totalCombined > 0 ? (
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <div className="space-y-1">
                        <p className="text-xs text-muted-foreground">{summaryText}</p>
                        {urlOnly === 'skills' ? (
                          <p className="text-[11px] text-muted-foreground">
                            {t('skillCard.updatedAt', {
                              date: new Date(azironSkills.meta?.updatedAt).toLocaleDateString(),
                            })}{' '}
                            {t('skillCard.attribution')}
                          </p>
                        ) : null}
                      </div>
                      {!isLoading && hasNext ? (
                        <button
                          type="button"
                          onClick={loadMore}
                          className="min-h-9 rounded-md border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          {t('results.loadMore')}
                        </button>
                      ) : null}
                      {!isLoading && !hasNext ? (
                        <p className="text-xs text-muted-foreground">{t('results.endReached')}</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </main>
          </div>

          <ForkAssetModal
            asset={forkTarget}
            open={Boolean(forkTarget)}
            isSubmitting={forkSubmitting}
            error={forkError}
            onOpenChange={(open) => {
              if (!open) {
                setForkTarget(null);
                setForkError('');
              }
            }}
            onSubmit={handleSubmitFork}
          />

          <MarketplacePrecheckModal
            open={Boolean(precheckContext)}
            action={precheckContext?.action || 'fork'}
            asset={precheckContext?.asset || null}
            executeMessage={precheckContext?.executeMessage || ''}
            onClose={() => settlePrecheck(false)}
            onContinue={() => settlePrecheck(true)}
          />

          <AgentUnpublishDialog
            open={Boolean(unpublishTarget)}
            onOpenChange={(open) => {
              if (!open && !unpublishBusy) setUnpublishTarget(null);
            }}
            agentName={unpublishTarget?.asset?.name || ''}
            busy={unpublishBusy}
            onConfirm={handleConfirmUnpublish}
          />
        </section>
      </ResizableLayout.LeftPanel>

      {isSidebarOpen && (
        <ResizableLayout.RightPanel isSelectedAgent={isSidebarOpen} className="flex">
          <StickToBottom className="w-full">
            <AgentChatSidebar
              key={selectedAgent.id}
              agent={selectedAgent}
              onClose={clearAgentSelection}
              className="flex"
            />
          </StickToBottom>
        </ResizableLayout.RightPanel>
      )}
    </ResizableLayout>
  );
}
