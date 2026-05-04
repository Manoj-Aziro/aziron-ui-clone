import { useCallback, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

export function useFlowListFilters(flows) {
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

  const total = flows.length;
  const publicN = flows.filter((flow) => flow.visibility === 'public').length;
  const privateN = flows.filter((flow) => flow.visibility === 'private').length;
  const errorN = flows.filter((flow) => flow.status === 'error').length;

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

        if (statFilter === 'error' && flow.status !== 'error') {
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
