import { readJson } from '@/utils/mockJsonApi';

const TREND_PATH = 'batch-trend';
const LOCATION_COST_PATH = 'location-cost';

/**
 * Fetch batch trend data.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchBatchTrend() {
  return readJson(TREND_PATH);
}

/**
 * Fetch location cost data.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchLocationCost() {
  return readJson(LOCATION_COST_PATH);
}
