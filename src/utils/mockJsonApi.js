import insurerDefault from '@/data/insurer-default.json';
import premiumSlabs from '@/data/premium-slabs.json';
import documents from '@/data/documents.json';
import batchConfig from '@/data/batch-config.json';
import defaultCoverage from '@/data/default-coverage.json';
import batchConfigs from '@/data/batch-configs.json';
import employees from '@/data/employees.json';
import employeeDependents from '@/data/employee-dependents.json';
import batchTrend from '@/data/batch-trend.json';
import locationCost from '@/data/location-cost.json';

const STORAGE_PREFIX = 'mock_json_';
const DEFAULT_DELAY_MS = 30_000;

const DEFAULT_JSON_MAP = {
  'insurer-default': insurerDefault,
  'premium-slabs': premiumSlabs,
  documents,
  'batch-config': batchConfig,
  'default-coverage': defaultCoverage,
  'batch-configs': batchConfigs,
  employees,
  'employee-dependents': employeeDependents,
  'batch-trend': batchTrend,
  'location-cost': locationCost,
};

function delay(ms = DEFAULT_DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getStorageKey(path) {
  return `${STORAGE_PREFIX}${path}`;
}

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
