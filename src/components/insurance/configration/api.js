import { readJson, writeJson } from '@/utils/mockJsonApi';

const JSON_PATH = 'insurer-default';

/**
 * Fetch insurer details.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchInsurerDetails() {
  return readJson(JSON_PATH);
}

/**
 * Update insurer details.
 * Mock implementation — replace with actual API call when ready.
 */
export async function updateInsurerDetails(data) {
  return writeJson(JSON_PATH, data);
}
