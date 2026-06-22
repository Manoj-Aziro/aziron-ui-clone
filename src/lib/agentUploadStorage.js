/**
 * IndexedDB persistence layer for agent-chat file uploads.
 *
 * DB  : aziron-agent-uploads  (v1)
 * Store: agentUploads  – keyPath: fileId
 *
 * Each record:
 *   fileId          string  – `${requestId}-${index}-${name}`
 *   agentId         string
 *   requestId       string  – RTK thunk requestId
 *   name            string
 *   size            number
 *   type            string
 *   status          'uploading' | 'uploaded' | 'processing' | 'completed' | 'error'
 *   progress        number   0-100
 *   fileMetadataId  string | null
 *   error           string | null
 *   preview         any    (serialisable preview data)
 *   blob            Blob   (the original File stored as a Blob for rehydration)
 *   savedAt         string (ISO timestamp)
 */

import { AGENT_UPLOADS_DB_NAME, AGENT_UPLOADS_STORE } from '@/constants';

const DB_VERSION = 1;

let dbPromise = null;

function openAgentUploadsDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(AGENT_UPLOADS_DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(AGENT_UPLOADS_STORE)) {
        const store = db.createObjectStore(AGENT_UPLOADS_STORE, { keyPath: 'fileId' });
        store.createIndex('byAgentId', 'agentId', { unique: false });
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

/** @returns {Promise<IDBDatabase>} */
async function getDB() {
  return openAgentUploadsDB();
}

/**
 * Persist a file entry (with its Blob) to IDB.
 * @param {string} agentId
 * @param {string} requestId
 * @param {File}   file       – original File object
 * @param {number} index      – position in the upload batch
 * @param {string} fileId     – `${requestId}-${index}-${name}`
 */
export async function saveAgentUpload(agentId, requestId, file, index, fileId) {
  try {
    const db = await getDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AGENT_UPLOADS_STORE, 'readwrite');
      tx.objectStore(AGENT_UPLOADS_STORE).put({
        fileId,
        agentId,
        requestId,
        name: file.name,
        size: file.size,
        type: file.type,
        status: 'uploading',
        progress: 0,
        fileMetadataId: null,
        error: null,
        preview: null,
        blob: file,
        savedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal — in-memory state is the source of truth
  }
}

/**
 * Update mutable fields of a stored upload record.
 * @param {string} fileId
 * @param {{ status?: string, progress?: number, fileMetadataId?: string, error?: string, preview?: any }} updates
 */
export async function updateAgentUpload(fileId, updates) {
  try {
    const db = await getDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AGENT_UPLOADS_STORE, 'readwrite');
      const store = tx.objectStore(AGENT_UPLOADS_STORE);
      const getReq = store.get(fileId);
      getReq.onsuccess = () => {
        const record = getReq.result;
        if (record) store.put({ ...record, ...updates });
        resolve();
      };
      getReq.onerror = () => reject(getReq.error);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal
  }
}

/**
 * Retrieve all upload records for a given agent.
 * @param {string} agentId
 * @returns {Promise<Array>}
 */
export async function getAgentUploads(agentId) {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(AGENT_UPLOADS_STORE, 'readonly');
      const index = tx.objectStore(AGENT_UPLOADS_STORE).index('byAgentId');
      const req = index.getAll(agentId);
      req.onsuccess = () => resolve(req.result ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

/**
 * Delete a single upload record.
 * @param {string} fileId
 */
export async function removeAgentUpload(fileId) {
  try {
    const db = await getDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AGENT_UPLOADS_STORE, 'readwrite');
      tx.objectStore(AGENT_UPLOADS_STORE).delete(fileId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal
  }
}

/**
 * Delete all upload records for an agent (call after files are consumed or cleared).
 * @param {string} agentId
 */
export async function clearAgentUploads(agentId) {
  try {
    const records = await getAgentUploads(agentId);
    if (!records.length) return;
    const db = await getDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AGENT_UPLOADS_STORE, 'readwrite');
      const store = tx.objectStore(AGENT_UPLOADS_STORE);
      records.forEach((r) => store.delete(r.fileId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal
  }
}

// Export for testing
export function __resetAgentUploadsDBForTesting() {
  dbPromise = null;
}
