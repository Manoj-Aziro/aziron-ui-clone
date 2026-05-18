import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAgentSidebar } from '@/components/app-layout';
import { useSidebar } from '@/components/ui/sidebar';
import { updateFlow } from '@/services/apiService';
import { unwrapFlowPayload } from '@/components/flow-builder/normalizers';
import { useAppDispatch } from '@/hooks/useRedux';
import {
  setPageMode,
  setBuilderSidebarTab,
  resetFlowBuilder,
} from '@/redux/slices/flowBuilderSlice';

export function useFlowEditPage() {
  const { t } = useTranslation('flows');
  const { flowId } = useParams();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const {
    selectedAgent,
    selectAgent,
    clearAgentSelection,
    isAgentSidebarOpen,
    setLeftSidebarOpen,
  } = useAgentSidebar();
  const sidebar = useSidebar();
  const isMobile = sidebar?.isMobile ?? false;
  const flowContextRef = useRef(null);
  const preloadedFlowData = location.state?.flowData ?? null;
  const preloadedVersionValue =
    preloadedFlowData?.latest_version ?? preloadedFlowData?.latestVersion ?? null;

  const [selectedFlowVersion, setSelectedFlowVersion] = useState(() => {
    if (
      preloadedVersionValue !== undefined &&
      preloadedVersionValue !== null &&
      `${preloadedVersionValue}`.trim()
    ) {
      return String(preloadedVersionValue);
    }

    return null;
  });
  const [flowHeaderConfig, setFlowHeaderConfig] = useState(null);
  // flowContext stays local — it carries the onUpdateNode callback which cannot live in Redux.
  // It is provided to the component tree via FlowBuilderContextProvider (see FlowEdit.jsx).
  const [flowContext, setFlowContext] = useState(null);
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
  }, [flowId, preloadedFlowData?.description, preloadedFlowData?.name, selectedFlowVersion, t]);

  // Keep flowContextRef in sync to avoid stale closures
  useEffect(() => {
    flowContextRef.current = flowContext;
  }, [flowContext]);

  // Seed Redux with the initial pageMode from navigation state
  useEffect(() => {
    const initialMode = location.state?.pageMode || 'view';
    dispatch(setPageMode(initialMode));

    // Reset slice on unmount
    return () => {
      dispatch(resetFlowBuilder());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!flowId) {
      return;
    }

    if (!selectedAgent?.isFlow) {
      return;
    }

    if (String(selectedAgent.id) !== String(flowId)) {
      clearAgentSelection();
    }
  }, [clearAgentSelection, flowId, selectedAgent]);

  useEffect(() => {
    if (!flowId || !flowChatAgent || isMobile) {
      return;
    }

    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
  }, [flowChatAgent, flowId, isMobile, selectAgent, setLeftSidebarOpen]);

  const handleSubmit = useCallback(
    async (flowPayload, options = {}) => {
      if (!flowId) {
        return;
      }

      const saveAsNewVersion = Boolean(options?.saveAsNewVersion);

      try {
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
          saveAsNewVersion ? 'save as new version' : 'saved successfully'
        );
      } catch (submitError) {
        console.error('Submit error:', submitError);
        toast.error(
          submitError.response?.data?.message || submitError.message || t('builder.submitFailed')
        );
      }
    },
    [flowId, t]
  );

  const handleSelectedVersionChange = useCallback((nextVersion) => {
    if (nextVersion === null || nextVersion === undefined || `${nextVersion}`.trim() === '') {
      setSelectedFlowVersion(null);
      return;
    }

    setSelectedFlowVersion(String(nextVersion));
  }, []);

  const handleFlowExecute = useCallback(() => {
    if (!flowId || !flowChatAgent) {
      toast.error(t('execution.openSavedFlowFirst'));
      return;
    }

    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
  }, [flowChatAgent, flowId, selectAgent, setLeftSidebarOpen, t]);

  const isBuilderChatSidebarOpen = Boolean(
    flowId &&
    isAgentSidebarOpen &&
    selectedAgent &&
    selectedAgent.isFlow &&
    selectedAgent.flowChatMode !== 'create' &&
    String(selectedAgent.id) === String(flowId)
  );

  return {
    flowBuilderKey: `edit:${flowId ?? 'draft'}`,
    flowId,
    initialFlowData: preloadedFlowData,
    selectedAgent,
    // flowContext is passed to FlowBuilderContextProvider in FlowEdit.jsx — not prop-drilled
    flowContext,
    setFlowContext,
    flowHeaderConfig,
    setFlowHeaderConfig,
    isBuilderChatSidebarOpen,
    clearAgentSelection,
    handleSubmit,
    handleFlowExecute,
    handleSelectedVersionChange,
    // Dispatcher for builderSidebarTab (used by FlowsBuilderView to report tab changes)
    onBuilderSidebarTabChange: (tab) => dispatch(setBuilderSidebarTab(tab)),
  };
}
