import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(),
  writeJson: vi.fn(),
}));

vi.mock('@/utils/mockJsonApi', () => ({
  readJson: (...a) => mocks.readJson(...a),
  writeJson: (...a) => mocks.writeJson(...a),
}));

import { fetchEmployees, updateEmployees, fetchEmployeeDependents } from '../api-employees';

describe('api-employees', () => {
  beforeEach(() => {
    mocks.readJson.mockReset().mockResolvedValue([{ id: 'e1' }]);
    mocks.writeJson.mockReset().mockResolvedValue({ saved: true });
  });

  it('fetchEmployees reads the employees path', async () => {
    const res = await fetchEmployees();
    expect(mocks.readJson).toHaveBeenCalledWith('employees');
    expect(res).toEqual([{ id: 'e1' }]);
  });

  it('updateEmployees writes to the employees path', async () => {
    const payload = [{ id: 'e2' }];
    const res = await updateEmployees(payload);
    expect(mocks.writeJson).toHaveBeenCalledWith('employees', payload);
    expect(res).toEqual({ saved: true });
  });

  it('fetchEmployeeDependents reads the employee-dependents path', async () => {
    await fetchEmployeeDependents();
    expect(mocks.readJson).toHaveBeenCalledWith('employee-dependents');
  });
});
