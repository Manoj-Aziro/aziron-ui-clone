import { readJson, writeJson } from '@/utils/mockJsonApi';

const PATH = 'batch-config';

/**
 * Fetch batch configuration.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchBatchConfig() {
  return readJson(PATH);
}

/**
 * Update batch configuration.
 * Mock implementation — replace with actual API call when ready.
 */
export async function updateBatchConfig(data) {
  return writeJson(PATH, data);
}
