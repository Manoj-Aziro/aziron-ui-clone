import { useCallback, useMemo, useState } from 'react';

import { cn } from '@/lib/utils';

const isAgentActive = (agent) => String(agent?.status || '').toLowerCase() === 'active';
const isAgentPublic = (agent) => agent?.visibility === 'public';

/**
 * Search + stat-filter state for the agents list.
 * Mirrors the Flows list filter hook so both pages behave consistently.
 * A single `statFilter` is active at a time: active | disabled | public | private | null.
 */
export function useAgentListFilters(agents) {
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

  const total = agents.length;
  const activeN = agents.filter(isAgentActive).length;
  const disabledN = total - activeN;
  const publicN = agents.filter(isAgentPublic).length;
  const privateN = total - publicN;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredAgents = useMemo(
    () =>
      agents.filter((agent) => {
        if (statFilter === 'active' && !isAgentActive(agent)) {
          return false;
        }

        if (statFilter === 'disabled' && isAgentActive(agent)) {
          return false;
        }

        if (statFilter === 'public' && !isAgentPublic(agent)) {
          return false;
        }

        if (statFilter === 'private' && isAgentPublic(agent)) {
          return false;
        }

        if (!normalizedSearch) {
          return true;
        }

        return [agent?.name, agent?.description, agent?.model, agent?.provider].some((field) =>
          String(field || '')
            .toLowerCase()
            .includes(normalizedSearch)
        );
      }),
    [agents, normalizedSearch, statFilter]
  );

  return {
    searchQuery,
    setSearchQuery,
    statFilter,
    setStatFilter,
    statChipClass,
    toggleStatFilter,
    total,
    activeN,
    disabledN,
    publicN,
    privateN,
    filteredAgents,
  };
}
