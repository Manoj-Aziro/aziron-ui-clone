import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';

import { getFlowVersions, getFlowVersion } from '@/services/apiService';
import { unwrapFlowResponse } from './utils';
import { normalizeFlowVersionOptions } from './normalizers';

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
  const [availableVersions, setAvailableVersions] = useState([]);
  const [isVersionLoading, setIsVersionLoading] = useState(false);

  // Fetch version list whenever flowId changes
  useEffect(() => {
    if (!flowId) {
      setAvailableVersions([]);
      return;
    }

    let isMounted = true;

    const fetchVersions = async () => {
      try {
        const response = await getFlowVersions(flowId);
        if (!isMounted) {
          return;
        }

        const nextVersions = normalizeFlowVersionOptions(response?.data ?? response);
        setAvailableVersions(nextVersions);

        if (!nextVersions.length) {
          return;
        }

        setSelectedVersion((previousVersion) => {
          if (
            previousVersion &&
            nextVersions.some((versionOption) => versionOption.value === String(previousVersion))
          ) {
            return previousVersion;
          }

          const latestVersion =
            loadedFlowRawRef.current?.latest_version ?? loadedFlowRawRef.current?.latestVersion;
          if (latestVersion !== undefined && latestVersion !== null) {
            const latestMatch = nextVersions.find(
              (versionOption) => versionOption.value === String(latestVersion)
            );
            if (latestMatch) {
              return latestMatch.value;
            }
          }

          return nextVersions[0].value;
        });
      } catch (error) {
        console.error('Failed to fetch flow versions:', error);
        if (isMounted) {
          setAvailableVersions([]);
          toast.warning('Flow versions are unavailable right now. Using latest flow definition.');
        }
      }
    };

    fetchVersions();

    return () => {
      isMounted = false;
    };
  }, [flowId, loadedFlowRawRef, setSelectedVersion]);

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

  return { availableVersions, isVersionLoading, handleVersionChange };
}
