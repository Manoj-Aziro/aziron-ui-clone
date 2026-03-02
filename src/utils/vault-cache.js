/**
 * Vault Value Cache Module
 * Provides in-memory caching for vault values with TTL support.
 * This module is framework-agnostic and can be used in both React and non-React contexts.
 */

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
export function isCacheValid(cacheEntry) {
  if (!cacheEntry || !cacheEntry.timestamp) return false;
  const age = Date.now() - cacheEntry.timestamp;
  return age < CACHE_TTL;
}

/**
 * Get a cached vault value if it exists and is valid
 * @param {string} key - The vault key to retrieve
 * @returns {string|null} - The cached value or null if not found/expired
 */
export function getCachedValue(key) {
  const cachedEntry = vaultValueCache.get(key);
  if (cachedEntry && isCacheValid(cachedEntry)) {
    return cachedEntry.value;
  }
  if (cachedEntry && !isCacheValid(cachedEntry)) {
    // Remove expired entry
    vaultValueCache.delete(key);
  }
  return null;
}

/**
 * Set a vault value in the cache
 * @param {string} key - The vault key
 * @param {string} value - The vault value to cache
 */
export function setCachedValue(key, value) {
  vaultValueCache.set(key, {
    value,
    timestamp: Date.now(),
  });
}

/**
 * Check if a key exists in the cache and is valid
 * @param {string} key - The vault key to check
 * @returns {boolean} - True if cached and valid
 */
export function hasCachedValue(key) {
  const cachedEntry = vaultValueCache.get(key);
  return cachedEntry && isCacheValid(cachedEntry);
}
