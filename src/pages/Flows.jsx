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
import { Check, Loader2, PanelRight, Plus, X as XIcon } from 'lucide-react';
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
    <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
      {Array.from({ length: 10 }).map((_, index) => (
        <Card
          key={index}
          className="min-w-[20rem] w-full flex h-full flex-col justify-between border border-secondary"
        >
          <CardHeader className="flex flex-row items-start gap-3 p-2">
            <div className="flex-1 space-y-2 min-w-0">
              <Skeleton className="h-5 w-2/3 bg-secondary" />
              <Skeleton className="h-4 w-full bg-secondary" />
              <Skeleton className="h-4 w-4/5 bg-secondary" />
            </div>
            <Skeleton className="h-6 w-6 rounded-md bg-secondary" />
          </CardHeader>

          <CardFooter className="flex items-center justify-between border-t border-border p-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-16" />
          </CardFooter>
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
  const [createdFlowData, setCreatedFlowData] = useState(null);
  const [createdFlowIdLocal, setCreatedFlowIdLocal] = useState(null);
  const [createFlowResetKey, setCreateFlowResetKey] = useState(0);
  const [builderSidebarTab, setBuilderSidebarTab] = useState('chat');
  const [hasActivatedExecuteTab, setHasActivatedExecuteTab] = useState(false);
  const handledGeneratedFlowIdRef = useRef(null);
  const pendingCreateFlowResetRef = useRef(false);
  const lastFlowCreatorAgentIdRef = useRef(null);

  // Watch for a flow created by the backend in the create-flow chat
  const createdFlowId = useAppSelector((state) => {
    if (!flowCreatorAgent) return null;
    const flowExecution = state.flowChat?.chats?.[String(flowCreatorAgent.id)]?.flowExecution;
    return (
      flowExecution?.createdFlowId ??
      // Backward compatibility for any stale state persisted with the previous key.
      flowExecution?.generatedFlowId ??
      null
    );
  });

  const handleSelectedNodeChange = (node) => {
    setSelectedNode(node);
  };

  const isCreatePage = location.pathname === '/create-flow';
  const isEditPage = !isCreatePage && flowId;
  const isBuilderView = isCreatePage || isEditPage;
  const preloadedFlowData = isEditPage ? location.state?.flowData : null;
  const createdFlowExecuteAgent = useMemo(() => {
    if (!createdFlowIdLocal) {
      return null;
    }

    return {
      id: String(createdFlowIdLocal),
      name: createdFlowData?.name || 'Generated Flow',
      description: createdFlowData?.description || '',
      provider: 'flow',
      model: 'flow-stream',
      quick_prompts: [],
      isFlow: true,
      flowChatMode: 'execute',
      flowVersion: createdFlowData?.latest_version ?? createdFlowData?.latestVersion ?? null,
    };
  }, [createdFlowData, createdFlowIdLocal]);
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
    if (!createdFlowId || !isCreatePage) return;
    if (handledGeneratedFlowIdRef.current === createdFlowId) return;
    handledGeneratedFlowIdRef.current = createdFlowId;

    let isMounted = true;

    getFlow(createdFlowId)
      .then((res) => {
        if (!isMounted) return;
        const flowData = unwrapFlowPayload(res?.data ?? res);
        setCreatedFlowData(flowData);
        setCreatedFlowIdLocal(createdFlowId);
      })
      .catch((err) => {
        console.error('Failed to load generated flow:', err);
        toast.error('Flow was created but could not be loaded. Try opening it from Flows.');
      });

    return () => {
      isMounted = false;
    };
  }, [createdFlowId, isCreatePage]);

  useEffect(() => {
    setHasActivatedExecuteTab(false);
  }, [createdFlowIdLocal]);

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

      if (createdFlowIdLocal) {
        dispatch(resetChat({ agentId: String(createdFlowIdLocal) }));
      }

      handledGeneratedFlowIdRef.current = null;
      setCreatedFlowData(null);
      setCreatedFlowIdLocal(null);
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
    [clearAgentSelection, dispatch, flowCreatorAgent?.id, createdFlowIdLocal]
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
        const targetFlowId =
          (isEditPage && flowId) || (isCreatePage && createdFlowIdLocal)
            ? String((isEditPage && flowId) || createdFlowIdLocal)
            : null;

        if (targetFlowId) {
          const updatePayload = {
            ...flowPayload,
            save_as_new_version: saveAsNewVersion,
          };
          const updateResponse = await updateFlow(targetFlowId, updatePayload);
          const updatedFlow = unwrapFlowPayload(updateResponse?.data ?? updateResponse);
          if (isCreatePage) {
            setCreatedFlowData(updatedFlow);
          }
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
            setCreatedFlowData(createdFlow);
            setCreatedFlowIdLocal(createdFlowId);

            if (!isCreatePage) {
              navigate(`/flows/${createdFlowId}`, {
                state: { flowData: createdFlow },
              });
            }
            return;
          }
        }
      } catch (error) {
        console.error('Submit error:', error);
        toast.error(error.response?.data?.message || error.message || t('builder.submitFailed'));
      }
    },
    [createdFlowIdLocal, flowId, isCreatePage, isEditPage, navigate, t]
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
    if (!createdFlowExecuteAgent) return;

    setHasActivatedExecuteTab(true);
    setBuilderSidebarTab('execute');
    // Auto-trigger the flow execution — no user prompt needed for trigger-based flows.
    // sendFlowMessage with an empty message hits /flows/:id/execute/stream directly.
    dispatch(
      sendFlowMessage({
        agentId: createdFlowExecuteAgent.id,
        message: '',
        agent: createdFlowExecuteAgent,
        conversationId: null,
      })
    );
  }, [createdFlowExecuteAgent, dispatch]);
  const isBuilderChatSidebarOpen = Boolean(
    isBuilderView &&
    isAgentSidebarOpen &&
    selectedAgent &&
    ((isCreatePage && selectedAgent.flowChatMode === 'create') ||
      (isCreatePage &&
        selectedAgent.isFlow &&
        selectedAgent.flowChatMode === 'execute' &&
        createdFlowIdLocal &&
        String(selectedAgent.id) === String(createdFlowIdLocal)) ||
      (isEditPage &&
        flowId &&
        selectedAgent.isFlow &&
        selectedAgent.flowChatMode !== 'create' &&
        String(selectedAgent.id) === String(flowId)))
  );

  const hasFlows = flows.length > 0;
  const flowBuilderKey = isCreatePage
    ? `create:${createdFlowIdLocal ?? 'draft'}:${createFlowResetKey}`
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

  // Show builder view for create or edit
  if (isBuilderView) {
    return (
      <ResizableLayout>
        <ResizableLayout.LeftPanel>
          <section className="h-full">
            <Card className="h-full overflow-hidden border border-border rounded-none bg-card shadow-[0_22px_54px_-34px_rgba(15,23,42,0.35)] hover:bg-card hover:shadow-[0_22px_54px_-34px_rgba(15,23,42,0.35)]">
              <FlowBuilder
                key={flowBuilderKey}
                flowId={createdFlowIdLocal ?? flowId}
                initialFlowData={createdFlowData ?? preloadedFlowData}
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
              executeAgent={isCreatePage ? createdFlowExecuteAgent : null}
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
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 border-b border-border/70 pb-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Build
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground" data-testid="flows-heading">Flows</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Manage your workflows, review execution readiness, and jump back into editing quickly.
          </p>
        </div>

        {hasFlows && (
          <div className="flex gap-2">
            <Button variant="primary" className="rounded-xl shadow-sm" onClick={handleCreateFlow} data-testid="create-flow-button">
              <Plus className="h-4 w-4" />
              {t('create.button')}
            </Button>
          </div>
        )}
      </header>

      {loading && <FlowsSkeleton />}

      {!loading && !hasFlows && !error && (
        <EmptyState
          image={noDataFound}
          imageAlt={t('list.empty.imageAlt')}
          title={t('list.empty.title')}
          description={t('list.empty.description')}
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
        <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
          {flows.map((flow) => (
            <FlowCard key={flow.id} flow={flow} handleOpenFlow={handleOpenFlow} />
          ))}
        </div>
      )}
    </section>
  );
}

function FlowCard({ flow, handleOpenFlow }) {
  const { t } = useTranslation('flows');
  const [open, setOpen] = useState(false);
  const statusMeta = resolveFlowStatusMeta(flow);
  const startNodeLabel = flow.start_node || flow.startNode || 'Not set';
  const updatedLabel = formatFlowDate(flow.updated_at || flow.updatedAt);
  const rawVersion = flow.version ? String(flow.version) : '';
  const versionLabel = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : 'v1.0.0';

  return (
    <Card
      key={flow.id}
      className="group relative min-w-[20rem] w-full cursor-pointer overflow-hidden rounded-[1.1rem] border border-border/70 bg-card text-card-foreground shadow-[0_18px_40px_-28px_rgba(15,23,42,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/20 hover:bg-card hover:shadow-[0_26px_54px_-30px_rgba(15,23,42,0.34)]"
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
      <div className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,rgba(68,104,174,0.95),rgba(68,104,174,0.08))] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
      <div className="flex h-full flex-col justify-between">
        <CardHeader className="flex h-full flex-col justify-between gap-3 p-4 pb-3">
          <div className="flex flex-row items-start justify-between gap-2">
            <CardTitle className="flex-1 text-base font-semibold tracking-tight">
              {flow.name || t('untitled')}
            </CardTitle>

            <div className="flex items-start gap-2">
              <span
                className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>
              <span className="rounded-full border border-border/70 bg-muted/35 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                {versionLabel}
              </span>
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('moreOptions')}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground hover:opacity-80"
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

          <CardDescription className="line-clamp-3 w-full break-words text-sm leading-5 text-muted-foreground">
            {flow.description || t('noDescription')}
          </CardDescription>
        </CardHeader>

        <CardFooter className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 py-3">
          <span className="truncate text-xs font-medium text-muted-foreground">
            Start node: <span className="text-foreground">{startNodeLabel}</span>
          </span>
          <span className="truncate text-xs font-medium text-muted-foreground">
            {flow.step_count ?? flow.nodes?.length ?? 0} steps • Updated {updatedLabel}
          </span>
        </CardFooter>
      </div>
    </Card>
  );
}

export default Flows;
