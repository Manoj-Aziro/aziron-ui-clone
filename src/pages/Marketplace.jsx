import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { GitFork, Search, SlidersHorizontal, X } from 'lucide-react';

import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import { AgentUnpublishDialog } from '@/components/agent/AgentUnpublishDialog';
import { useAgentSidebar } from '@/components/app-layout/useAgentSidebar';
import { ForkAssetModal } from '@/components/marketplace/fork-asset-modal';
import { MarketplacePrecheckModal } from '@/components/marketplace/marketplace-precheck-modal';
import { MarketplaceAgentCard } from '@/components/marketplace/marketplace-agent-card';
import { MarketplaceFlowCard } from '@/components/marketplace/marketplace-flow-card';
import { MarketplaceSkillCard } from '@/components/marketplace/marketplace-skill-card';
import { MarketplaceToolbar } from '@/components/marketplace/marketplace-toolbar';
import { SkillDetailSheet } from '@/components/marketplace/skill-detail-sheet';
import { SkillFacetRail } from '@/components/marketplace/skill-facet-rail';
import { SkillResults } from '@/components/marketplace/skill-results';
import { useMarketplaceSkills } from '@/components/marketplace/hooks/useMarketplaceSkills';
import StickToBottom from '@/components/stick-to-bottom';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useSlashFocus } from '@/hooks/use-slash-focus';
import { ResizableLayout } from '@/layouts/resize-layout';
import {
  FORK_ACTION_CONFIRM_UPDATE,
  FORK_ACTION_REDIRECT,
  parseForkRequired,
} from '@/lib/forkRequired';
import { appRoutes } from '@/lib/routes';
import { getStage, isValidStage, stageForCategory } from '@/lib/sdlc-stages';
import {
  forkMarketplaceAgent,
  forkMarketplaceFlow,
  getAgent,
  getFlow,
  getMarketplaceAssets,
  unpublishAgent,
  unpublishFlow,
} from '@/services/apiService';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const SEARCH_DEBOUNCE_MS = 400;
const MARKETPLACE_MODES = ['agent', 'flows', 'skills'];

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
  const selected = String(value || '')
    .split(',')
    .map((mode) => mode.trim())
    .filter(
      (mode, index, modes) => MARKETPLACE_MODES.includes(mode) && modes.indexOf(mode) === index
    )
    .sort((a, b) => MARKETPLACE_MODES.indexOf(a) - MARKETPLACE_MODES.indexOf(b));

  if (selected.length === 0) {
    return 'all';
  }

  return selected.join(',');
}

function getSelectedModes(only) {
  const normalized = normalizeOnly(only);
  return normalized === 'all' ? MARKETPLACE_MODES : normalized.split(',');
}

function hasSelectedMode(only, mode) {
  return getSelectedModes(only).includes(mode);
}

function isSkillsOnlyMode(only) {
  const modes = getSelectedModes(only);
  return modes.length === 1 && modes[0] === 'skills';
}

function getAssetsOnlyParam(only) {
  const modes = getSelectedModes(only).filter((mode) => mode !== 'skills');

  if (modes.length === 0) {
    return null;
  }

  if (modes.length === 1) {
    return modes[0];
  }

  return undefined;
}

function toggleMarketplaceMode(currentOnly, nextMode) {
  if (nextMode === 'all') {
    return 'all';
  }

  const current = new Set(
    normalizeOnly(currentOnly) === 'all' ? [] : getSelectedModes(currentOnly)
  );

  if (current.has(nextMode)) {
    current.delete(nextMode);
  } else {
    current.add(nextMode);
  }

  if (current.size === 0) {
    return 'all';
  }

  return MARKETPLACE_MODES.filter((mode) => current.has(mode)).join(',');
}

function normalizeCategory(value) {
  return String(value || '').trim();
}

const SKILL_TARGETS = ['claude', 'codex', 'copilot', 'cursor', 'aziron'];

function normalizeTarget(value) {
  const v = String(value || '')
    .trim()
    .toLowerCase();
  return SKILL_TARGETS.includes(v) ? v : '';
}

function parseTags(value) {
  if (Array.isArray(value)) {
    return value.map((s) => String(s).trim()).filter(Boolean);
  }
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeStage(value) {
  const v = String(value || '')
    .trim()
    .toLowerCase();
  return isValidStage(v) ? v : '';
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
  const nextTarget = normalizeTarget(nextValues.target ?? currentQuery.target);
  const nextStage = normalizeStage(nextValues.stage ?? currentQuery.stage);
  const nextTags = parseTags(nextValues.tags !== undefined ? nextValues.tags : currentQuery.tags);
  const nextSort = String(nextValues.sort ?? currentQuery.sort ?? '').trim();
  const nextIsSkillsOnly = isSkillsOnlyMode(nextOnly);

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

  if (nextIsSkillsOnly && nextCategory) {
    draft.set('category', nextCategory);
  } else {
    draft.delete('category');
  }

  if (nextIsSkillsOnly && nextTarget) {
    draft.set('target', nextTarget);
  } else {
    draft.delete('target');
  }

  if (nextIsSkillsOnly && nextStage) {
    draft.set('stage', nextStage);
  } else {
    draft.delete('stage');
  }

  if (nextIsSkillsOnly && nextTags.length > 0) {
    draft.set('tags', nextTags.join(','));
  } else {
    draft.delete('tags');
  }

  if (nextIsSkillsOnly && nextSort && nextSort !== 'recent') {
    draft.set('sort', nextSort);
  } else {
    draft.delete('sort');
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
  const urlTarget = normalizeTarget(searchParams.get('target'));
  const urlStage = normalizeStage(searchParams.get('stage'));
  const urlTagsCsv = searchParams.get('tags') || '';
  const urlSort = searchParams.get('sort') || '';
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
  // Set when the user has a fork of an OLDER version of a published asset. Their fork may hold
  // their own edits, so this is offered as a choice — open what they have, or fork the new
  // version — never resolved silently in either direction.
  const [forkUpdatePrompt, setForkUpdatePrompt] = useState(null);
  const [forkSubmitting, setForkSubmitting] = useState(false);
  const [precheckContext, setPrecheckContext] = useState(null);
  const [unpublishTarget, setUnpublishTarget] = useState(null);
  const [unpublishBusy, setUnpublishBusy] = useState(false);
  const precheckResolverRef = useRef(null);

  const querySignature = `${urlOnly}|${urlSearch}|${urlLimit}`;
  const includesSkills = hasSelectedMode(urlOnly, 'skills');
  const skillsOnly = isSkillsOnlyMode(urlOnly);
  const assetsOnlyParam = getAssetsOnlyParam(urlOnly);
  const includesAssets = assetsOnlyParam !== null;

  const {
    skills: marketplaceSkills,
    total: skillsTotal,
    loading: skillsLoading,
    error: skillsError,
  } = useMarketplaceSkills({ q: urlSearch, sort: urlSort, enabled: includesSkills });

  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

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
          target: urlTarget,
          stage: urlStage,
          tags: urlTagsCsv,
          sort: urlSort,
        });
      }, options);
    },
    [
      setSearchParams,
      urlCategory,
      urlLimit,
      urlOffset,
      urlOnly,
      urlSearch,
      urlTarget,
      urlStage,
      urlTagsCsv,
      urlSort,
    ]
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
      if (!includesAssets) {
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
          only: assetsOnlyParam,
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
  }, [assetsOnlyParam, includesAssets, querySignature, t, urlLimit, urlOffset, urlSearch]);

  // Faceted filters are applied client-side over the loaded skills (the catalog
  // is small; server-side GIN filtering is the scale path). The filter bar reads
  // its facet options from the unfiltered marketplaceSkills.
  const displayedSkills = useMemo(() => {
    if (!includesSkills) return [];
    if (!skillsOnly) return marketplaceSkills;
    const tagList = parseTags(urlTagsCsv);
    return marketplaceSkills.filter((skill) => {
      if (urlCategory && String(skill.category) !== urlCategory) return false;
      if (urlStage && stageForCategory(skill.category) !== urlStage) return false;
      if (urlTarget) {
        const skillTargets =
          Array.isArray(skill.targets) && skill.targets.length > 0 ? skill.targets : SKILL_TARGETS;
        if (!skillTargets.includes(urlTarget)) return false;
      }
      if (tagList.length > 0) {
        const skillTags = skill.tags ?? [];
        if (!tagList.every((tag) => skillTags.includes(tag))) return false;
      }
      return true;
    });
  }, [includesSkills, marketplaceSkills, skillsOnly, urlCategory, urlStage, urlTarget, urlTagsCsv]);

  // Browse mode (no facet/search active) shows the editorial stage-grouped
  // catalog + bundle rail; any active facet/search collapses to a flat ranked grid.
  const isSkillQueryActive = Boolean(
    urlSearch || urlCategory || urlStage || urlTarget || parseTags(urlTagsCsv).length
  );
  const skillBrowseMode = skillsOnly && !isSkillQueryActive;
  const activeSkillFacetCount =
    (urlTarget ? 1 : 0) + (urlCategory ? 1 : 0) + (urlStage ? 1 : 0) + parseTags(urlTagsCsv).length;

  const [detailSkillId, setDetailSkillId] = useState(null);

  const handleSkillTagClick = useCallback(
    (tag) => {
      const next = parseTags(urlTagsCsv);
      if (!next.includes(tag)) next.push(tag);
      updateQuery({ only: 'skills', tags: next, offset: 0 });
    },
    [updateQuery, urlTagsCsv]
  );

  const handleSkillCategoryClick = useCallback(
    (category) => updateQuery({ only: 'skills', category, offset: 0 }),
    [updateQuery]
  );

  const totalAssets = useMemo(
    () => getCombinedCount(metadata?.totals, agents.length, flows.length),
    [agents.length, flows.length, metadata?.totals]
  );

  const loadedAssets = agents.length + flows.length;

  const returnedAssets = useMemo(
    () => getCombinedCount(metadata?.returned, agents.length, flows.length),
    [agents.length, flows.length, metadata?.returned]
  );

  const totalCombined = useMemo(
    () =>
      skillsOnly
        ? displayedSkills.length
        : totalAssets + (includesSkills ? skillsTotal || displayedSkills.length : 0),
    [displayedSkills.length, includesSkills, skillsOnly, skillsTotal, totalAssets]
  );

  const loadedCombined = useMemo(
    () =>
      skillsOnly
        ? displayedSkills.length
        : loadedAssets + (includesSkills ? displayedSkills.length : 0),
    [displayedSkills.length, includesSkills, loadedAssets, skillsOnly]
  );

  const hasNext = includesAssets && loadedAssets < totalAssets;

  const effectiveLoading = skillsOnly
    ? skillsLoading
    : isLoading || (includesSkills && skillsLoading);
  const effectiveError = skillsOnly
    ? skillsError
      ? resolveListApiMessage(skillsError, t)
      : ''
    : error;

  const loadMore = useCallback(() => {
    if (isLoading || !hasNext) {
      return;
    }

    updateQuery({ offset: urlOffset + returnedAssets }, { replace: true });
  }, [hasNext, isLoading, returnedAssets, updateQuery, urlOffset]);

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
    if (effectiveLoading) {
      return t('results.loading');
    }

    const selectedModes = getSelectedModes(urlOnly);
    const visibleTypeLabel =
      selectedModes.length !== 1
        ? t('results.assets')
        : selectedModes[0] === 'agent'
          ? t('results.agents')
          : selectedModes[0] === 'flows'
            ? t('results.flows')
            : t('results.skills');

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
  }, [effectiveLoading, loadedCombined, t, totalCombined, urlOnly]);

  const displayedItems = useMemo(() => {
    const taggedAgents = hasSelectedMode(urlOnly, 'agent')
      ? agents.map((item) => ({ ...item, _kind: 'agent' }))
      : [];

    const taggedFlows = hasSelectedMode(urlOnly, 'flows')
      ? flows.map((item) => ({ ...item, _kind: 'flows' }))
      : [];

    const taggedSkills = hasSelectedMode(urlOnly, 'skills')
      ? displayedSkills.map((item) => ({ ...item, _kind: 'skills' }))
      : [];

    return [...taggedAgents, ...taggedFlows, ...taggedSkills];
  }, [agents, displayedSkills, flows, urlOnly]);

  const activeChips = useMemo(() => {
    const chips = [];

    if (urlOnly !== 'all') {
      const modeLabels = {
        agent: t('toolbar.agents'),
        flows: t('toolbar.flows'),
        skills: t('toolbar.skills'),
      };

      for (const mode of getSelectedModes(urlOnly)) {
        chips.push({
          id: `mode-${mode}`,
          label: modeLabels[mode],
          onRemove: () => updateQuery({ only: toggleMarketplaceMode(urlOnly, mode), offset: 0 }),
        });
      }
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

    if (skillsOnly && urlCategory) {
      chips.push({
        id: 'category',
        label: urlCategory,
        onRemove: () => updateQuery({ category: '', offset: 0 }),
      });
    }

    if (skillsOnly && urlStage) {
      chips.push({
        id: 'stage',
        label: getStage(urlStage).label,
        onRemove: () => updateQuery({ stage: '', offset: 0 }),
      });
    }

    if (skillsOnly && urlTarget) {
      chips.push({
        id: 'target',
        label: urlTarget,
        onRemove: () => updateQuery({ target: '', offset: 0 }),
      });
    }

    if (skillsOnly) {
      for (const tag of parseTags(urlTagsCsv)) {
        chips.push({
          id: `tag-${tag}`,
          label: `#${tag}`,
          onRemove: () =>
            updateQuery({ tags: parseTags(urlTagsCsv).filter((x) => x !== tag), offset: 0 }),
        });
      }
    }

    return chips;
  }, [
    setSearchInput,
    t,
    updateQuery,
    urlCategory,
    urlOnly,
    urlSearch,
    urlStage,
    urlTagsCsv,
    urlTarget,
    skillsOnly,
  ]);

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

  const handleOpenFork = useCallback(
    async (asset, type) => {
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
    },
    [openPrecheckGate]
  );

  // Clicking a marketplace card means different things depending on who owns the asset.
  //
  // Owner: it's their own asset, published or not — open it directly.
  // Non-owner: publishing grants discovery, not use, so the asset itself is never opened. What
  //   happens instead depends on what they already have, which only the backend knows — so ask
  //   it, and act on the answer rather than showing the user an error.
  const isOwnedByMe = (asset) => Boolean(asset?.is_owned_by_me);

  /**
   * Decides what a non-owner's click should do, by probing the asset and reading the 409.
   *
   *   - already forked, source unchanged  → open their fork
   *   - already forked, source changed    → ask (their fork may hold edits; never migrate silently)
   *   - not forked                        → offer to fork
   *
   * The probe is the same request the destination page would make, so this costs one round trip
   * and never shows a raw error. If the asset turns out to be openable after all (e.g. a share),
   * it returns false and the caller proceeds normally.
   */
  const routeNonOwnerToFork = useCallback(
    async (asset, type) => {
      try {
        await (type === 'agent' ? getAgent(asset.id) : getFlow(asset.id));
        return false; // no 409 — the caller may open it
      } catch (error) {
        const fork = parseForkRequired(error);
        if (!fork) {
          throw error;
        }

        if (fork.action === FORK_ACTION_REDIRECT && fork.existingForkId) {
          navigate(
            type === 'agent'
              ? appRoutes.agentEdit(fork.existingForkId)
              : appRoutes.flowEdit(fork.existingForkId),
            { state: { from: 'marketplace' } }
          );
          return true;
        }

        if (fork.action === FORK_ACTION_CONFIRM_UPDATE) {
          setForkUpdatePrompt({
            asset,
            type,
            existingForkId: fork.existingForkId,
            message: fork.message,
          });
          return true;
        }

        handleOpenFork(asset, type);
        return true;
      }
    },
    [navigate, handleOpenFork]
  );

  const handleOpenAgentWithPrecheck = useCallback(
    async (agent) => {
      if (!agent?.id) {
        return;
      }

      // A non-owner cannot chat with a published agent — fork it, or open the fork they have.
      if (!isOwnedByMe(agent)) {
        if (await routeNonOwnerToFork(agent, 'agent')) {
          return;
        }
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
    [openPrecheckGate, selectAgent, routeNonOwnerToFork]
  );

  const handleOpenFlow = useCallback(
    async (flow) => {
      if (!flow?.id) {
        return;
      }

      // A non-owner cannot open or run a published flow — fork it, or open the fork they have.
      if (!isOwnedByMe(flow)) {
        if (await routeNonOwnerToFork(flow, 'flow')) {
          return;
        }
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
    [navigate, openPrecheckGate, routeNonOwnerToFork]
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
      <ResizableLayout.LeftPanel
        className="max-h-[100cqh] overflow-y-auto scroll-smooth"
        data-testid="marketplace-scroll-panel"
        onScroll={handleResultsScroll}
      >
        <section className="flex min-h-full flex-1 flex-col bg-background">
          <header className="shrink-0 border-b border-border bg-card px-4 py-7 sm:px-6 sm:py-8">
            <div className="mx-auto flex max-w-6xl flex-col items-center gap-7 text-center">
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
                  updateQuery({
                    only: toggleMarketplaceMode(urlOnly, nextMode),
                    category: '',
                    offset: 0,
                  })
                }
              />
            </div>
          </header>

          <div className="flex flex-1">
            {skillsOnly && !effectiveError && marketplaceSkills.length > 0 ? (
              <aside
                className="hidden w-64 shrink-0 border-r border-border lg:block"
                aria-label={t('skillFilters.aria', 'Refine skills')}
              >
                <SkillFacetRail
                  skills={marketplaceSkills}
                  total={skillsTotal}
                  target={urlTarget}
                  category={urlCategory}
                  stage={urlStage}
                  tags={parseTags(urlTagsCsv)}
                  onChange={(next) => updateQuery({ ...next, offset: 0 })}
                />
              </aside>
            ) : null}

            <main
              id="marketplace-results"
              className="flex min-w-0 flex-1 flex-col"
              aria-label="Marketplace search results"
            >
              <div className="flex-1" data-testid="marketplace-scroll-container">
                <div className="mx-auto max-w-6xl px-4 py-5 pb-20 md:px-5">
                  {effectiveError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                    >
                      {effectiveError}
                    </div>
                  ) : null}

                  {!effectiveError ? (
                    <div className="flex flex-wrap items-center gap-2 py-3">
                      {skillsOnly && marketplaceSkills.length > 0 ? (
                        <button
                          type="button"
                          data-testid="mobile-filters-trigger"
                          onClick={() => setIsMobileFiltersOpen(true)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground transition-colors hover:bg-muted lg:hidden"
                        >
                          <SlidersHorizontal className="size-3.5" aria-hidden />
                          {t('skillFilters.filters', 'Filters')}
                          {activeSkillFacetCount > 0 ? (
                            <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-primary-foreground">
                              {activeSkillFacetCount}
                            </span>
                          ) : null}
                        </button>
                      ) : null}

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
                            updateQuery({
                              only: 'all',
                              search: '',
                              category: '',
                              target: '',
                              stage: '',
                              tags: [],
                              offset: 0,
                            });
                          }}
                          className="min-h-9 text-xs text-muted-foreground underline-offset-2 hover:underline"
                        >
                          {t('filters.clearAll')}
                        </button>
                      ) : null}

                      {skillsOnly && marketplaceSkills.length > 0 ? (
                        <label className="ml-auto flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {t('skillFilters.sort', 'Sort')}
                          <select
                            value={urlSort || 'recent'}
                            onChange={(e) => updateQuery({ sort: e.target.value, offset: 0 })}
                            data-testid="filter-sort"
                            className="h-7 rounded-md border border-border bg-background px-2 text-[11px] font-normal normal-case text-foreground"
                          >
                            {['recent', 'installs', 'rating', 'name'].map((s) => (
                              <option key={s} value={s}>
                                {t(`skillFilters.sortOptions.${s}`, s)}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : null}
                    </div>
                  ) : null}

                  {skillsOnly && !effectiveError ? (
                    <>
                      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
                        {skillsLoading
                          ? t('skillResults.announceLoading', 'Loading skills…')
                          : skillBrowseMode
                            ? t(
                                'skillResults.announceBrowse',
                                'Browsing {{count}} skills grouped by workflow stage.',
                                { count: displayedSkills.length }
                              )
                            : t(
                                'skillResults.announceFiltered',
                                'Showing {{count}} skills for the active filters.',
                                { count: displayedSkills.length }
                              )}
                      </div>
                      <SkillResults
                        skills={displayedSkills}
                        allSkills={marketplaceSkills}
                        browseMode={skillBrowseMode}
                        loading={skillsLoading}
                        onViewKit={(category) => updateQuery({ category, offset: 0 })}
                        onSelectSkill={(s) => setDetailSkillId(s?.id || null)}
                        onTagClick={handleSkillTagClick}
                        onCategoryClick={handleSkillCategoryClick}
                        searchTerm={urlSearch}
                      />
                    </>
                  ) : null}

                  {!skillsOnly && !effectiveError && !effectiveLoading && loadedCombined === 0 ? (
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

                  {!skillsOnly && !effectiveError && (effectiveLoading || loadedCombined > 0) ? (
                    <ul
                      className="grid list-none items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3"
                      role="list"
                    >
                      {effectiveLoading && urlOffset === 0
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
                                  showTypeBadge={urlOnly === 'all'}
                                  searchTerm={urlSearch}
                                />
                              ) : item._kind === 'flows' ? (
                                <MarketplaceFlowCard
                                  flow={item}
                                  onFork={handleOpenFork}
                                  onUnpublish={handleUnpublish}
                                  onSelect={handleOpenFlow}
                                  showTypeBadge={urlOnly === 'all'}
                                  searchTerm={urlSearch}
                                />
                              ) : (
                                <MarketplaceSkillCard
                                  skill={item}
                                  onSelect={(skill) => setDetailSkillId(skill?.id || null)}
                                  onTagClick={handleSkillTagClick}
                                  onCategoryClick={handleSkillCategoryClick}
                                  showTypeBadge={urlOnly === 'all'}
                                  searchTerm={urlSearch}
                                />
                              )}
                            </li>
                          ))}
                      {effectiveLoading && urlOffset > 0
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

                  {!skillsOnly && !effectiveError && totalCombined > 0 ? (
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <div className="space-y-1">
                        <p className="text-xs text-muted-foreground">{summaryText}</p>
                      </div>
                      {!effectiveLoading && hasNext ? (
                        <button
                          type="button"
                          onClick={loadMore}
                          className="min-h-9 rounded-md border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          {t('results.loadMore')}
                        </button>
                      ) : null}
                      {!effectiveLoading && !hasNext ? (
                        <p className="text-xs text-muted-foreground">{t('results.endReached')}</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </main>
          </div>

          {skillsOnly ? (
            <Sheet open={isMobileFiltersOpen} onOpenChange={setIsMobileFiltersOpen}>
              <SheetContent side="left" className="w-80 overflow-y-auto p-0">
                <SheetHeader className="border-b border-border p-4 text-left">
                  <SheetTitle>{t('skillFilters.refine', 'Refine')}</SheetTitle>
                </SheetHeader>
                {marketplaceSkills.length > 0 ? (
                  <SkillFacetRail
                    idPrefix="mobile"
                    skills={marketplaceSkills}
                    total={skillsTotal}
                    target={urlTarget}
                    category={urlCategory}
                    stage={urlStage}
                    tags={parseTags(urlTagsCsv)}
                    onChange={(next) => updateQuery({ ...next, offset: 0 })}
                  />
                ) : null}
              </SheetContent>
            </Sheet>
          ) : null}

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

          {/*
            The user already forked this asset, but the publisher has released a new version
            since. Both options are legitimate, so we ask rather than choose for them: their
            existing fork may carry their own edits, which a silent update would destroy.
          */}
          <ConfirmDialog
            open={Boolean(forkUpdatePrompt)}
            variant="default"
            icon={GitFork}
            title={t('forkUpdate.title', 'A newer version is available')}
            description={
              forkUpdatePrompt?.message ||
              t(
                'forkUpdate.description',
                'You already have a fork of this, taken from an earlier version. Open the fork you have, or fork the new version?'
              )
            }
            confirmText={t('forkUpdate.confirm', 'Fork new version')}
            cancelText={t('forkUpdate.openExisting', 'Open my fork')}
            // onClose fires for the cancel button AND for ESC/overlay dismiss, so it must be the
            // non-destructive branch: it opens something the user already owns. Creating a new
            // fork stays behind the explicit confirm click and can never happen by accident.
            onClose={() => {
              const prompt = forkUpdatePrompt;
              setForkUpdatePrompt(null);
              if (prompt?.existingForkId) {
                navigate(
                  prompt.type === 'agent'
                    ? appRoutes.agentEdit(prompt.existingForkId)
                    : appRoutes.flowEdit(prompt.existingForkId),
                  { state: { from: 'marketplace' } }
                );
              }
            }}
            onConfirm={() => {
              const prompt = forkUpdatePrompt;
              setForkUpdatePrompt(null);
              if (prompt) {
                handleOpenFork(prompt.asset, prompt.type);
              }
            }}
          />

          <SkillDetailSheet
            skillId={detailSkillId}
            open={Boolean(detailSkillId)}
            onOpenChange={(open) => {
              if (!open) setDetailSkillId(null);
            }}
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
