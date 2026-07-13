import { useState, useEffect, useRef } from 'react';
import { getVaultValue } from '@/services/apiService';
import { getCachedValue, setCachedValue, hasCachedValue } from '@/utils/vault-cache';

// Re-export cache utilities for backward compatibility
export { clearVaultCache, invalidateVaultCache } from '@/utils/vault-cache';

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
    hasAttemptedFetch.current = false;
  }, [key]);

  useEffect(() => {
    if (!enabled) {
      hasAttemptedFetch.current = false;
    }
  }, [enabled]);

  useEffect(() => {
    if (enabled && !hasAttemptedFetch.current && key) {
      hasAttemptedFetch.current = true;
      let isActive = true;

      // Check cache first
      if (hasCachedValue(key)) {
        const cachedValue = getCachedValue(key);
        // Schedule state update to avoid synchronous setState in effect
        Promise.resolve().then(() => {
          if (isActive) {
            setValue(cachedValue);
          }
        });
        return () => {
          isActive = false;
        };
      }

      // Fetch from API - wrap in Promise to avoid synchronous setState
      Promise.resolve().then(() => {
        if (!isActive) return;
        setLoading(true);
        getVaultValue(key)
          .then((response) => {
            const fetchedValue = response?.data?.data?.value ?? '';
            if (isActive) {
              setValue(fetchedValue);
              // Cache the value
              setCachedValue(key, fetchedValue);
              setError(false);
            }
          })
          .catch(() => {
            if (isActive) {
              setError(true);
              setValue(null);
            }
          })
          .finally(() => {
            if (isActive) {
              setLoading(false);
            }
          });
      });

      return () => {
        isActive = false;
      };
    }
  }, [enabled, key]);

  return { value, loading, error };
}
