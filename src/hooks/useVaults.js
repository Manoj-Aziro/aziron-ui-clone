import { useCallback, useEffect, useRef, useState } from 'react';
import { getVaults } from '@/services/apiService';

export function useVaults() {
  const [vaults, setVaults] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const isMountedRef = useRef(true);

  const fetchVaults = useCallback(async () => {
    if (isMountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const response = await getVaults();
      const data = response?.data?.data?.env_variables || [];
      if (isMountedRef.current) {
        setVaults(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setError(err?.message || 'Unable to load vaults');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    fetchVaults();

    return () => {
      isMountedRef.current = false;
    };
  }, [fetchVaults]);

  return { vaults, isLoading, error, refetch: fetchVaults };
}
