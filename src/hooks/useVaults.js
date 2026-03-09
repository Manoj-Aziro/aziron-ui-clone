import { useCallback, useEffect, useState } from 'react';
import { getVaults } from '@/services/apiService';

export function useVaults() {
  const [vaults, setVaults] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchVaults = useCallback(async (isMounted = { current: true }) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await getVaults();
      const data = response?.data?.data?.env_variables || [];
      if (isMounted.current) {
        setVaults(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      if (isMounted.current) {
        setError(err?.message || 'Unable to load vaults');
      }
    } finally {
      if (isMounted.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const isMounted = { current: true };
    fetchVaults(isMounted);
    return () => {
      isMounted.current = false;
    };
  }, [fetchVaults]);

  return { vaults, isLoading, error, refetch: fetchVaults };
}
