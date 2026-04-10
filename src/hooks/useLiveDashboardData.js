/**
 * useLiveDashboardData — after App Factory generation completes, hydrates the
 * json-render StateStore with real data fetched per-widget from the existing
 * /api/v1/pulse/apps/{appId}/data/{sourceId} route.
 *
 * Widget data is stored at the state path `/data/{elementId}` where `elementId`
 * matches the element key used in the SpecStream (e.g. "metric-revenue-1").
 *
 * The hook polls every `refreshMs` milliseconds (default 60 s).
 *
 * @param {string|null}  appId       — App UUID, null until generation finishes
 * @param {object|null}  spec        — Settled flat spec `{ root, elements }`
 * @param {object|null}  stateStore  — json-render StateStore (from createStateStore)
 * @param {number}       refreshMs   — polling interval in ms, default 60_000
 */
import { useEffect, useRef } from 'react';
import { fetchDataRoute } from '@/services/pulseAppApiService';

const useLiveDashboardData = (appId, spec, stateStore, refreshMs = 60_000) => {
  const timerRef = useRef(null);

  useEffect(() => {
    if (!appId || !spec?.elements || !stateStore) return;

    // Collect elements that carry a data_source_id (same convention as AppNode)
    const bindings = [];
    for (const [elementId, element] of Object.entries(spec.elements)) {
      if (element.props?.data_source_id) {
        bindings.push({ elementId, sourceId: element.props.data_source_id });
      }
    }

    if (bindings.length === 0) return;

    let cancelled = false;

    const fetchAll = async () => {
      await Promise.allSettled(
        bindings.map(async ({ elementId, sourceId }) => {
          try {
            const result = await fetchDataRoute(appId, sourceId);
            const data = result?.body ?? result;
            if (!cancelled && data) {
              stateStore.set(`/data/${elementId}`, data);
            }
          } catch {
            // Silently ignore individual source failures
          }
        })
      );
    };

    fetchAll();
    timerRef.current = setInterval(fetchAll, refreshMs);

    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
    };
  }, [appId, spec, stateStore, refreshMs]);
};

export default useLiveDashboardData;
