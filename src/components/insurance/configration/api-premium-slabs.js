import { readJson, writeJson } from '@/utils/mockJsonApi';

const PATH = 'premium-slabs';

/**
 * Fetch premium slabs.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchPremiumSlabs() {
  return readJson(PATH);
}

/**
 * Update premium slabs.
 * Mock implementation — replace with actual API call when ready.
 */
export async function updatePremiumSlabs(data) {
  return writeJson(PATH, data);
}
