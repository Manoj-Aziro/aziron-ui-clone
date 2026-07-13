import { useEffect } from 'react';
import { getFlow } from '@/services/apiService';
import { toast } from 'sonner';

import { serializeFlow, loadFlow, unwrapFlowResponse } from '../utils';
import { LOCAL_STORAGE_KEY } from '../constants';

export function useFlowHydration({
  flowId,
  hasPreloadedFlowData,
  normalizedPreloadedFlowData,
  hydrateFlowData,
  setIsFlowHydrationLoading,
  setSelectedVersion,
  loadedFlowRawRef,
  shouldUseLocalStorage,
  hasHydrated,
  setHasHydrated,
  setNodes,
  setEdges,
  nodes,
  edges,
}) {
  useEffect(() => {
    let isMounted = true;

    const hydrateOrFetchFlow = async () => {
      if (!flowId) {
        setIsFlowHydrationLoading(false);
        setSelectedVersion(null);
        loadedFlowRawRef.current = null;
        return;
      }

      setIsFlowHydrationLoading(true);

      try {
        const response = await getFlow(flowId);
        if (!isMounted) {
          return;
        }
        const flowPayload = unwrapFlowResponse(response?.data ?? response);
        if (flowPayload) {
          hydrateFlowData(flowPayload, {
            showSuccessToast: true,
          });
        }
      } catch (error) {
        console.error('Failed to fetch flow:', error);
        toast.error('Failed to load flow data');
      } finally {
        if (isMounted) {
          setIsFlowHydrationLoading(false);
        }
      }
    };

    hydrateOrFetchFlow();

    return () => {
      isMounted = false;
    };
  }, [
    flowId,
    hasPreloadedFlowData,
    hydrateFlowData,
    setIsFlowHydrationLoading,
    normalizedPreloadedFlowData,
    setSelectedVersion,
    loadedFlowRawRef,
  ]);

  useEffect(() => {
    if (typeof globalThis.window === 'undefined') {
      return;
    }

    if (!shouldUseLocalStorage) {
      setHasHydrated(true);
      return;
    }

    try {
      const stored = globalThis.window.localStorage.getItem(LOCAL_STORAGE_KEY);

      if (stored) {
        const parsed = loadFlow(stored);
        if (parsed?.nodes?.length) {
          setNodes(parsed.nodes);
        }
        if (parsed?.edges) {
          setEdges(parsed.edges);
        }
      }
    } catch (error) {
      console.error('Failed to load saved flow', error);
    } finally {
      setHasHydrated(true);
    }
  }, [setEdges, setNodes, setHasHydrated, shouldUseLocalStorage]);

  useEffect(() => {
    if (!shouldUseLocalStorage || !hasHydrated || typeof globalThis.window === 'undefined') {
      return;
    }

    const timer = setTimeout(() => {
      globalThis.window.localStorage.setItem(LOCAL_STORAGE_KEY, serializeFlow(nodes, edges));
    }, 300);

    return () => clearTimeout(timer);
  }, [nodes, edges, hasHydrated, shouldUseLocalStorage]);
}
