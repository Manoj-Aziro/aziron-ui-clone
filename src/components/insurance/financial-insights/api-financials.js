import { readJson } from '@/utils/mockJsonApi';

const LOCATION_COST_PATH = 'location-cost';

/**
 * Fetch location cost data.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchLocationCost() {
  return readJson(LOCATION_COST_PATH);
}
