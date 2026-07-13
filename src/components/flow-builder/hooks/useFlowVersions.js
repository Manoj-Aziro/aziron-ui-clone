import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';

import { getFlowVersions, getFlowVersion } from '@/services/apiService';
import { useAppDispatch } from '@/hooks/useRedux';
import { setFlowExecutionSnapshot } from '@/redux/slices/flowExecutionSlice';
import { normalizeFlowVersionOptions } from '../normalizers';
import { unwrapFlowResponse } from '../utils';

const selectAvailableFlowVersion = (previousVersion, nextVersions) => {
  if (
    previousVersion &&
    nextVersions.some((versionOption) => versionOption.value === String(previousVersion))
  ) {
    return previousVersion;
  }

  return nextVersions[0].value;
};

/**
 * Manages flow version list fetching and version loading.
 * `selectedVersion` and `setSelectedVersion` are owned by the parent component
 * so that hydrateFlowData (also in the parent) can update the same state.
 *
 * @param {object} params
 * @param {string|null} params.flowId
 * @param {string|null} params.selectedVersion       - version value from parent state
 * @param {Function}   params.setSelectedVersion     - setter from parent useState
 * @param {Function}   params.hydrateFlowData
 * @param {React.MutableRefObject} params.loadedFlowRawRef
 * @param {Function}  [params.onSelectedVersionChange]
 */
export function useFlowVersions({
  flowId,
  selectedVersion,
  setSelectedVersion,
  hydrateFlowData,
  loadedFlowRawRef,
  onSelectedVersionChange,
}) {
  const dispatch = useAppDispatch();
  const [availableVersions, setAvailableVersions] = useState([]);
  const [isVersionLoading, setIsVersionLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const refreshVersions = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  // Fetch version list whenever flowId changes or an explicit refresh is requested
  useEffect(() => {
    if (!flowId) {
      setAvailableVersions([]);
      return;
    }

    let isMounted = true;

    const fetchVersions = async () => {
      try {
        setIsVersionLoading(true);
        const response = await getFlowVersions(flowId);
        if (!isMounted) {
          return;
        }

        const nextVersions = normalizeFlowVersionOptions(response?.data ?? response);
        setAvailableVersions(nextVersions);

        if (!nextVersions.length) {
          return;
        }

        // Always default to the latest version from the backend if available,
        // otherwise fall back to the first option (which is already sorted latest-first).
        setSelectedVersion((previousVersion) =>
          selectAvailableFlowVersion(previousVersion, nextVersions)
        );
      } catch (error) {
        console.error('Failed to fetch flow versions:', error);
        if (isMounted) {
          setAvailableVersions([]);
          toast.warning('Flow versions are unavailable right now. Using latest flow definition.');
        }
      } finally {
        if (isMounted) {
          setIsVersionLoading(false);
        }
      }
    };

    fetchVersions();

    return () => {
      isMounted = false;
    };
  }, [flowId, loadedFlowRawRef, setSelectedVersion, reloadToken]);

  // Notify parent of version changes
  useEffect(() => {
    if (typeof onSelectedVersionChange === 'function') {
      onSelectedVersionChange(selectedVersion);
    }
  }, [onSelectedVersionChange, selectedVersion]);

  const handleVersionChange = useCallback(
    async (nextVersion) => {
      if (!flowId || !nextVersion) {
        return;
      }

      setIsVersionLoading(true);
      try {
        // Clear stale execution status so the badge resets to Idle
        dispatch(
          setFlowExecutionSnapshot({
            agentId: String(flowId),
            executionId: null,
            flowStatus: 'idle',
            currentNode: '',
            progress: null,
            nodeStatuses: {},
            nodeDetails: {},
            events: [],
            lastEventType: null,
          })
        );
        const response = await getFlowVersion(flowId, nextVersion);
        const flowPayload = unwrapFlowResponse(response?.data ?? response);
        if (!flowPayload || !Array.isArray(flowPayload.nodes)) {
          console.error(
            'Flow version payload is not a full flow definition:',
            response?.data ?? response
          );
          toast.error('Selected version does not include a full flow definition.');
          return;
        }

        const loaded = hydrateFlowData(flowPayload, {
          showSuccessToast: true,
          selectedVersionOverride: nextVersion,
        });
        if (loaded) {
          setSelectedVersion(String(nextVersion));
        }
      } catch (error) {
        console.error('Failed to load selected flow version:', error);
        toast.error('Failed to load selected flow version');
      } finally {
        setIsVersionLoading(false);
      }
    },
    [flowId, hydrateFlowData, setSelectedVersion]
  );

  return { availableVersions, isVersionLoading, handleVersionChange, refreshVersions };
}
