import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAgentSidebar } from '@/components/app-layout';

import { getAgents, getFlows, getFlow, createFlow, updateFlow } from '@/services/apiService';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { resetChat } from '@/redux/slices/flowChatSlice';
import { sendFlowMessage } from '@/redux/thunks/flowChatThunk';
import { toast } from 'sonner';
import { useSidebar } from '@/components/ui/sidebar';
import { LOCAL_STORAGE_KEY } from '@/components/flow-builder/constants';
import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';
import { FlowsListView } from '@/components/flow-builder/comp/FlowsListView';
import { useFlowBuilderHeaderActions, useFlowListFilters } from '@/components/flow-builder/hooks';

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
  const [pageMode, setPageMode] = useState('view');
  const [flowCreatorAgent, setFlowCreatorAgent] = useState(null);
  const dispatch = useAppDispatch();
  const autoOpenedFlowChatRef = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [flowContext, setFlowContext] = useState(null);
  const [generatedFlowData, setGeneratedFlowData] = useState(null);
  const [generatedFlowIdLocal, setGeneratedFlowIdLocal] = useState(null);
  const [createFlowResetKey, setCreateFlowResetKey] = useState(0);
  const [builderSidebarTab, setBuilderSidebarTab] = useState('node');
  const [hasActivatedExecuteTab, setHasActivatedExecuteTab] = useState(false);
  const handledGeneratedFlowIdRef = useRef(null);
  const pendingCreateFlowResetRef = useRef(false);
  const lastFlowCreatorAgentIdRef = useRef(null);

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
      setPageMode('view');
      setSelectedNode(null);
      setFlowContext(null);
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
    console.log('handleGeneratedFlowExecute - flowContext:', flowContext);
    console.log('handleGeneratedFlowExecute - selectedNode:', flowContext?.selectedNode);
    dispatch(
      sendFlowMessage({
        agentId: generatedFlowExecuteAgent.id,
        message: '',
        agent: generatedFlowExecuteAgent,
        conversationId: null,
        selectedNode: flowContext?.selectedNode || null,
      })
    );
  }, [dispatch, generatedFlowExecuteAgent, flowContext]);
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

  const handleToggleBuilderSidebar = useCallback(() => {
    if (isBuilderChatSidebarOpen) {
      setSelectedNode(null);
      clearAgentSelection();
      return;
    }

    setSelectedNode(null);
    flowHeaderConfig?.onExecuteFlow?.();
  }, [clearAgentSelection, flowHeaderConfig, isBuilderChatSidebarOpen]);

  useFlowBuilderHeaderActions({
    isBuilderView,
    flowHeaderConfig,
    isBuilderChatSidebarOpen,
    onToggleBuilderSidebar: handleToggleBuilderSidebar,
    pageMode,
    onSetPageMode: setPageMode,
  });

  // Show builder view for create or edit
  const {
    searchQuery,
    setSearchQuery,
    statFilter,
    setStatFilter,
    statChipClass,
    toggleStatFilter,
    total,
    publicN,
    privateN,
    errorN,
    filteredFlows,
  } = useFlowListFilters(flows);

  // Show builder view for create or edit
  if (isBuilderView) {
    return (
      <FlowsBuilderView
        flowBuilderKey={flowBuilderKey}
        flowId={generatedFlowIdLocal ?? flowId}
        initialFlowData={generatedFlowData ?? preloadedFlowData}
        onSubmit={handleSubmit}
        onExecute={handleFlowExecute}
        onSelectedVersionChange={handleSelectedVersionChange}
        onHeaderConfigChange={setFlowHeaderConfig}
        onSelectedNodeChange={handleSelectedNodeChange}
        onFlowContextChange={setFlowContext}
        isBuilderChatSidebarOpen={isBuilderChatSidebarOpen}
        selectedAgent={selectedAgent}
        isCreatePage={isCreatePage}
        generatedFlowExecuteAgent={generatedFlowExecuteAgent}
        builderSidebarTab={builderSidebarTab}
        onBuilderSidebarTabChange={setBuilderSidebarTab}
        hasActivatedExecuteTab={hasActivatedExecuteTab}
        onCloseSidebar={clearAgentSelection}
        selectedNode={selectedNode}
        flowContext={flowContext}
        onGeneratedFlowExecute={handleGeneratedFlowExecute}
        pageMode={pageMode}
        onPageModeChange={setPageMode}
      />
    );
  }

  // Show list view
  return (
    <FlowsListView
      loading={loading}
      error={error}
      hasFlows={hasFlows}
      searchQuery={searchQuery}
      setSearchQuery={setSearchQuery}
      statFilter={statFilter}
      setStatFilter={setStatFilter}
      statChipClass={statChipClass}
      toggleStatFilter={toggleStatFilter}
      total={total}
      publicN={publicN}
      privateN={privateN}
      errorN={errorN}
      filteredFlows={filteredFlows}
      onCreateFlow={handleCreateFlow}
      onOpenFlow={handleOpenFlow}
    />
  );
}
export default Flows;
