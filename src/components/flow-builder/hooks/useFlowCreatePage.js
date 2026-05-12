import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAgentSidebar } from '@/components/app-layout';
import { useSidebar } from '@/components/ui/sidebar';
import { getAgents, getFlow, createFlow } from '@/services/apiService';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { sendFlowMessage } from '@/redux/thunks/flowChatThunk';
import { unwrapFlowPayload } from '@/components/flow-builder/normalizers';
import {
  setPageMode,
  setBuilderSidebarTab,
  resetFlowBuilder,
} from '@/redux/slices/flowBuilderSlice';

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

export function useFlowCreatePage() {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const {
    selectedAgent,
    selectAgent,
    clearAgentSelection,
    isAgentSidebarOpen,
    setLeftSidebarOpen,
  } = useAgentSidebar();
  const sidebar = useSidebar();
  const isMobile = sidebar?.isMobile ?? false;
  const dispatch = useAppDispatch();
  const autoOpenedFlowChatRef = useRef(null);
  const handledGeneratedFlowIdRef = useRef(null);
  const flowContextRef = useRef(null);

  const [flowCreatorAgent, setFlowCreatorAgent] = useState(null);
  const [flowHeaderConfig, setFlowHeaderConfig] = useState(null);
  // flowContext stays local — carries onUpdateNode callback which cannot live in Redux.
  // Provided via FlowBuilderContextProvider in FlowCreate.jsx.
  const [flowContext, setFlowContext] = useState(null);
  const [generatedFlowData, setGeneratedFlowData] = useState(null);
  const [generatedFlowIdLocal, setGeneratedFlowIdLocal] = useState(null);
  const [hasActivatedExecuteTab, setHasActivatedExecuteTab] = useState(false);

  // Seed Redux with edit mode on mount; reset on unmount
  useEffect(() => {
    dispatch(setPageMode('edit'));
    return () => {
      dispatch(resetFlowBuilder());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generatedFlowId = useAppSelector((state) => {
    if (!flowCreatorAgent) {
      return null;
    }

    return (
      state.flowChat?.chats?.[String(flowCreatorAgent.id)]?.flowExecution?.generatedFlowId ?? null
    );
  });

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

  // Keep flowContextRef in sync to avoid stale closures
  useEffect(() => {
    flowContextRef.current = flowContext;
  }, [flowContext]);

  useEffect(() => {
    let isMounted = true;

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
  }, []);

  const openAIChat = useCallback(() => {
    if (!flowCreatorAgent || isMobile) return;
    selectAgent(flowCreatorAgent);
    dispatch(setBuilderSidebarTab('chat'));
    setLeftSidebarOpen(false);
  }, [flowCreatorAgent, isMobile, selectAgent, setLeftSidebarOpen, dispatch]);

  useEffect(() => {
    if (!generatedFlowId) {
      return;
    }

    if (handledGeneratedFlowIdRef.current === generatedFlowId) {
      return;
    }

    handledGeneratedFlowIdRef.current = generatedFlowId;

    let isMounted = true;

    getFlow(generatedFlowId)
      .then((response) => {
        if (!isMounted) {
          return;
        }

        const flowData = unwrapFlowPayload(response?.data ?? response);
        setHasActivatedExecuteTab(false);
        dispatch(setBuilderSidebarTab('node'));
        setGeneratedFlowData(flowData);
        setGeneratedFlowIdLocal(generatedFlowId);
      })
      .catch((fetchError) => {
        console.error('Failed to load generated flow:', fetchError);
        toast.error('Flow was created but could not be loaded. Try opening it from Flows.');
      });

    return () => {
      isMounted = false;
    };
  }, [generatedFlowId, dispatch]);

  const handleSubmit = useCallback(
    async (flowPayload) => {
      try {
        const createResponse = await createFlow(flowPayload);
        const createdFlow = unwrapFlowPayload(createResponse?.data ?? createResponse);
        const createdFlowId = createdFlow?.id;

        toast.success(t('builder.createSuccess'));

        if (createdFlowId) {
          navigate(`/flows/${createdFlowId}`, {
            state: { flowData: createdFlow },
          });
        }
      } catch (error) {
        console.error('Submit error:', error);
        toast.error(error.response?.data?.message || error.message || t('builder.submitFailed'));
      }
    },
    [navigate, t]
  );

  const handleFlowExecute = useCallback(() => {
    // Always allow opening the sidebar for flow creation
    if (flowCreatorAgent) {
      selectAgent(flowCreatorAgent);
    }
    dispatch(setBuilderSidebarTab('chat'));
    setLeftSidebarOpen(false);
  }, [flowCreatorAgent, selectAgent, setLeftSidebarOpen, dispatch]);

  const handleGeneratedFlowExecute = useCallback(() => {
    if (!generatedFlowExecuteAgent) {
      return;
    }

    setHasActivatedExecuteTab(true);
    dispatch(setBuilderSidebarTab('execute'));
    dispatch(
      sendFlowMessage({
        agentId: generatedFlowExecuteAgent.id,
        message: '',
        agent: generatedFlowExecuteAgent,
        conversationId: null,
        selectedNode: flowContextRef.current?.selectedNode || null,
      })
    );
  }, [dispatch, generatedFlowExecuteAgent]);

  const handleSelectedVersionChange = useCallback(() => {}, []);

  const isGeneratedFlowExecuteSidebarOpen = Boolean(
    selectedAgent?.isFlow && selectedAgent?.flowChatMode === 'execute' && generatedFlowIdLocal
      ? String(selectedAgent.id) === String(generatedFlowIdLocal)
      : false
  );

  const isBuilderChatSidebarOpen = Boolean(
    isAgentSidebarOpen &&
    selectedAgent &&
    (selectedAgent.flowChatMode === 'create' || isGeneratedFlowExecuteSidebarOpen)
  );

  return {
    flowBuilderKey: `create:${generatedFlowIdLocal ?? 'draft'}`,
    flowId: generatedFlowIdLocal,
    initialFlowData: generatedFlowData,
    selectedAgent,
    // flowContext is passed to FlowBuilderContextProvider in FlowCreate.jsx — not prop-drilled
    flowContext,
    setFlowContext,
    flowHeaderConfig,
    setFlowHeaderConfig,
    hasActivatedExecuteTab,
    isBuilderChatSidebarOpen,
    generatedFlowExecuteAgent,
    clearAgentSelection,
    handleSubmit,
    handleFlowExecute,
    handleSelectedVersionChange,
    handleGeneratedFlowExecute,
    openAIChat,
    // Dispatcher for builderSidebarTab
    onBuilderSidebarTabChange: (tab) => dispatch(setBuilderSidebarTab(tab)),
  };
}
