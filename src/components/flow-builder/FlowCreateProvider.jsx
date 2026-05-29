/**
 * FlowCreateProvider
 *
 * Self-contained context provider for the FlowCreate page.
 * Owns ALL state and business logic — no props required from the page component.
 *
 * Context consumers (FlowsBuilderView, FlowBuilder, AgentChatSidebar, …)
 * read everything via useFlowBuilderContext().
 */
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
  selectSelectedNode,
} from '@/redux/slices/flowBuilderSlice';
import { FlowBuilderContext } from './FlowBuilderContext';

// ── helpers ──────────────────────────────────────────────────────────────────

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
  const byProvider = flowAgents.find(
    (a) => String(a?.provider || '').toLowerCase() === 'flow'
  );
  return toFlowCreatorAgent(byProvider || flowAgents[0]);
};

// ── provider ─────────────────────────────────────────────────────────────────

export function FlowCreateProvider({ children }) {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const { selectedAgent, selectAgent, clearAgentSelection, isAgentSidebarOpen, setLeftSidebarOpen } =
    useAgentSidebar();
  const isMobile = useSidebar()?.isMobile ?? false;
  const dispatch = useAppDispatch();

  const handledGeneratedFlowIdRef = useRef(null);
  // Tracks selected node without stale-closure issues inside callbacks.
  const selectedNode = useAppSelector(selectSelectedNode);
  const selectedNodeRef = useRef(null);
  useEffect(() => {
    selectedNodeRef.current = selectedNode;
  }, [selectedNode]);

  // ── State ────────────────────────────────────────────────────────────────
  const [flowCreatorAgent, setFlowCreatorAgent] = useState(null);
  const [generatedFlowData, setGeneratedFlowData] = useState(null);
  const [generatedFlowIdLocal, setGeneratedFlowIdLocal] = useState(null);
  const [hasActivatedExecuteTab, setHasActivatedExecuteTab] = useState(false);
  const [flowContext, setFlowContext] = useState(null);
  const [flowHeaderConfig, setFlowHeaderConfig] = useState(null);

  // ── Selectors ────────────────────────────────────────────────────────────
  const generatedFlowId = useAppSelector((state) =>
    flowCreatorAgent
      ? (state.flowChat?.chats?.[String(flowCreatorAgent.id)]?.flowExecution?.generatedFlowId ?? null)
      : null
  );

  // ── Derived ──────────────────────────────────────────────────────────────
  const generatedFlowExecuteAgent = useMemo(() => {
    if (!generatedFlowIdLocal) return null;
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

  // ── Side effects ─────────────────────────────────────────────────────────
  useEffect(() => {
    dispatch(setPageMode('edit'));
    return () => dispatch(resetFlowBuilder());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let isMounted = true;
    getAgents()
      .then((res) => {
        if (isMounted) setFlowCreatorAgent(resolveFlowCreatorAgent(Array.isArray(res?.data) ? res.data : []));
      })
      .catch((err) => {
        console.error('Failed to load flow creator agent:', err);
        if (isMounted) setFlowCreatorAgent(null);
      });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    if (!generatedFlowId) return;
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
    return () => { isMounted = false; };
  }, [generatedFlowId, dispatch]);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleSubmit = useCallback(
    async (flowPayload) => {
      try {
        const res = await createFlow(flowPayload);
        const createdFlow = unwrapFlowPayload(res?.data ?? res);
        const createdFlowId = createdFlow?.id;
        toast.success(t('builder.createSuccess'));
        if (createdFlowId) navigate(`/flows/${createdFlowId}`, { state: { flowData: createdFlow } });
      } catch (err) {
        console.error('Submit error:', err);
        toast.error(err.response?.data?.message || err.message || t('builder.submitFailed'));
      }
    },
    [navigate, t]
  );

  const handleFlowExecute = useCallback(() => {
    if (flowCreatorAgent) selectAgent(flowCreatorAgent);
    dispatch(setBuilderSidebarTab('chat'));
    setLeftSidebarOpen(false);
  }, [flowCreatorAgent, selectAgent, setLeftSidebarOpen, dispatch]);

  const handleGeneratedFlowExecute = useCallback(() => {
    if (!generatedFlowExecuteAgent) return;
    setHasActivatedExecuteTab(true);
    dispatch(setBuilderSidebarTab('execute'));
    dispatch(
      sendFlowMessage({
        agentId: generatedFlowExecuteAgent.id,
        message: '',
        agent: generatedFlowExecuteAgent,
        conversationId: null,
        selectedNode: selectedNodeRef.current || null,
      })
    );
  }, [dispatch, generatedFlowExecuteAgent]);

  const handleSelectedVersionChange = useCallback(() => {}, []);

  const openAIChat = useCallback(() => {
    if (!flowCreatorAgent || isMobile) return;
    selectAgent(flowCreatorAgent);
    dispatch(setBuilderSidebarTab('chat'));
    setLeftSidebarOpen(false);
  }, [flowCreatorAgent, isMobile, selectAgent, setLeftSidebarOpen, dispatch]);

  // ── Context value ─────────────────────────────────────────────────────────
  const value = useMemo(
    () => ({
      flowBuilderKey: `create:${generatedFlowIdLocal ?? 'draft'}`,
      flowId: generatedFlowIdLocal,
      initialFlowData: generatedFlowData,
      isCreatePage: true,
      flowContext,
      onFlowContextChange: setFlowContext,
      flowHeaderConfig,
      onHeaderConfigChange: setFlowHeaderConfig,
      onSubmit: handleSubmit,
      onExecute: handleFlowExecute,
      onSelectedVersionChange: handleSelectedVersionChange,
      onCloseSidebar: clearAgentSelection,
      onGeneratedFlowExecute: handleGeneratedFlowExecute,
      onOpenAIChat: openAIChat,
      generatedFlowExecuteAgent,
      hasActivatedExecuteTab,
    }),
    [
      generatedFlowIdLocal,
      generatedFlowData,
      flowContext,
      flowHeaderConfig,
      hasActivatedExecuteTab,
      generatedFlowExecuteAgent,
      handleSubmit,
      handleFlowExecute,
      handleSelectedVersionChange,
      clearAgentSelection,
      handleGeneratedFlowExecute,
      openAIChat,
    ]
  );

  return <FlowBuilderContext.Provider value={value}>{children}</FlowBuilderContext.Provider>;
}
