/**
 * FlowEditProvider
 *
 * Self-contained context provider for the FlowEdit page.
 * Owns ALL state and business logic — no props required from the page component.
 *
 * Context consumers (FlowsBuilderView, FlowBuilder, AgentChatSidebar, …)
 * read everything via useFlowBuilderContext().
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAgentSidebar } from '@/components/app-layout';
import { useSidebar } from '@/components/ui/sidebar';
import { updateFlow } from '@/services/apiService';
import { unwrapFlowPayload } from '@/components/flow-builder/normalizers';
import { useAppDispatch } from '@/hooks/useRedux';
import { setPageMode, resetFlowBuilder } from '@/redux/slices/flowBuilderSlice';
import { FlowBuilderContext } from './FlowBuilderContext';

export function FlowEditProvider({ children }) {
  const { t } = useTranslation('flows');
  const { flowId } = useParams();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { selectedAgent, selectAgent, clearAgentSelection, isAgentSidebarOpen, setLeftSidebarOpen } =
    useAgentSidebar();
  const isMobile = useSidebar()?.isMobile ?? false;

  const preloadedFlowData = location.state?.flowData ?? null;
  const preloadedVersionValue =
    preloadedFlowData?.latest_version ?? preloadedFlowData?.latestVersion ?? null;

  // ── State ──────────────────────────────────────────────────────────────────
  const [selectedFlowVersion, setSelectedFlowVersion] = useState(() =>
    preloadedVersionValue != null && `${preloadedVersionValue}`.trim()
      ? String(preloadedVersionValue)
      : null
  );
  const [flowContext, setFlowContext] = useState(null);
  const [flowHeaderConfig, setFlowHeaderConfig] = useState(null);

  // ── Derived ────────────────────────────────────────────────────────────────
  const flowChatAgent = useMemo(() => {
    if (!flowId) return null;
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
  }, [flowId, preloadedFlowData?.description, preloadedFlowData?.name, selectedFlowVersion, t]);

  // ── Side effects ───────────────────────────────────────────────────────────
  useEffect(() => {
    const initialMode = location.state?.pageMode || 'view';
    dispatch(setPageMode(initialMode));
    return () => dispatch(resetFlowBuilder());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!flowId || !selectedAgent?.isFlow) return;
    if (String(selectedAgent.id) !== String(flowId)) clearAgentSelection();
  }, [clearAgentSelection, flowId, selectedAgent]);

  useEffect(() => {
    if (!flowId || !flowChatAgent || isMobile) return;
    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
  }, [flowChatAgent, flowId, isMobile, selectAgent, setLeftSidebarOpen]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleSubmit = useCallback(
    async (flowPayload, options = {}) => {
      if (!flowId) return;
      const saveAsNewVersion = Boolean(options?.saveAsNewVersion);
      try {
        const updatePayload = { ...flowPayload, save_as_new_version: saveAsNewVersion };
        const updateResponse = await updateFlow(flowId, updatePayload);
        const updatedFlow = unwrapFlowPayload(updateResponse?.data ?? updateResponse);
        const nextVersion = updatedFlow?.latest_version ?? updatedFlow?.latestVersion;
        if (nextVersion != null) setSelectedFlowVersion(String(nextVersion));
        toast.success(saveAsNewVersion ? 'save as new version' : 'saved successfully');
      } catch (err) {
        console.error('Submit error:', err);
        toast.error(err.response?.data?.message || err.message || t('builder.submitFailed'));
      }
    },
    [flowId, t]
  );

  const handleFlowExecute = useCallback(() => {
    if (!flowId || !flowChatAgent) {
      toast.error(t('execution.openSavedFlowFirst'));
      return;
    }
    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
  }, [flowChatAgent, flowId, selectAgent, setLeftSidebarOpen, t]);

  const handleSelectedVersionChange = useCallback((nextVersion) => {
    if (nextVersion == null || `${nextVersion}`.trim() === '') {
      setSelectedFlowVersion(null);
      return;
    }
    setSelectedFlowVersion(String(nextVersion));
  }, []);

  // ── Context value ──────────────────────────────────────────────────────────
  const value = useMemo(
    () => ({
      flowBuilderKey: `edit:${flowId ?? 'draft'}`,
      flowId,
      initialFlowData: preloadedFlowData,
      isCreatePage: false,
      flowContext,
      onFlowContextChange: setFlowContext,
      flowHeaderConfig,
      onHeaderConfigChange: setFlowHeaderConfig,
      onSubmit: handleSubmit,
      onExecute: handleFlowExecute,
      onSelectedVersionChange: handleSelectedVersionChange,
      onCloseSidebar: clearAgentSelection,
      onGeneratedFlowExecute: null,
      onOpenAIChat: null,
      generatedFlowExecuteAgent: null,
      hasActivatedExecuteTab: false,
    }),
    [
      flowId,
      preloadedFlowData,
      flowContext,
      flowHeaderConfig,
      handleSubmit,
      handleFlowExecute,
      handleSelectedVersionChange,
      clearAgentSelection,
    ]
  );

  return <FlowBuilderContext.Provider value={value}>{children}</FlowBuilderContext.Provider>;
}
