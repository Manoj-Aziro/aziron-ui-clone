import atlassianIcon from '@/assets/svg/atlassian-icon.svg';
import boxIcon from '@/assets/svg/box-icon.svg';
import dropboxIcon from '@/assets/svg/dropbox-icon.svg';
import gDriveIcon from '@/assets/svg/google-drive-icon.svg';
import oneDriveIcon from '@/assets/svg/onedrive-icon.svg';
import { K_H_UPLOAD, MB, STORE_NAME } from '@/constants';
import { setResourcesData, toggleInitialPage } from '@/redux/slices/kHubSlice';
import { getVectorDatabases } from '@/services/apiService';
import { logIfNotProd } from '@/utils';
import { deleteDB, openDB } from 'idb';

/**
 * Programmatically open the hidden file input used by the KnowledgeHub page.
 *
 * This function looks up the input with id "k-h-upload" and calls .click()
 * so the browser file picker opens. Keep the actual File objects out of
 * Redux/serialized state — this only triggers the native picker.
 *
 * @returns {void}
 *
 * @see {@link src\components\knowledge-hub\KnowledgeHub.jsx"}
 */
export function handleFileUpload() {
  // [[#K_H_UPLOAD_INPUT| input element]]
  const input = document.getElementById(K_H_UPLOAD);
  input.click();
}

export const iconsArr = [
  { src: gDriveIcon, alt: 'Google Drive' },
  { src: dropboxIcon, alt: 'Dropbox' },
  { src: oneDriveIcon, alt: 'OneDrive' },
  { src: boxIcon, alt: 'Box' },
  { src: atlassianIcon, alt: 'Atlassian' },
];

export async function initDB(dbName, version = 1) {
  try {
    const db = await openDB(dbName, version, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, {
            keyPath: 'id',
            autoIncrement: true,
          });
          store.createIndex('name', 'name', { unique: true });
        }
      },
    });
    return db;
  } catch (error) {
    logIfNotProd('Error initializing IndexedDB:', error);

    throw error;
  }
}
export async function storeFile(db, file) {
  // Start a readwrite transaction
  const tx = db.transaction(STORE_NAME, 'readwrite');

  // Check by name first — if a record with the same name exists, return its id
  const nameKey = file.name;
  const existing = await tx.store.index('name').get(nameKey);

  if (existing) {
    // no-op: already stored — return existing id
    await tx.done;
    return existing.id;
  }

  // Add the file object to the store.
  const id = await tx.store.add(file);

  // Wait for the transaction to complete
  await tx.done;

  return id;
}

export async function removeDb(dbName) {
  await deleteDB(dbName);
}

export function checkFileExtensionsAndSize(tableData, maxSizeMB) {
  const allowedExtensions = [
    'csv',
    'pdf',
    'txt',
    'doc',
    'docx',
    'xlsx',
    'png',
    'jpg',
    'jpeg',
    'gif',
    'webp',
  ];

  let fileSize = 0;

  for (const file of tableData) {
    const fileExtension = file.name.split('.').pop().toLowerCase();

    if (!allowedExtensions.includes(fileExtension)) {
      throw new Error(`File type .${fileExtension} is not supported.`);
    }

    fileSize += file.size ?? 0;

    if (file.size > maxSizeMB * MB) {
      throw new Error(`File size must not exceed ${maxSizeMB} MB.`);
    }
  }
  return fileSize;
}

/**
 * Format a date (ISO string, Date, or timestamp) to dd/mm/yyyy.
 * Returns `fallback` when parsing fails.
 *
 * @param {string|Date|number} input
 * @param {string} fallback
 * @returns {string}
 */
export function formatToDDMMYYYY(input, fallback = 'N/A') {
  try {
    if (!input) return fallback;
    const date = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(date.getTime())) return fallback;
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  } catch {
    return fallback;
  }
}
// export function convertBytesToMB(bytes) {
//   return (bytes / MB).toFixed(2);
// }

export function convertBytesToMB(bytes) {
  try {
    if (bytes === null || Number.isNaN(Number(bytes))) return null;

    const n = Number(bytes);

    if (n < MB) {
      return `${(n / 1024).toFixed(2)} KB`;
    }
    return `${(n / MB).toFixed(2)} MB`;
  } catch {
    return null;
  }
}

export async function getVecDbOrDispatch(dispatch) {
  const {
    data: { data },
  } = await getVectorDatabases();
  dispatch(toggleInitialPage(data.length === 0));
  dispatch(setResourcesData(data));
  return data;
}
