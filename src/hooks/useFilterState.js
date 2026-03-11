import { useCallback, useRef, useState } from 'react';

export function useFilterState(initialFilters) {
  const initialRef = useRef(initialFilters);
  const [filters, setFilters] = useState(initialFilters);

  const setFilter = useCallback((key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(initialRef.current);
  }, []);

  const replaceFilters = useCallback((nextFilters) => {
    setFilters(nextFilters);
  }, []);

  return {
    filters,
    setFilters,
    setFilter,
    resetFilters,
    replaceFilters,
  };
}
