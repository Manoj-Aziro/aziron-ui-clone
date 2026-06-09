import { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAgentSidebar } from '@/components/app-layout';
import { normalizeFlowsListResponse } from '@/components/flow-builder/normalizers';
import { deleteFlow, getFlows, publishFlow, unpublishFlow } from '@/services/apiService';
import { useFlowListFilters } from './useFlowListFilters';
import { parseAndValidateFlowImport } from "@/lib/flowImport";

/**
 * useFlowsPage
 *
 * Encapsulates all data-fetching, delete state-machine, navigation and
 * filtering logic for the Flows list page.  The page component only renders.
 */
export function useFlowsPage() {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const fileImportRef = useRef(null);
  const { selectedAgent, clearAgentSelection } = useAgentSidebar();

  const [flows, setFlows] = useState([]);
  const [flowsMetadata, setFlowsMetadata] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [flowPendingDelete, setFlowPendingDelete] = useState(null);
  const [deletingFlowId, setDeletingFlowId] = useState(null);
  const [flowPendingPublish, setFlowPendingPublish] = useState(null);
  const [flowPendingUnpublish, setFlowPendingUnpublish] = useState(null);
  const [publishingFlowId, setPublishingFlowId] = useState(null);

  const [importError, setImportError] = useState(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);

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

      navigate(`/flows/${flow.id}`, { state: { flowData: flowSummary, from: 'flows' } });
    },
    [navigate]
  );
  
  const processFile = async (file) => {
    setImportError(null);
    if (!file) return;
    if (!file.name.endsWith('.json') && file.type !== 'application/json') {
      setImportError('Only .json files are supported.');
      return;
    }
    const maxBytes = 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      setImportError('File too large — use a JSON file under 2 MB.');
      return;
    }
    setImportBusy(true);
    try {
      const text = await file.text();
      const { flows: parsedFlows, warnings } = parseAndValidateFlowImport(text);
      setImportPreview({ flows: parsedFlows, warnings, fileName: file.name });
      setPreviewOpen(true);
    } catch (err) {
      setImportError(typeof err?.message === 'string' ? err.message : 'Import failed — check the file format.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleImportFlow = useCallback(() => {
    fileImportRef.current?.click();
  }, []);

  const handleImportJson = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processFile(file);
  };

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

      navigate(`/flows/${flow.id}`, {
        state: { flowData: flowSummary, pageMode: 'edit', from: 'flows' },
      });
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
      const message = deleteError instanceof Error ? deleteError.message : t('deleteDialog.error');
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

  // ── Publish state machine ─────────────────────────────────────────────────
  const handlePublishFlow = useCallback((flow) => {
    console.log('flow', flow);
    setFlowPendingPublish(flow);
  }, []);

  const handleConfirmPublishFlow = useCallback(
    async (flow_version) => {
      if (!flowPendingPublish?.id || publishingFlowId) return;

      const flowId = flowPendingPublish.id;
      const flowName = flowPendingPublish.name || t('publishDialog.defaultName');
      setPublishingFlowId(flowId);

      try {
        await publishFlow(flowId, {
          version_number: flow_version,
        });
        setFlows((prev) =>
          prev.map((f) => (String(f.id) === String(flowId) ? { ...f, visibility: 'public' } : f))
        );
        setFlowPendingPublish(null);
        toast.success(t('publishDialog.success', { name: flowName }));
      } catch (publishError) {
        const message =
          publishError instanceof Error ? publishError.message : t('publishDialog.error');
        toast.error(message);
        throw publishError;
      } finally {
        setPublishingFlowId(null);
      }
    },
    [flowPendingPublish, publishingFlowId, t]
  );

  const handlePublishDialogOpenChange = useCallback(
    (open) => {
      if (!open && !publishingFlowId) {
        setFlowPendingPublish(null);
      }
    },
    [publishingFlowId]
  );

  // ── Unpublish state machine ───────────────────────────────────────────────
  const handleUnpublishFlow = useCallback((flow) => {
    setFlowPendingUnpublish(flow);
  }, []);

  const handleConfirmUnpublishFlow = useCallback(async () => {
    if (!flowPendingUnpublish?.id || publishingFlowId) return;

    const flowId = flowPendingUnpublish.id;
    const flowName = flowPendingUnpublish.name || t('unpublishDialog.defaultName');
    setPublishingFlowId(flowId);

    try {
      await unpublishFlow(flowId);
      setFlows((prev) =>
        prev.map((f) => (String(f.id) === String(flowId) ? { ...f, visibility: 'private' } : f))
      );
      setFlowPendingUnpublish(null);
      toast.success(t('unpublishDialog.success', { name: flowName }));
    } catch (unpublishError) {
      const message =
        unpublishError instanceof Error ? unpublishError.message : t('unpublishDialog.error');
      toast.error(message);
      throw unpublishError;
    } finally {
      setPublishingFlowId(null);
    }
  }, [flowPendingUnpublish, publishingFlowId, t]);

  const handleUnpublishDialogOpenChange = useCallback(
    (open) => {
      if (!open && !publishingFlowId) {
        setFlowPendingUnpublish(null);
      }
    },
    [publishingFlowId]
  );

  // ── Filtering ─────────────────────────────────────────────────────────────
  const filterState = useFlowListFilters(flows, flowsMetadata);

  return {
    // ref
    fileImportRef,
    // list state
    loading,
    error,
    hasFlows: flows.length > 0,
    flowPendingDelete,
    deletingFlowId,
    // navigation
    handleCreateFlow,
    handleImportFlow,
    handleImportJson,
    handleOpenFlow,
    handleEditFlow,
    handleForkFlow,
    // delete
    handleDeleteFlow,
    handleConfirmDeleteFlow,
    handleDeleteDialogOpenChange,
    // publish
    flowPendingPublish,
    flowPendingUnpublish,
    publishingFlowId,
    handlePublishFlow,
    handleConfirmPublishFlow,
    handlePublishDialogOpenChange,
    handleUnpublishFlow,
    handleConfirmUnpublishFlow,
    handleUnpublishDialogOpenChange,
    // filter state (spread-friendly)
    ...filterState,
  };
}
