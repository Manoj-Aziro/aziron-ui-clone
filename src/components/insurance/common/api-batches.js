import { readJson, writeJson } from '@/utils/mockJsonApi';

const PATH = 'batch-configs';

/**
 * Fetch batch configurations.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchBatchConfigs() {
  return readJson(PATH);
}

/**
 * Update batch configurations.
 * Mock implementation — replace with actual API call when ready.
 */
export async function updateBatchConfigs(data) {
  return writeJson(PATH, data);
}
