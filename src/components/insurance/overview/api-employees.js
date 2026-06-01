import { readJson, writeJson } from '@/utils/mockJsonApi';

const EMPLOYEES_PATH = 'employees';
const EMP_DEPENDENTS_PATH = 'employee-dependents';

/**
 * Fetch employees.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchEmployees() {
  return readJson(EMPLOYEES_PATH);
}

/**
 * Update employees.
 * Mock implementation — replace with actual API call when ready.
 */
export async function updateEmployees(data) {
  return writeJson(EMPLOYEES_PATH, data);
}

/**
 * Fetch employee dependents.
 * Mock implementation — replace with actual API call when ready.
 */
export async function fetchEmployeeDependents() {
  return readJson(EMP_DEPENDENTS_PATH);
}
