import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({ getKekaEmployees: vi.fn() }));

vi.mock('@/services/apiService', () => ({
  getKekaEmployees: (...args) => mocks.getKekaEmployees(...args),
}));

import { useKekaEmployee, mapKekaEmployeeToOverview } from '../useKekaEmployee';

const makeWrapper = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('mapKekaEmployeeToOverview', () => {
  it('maps a full keka payload to the overview shape', () => {
    const result = mapKekaEmployeeToOverview({
      displayName: 'Jane Doe',
      mobilePhone: '+1 555',
      email: 'jane@x.com',
      location: 'NYC',
      joiningDate: '2020-01-15',
      businessUnit: 'Eng',
      department: 'Platform',
      designation: 'Engineer',
      workMode: 'Remote',
      employeeType: 'FTE',
      costCentre: 'CC-1',
      gender: 'Female',
      dateOfBirth: '1990-06-20',
      image: { thumbs: { '200x200': 'big.png', '50x50': 'small.png' } },
      reportingManager: { displayName: 'Boss', email: 'boss@x.com' },
    });

    expect(result.full_name).toBe('Jane Doe');
    expect(result.mobile).toBe('+1 555');
    expect(result.role).toBe('Engineer');
    expect(result.image).toBe('big.png');
    expect(result.reports_to).toEqual({ name: 'Boss', title: 'boss@x.com' });
    expect(result.joining_date).toMatch(/2020/);
  });

  it('falls back to firstName + lastName when displayName is missing', () => {
    const result = mapKekaEmployeeToOverview({ firstName: 'John', lastName: 'Smith' });
    expect(result.full_name).toBe('John Smith');
  });

  it('trims/normalizes blank strings to undefined', () => {
    const result = mapKekaEmployeeToOverview({ displayName: '   ', email: '  ', location: '' });
    expect(result.full_name).toBe('');
    expect(result.email).toBeUndefined();
    expect(result.location).toBeUndefined();
  });

  it('uses the 50x50 thumb when 200x200 absent', () => {
    const result = mapKekaEmployeeToOverview({ image: { thumbs: { '50x50': 'small.png' } } });
    expect(result.image).toBe('small.png');
  });

  it('returns null reports_to when there is no reporting manager', () => {
    const result = mapKekaEmployeeToOverview({ displayName: 'X' });
    expect(result.reports_to).toBeNull();
  });

  it('returns the raw value for an unparseable date and undefined image when no image', () => {
    const result = mapKekaEmployeeToOverview({ joiningDate: 'not-a-date' });
    expect(result.joining_date).toBe('not-a-date');
    expect(result.image).toBeUndefined();
  });

  it('handles a fully empty payload', () => {
    const result = mapKekaEmployeeToOverview();
    expect(result.full_name).toBe('');
    expect(result.email).toBeUndefined();
    expect(result.joining_date).toBeUndefined();
  });
});

describe('useKekaEmployee', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not fetch when email is empty', () => {
    const { result } = renderHook(() => useKekaEmployee(''), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(mocks.getKekaEmployees).not.toHaveBeenCalled();
  });

  it('maps response.data.data array to the first employee overview', async () => {
    mocks.getKekaEmployees.mockResolvedValue({
      data: { data: [{ displayName: 'Array Person', email: 'a@x.com' }] },
    });
    const { result } = renderHook(() => useKekaEmployee('a@x.com'), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data.full_name).toBe('Array Person');
    expect(mocks.getKekaEmployees).toHaveBeenCalledWith('a@x.com');
  });

  it('handles a direct response.data object (not nested)', async () => {
    mocks.getKekaEmployees.mockResolvedValue({ data: { displayName: 'Direct Data' } });
    const { result } = renderHook(() => useKekaEmployee('b@x.com'), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data.full_name).toBe('Direct Data');
  });

  it('returns null when the response has no employee', async () => {
    mocks.getKekaEmployees.mockResolvedValue({ data: { data: [] } });
    const { result } = renderHook(() => useKekaEmployee('c@x.com'), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('falls back to the bare response when no data envelope', async () => {
    mocks.getKekaEmployees.mockResolvedValue({ displayName: 'Bare Resp' });
    const { result } = renderHook(() => useKekaEmployee('d@x.com'), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data.full_name).toBe('Bare Resp');
  });

  it('surfaces a query error', async () => {
    mocks.getKekaEmployees.mockRejectedValue(new Error('keka down'));
    const { result } = renderHook(() => useKekaEmployee('e@x.com'), { wrapper: makeWrapper() });
    // hook hardcodes retry: 2, so allow time for the retries + backoff before failure
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 5000 });
    expect(result.current.error.message).toBe('keka down');
  });
});
