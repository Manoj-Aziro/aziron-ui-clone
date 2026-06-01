import { readJson, writeJson } from '@/utils/mockJsonApi';

const PATH = 'documents';

/**
 * Fetch documents.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchDocuments() {
  return readJson(PATH);
}

/**
 * Update documents list.
 * Mock implementation — replace with actual API call when ready.
 */
export async function updateDocuments(data) {
  return writeJson(PATH, data);
}
