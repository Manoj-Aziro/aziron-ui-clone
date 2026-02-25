import { useState, useEffect, useRef } from 'react';
import { getVaultValue } from '@/services/apiService';

// In-memory cache for vault values
const vaultValueCache = new Map();

/**
 * Hook to fetch and cache vault values
 * @param {string} key - The vault key to fetch
 * @param {boolean} enabled - Whether to fetch the value
 * @returns {object} - { value, loading, error }
 */
export function useVaultValue(key, enabled = false) {
  const [value, setValue] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const hasAttemptedFetch = useRef(false);

  useEffect(() => {
    if (enabled && !hasAttemptedFetch.current && key) {
      hasAttemptedFetch.current = true;

      // Check cache first
      const cachedValue = vaultValueCache.get(key);
      if (cachedValue !== undefined) {
        // Schedule state update to avoid synchronous setState in effect
        Promise.resolve().then(() => {
          setValue(cachedValue);
        });
        return;
      }

      // Fetch from API - wrap in Promise to avoid synchronous setState
      Promise.resolve().then(() => {
        setLoading(true);
        getVaultValue(key)
          .then((response) => {
            const fetchedValue = response?.data?.data?.value ?? '';
            setValue(fetchedValue);
            // Cache the value securely in memory
            vaultValueCache.set(key, fetchedValue);
            setError(false);
          })
          .catch(() => {
            setError(true);
            setValue(null);
          })
          .finally(() => {
            setLoading(false);
          });
      });
    }
  }, [enabled, key]);

  return { value, loading, error };
}
