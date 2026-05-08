import { useCallback, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

const isFlowFailed = (flow) => {
  const status = String(flow?.status || '').toLowerCase();
  const lastExecutionStatus = String(flow?.last_execution?.status || '').toLowerCase();

  return status === 'error' || lastExecutionStatus === 'failed';
};

export function useFlowListFilters(flows, metadata = null) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statFilter, setStatFilter] = useState(null);

  const statChipClass = useCallback(
    (key) =>
      cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left transition-colors',
        'hover:bg-muted/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        statFilter === key && 'bg-muted font-medium text-foreground shadow-sm'
      ),
    [statFilter]
  );

  const toggleStatFilter = useCallback((key) => {
    setStatFilter((previous) => (previous === key ? null : key));
  }, []);

  const total = Number.isFinite(metadata?.total_items) ? metadata.total_items : flows.length;
  const publicN = Number.isFinite(metadata?.total_public_flows)
    ? metadata.total_public_flows
    : flows.filter((flow) => flow.visibility === 'public').length;
  const privateN = Number.isFinite(metadata?.total_private_flows)
    ? metadata.total_private_flows
    : flows.filter((flow) => flow.visibility === 'private').length;
  const errorN = Number.isFinite(metadata?.flows_execution_in_failed_count)
    ? metadata.flows_execution_in_failed_count
    : flows.filter(isFlowFailed).length;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredFlows = useMemo(
    () =>
      flows.filter((flow) => {
        if (statFilter === 'public' && flow.visibility !== 'public') {
          return false;
        }

        if (statFilter === 'private' && flow.visibility !== 'private') {
          return false;
        }

        if (statFilter === 'error' && !isFlowFailed(flow)) {
          return false;
        }

        if (!normalizedSearch) {
          return true;
        }

        const name = String(flow?.name || '').toLowerCase();
        const description = String(flow?.description || '').toLowerCase();

        return name.includes(normalizedSearch) || description.includes(normalizedSearch);
      }),
    [flows, normalizedSearch, statFilter]
  );

  return {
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
  };
}
