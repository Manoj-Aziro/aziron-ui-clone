import { PWA_DB_NAME, PWA_STORE_NAME } from '@/constants';
import { logIfNotProd } from '@/utils';
import { openDB } from 'idb';

const DB_VERSION = 1;

const KEY_DISMISSED_AT = 'dismissedAt';
const KEY_PERMANENTLY_DISMISSED = 'permanentlyDismissed';

let dbPromise = null;

function initPwaDB() {
  if (typeof window === 'undefined') throw new Error('No IndexedDB in SSR');
  if (!dbPromise) {
    dbPromise = openDB(PWA_DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(PWA_STORE_NAME)) {
          db.createObjectStore(PWA_STORE_NAME);
        }
      },
    });
  }
  return dbPromise;
}

// Export for testing purposes
export function __resetPwaDBForTesting() {
  dbPromise = null;
}

export async function getDismissalState() {
  try {
    const db = await initPwaDB();
    const tx = db.transaction(PWA_STORE_NAME, 'readonly');
    const store = tx.objectStore(PWA_STORE_NAME);
    const [dismissedAt, permanentlyDismissed] = await Promise.all([
      store.get(KEY_DISMISSED_AT),
      store.get(KEY_PERMANENTLY_DISMISSED),
    ]);
    await tx.done;
    return {
      dismissedAt: dismissedAt ?? 0,
      permanentlyDismissed: permanentlyDismissed ?? false,
    };
  } catch (error) {
    logIfNotProd('Error getting dismissal state from IndexedDB:', error);
    return {
      dismissedAt: 0,
      permanentlyDismissed: false,
    };
  }
}

/**
 * Set the dismissed-at timestamp in IndexedDB.
 * @param {number} timestamp
 * @returns {Promise<void>}
 */
export async function setDismissedAt(timestamp) {
  try {
    const db = await initPwaDB();
    const tx = db.transaction(PWA_STORE_NAME, 'readwrite');
    await tx.objectStore(PWA_STORE_NAME).put(timestamp, KEY_DISMISSED_AT);
    await tx.done;
  } catch (error) {
    logIfNotProd('Error setting dismissedAt in IndexedDB:', error);
  }
}

/**
 * Set the permanently dismissed flag in IndexedDB.
 * @param {boolean} value
 * @returns {Promise<void>}
 */
export async function setPermanentlyDismissed(value) {
  try {
    const db = await initPwaDB();
    const tx = db.transaction(PWA_STORE_NAME, 'readwrite');
    await tx.objectStore(PWA_STORE_NAME).put(value, KEY_PERMANENTLY_DISMISSED);
    await tx.done;
  } catch (error) {
    logIfNotProd('Error setting permanentlyDismissed in IndexedDB:', error);
  }
}

/**
 * Clear all dismissal state from IndexedDB.
 * Called when app is successfully installed.
 * @returns {Promise<void>}
 */
export async function clearDismissalState() {
  try {
    const db = await initPwaDB();
    const tx = db.transaction(PWA_STORE_NAME, 'readwrite');
    const store = tx.objectStore(PWA_STORE_NAME);
    await Promise.all([store.delete(KEY_DISMISSED_AT), store.delete(KEY_PERMANENTLY_DISMISSED)]);
    await tx.done;
  } catch (error) {
    logIfNotProd('Error clearing dismissal state in IndexedDB:', error);
  }
}

/**
 * Handle mutation errors by rolling back to previous state.
 * @param {Object} context - The context containing previous state
 * @param {Object} queryClient - The TanStack Query client instance
  * @param {string} queryKey - The query key to update
 */
export function handleError(context, queryClient, queryKey) {
  if (context?.previousState) {
    queryClient.setQueryData(queryKey, context.previousState);
  }
}
