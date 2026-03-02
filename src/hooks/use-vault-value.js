import { useState, useEffect, useRef } from 'react';
import { getVaultValue } from '@/services/apiService';

// Cache configuration
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes in milliseconds

// In-memory cache for vault values with TTL
const vaultValueCache = new Map();

/**
 * Clear the entire vault cache (e.g., on logout)
 */
export function clearVaultCache() {
  vaultValueCache.clear();
}

/**
 * Invalidate a specific vault key from cache
 * @param {string} key - The vault key to invalidate
 */
export function invalidateVaultCache(key) {
  if (key) {
    vaultValueCache.delete(key);
  }
}

/**
 * Check if a cached value is still valid (not expired)
 * @param {object} cacheEntry - The cache entry with timestamp
 * @returns {boolean} - True if valid, false if expired
 */
function isCacheValid(cacheEntry) {
  if (!cacheEntry || !cacheEntry.timestamp) return false;
  const age = Date.now() - cacheEntry.timestamp;
  return age < CACHE_TTL;
}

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

      // Check cache first and validate TTL
      const cachedEntry = vaultValueCache.get(key);
      if (cachedEntry && isCacheValid(cachedEntry)) {
        // Schedule state update to avoid synchronous setState in effect
        Promise.resolve().then(() => {
          if (isActive) {
            setValue(cachedEntry.value);
          }
        });
        return () => {
          isActive = false;
        };
      } else if (cachedEntry && !isCacheValid(cachedEntry)) {
        // Remove expired entry
        vaultValueCache.delete(key);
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
              // Cache the value with timestamp for TTL
              vaultValueCache.set(key, {
                value: fetchedValue,
                timestamp: Date.now(),
              });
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
