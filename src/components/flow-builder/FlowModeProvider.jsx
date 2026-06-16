import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAgentSidebar } from '@/components/app-layout';
import { useSidebar } from '@/components/ui/sidebar';
import { getAgents, getFlow, createFlow, updateFlow } from '@/services/apiService';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { sendFlowMessage } from '@/redux/thunks/flowChatThunk';
import { unwrapFlowPayload } from '@/components/flow-builder/normalizers';
import {
  setPageMode,
  setBuilderSidebarTab,
  resetFlowBuilder,
  selectSelectedNode,
} from '@/redux/slices/flowBuilderSlice';
import { FlowBuilderContext } from './FlowBuilderContext';

const FLOW_BUILDER_MODES = {
  CREATE: 'create',
  EDIT: 'edit',
  EXECUTE_ONLY: 'execute_only',
};

const FLOW_CREATOR_KEYWORD_PATTERN = /(create|creator|build|builder|design|generate)/i;

const toFlowCreatorAgent = (agent) => {
  if (!agent || typeof agent !== 'object') return null;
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
  if (!Array.isArray(agents) || agents.length === 0) return null;
  const flowAgents = agents.filter((a) => a?.isFlow === true);
  if (flowAgents.length === 0) return null;
  const byKeyword = flowAgents.find((a) =>
    FLOW_CREATOR_KEYWORD_PATTERN.test(`${a?.name || ''} ${a?.description || ''}`)
  );
  if (byKeyword) return toFlowCreatorAgent(byKeyword);
  if (flowAgents.length === 1) return toFlowCreatorAgent(flowAgents[0]);
  const byProvider = flowAgents.find((a) => String(a?.provider || '').toLowerCase() === 'flow');
  return toFlowCreatorAgent(byProvider || flowAgents[0]);
};

export function FlowModeProvider({ children, mode = FLOW_BUILDER_MODES.EDIT }) {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const { flowId: routeFlowId } = useParams();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { selectedAgent, selectAgent, clearAgentSelection, setLeftSidebarOpen } = useAgentSidebar();
  const isMobile = useSidebar()?.isMobile ?? false;

  const isCreateMode = mode === FLOW_BUILDER_MODES.CREATE;
  const isExecuteOnlyMode = mode === FLOW_BUILDER_MODES.EXECUTE_ONLY;
  const isEditMode = mode === FLOW_BUILDER_MODES.EDIT;
  const isEditLikeMode = isEditMode || isExecuteOnlyMode;

  const handledGeneratedFlowIdRef = useRef(null);
  const selectedNode = useAppSelector(selectSelectedNode);
  const selectedNodeRef = useRef(null);
  useEffect(() => {
    selectedNodeRef.current = selectedNode;
  }, [selectedNode]);

  const preloadedFlowData = location.state?.flowData ?? null;
  const preloadedVersionValue =
    preloadedFlowData?.latest_version ?? preloadedFlowData?.latestVersion ?? null;

  const [flowCreatorAgent, setFlowCreatorAgent] = useState(null);
  const [generatedFlowData, setGeneratedFlowData] = useState(null);
  const [generatedFlowIdLocal, setGeneratedFlowIdLocal] = useState(null);
  const [hasActivatedExecuteTab, setHasActivatedExecuteTab] = useState(false);
  const [flowContext, setFlowContext] = useState(null);
  const [flowHeaderConfig, setFlowHeaderConfig] = useState(null);
  const [selectedFlowVersion, setSelectedFlowVersion] = useState(() =>
    preloadedVersionValue != null && `${preloadedVersionValue}`.trim()
      ? String(preloadedVersionValue)
      : null
  );

  useEffect(() => {
    if (!isEditLikeMode) return;
    setSelectedFlowVersion(
      preloadedVersionValue != null && `${preloadedVersionValue}`.trim()
        ? String(preloadedVersionValue)
        : null
    );
  }, [isEditLikeMode, preloadedVersionValue, routeFlowId]);

  const generatedFlowId = useAppSelector((state) => {
    if (!isCreateMode || !flowCreatorAgent) return null;
    return (
      state.flowChat?.chats?.[String(flowCreatorAgent.id)]?.flowExecution?.generatedFlowId ?? null
    );
  });

  const generatedFlowExecuteAgent = useMemo(() => {
    if (!isCreateMode || !generatedFlowIdLocal) return null;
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
  }, [generatedFlowData, generatedFlowIdLocal, isCreateMode]);

  const flowChatAgent = useMemo(() => {
    if (!isEditLikeMode || !routeFlowId) return null;
    return {
      id: String(routeFlowId),
      name: preloadedFlowData?.name || t('execution.defaultName'),
      description: preloadedFlowData?.description || t('execution.defaultDescription'),
      provider: 'flow',
      model: 'flow-stream',
      quick_prompts: [],
      isFlow: true,
      flowChatMode: 'execute',
      flowVersion: selectedFlowVersion,
    };
  }, [
    isEditLikeMode,
    routeFlowId,
    preloadedFlowData?.description,
    preloadedFlowData?.name,
    selectedFlowVersion,
    t,
  ]);

  useEffect(() => {
    let initialPageMode = 'view';
    if (isCreateMode) {
      initialPageMode = 'edit';
    } else if (isExecuteOnlyMode) {
      initialPageMode = 'view';
    } else {
      initialPageMode = location.state?.pageMode || 'view';
    }

    dispatch(setPageMode(initialPageMode));
    return () => dispatch(resetFlowBuilder());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When a read-only flow is loaded, force view mode regardless of initial route mode.
  useEffect(() => {
    if (flowHeaderConfig?.flowReadOnly) {
      dispatch(setPageMode('view'));
    }
  }, [flowHeaderConfig?.flowReadOnly, dispatch]);

  useEffect(() => {
    if (!isCreateMode) return;
    let isMounted = true;
    getAgents()
      .then((res) => {
        if (!isMounted) return;
        setFlowCreatorAgent(resolveFlowCreatorAgent(Array.isArray(res?.data) ? res.data : []));
      })
      .catch((err) => {
        console.error('Failed to load flow creator agent:', err);
        if (isMounted) setFlowCreatorAgent(null);
      });
    return () => {
      isMounted = false;
    };
  }, [isCreateMode]);

  useEffect(() => {
    if (!isCreateMode || !generatedFlowId) return;
    if (handledGeneratedFlowIdRef.current === generatedFlowId) return;
    handledGeneratedFlowIdRef.current = generatedFlowId;

    let isMounted = true;
    getFlow(generatedFlowId)
      .then((res) => {
        if (!isMounted) return;
        const flowData = unwrapFlowPayload(res?.data ?? res);
        setHasActivatedExecuteTab(false);
        dispatch(setBuilderSidebarTab('node'));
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
  }, [generatedFlowId, isCreateMode, dispatch]);

  useEffect(() => {
    if (!isEditLikeMode || !routeFlowId || !selectedAgent?.isFlow) return;
    if (String(selectedAgent.id) !== String(routeFlowId)) clearAgentSelection();
  }, [clearAgentSelection, isEditLikeMode, routeFlowId, selectedAgent]);

  useEffect(() => {
    if (!isEditLikeMode || !routeFlowId || !flowChatAgent || isMobile) return;
    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
  }, [flowChatAgent, isEditLikeMode, routeFlowId, isMobile, selectAgent, setLeftSidebarOpen]);

  const handleSubmit = useCallback(
    async (flowPayload, options = {}) => {
      if (isCreateMode) {
        try {
          const res = await createFlow(flowPayload);
          const createdFlow = unwrapFlowPayload(res?.data ?? res);
          const createdFlowId = createdFlow?.id;
          toast.success(t('builder.createSuccess'));
          if (createdFlowId) {
            navigate(`/flows/${createdFlowId}`, { state: { flowData: createdFlow } });
          }
        } catch (err) {
          console.error('Submit error:', err);
          toast.error(err.response?.data?.message || err.message || t('builder.submitFailed'));
        }
        return;
      }

      if (!isEditMode || !routeFlowId) return;
      const saveAsNewVersion = Boolean(options?.saveAsNewVersion);

      try {
        const updatePayload = { ...flowPayload, save_as_new_version: saveAsNewVersion };
        const updateResponse = await updateFlow(routeFlowId, updatePayload);
        const updatedFlow = unwrapFlowPayload(updateResponse?.data ?? updateResponse);
        const nextVersion = updatedFlow?.latest_version ?? updatedFlow?.latestVersion;
        if (nextVersion != null) setSelectedFlowVersion(String(nextVersion));
        toast.success(saveAsNewVersion ? 'save as new version' : 'saved successfully');
      } catch (err) {
        console.error('Submit error:', err);
        toast.error(err.response?.data?.message || err.message || t('builder.submitFailed'));
      }
    },
    [isCreateMode, isEditMode, navigate, routeFlowId, t]
  );

  const handleFlowExecute = useCallback(() => {
    if (isCreateMode) {
      if (flowCreatorAgent) selectAgent(flowCreatorAgent);
      dispatch(setBuilderSidebarTab('chat'));
      setLeftSidebarOpen(false);
      return;
    }

    if (!routeFlowId || !flowChatAgent) {
      toast.error(t('execution.openSavedFlowFirst'));
      return;
    }

    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
  }, [
    dispatch,
    flowChatAgent,
    flowCreatorAgent,
    isCreateMode,
    routeFlowId,
    selectAgent,
    setLeftSidebarOpen,
    t,
  ]);

  const handleGeneratedFlowExecute = useCallback(() => {
    if (!isCreateMode || !generatedFlowExecuteAgent) return;
    setHasActivatedExecuteTab(true);
    dispatch(setBuilderSidebarTab('execute'));
    dispatch(
      sendFlowMessage({
        agentId: generatedFlowExecuteAgent.id,
        message: '',
        agent: generatedFlowExecuteAgent,
        conversationId: null,
        selectedNode: selectedNodeRef.current || null,
        flowVariables: Array.isArray(flowContext?.flowVariables) ? flowContext.flowVariables : [],
      })
    );
  }, [dispatch, flowContext?.flowVariables, generatedFlowExecuteAgent, isCreateMode]);

  const handleSelectedVersionChange = useCallback(
    (nextVersion) => {
      if (!isEditLikeMode) return;
      if (nextVersion == null || `${nextVersion}`.trim() === '') {
        setSelectedFlowVersion(null);
        return;
      }
      setSelectedFlowVersion(String(nextVersion));
    },
    [isEditLikeMode]
  );

  const openAIChat = useCallback(() => {
    if (!isCreateMode || !flowCreatorAgent || isMobile) return;
    selectAgent(flowCreatorAgent);
    dispatch(setBuilderSidebarTab('chat'));
    setLeftSidebarOpen(false);
  }, [dispatch, flowCreatorAgent, isCreateMode, isMobile, selectAgent, setLeftSidebarOpen]);

  const resolvedFlowId = isCreateMode ? generatedFlowIdLocal : (routeFlowId ?? null);
  // In create mode, an AI-generated flow (generatedFlowData) takes precedence;
  // otherwise fall back to a flow passed via navigation state (e.g. JSON import),
  // which seeds the builder canvas for review before saving.
  const resolvedInitialFlowData = isCreateMode
    ? (generatedFlowData ?? preloadedFlowData)
    : preloadedFlowData;

  const value = useMemo(
    () => ({
      mode,
      canEnterEditMode: !isExecuteOnlyMode && !flowHeaderConfig?.flowReadOnly,
      flowBuilderKey: `${mode}:${resolvedFlowId ?? 'draft'}`,
      flowId: resolvedFlowId,
      initialFlowData: resolvedInitialFlowData,
      isCreatePage: isCreateMode,
      flowContext,
      onFlowContextChange: setFlowContext,
      flowHeaderConfig,
      onHeaderConfigChange: setFlowHeaderConfig,
      onSubmit: isExecuteOnlyMode ? null : handleSubmit,
      onExecute: handleFlowExecute,
      onSelectedVersionChange: handleSelectedVersionChange,
      onCloseSidebar: clearAgentSelection,
      onGeneratedFlowExecute: isCreateMode ? handleGeneratedFlowExecute : null,
      onOpenAIChat: isCreateMode ? openAIChat : null,
      generatedFlowExecuteAgent: isCreateMode ? generatedFlowExecuteAgent : null,
      hasActivatedExecuteTab: isCreateMode ? hasActivatedExecuteTab : false,
    }),
    [
      mode,
      isExecuteOnlyMode,
      resolvedFlowId,
      resolvedInitialFlowData,
      isCreateMode,
      flowContext,
      flowHeaderConfig,
      handleSubmit,
      handleFlowExecute,
      handleSelectedVersionChange,
      clearAgentSelection,
      handleGeneratedFlowExecute,
      openAIChat,
      generatedFlowExecuteAgent,
      hasActivatedExecuteTab,
    ]
  );

  return <FlowBuilderContext.Provider value={value}>{children}</FlowBuilderContext.Provider>;
}
