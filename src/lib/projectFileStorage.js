/**
 * IndexedDB-backed file storage for project documents.
 * Files are stored as Blobs so they survive page refreshes.
 */

const DB_NAME = 'aziron-project-files';
const DB_VERSION = 1;
const STORE_NAME = 'files';

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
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
 * @returns {Promise<void>}
 */
export async function saveFileToStorage(id, file) {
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
