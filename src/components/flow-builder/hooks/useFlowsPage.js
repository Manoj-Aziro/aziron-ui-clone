import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAgentSidebar } from '@/components/app-layout';
import { normalizeFlowsListResponse } from '@/components/flow-builder/normalizers';
import { deleteFlow, getFlows } from '@/services/apiService';
import { useFlowListFilters } from './useFlowListFilters';

/**
 * useFlowsPage
 *
 * Encapsulates all data-fetching, delete state-machine, navigation and
 * filtering logic for the Flows list page.  The page component only renders.
 */
export function useFlowsPage() {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const { selectedAgent, clearAgentSelection } = useAgentSidebar();

  const [flows, setFlows] = useState([]);
  const [flowsMetadata, setFlowsMetadata] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [flowPendingDelete, setFlowPendingDelete] = useState(null);
  const [deletingFlowId, setDeletingFlowId] = useState(null);

  // ── Data fetch ────────────────────────────────────────────────────────────
  useEffect(() => {
    let isMounted = true;

    const fetchFlows = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await getFlows();
        const { items, metadata } = normalizeFlowsListResponse(response);

        if (isMounted) {
          setFlows(items);
          setFlowsMetadata(metadata);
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

    return () => {
      isMounted = false;
    };
  }, [t]);

  // Clear a stale flow agent selection when landing on the list page
  useEffect(() => {
    if (selectedAgent?.isFlow) {
      clearAgentSelection();
    }
  }, [clearAgentSelection, selectedAgent]);

  // ── Navigation handlers ───────────────────────────────────────────────────
  const handleCreateFlow = useCallback(() => {
    navigate('/create-flow');
  }, [navigate]);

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

      navigate(`/flows/${flow.id}`, { state: { flowData: flowSummary } });
    },
    [navigate]
  );

  const handleEditFlow = useCallback(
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

      navigate(`/flows/${flow.id}`, { state: { flowData: flowSummary, pageMode: 'edit' } });
    },
    [navigate]
  );

  const handleForkFlow = useCallback((flow) => {
    // TODO: Implement fork flow functionality
    toast.info(`Fork flow: ${flow.name} (Coming soon)`);
  }, []);

  // ── Delete state machine ──────────────────────────────────────────────────
  const handleDeleteFlow = useCallback((flow) => {
    setFlowPendingDelete(flow);
  }, []);

  const handleConfirmDeleteFlow = useCallback(async () => {
    if (!flowPendingDelete?.id || deletingFlowId) return;

    const deletingId = flowPendingDelete.id;
    const deletingName = flowPendingDelete.name || t('deleteDialog.defaultFlowName');
    setDeletingFlowId(deletingId);

    try {
      await deleteFlow(deletingId);
      setFlows((prev) => prev.filter((f) => String(f.id) !== String(deletingId)));
      setFlowsMetadata(null);
      setFlowPendingDelete(null);
      toast.success(t('deleteDialog.success', { name: deletingName }));
    } catch (deleteError) {
      const message =
        deleteError instanceof Error ? deleteError.message : t('deleteDialog.error');
      toast.error(message);
    } finally {
      setDeletingFlowId(null);
    }
  }, [deletingFlowId, flowPendingDelete, t]);

  const handleDeleteDialogOpenChange = useCallback(
    (open) => {
      if (!open && !deletingFlowId) {
        setFlowPendingDelete(null);
      }
    },
    [deletingFlowId]
  );

  // ── Filtering ─────────────────────────────────────────────────────────────
  const filterState = useFlowListFilters(flows, flowsMetadata);

  return {
    // list state
    loading,
    error,
    hasFlows: flows.length > 0,
    flowPendingDelete,
    deletingFlowId,
    // navigation
    handleCreateFlow,
    handleOpenFlow,
    handleEditFlow,
    handleForkFlow,
    // delete
    handleDeleteFlow,
    handleConfirmDeleteFlow,
    handleDeleteDialogOpenChange,
    // filter state (spread-friendly)
    ...filterState,
  };
}
