import { readJson, writeJson } from '@/utils/mockJsonApi';

const PATH = 'default-coverage';

/**
 * Fetch default coverage.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchDefaultCoverage() {
  return readJson(PATH);
}

/**
 * Update default coverage.
 * Mock implementation — replace with actual API call when ready.
 */
export async function updateDefaultCoverage(data) {
  return writeJson(PATH, data);
}
