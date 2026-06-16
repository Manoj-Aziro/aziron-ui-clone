
const STORAGE_PREFIX = 'mock_json_';

/**
 * Read a JSON resource by path.
 * First checks localStorage for any persisted updates,
 * then falls back to the static default JSON file.
 * Mock implementation — replace with actual API calls when ready.
 */
export async function readJson(path) {
  await delay();

  const stored = window.localStorage.getItem(getStorageKey(path));
  if (stored) {
    return JSON.parse(stored);
  }

  const defaultData = DEFAULT_JSON_MAP[path];
  if (defaultData !== undefined) {
    return JSON.parse(JSON.stringify(defaultData));
  }

  throw new Error(`No default JSON found for path: ${path}`);
}

/**
 * Write (persist) a JSON resource by path.
 * Stores the data in localStorage so subsequent reads reflect the update.
 * Mock implementation — replace with actual API calls when ready.
 */
export async function writeJson(path, data) {
  await delay();
  window.localStorage.setItem(getStorageKey(path), JSON.stringify(data));
  return { ...data };
}

/**
 * Clear persisted data for a given path (useful in tests / reset scenarios).
 */
export function clearJson(path) {
  window.localStorage.removeItem(getStorageKey(path));
}
