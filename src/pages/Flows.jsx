import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAgentSidebar } from '@/components/app-layout';
import { FlowsListView } from '@/components/flow-builder/comp/FlowsListView';
import { normalizeFlowsListResponse } from '@/components/flow-builder/normalizers';
import { useFlowListFilters } from '@/components/flow-builder/hooks';
import { getFlows } from '@/services/apiService';

function Flows() {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const { selectedAgent, clearAgentSelection } = useAgentSidebar();

  const [flows, setFlows] = useState([]);
  const [flowsMetadata, setFlowsMetadata] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  useEffect(() => {
    if (selectedAgent?.isFlow) {
      clearAgentSelection();
    }
  }, [clearAgentSelection, selectedAgent]);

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

      navigate(`/flows/${flow.id}`, {
        state: { flowData: flowSummary },
      });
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

      navigate(`/flows/${flow.id}`, {
        state: { flowData: flowSummary, pageMode: 'edit' },
      });
    },
    [navigate]
  );

  const handleForkFlow = useCallback((flow) => {
    // TODO: Implement fork flow functionality
    toast.info(`Fork flow: ${flow.name} (Coming soon)`);
  }, []);

  const handleDeleteFlow = useCallback((flow) => {
    // TODO: Implement delete flow functionality
    toast.info(`Delete flow: ${flow.name} (Coming soon)`);
  }, []);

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
  } = useFlowListFilters(flows, flowsMetadata);

  return (
    <FlowsListView
      loading={loading}
      error={error}
      hasFlows={flows.length > 0}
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
      onEditFlow={handleEditFlow}
      onForkFlow={handleForkFlow}
      onDeleteFlow={handleDeleteFlow}
    />
  );
}

export default Flows;
