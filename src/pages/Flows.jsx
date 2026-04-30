import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import { useAgentSidebar, useHeaderActions } from '@/components/app-layout';
import FlowBuilder from '@/components/flow-builder/FlowBuilder';
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/EmptyState';
import noDataFound from '@/assets/svg/noDataFound.svg';
import {
  Check,
  ChevronDown,
  Clock,
  LayoutTemplate,
  ListOrdered,
  Loader2,
  PanelRight,
  PenLine,
  Plus,
  Search,
  X,
  X as XIcon,
  Zap,
} from 'lucide-react';
import { IconDotsVertical } from '@tabler/icons-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { getAgents, getFlows, getFlow, createFlow, updateFlow } from '@/services/apiService';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { resetChat } from '@/redux/slices/flowChatSlice';
import { sendFlowMessage } from '@/redux/thunks/flowChatThunk';
import { toast } from 'sonner';
import { ResizableLayout } from '@/layouts/resize-layout';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useSidebar } from '@/components/ui/sidebar';
import { LOCAL_STORAGE_KEY } from '@/components/flow-builder/constants';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const unwrapFlowPayload = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return payload;
  }

  if (payload.data && typeof payload.data === 'object') {
    return payload.data;
  }

  return payload;
};

const FLOW_CREATOR_KEYWORD_PATTERN = /(create|creator|build|builder|design|generate)/i;

const toFlowCreatorAgent = (agent) => {
  if (!agent || typeof agent !== 'object') {
    return null;
  }

  return {
    ...agent,
    quick_prompts: Array.isArray(agent.quick_prompts)
      ? agent.quick_prompts
      : Array.isArray(agent.config?.quick_prompts)
        ? agent.config.quick_prompts
        : [],
    isFlow: true,
    isFlowCreator: true,
    flowChatMode: 'create',
  };
};

const resolveFlowCreatorAgent = (agents) => {
  if (!Array.isArray(agents) || agents.length === 0) {
    return null;
  }

  const flowAgents = agents.filter((agent) => agent?.isFlow === true);
  if (flowAgents.length === 0) {
    return null;
  }

  const creatorByKeyword = flowAgents.find((agent) =>
    FLOW_CREATOR_KEYWORD_PATTERN.test(`${agent?.name || ''} ${agent?.description || ''}`)
  );

  if (creatorByKeyword) {
    return toFlowCreatorAgent(creatorByKeyword);
  }

  if (flowAgents.length === 1) {
    return toFlowCreatorAgent(flowAgents[0]);
  }

  const providerFlowAgent = flowAgents.find(
    (agent) => String(agent?.provider || '').toLowerCase() === 'flow'
  );

  return toFlowCreatorAgent(providerFlowAgent || flowAgents[0]);
};

const FLOW_STATUS_META = {
  active: {
    label: 'Active',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  paused: {
    label: 'Paused',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  error: {
    label: 'Error',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  failed: {
    label: 'Failed',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  draft: {
    label: 'Draft',
    className: 'border-slate-200 bg-slate-50 text-slate-600',
  },
};

const formatFlowDate = (value) => {
  if (!value) {
    return 'N/A';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'N/A';
  }

  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const resolveFlowStatusMeta = (flow) => {
  const key = String(flow?.status || 'draft').toLowerCase();
  return FLOW_STATUS_META[key] || FLOW_STATUS_META.draft;
};

function FlowsSkeleton() {
  return (
    <div className="grid items-stretch gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 10 }).map((_, index) => (
        <Card
          key={index}
          className="group relative w-full overflow-hidden rounded-lg border border-border/70 bg-card p-4"
        >
          <div className="flex h-full flex-col justify-between">
            <CardHeader className="flex h-full flex-col justify-between gap-3 p-0">
              {/* title + menu */}
              <div className="flex items-start justify-between gap-2">
                <Skeleton className="h-5 w-2/3 bg-secondary" />
                <Skeleton className="h-6 w-6 rounded-md bg-secondary" />
              </div>

              {/* badges */}
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-12 rounded-md bg-secondary" />
                <Skeleton className="h-5 w-16 rounded-md bg-secondary" />
              </div>

              {/* description */}
              <div className="space-y-2 pt-2">
                <Skeleton className="h-4 w-full bg-secondary" />
                <Skeleton className="h-4 w-4/5 bg-secondary" />
              </div>
            </CardHeader>

            <Separator className="my-3" />

            <CardFooter className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-0">
              <div className="flex flex-1 items-center justify-between">
                <Skeleton className="h-3 w-20 bg-secondary" />
                <Skeleton className="h-3 w-16 bg-secondary" />
                <Skeleton className="h-3 w-20 bg-secondary" />
              </div>
            </CardFooter>
          </div>
        </Card>
      ))}
    </div>
  );
}

function Flows() {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const { flowId } = useParams();
  const location = useLocation();
  const {
    selectedAgent,
    selectAgent,
    clearAgentSelection,
    isAgentSidebarOpen,
    setLeftSidebarOpen,
  } = useAgentSidebar();
  const sidebar = useSidebar();
  const isMobile = sidebar?.isMobile ?? false;
  const [flows, setFlows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedFlowVersion, setSelectedFlowVersion] = useState(null);
  const [flowHeaderConfig, setFlowHeaderConfig] = useState(null);
  const [versionMenuOpen, setVersionMenuOpen] = useState(false);
  const [executeMenuOpen, setExecuteMenuOpen] = useState(false);
  const [flowCreatorAgent, setFlowCreatorAgent] = useState(null);
  const { setHeaderRightContent, setBreadcrumbOverride } = useHeaderActions();
  const dispatch = useAppDispatch();
  const autoOpenedFlowChatRef = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [flowContext, setFlowContext] = useState(null);
  const [generatedFlowData, setGeneratedFlowData] = useState(null);
  const [generatedFlowIdLocal, setGeneratedFlowIdLocal] = useState(null);
  const [createFlowResetKey, setCreateFlowResetKey] = useState(0);
  const [builderSidebarTab, setBuilderSidebarTab] = useState('chat');
  const [hasActivatedExecuteTab, setHasActivatedExecuteTab] = useState(false);
  const handledGeneratedFlowIdRef = useRef(null);
  const pendingCreateFlowResetRef = useRef(false);
  const lastFlowCreatorAgentIdRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statFilter, setStatFilter] = useState(null);

  // Watch for a flow being created by the AI generator in the create-flow chat
  const generatedFlowId = useAppSelector((state) => {
    if (!flowCreatorAgent) return null;
    return (
      state.flowChat?.chats?.[String(flowCreatorAgent.id)]?.flowExecution?.generatedFlowId ?? null
    );
  });

  const handleSelectedNodeChange = (node) => {
    setSelectedNode(node);
  };

  const isCreatePage = location.pathname === '/create-flow';
  const isEditPage = !isCreatePage && flowId;
  const isBuilderView = isCreatePage || isEditPage;
  const preloadedFlowData = isEditPage ? location.state?.flowData : null;
  const generatedFlowExecuteAgent = useMemo(() => {
    if (!generatedFlowIdLocal) {
      return null;
    }

    return {
      id: String(generatedFlowIdLocal),
      name: generatedFlowData?.name || 'Generated Flow',
      description: generatedFlowData?.description || '',
      provider: 'flow',
      model: 'flow-stream',
      quick_prompts: [],
      isFlow: true,
      flowChatMode: 'execute',
      flowVersion: generatedFlowData?.latest_version ?? generatedFlowData?.latestVersion ?? null,
    };
  }, [generatedFlowData, generatedFlowIdLocal]);
  const flowChatAgent = useMemo(() => {
    if (!flowId) {
      return null;
    }

    return {
      id: String(flowId),
      name: preloadedFlowData?.name || t('execution.defaultName'),
      description: preloadedFlowData?.description || t('execution.defaultDescription'),
      provider: 'flow',
      model: 'flow-stream',
      quick_prompts: [],
      isFlow: true,
      flowChatMode: 'execute',
      flowVersion: selectedFlowVersion,
    };
  }, [flowId, preloadedFlowData?.name, preloadedFlowData?.description, selectedFlowVersion, t]);

  const statChipClass = (key) =>
    cn(
      'inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left transition-colors',
      'hover:bg-muted/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
      statFilter === key && 'bg-muted font-medium text-foreground shadow-sm'
    );

  const toggleStatFilter = (key) => {
    setStatFilter((prev) => (prev === key ? null : key));
  };

  useEffect(() => {
    let isMounted = true;

    if (!isCreatePage) {
      setFlowCreatorAgent(null);
      return () => {
        isMounted = false;
      };
    }

    const fetchFlowCreatorAgent = async () => {
      try {
        const response = await getAgents();
        const agents = Array.isArray(response?.data) ? response.data : [];

        if (isMounted) {
          setFlowCreatorAgent(resolveFlowCreatorAgent(agents));
        }
      } catch (fetchError) {
        console.error('Failed to load flow creator agent:', fetchError);

        if (isMounted) {
          setFlowCreatorAgent(null);
        }
      }
    };

    fetchFlowCreatorAgent();

    return () => {
      isMounted = false;
    };
  }, [isCreatePage]);

  useEffect(() => {
    if (!flowCreatorAgent?.id) {
      return;
    }

    lastFlowCreatorAgentIdRef.current = String(flowCreatorAgent.id);
  }, [flowCreatorAgent?.id]);

  useEffect(() => {
    let isMounted = true;

    // Fetch flows on component mount (only for list view)
    if (!isBuilderView) {
      const fetchFlows = async () => {
        setLoading(true);
        setError(null);

        try {
          const response = await getFlows();
          const data = Array.isArray(response?.data) ? response.data : [];

          if (isMounted) {
            setFlows(data);
          }
        } catch (fetchError) {
          if (isMounted) {
            const message =
              fetchError instanceof Error ? fetchError.message : t('list.error.loadFailed');
            setError(message);
          }
        } finally {
          if (isMounted) {
            setLoading(false);
          }
        }
      };

      fetchFlows();
    }

    return () => {
      isMounted = false;
    };
  }, [isBuilderView, t]);

  useEffect(() => {
    if (!isBuilderView && selectedAgent?.isFlow) {
      clearAgentSelection();
    }
  }, [clearAgentSelection, isBuilderView, selectedAgent]);

  useEffect(() => {
    if (!isBuilderView || !flowId || !selectedAgent?.isFlow) {
      return;
    }

    if (String(selectedAgent.id) !== String(flowId)) {
      clearAgentSelection();
    }
  }, [clearAgentSelection, flowId, isBuilderView, selectedAgent]);

  useEffect(() => {
    if (!isEditPage || !flowId || !flowChatAgent) {
      return;
    }

    if (isMobile) {
      return;
    }

    const flowKey = String(flowId);
    if (autoOpenedFlowChatRef.current === flowKey) {
      return;
    }

    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
    autoOpenedFlowChatRef.current = flowKey;
  }, [flowChatAgent, flowId, isEditPage, isMobile, selectAgent, setLeftSidebarOpen]);

  useEffect(() => {
    if (!isCreatePage || !flowCreatorAgent) {
      return;
    }

    if (isMobile) {
      return;
    }

    if (pendingCreateFlowResetRef.current) {
      dispatch(resetChat({ agentId: String(flowCreatorAgent.id) }));
      selectAgent(flowCreatorAgent);
      setLeftSidebarOpen(false);
      autoOpenedFlowChatRef.current = 'create';
      pendingCreateFlowResetRef.current = false;
      return;
    }

    if (autoOpenedFlowChatRef.current === 'create') {
      return;
    }

    selectAgent(flowCreatorAgent);
    setLeftSidebarOpen(false);
    autoOpenedFlowChatRef.current = 'create';
  }, [dispatch, flowCreatorAgent, isCreatePage, isMobile, selectAgent, setLeftSidebarOpen]);

  useEffect(() => {
    if (!isBuilderView) {
      autoOpenedFlowChatRef.current = null;
    }
  }, [isBuilderView]);

  useEffect(() => {
    if (!generatedFlowId || !isCreatePage) return;
    if (handledGeneratedFlowIdRef.current === generatedFlowId) return;
    handledGeneratedFlowIdRef.current = generatedFlowId;

    let isMounted = true;

    getFlow(generatedFlowId)
      .then((res) => {
        if (!isMounted) return;
        const flowData = unwrapFlowPayload(res?.data ?? res);
        setGeneratedFlowData(flowData);
        setGeneratedFlowIdLocal(generatedFlowId);
      })
      .catch((err) => {
        console.error('Failed to load generated flow:', err);
        toast.error('Flow was created but could not be loaded. Try opening it from Flows.');
      });

    return () => {
      isMounted = false;
    };
  }, [generatedFlowId, isCreatePage]);

  useEffect(() => {
    setHasActivatedExecuteTab(false);
  }, [generatedFlowIdLocal]);

  useEffect(() => {
    if (!flowId) {
      setSelectedFlowVersion(null);
      return;
    }

    const preloadedVersion = preloadedFlowData?.latest_version ?? preloadedFlowData?.latestVersion;
    if (
      preloadedVersion !== undefined &&
      preloadedVersion !== null &&
      `${preloadedVersion}`.trim()
    ) {
      setSelectedFlowVersion(String(preloadedVersion));
    }
  }, [flowId, preloadedFlowData?.latest_version, preloadedFlowData?.latestVersion]);

  const resetCreateFlowWorkspace = useCallback(
    ({ resetCreatorChat = false } = {}) => {
      const creatorAgentId = String(
        flowCreatorAgent?.id || lastFlowCreatorAgentIdRef.current || ''
      );

      pendingCreateFlowResetRef.current = resetCreatorChat && !creatorAgentId;

      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(LOCAL_STORAGE_KEY);
      }

      if (creatorAgentId) {
        dispatch(resetChat({ agentId: creatorAgentId }));
        pendingCreateFlowResetRef.current = false;
      }

      if (generatedFlowIdLocal) {
        dispatch(resetChat({ agentId: String(generatedFlowIdLocal) }));
      }

      handledGeneratedFlowIdRef.current = null;
      setGeneratedFlowData(null);
      setGeneratedFlowIdLocal(null);
      setSelectedFlowVersion(null);
      setFlowHeaderConfig(null);
      setSelectedNode(null);
      setFlowContext(null);
      setExecuteMenuOpen(false);
      setBuilderSidebarTab('chat');
      setHasActivatedExecuteTab(false);
      setCreateFlowResetKey((current) => current + 1);
      clearAgentSelection();
    },
    [clearAgentSelection, dispatch, flowCreatorAgent?.id, generatedFlowIdLocal]
  );

  const handleCreateFlow = useCallback(() => {
    resetCreateFlowWorkspace({ resetCreatorChat: true });
    navigate('/create-flow');
  }, [navigate, resetCreateFlowWorkspace]);

  const handleOpenFlow = useCallback(
    (flow) => {
      const flowSummary = flow
        ? {
            id: flow.id,
            name: flow.name,
            description: flow.description,
            latest_version: flow.latest_version,
            latestVersion: flow.latestVersion,
            version: flow.version,
          }
        : null;

      navigate(`/flows/${flow.id}`, {
        state: { flowData: flowSummary },
      });
    },
    [navigate]
  );

  const handleSubmit = useCallback(
    async (flowPayload, options = {}) => {
      const saveAsNewVersion = Boolean(options?.saveAsNewVersion);

      try {
        if (isEditPage && flowId) {
          const updatePayload = {
            ...flowPayload,
            save_as_new_version: saveAsNewVersion,
          };
          const updateResponse = await updateFlow(flowId, updatePayload);
          const updatedFlow = unwrapFlowPayload(updateResponse?.data ?? updateResponse);
          const nextVersion = updatedFlow?.latest_version ?? updatedFlow?.latestVersion;
          if (nextVersion !== undefined && nextVersion !== null) {
            setSelectedFlowVersion(String(nextVersion));
          }
          toast.success(
            saveAsNewVersion ? t('builder.saveAsNewVersionSuccess') : t('builder.updateSuccess')
          );

          const flowsResponse = await getFlows();
          setFlows(Array.isArray(flowsResponse?.data) ? flowsResponse.data : []);
        } else {
          const createResponse = await createFlow(flowPayload);
          const createdFlow = unwrapFlowPayload(createResponse?.data ?? createResponse);
          const createdFlowId = createdFlow?.id;
          const createdVersion = createdFlow?.latest_version ?? createdFlow?.latestVersion;

          toast.success(t('builder.createSuccess'));

          if (createdVersion !== undefined && createdVersion !== null) {
            setSelectedFlowVersion(String(createdVersion));
          }

          if (createdFlowId) {
            navigate(`/flows/${createdFlowId}`, {
              state: { flowData: createdFlow },
            });
            return;
          }
        }
      } catch (error) {
        console.error('Submit error:', error);
        toast.error(error.response?.data?.message || error.message || t('builder.submitFailed'));
      }
    },
    [flowId, isEditPage, navigate, t]
  );

  const handleSelectedVersionChange = useCallback((nextVersion) => {
    if (nextVersion === null || nextVersion === undefined || `${nextVersion}`.trim() === '') {
      setSelectedFlowVersion(null);
      return;
    }
    setSelectedFlowVersion(String(nextVersion));
  }, []);

  const handleFlowExecute = useCallback(async () => {
    if (isCreatePage) {
      if (!flowCreatorAgent) {
        toast.error('Flow creation chat is not available right now.');
        return;
      }

      selectAgent(flowCreatorAgent);
      setLeftSidebarOpen(false);
      return;
    }

    if (!flowId || !flowChatAgent) {
      toast.error(t('execution.openSavedFlowFirst'));
      return;
    }

    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
  }, [flowChatAgent, flowCreatorAgent, flowId, isCreatePage, selectAgent, setLeftSidebarOpen, t]);

  // Called from the Execute button inside FlowGenerationProgress after generation completes.
  // Switches the sidebar to execute mode and immediately triggers the flow stream.
  const handleGeneratedFlowExecute = useCallback(() => {
    if (!generatedFlowExecuteAgent) return;

    setHasActivatedExecuteTab(true);
    setBuilderSidebarTab('execute');
    // Auto-trigger the flow execution — no user prompt needed for trigger-based flows.
    // sendFlowMessage with an empty message hits /flows/:id/execute/stream directly.
    dispatch(
      sendFlowMessage({
        agentId: generatedFlowExecuteAgent.id,
        message: '',
        agent: generatedFlowExecuteAgent,
        conversationId: null,
      })
    );
  }, [dispatch, generatedFlowExecuteAgent]);
  const isBuilderChatSidebarOpen = Boolean(
    isBuilderView &&
    isAgentSidebarOpen &&
    selectedAgent &&
    ((isCreatePage && selectedAgent.flowChatMode === 'create') ||
      (isCreatePage &&
        selectedAgent.isFlow &&
        selectedAgent.flowChatMode === 'execute' &&
        generatedFlowIdLocal &&
        String(selectedAgent.id) === String(generatedFlowIdLocal)) ||
      (isEditPage &&
        flowId &&
        selectedAgent.isFlow &&
        selectedAgent.flowChatMode !== 'create' &&
        String(selectedAgent.id) === String(flowId)))
  );

  const hasFlows = flows.length > 0;
  const flowBuilderKey = isCreatePage
    ? `create:${generatedFlowIdLocal ?? 'draft'}:${createFlowResetKey}`
    : `edit:${flowId ?? 'draft'}`;

  useEffect(() => {
    if (!isBuilderView || !flowHeaderConfig) {
      setHeaderRightContent(null);
      setBreadcrumbOverride(null);
      return;
    }

    const shouldHideFlowTitle =
      flowHeaderConfig.isEditMode && Boolean(flowHeaderConfig.isFlowHydrationLoading);
    const flowTitle = shouldHideFlowTitle ? '' : flowHeaderConfig.flowName || 'Untitled Flow';
    const shouldShowVersionLoading =
      flowHeaderConfig.isVersionLoading ||
      (flowHeaderConfig.isEditMode && flowHeaderConfig.isFlowHydrationLoading);
    const hasVersionOptions =
      Array.isArray(flowHeaderConfig.versions) &&
      flowHeaderConfig.versions.length > 0 &&
      typeof flowHeaderConfig.onVersionChange === 'function';
console.log(flowHeaderConfig.versions, flowHeaderConfig);
    // Right-side header content: only version selector + 3-dot menu
    const header = (
      <div className="flex items-center gap-6">
        {shouldShowVersionLoading ? (
          <Button
            variant="outline"
            size="sm"
            className="h-9 min-w-[4.75rem] rounded-xl border-border/70 bg-background px-3 text-left text-xs font-medium leading-tight"
            type="button"
            aria-label="Loading version"
            disabled
          >
            <span className="flex w-full items-center justify-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
            </span>
          </Button>
        ) : hasVersionOptions ? (
          <Popover open={versionMenuOpen} onOpenChange={setVersionMenuOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-9 min-w-[4.75rem] rounded-xl border-border/70 bg-background px-3 text-left text-xs font-medium leading-tight hover:bg-accent/60"
                type="button"
                aria-label="Select version"
              >
                <span className="block truncate">
                  {flowHeaderConfig.versions.find(
                    (v) => String(v.value) === String(flowHeaderConfig.selectedVersion)
                  )?.shortLabel ?? flowHeaderConfig.flowVersionLabel}
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="p-0 w-[160px] max-h-60 overflow-y-auto">
              <div>
                {flowHeaderConfig.versions.map((version) => {
                  const isActive =
                    String(flowHeaderConfig.selectedVersion) === String(version.value);

                  return (
                    <Button
                      variant={isActive ? 'secondary' : 'ghost'}
                      key={String(version.value)}
                      className={`h-auto w-full justify-start rounded px-3 py-2 text-left text-xs leading-tight ${isActive ? 'bg-accent font-semibold text-accent-foreground' : 'text-foreground hover:bg-accent hover:text-accent-foreground'}`}
                      onClick={() => {
                        flowHeaderConfig.onVersionChange(String(version.value));
                        setVersionMenuOpen(false);
                      }}
                    >
                      <span className="flex w-full items-center justify-between gap-3">
                        <span className="truncate">{version.shortLabel || version.label}</span>
                        {version.createdAtLabel ? (
                          <span
                            className={`shrink-0 text-[10px] ${isActive ? 'text-accent-foreground/70' : 'text-muted-foreground'}`}
                          >
                            {version.createdAtLabel}
                          </span>
                        ) : null}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        ) : (
          <span className="rounded-xl border border-border/70 bg-background px-3 py-2 text-xs font-medium text-muted-foreground">
            {flowHeaderConfig.flowVersionLabel}
          </span>
        )}
        {flowHeaderConfig.isEditMode && (
          <Popover open={executeMenuOpen} onOpenChange={setExecuteMenuOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                type="button"
                className="h-9 w-9 rounded-xl border-border/70 bg-background hover:bg-accent/60"
              >
                <IconDotsVertical className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-32 p-1" style={{ zIndex: 200 }}>
              <button
                type="button"
                className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
                onClick={flowHeaderConfig.onSaveVersion}
                disabled={flowHeaderConfig.isSaveVersionDisabled}
              >
                Save
              </button>
            </PopoverContent>
          </Popover>
        )}

        <Button
          variant="outline"
          size="icon"
          type="button"
          className={`h-9 w-9 rounded-xl border-border/70 bg-background hover:bg-accent/60 ${isBuilderChatSidebarOpen ? 'border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground' : ''}`}
          onClick={() => {
            if (isBuilderChatSidebarOpen) {
              setSelectedNode(null);
              clearAgentSelection();
            } else {
              setSelectedNode(null);
              flowHeaderConfig.onExecuteFlow();
            }
          }}
        >
          <PanelRight className="h-4 w-4" />
        </Button>
      </div>
    );

    setHeaderRightContent(header);

    // Breadcrumb override: flow name editing directly in breadcrumb
    setBreadcrumbOverride({
      node: shouldHideFlowTitle ? (
        <Skeleton className="h-2 w-[140px] rounded bg-secondary" />
      ) : flowHeaderConfig.isEditingFlowName ? (
        <span className="inline-flex items-center gap-1.5">
          <Input
            value={flowHeaderConfig.editingFlowName}
            onChange={(e) => flowHeaderConfig.onEditingFlowNameChange(e.target.value)}
            onKeyDown={flowHeaderConfig.onFlowNameKeyDown}
            onBlur={flowHeaderConfig.onFlowNameSave}
            className="h-7 w-[160px] text-xs"
            autoFocus
            placeholder="Untitled Flow"
          />
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-green-600"
            type="button"
            onClick={flowHeaderConfig.onFlowNameSave}
          >
            <Check className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-red-600"
            type="button"
            onClick={flowHeaderConfig.onFlowNameCancel}
          >
            <XIcon className="h-3 w-3" />
          </Button>
        </span>
      ) : (
        <button
          type="button"
          className="text-sm font-medium cursor-pointer transition-colors text-foreground"
          onClick={flowHeaderConfig.onFlowNameEdit}
          title="Click to edit flow name"
        >
          {flowTitle}
        </button>
      ),
    });

    return () => {
      setHeaderRightContent(null);
      setBreadcrumbOverride(null);
    };
  }, [
    isBuilderView,
    flowHeaderConfig,
    setHeaderRightContent,
    setBreadcrumbOverride,
    executeMenuOpen,
    versionMenuOpen,
    isBuilderChatSidebarOpen,
    clearAgentSelection,
  ]);

  const total = flows.length;
  const publicN = flows.filter((f) => f.visibility === 'public').length;
  const privateN = flows.filter((f) => f.visibility === 'private').length;
  const errorN = flows.filter((f) => f.status === 'error').length;
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredFlows = useMemo(() => {
    return flows.filter((flow) => {
      if (statFilter === 'public' && flow.visibility !== 'public') {
        return false;
      }

      if (statFilter === 'private' && flow.visibility !== 'private') {
        return false;
      }

      if (statFilter === 'error' && flow.status !== 'error') {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      const name = String(flow?.name || '').toLowerCase();
      const description = String(flow?.description || '').toLowerCase();

      return name.includes(normalizedSearch) || description.includes(normalizedSearch);
    });
  }, [flows, normalizedSearch, statFilter]);

  // Show builder view for create or edit
  if (isBuilderView) {
    return (
      <ResizableLayout>
        <ResizableLayout.LeftPanel>
          <section className="h-full">
            <Card className="h-full overflow-hidden border border-border rounded-none bg-card shadow-[0_22px_54px_-34px_rgba(15,23,42,0.35)] hover:bg-card hover:shadow-[0_22px_54px_-34px_rgba(15,23,42,0.35)]">
              <FlowBuilder
                key={flowBuilderKey}
                flowId={generatedFlowIdLocal ?? flowId}
                initialFlowData={generatedFlowData ?? preloadedFlowData}
                onSubmit={handleSubmit}
                onExecute={handleFlowExecute}
                onSelectedVersionChange={handleSelectedVersionChange}
                onHeaderConfigChange={setFlowHeaderConfig}
                setSelectedNode={handleSelectedNodeChange}
                onFlowContextChange={setFlowContext}
              />
            </Card>
          </section>
        </ResizableLayout.LeftPanel>

        {isBuilderChatSidebarOpen && (
          <ResizableLayout.RightPanel
            isSelectedAgent={Boolean(selectedAgent)}
            className="flex h-full"
          >
            <AgentChatSidebar
              key={`${selectedAgent.id}:${selectedAgent.flowChatMode || 'default'}`}
              agent={selectedAgent}
              executeAgent={isCreatePage ? generatedFlowExecuteAgent : null}
              activeTab={builderSidebarTab}
              onActiveTabChange={setBuilderSidebarTab}
              enableExecuteTab={hasActivatedExecuteTab}
              onClose={clearAgentSelection}
              showExpandToggle={false}
              className="flex"
              selectedNode={selectedNode}
              currentExecutingNode={flowContext?.currentExecutingNode}
              handleUpdateNode={flowContext?.onUpdateNode}
              onGeneratedFlowExecute={handleGeneratedFlowExecute}
            />
          </ResizableLayout.RightPanel>
        )}
      </ResizableLayout>
    );
  }

  // Show list view
  return (
    <section className="space-y-4 px-4 py-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <h1
            className="text-3xl font-semibold tracking-tight text-foreground"
            data-testid="flows-heading"
          >
            Flows
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Design and automate multi-step AI workflows.
          </p>
        </div>

        {hasFlows && (
          <div className="flex gap-2">
            <div className="relative w-[220px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search flows…"
                aria-label="Search flows"
                className="h-9 pl-8 pr-8"
              />
              {searchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-0.5 top-1/2 size-7 -translate-y-1/2 text-muted-foreground"
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
            <CreateFlowDropdown onCreateFlow={handleCreateFlow} variant="toolbar" />
          </div>
        )}
      </header>
      {!loading && hasFlows ? (
        <div
          className="flex flex-wrap items-center gap-3 text-sm h-6"
          role="toolbar"
          aria-label="Filter flows by visibility and error state"
        >
          <button
            type="button"
            className={statChipClass(null)}
            onClick={() => setStatFilter(null)}
            aria-pressed={statFilter === null}
            title="Show all flows"
          >
            <span className="text-muted-foreground">
              <AnimCount to={total} className="font-semibold text-foreground" /> flows
            </span>
          </button>
          <span className="text-border select-none" aria-hidden>
            ·
          </span>
          <button
            type="button"
            className={cn(statChipClass('public'), 'items-center')}
            onClick={() => toggleStatFilter('public')}
            aria-pressed={statFilter === 'public'}
            title="Show public flows"
          >
            <span className="size-2 shrink-0 rounded-full bg-primary" />
            <AnimCount to={publicN} className="font-semibold text-primary" />
            <span className="text-muted-foreground">public</span>
          </button>
          <span className="text-border select-none" aria-hidden>
            ·
          </span>
          <button
            type="button"
            className={cn(statChipClass('private'), 'items-center')}
            onClick={() => toggleStatFilter('private')}
            aria-pressed={statFilter === 'private'}
            title="Show private flows"
          >
            <span className="size-2 shrink-0 rounded-full bg-muted-foreground" />
            <AnimCount to={privateN} className="font-semibold text-muted-foreground" />
            <span className="text-muted-foreground">private</span>
          </button>
          <span className="text-border select-none" aria-hidden>
            ·
          </span>
          <button
            type="button"
            className={cn(statChipClass('error'), 'items-center')}
            onClick={() => toggleStatFilter('error')}
            aria-pressed={statFilter === 'error'}
            title="Show flows with errors"
          >
            <span className="size-2 shrink-0 rounded-full bg-destructive" />
            <AnimCount to={errorN} className="font-semibold text-destructive" />
            <span className="text-muted-foreground">error</span>
          </button>
        </div>
      ) : (
        <FlowStatsSkeleton />
      )}
      {loading && <FlowsSkeleton />}

      {((!loading && !hasFlows && !error) || filteredFlows.length === 0) && (
        <EmptyState
          image={noDataFound}
          imageAlt={t('list.empty.imageAlt')}
          title={t('list.noFlows')}
          description={t('list.createFirst')}
          buttonLabel={t('list.empty.buttonLabel', { defaultValue: 'Create Flow' })}
          buttonIcon={Plus}
          onButtonClick={handleCreateFlow}
          buttonTestId="create-flow-button"
        />
      )}

      {!loading && error && (
        <Card className="border-destructive/40 bg-destructive/5 text-destructive hover:bg-destructive/5">
          <CardHeader>
            <CardTitle>{t('list.error.title')}</CardTitle>
            <CardDescription className="text-destructive/80">{error}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {!loading && hasFlows && (
        <>
          <div className="grid items-stretch gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filteredFlows.map((flow) => (
              <FlowCard key={flow.id} flow={flow} handleOpenFlow={handleOpenFlow} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function FlowCard({ flow, handleOpenFlow }) {
  const { t } = useTranslation('flows');
  const [open, setOpen] = useState(false);
  const rawVersion = flow.version ? String(flow.version) : '';
  console.log("rawVersion", rawVersion)
  const versionLabel = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : 'v1.0.1';
  const stepCount = flow.steps?.length ?? 0;

  return (
    <Card
      key={flow.id}
      className="group relative w-full cursor-pointer overflow-hidden rounded-lg bg-card text-card-foreground hover:bg-card shadow-md hover:shadow-none p-4"
      role="button"
      tabIndex={0}
      onClick={() => handleOpenFlow(flow)}
      onKeyDown={(event) => {
        if (event.currentTarget !== event.target) {
          return;
        }

        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleOpenFlow(flow);
        }
      }}
    >
      <div
        className={cn(
          'absolute inset-x-0 top-0 h-[3px] rounded-t-lg bg-gradient-to-r opacity-0 transition-opacity group-hover:opacity-100',
          'from-success to-success'
        )}
        aria-hidden
      />
      <div className="flex h-full flex-col justify-between">
        <CardHeader className="flex h-full flex-col justify-between gap-3 p-0">
          <div className="flex flex-row items-start justify-between gap-2">
            <CardTitle className="flex-1 text-base font-semibold tracking-tight truncate">
              {flow.name || t('untitled')}
            </CardTitle>

            <div className="flex items-start gap-2">
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('moreOptions')}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto hover:bg-accent hover:text-foreground"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <IconDotsVertical className="h-4 w-4" />
                  </button>
                </PopoverTrigger>

                <PopoverContent align="end" className="w-36 p-1" style={{ zIndex: 200 }}>
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      handleOpenFlow(flow);
                    }}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    {t('card.execute')}
                  </button>

                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                    }}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    {t('card.delete')}
                  </button>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="h-5 shrink-0 rounded-md px-1.5 py-0 text-[10px] font-medium"
              >
                {versionLabel}
              </Badge>
              <FlowAccessBadge flow={flow} />
            </div>
          </div>
          <CardDescription className="line-clamp-2 w-full break-words text-sm leading-5 text-muted-foreground">
            {flow.description || t('noDescription')}
          </CardDescription>
        </CardHeader>

        <Separator className="my-3" />

        <CardFooter className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-0">
          <div className="flex flex-1 items-center justify-between text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <Clock className="size-3 shrink-0" aria-hidden />
              <span>{flow?.lastRun || '-'}</span>
            </div>
            <div className="flex items-center gap-1">
              <Zap className="size-3 shrink-0" aria-hidden />
              <span>{flow?.runs?.toLocaleString() || 0} runs</span>
            </div>
            <div className="flex items-center gap-1">
              <ListOrdered className="size-3 shrink-0" aria-hidden />
              <span className="tabular-nums">
                {stepCount} {stepCount === 1 ? 'step' : 'steps'}
              </span>
            </div>
          </div>
        </CardFooter>
      </div>
    </Card>
  );
}

export default Flows;

/** Public / private access pill */
function FlowVisibilityBadge({ visibility }) {
  const isPublic = visibility === 'public';
  const outline = isPublic
    ? 'border-primary/35 bg-primary/10 text-primary dark:bg-primary/15'
    : 'border-border bg-muted/80 text-muted-foreground';
  return (
    <Badge
      variant="outline"
      className={cn('h-6 gap-1 rounded-full px-2 py-0 text-xs font-semibold', outline)}
    >
      <span
        className={cn(
          'size-1.5 shrink-0 rounded-full',
          isPublic ? 'bg-primary' : 'bg-muted-foreground'
        )}
      />
      {isPublic ? 'Public' : 'Private'}
    </Badge>
  );
}

function AnimCount({ to, className = '' }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start = null;
    const raf = window.requestAnimationFrame(function step(ts) {
      if (!start) start = ts;
      const t = Math.min((ts - start) / 700, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(ease * to));
      if (t < 1) window.requestAnimationFrame(step);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [to]);
  return <span className={className}>{val}</span>;
}

/** Error flows show Error plus Public/Private; others show Public/Private only */
function FlowAccessBadge({ flow }) {
  if (flow.status === 'error') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="destructive"
          className="h-6 gap-1 rounded-full px-2 py-0 text-xs font-semibold"
        >
          <span className="size-1.5 shrink-0 rounded-full bg-destructive-foreground/80" />
          Error
        </Badge>
        <FlowVisibilityBadge visibility={flow.visibility} />
      </div>
    );
  }
  return <FlowVisibilityBadge visibility={flow.visibility} />;
}

function FlowStatsSkeleton() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm h-6">
      {/* total */}
      <Skeleton className="h-5 w-20 rounded-md bg-secondary" />

      <span className="text-border select-none">·</span>

      {/* public */}
      <div className="flex items-center gap-2">
        <Skeleton className="size-2 rounded-full bg-secondary" />
        <Skeleton className="h-5 w-10 rounded-md bg-secondary" />
      </div>

      <span className="text-border select-none">·</span>

      {/* private */}
      <div className="flex items-center gap-2">
        <Skeleton className="size-2 rounded-full bg-secondary" />
        <Skeleton className="h-5 w-12 rounded-md bg-secondary" />
      </div>

      <span className="text-border select-none">·</span>

      {/* error */}
      <div className="flex items-center gap-2">
        <Skeleton className="size-2 rounded-full bg-secondary" />
        <Skeleton className="h-5 w-10 rounded-md bg-secondary" />
      </div>
    </div>
  );
}

function CreateFlowDropdown({ onCreateFlow, variant = 'toolbar', buttonLabel = 'Create Flow' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const choose = (mode) => {
    setOpen(false);
    onCreateFlow?.(mode);
  };

  return (
    <div
      className={cn('relative', variant === 'toolbar' ? 'flex-shrink-0' : 'w-full max-w-sm')}
      ref={ref}
    >
      <Button
        type="button"
        className={cn('gap-1.5', variant === 'prominent' && 'w-full')}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Plus className="size-4" />
        {buttonLabel}
        <ChevronDown className="size-4 opacity-70" aria-hidden />
      </Button>
      {open && (
        <div
          role="menu"
          className={cn(
            'absolute z-50 mt-1.5 min-w-[260px] overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg',
            variant === 'toolbar' ? 'right-0' : 'left-0 right-0'
          )}
        >
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
            onClick={() => choose('scratch')}
          >
            <span className="mt-0.5 flex size-8 flex-shrink-0 items-center justify-center rounded-md bg-muted">
              <PenLine className="size-4 text-muted-foreground" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-foreground">Start from scratch</span>
              <span className="text-xs leading-snug text-muted-foreground">
                Empty canvas — add nodes one at a time.
              </span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={true}
            className="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed"
            onClick={() => choose('template')}
          >
            <span className="mt-0.5 flex size-8 flex-shrink-0 items-center justify-center rounded-md bg-muted">
              <LayoutTemplate className="size-4 text-muted-foreground" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-foreground">Choose from template</span>
              <span className="text-xs leading-snug text-muted-foreground">
                Starter layouts you can customize.
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
