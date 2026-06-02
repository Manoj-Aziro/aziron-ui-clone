/**
 * IndexedDB-backed file storage for project documents.
 * Files are stored as Blobs so they survive page refreshes.
 */

const DB_NAME = 'aziron-project-files';
const DB_VERSION = 2; // bumped to add projectId index
const STORE_NAME = 'files';

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      // Step 1 — create the object store if this is a fresh DB.
      // Use an independent if-block (not else-if) so future version migrations
      // can be chained as additional independent if (oldVersion < N) blocks.
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      // Step 2 — v1→v2 migration: add the byProjectId index.
      // Runs for both fresh DBs (oldVersion 0) and existing v1 DBs.
      if (e.oldVersion < 2) {
        const store = e.target.transaction.objectStore(STORE_NAME);
        if (!store.indexNames.contains('byProjectId')) {
          store.createIndex('byProjectId', 'projectId', { unique: false });
        }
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

/**
 * Save a File to IndexedDB.
 * @param {string} id - The upload slot ID
 * @param {File} file
 * @param {{ projectId?: string, documentType?: string, savedDocId?: string, extractionStatus?: string }} [meta]
 * @returns {Promise<void>}
 */
export async function saveFileToStorage(id, file, meta = {}) {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id,
        blob: file,
        fileName: file.name,
        fileType: file.type,
        size: file.size,
        projectId: meta.projectId ?? null,
        documentType: meta.documentType ?? null,
        savedDocId: meta.savedDocId ?? null,
        extractionStatus: meta.extractionStatus ?? null,
        savedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Storage failure is non-fatal — file is still in-memory
  }
}

/**
 * Retrieve a stored file record from IndexedDB.
 * @param {string} id
 * @returns {Promise<{ id: string, blob: Blob, fileName: string, fileType: string, size: number } | null>}
 */
export async function getFileFromStorage(id) {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/**
 * Create a temporary object URL for a stored file.
 * Caller must call URL.revokeObjectURL(url) when done.
 * @param {string} id
 * @returns {Promise<string | null>}
 */
export async function getFileUrl(id) {
  const record = await getFileFromStorage(id);
  if (!record) return null;
  return URL.createObjectURL(record.blob);
}

/**
 * Delete a file from IndexedDB.
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteFileFromStorage(id) {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal
  }
}

/**
 * Clear all stored files.
 * @returns {Promise<void>}
 */
export async function clearAllFiles() {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal
  }
}

/**
 * Partially update a stored file record (e.g. to persist savedDocId or extractionStatus).
 * @param {string} id
 * @param {Partial<{ projectId: string, documentType: string, savedDocId: string, extractionStatus: string }>} updates
 * @returns {Promise<void>}
 */
export async function updateFileRecord(id, updates) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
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
 * Retrieve all file records belonging to a project.
 * @param {string} projectId
 * @returns {Promise<Array<{ id: string, blob: Blob, fileName: string, fileType: string, size: number, savedDocId: string|null, documentType: string|null, extractionStatus: string|null }>>}
 */
export async function getFilesForProject(projectId) {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const index = tx.objectStore(STORE_NAME).index('byProjectId');
      const req = index.getAll(projectId);
      req.onsuccess = () => resolve(req.result ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}
