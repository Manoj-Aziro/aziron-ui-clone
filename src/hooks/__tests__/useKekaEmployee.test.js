import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the data source the hook depends on.
vi.mock('@/services/apiService', () => ({
  getKekaEmployees: vi.fn(),
}));

import { getKekaEmployees } from '@/services/apiService';
import { useKekaEmployee, mapKekaEmployeeToOverview } from '@/hooks/useKekaEmployee';

// A fresh QueryClient per test, configured so failures don't retry (keeps the
// error path fast/deterministic) and queries are GC'd quickly.
function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      // The hook hard-codes `retry: 2`, which overrides any default `retry`
      // here, so we cannot disable retries. Instead we make each retry delay
      // 0ms so the error settles near-instantly without exponential backoff.
      queries: { retryDelay: 0, gcTime: 0 },
    },
  });
  const Wrapper = ({ children }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

describe('mapKekaEmployeeToOverview', () => {
  it('maps a fully-populated keka record to the overview shape', () => {
    const keka = {
      displayName: 'Jane Doe',
      firstName: 'Jane',
      lastName: 'Doe',
      mobilePhone: '  +1 555 0100  ',
      email: 'jane@example.com',
      location: 'New York',
      joiningDate: '2020-01-15',
      businessUnit: 'Engineering',
      department: 'Platform',
      designation: 'Staff Engineer',
      workMode: 'Remote',
      employeeType: 'Full-time',
      costCentre: 'CC-42',
      gender: 'Female',
      dateOfBirth: '1990-06-20',
      image: { thumbs: { '200x200': 'big.png', '50x50': 'small.png' } },
      reportingManager: { displayName: 'John Boss', email: 'boss@example.com' },
    };

    const result = mapKekaEmployeeToOverview(keka);

    expect(result.full_name).toBe('Jane Doe');
    // nonEmpty trims surrounding whitespace from strings.
    expect(result.mobile).toBe('+1 555 0100');
    expect(result.email).toBe('jane@example.com');
    expect(result.location).toBe('New York');
    // formatDateValue produces an en-GB long-ish date.
    expect(result.joining_date).toBe('15 Jan 2020');
    expect(result.business_unit).toBe('Engineering');
    expect(result.department).toBe('Platform');
    expect(result.role).toBe('Staff Engineer');
    expect(result.work_mode).toBe('Remote');
    expect(result.employee_type).toBe('Full-time');
    expect(result.cost_center).toBe('CC-42');
    expect(result.gender).toBe('Female');
    expect(result.date_of_birth).toBe('20 Jun 1990');
    // prefers the 200x200 thumbnail.
    expect(result.image).toBe('big.png');
    expect(result.reports_to).toEqual({ name: 'John Boss', title: 'boss@example.com' });
  });

  it('falls back to first+last name when displayName is absent', () => {
    const result = mapKekaEmployeeToOverview({ firstName: 'Ada', lastName: 'Lovelace' });
    expect(result.full_name).toBe('Ada Lovelace');
  });

  it('falls back to the 50x50 thumbnail when 200x200 is missing', () => {
    const result = mapKekaEmployeeToOverview({ image: { thumbs: { '50x50': 'tiny.png' } } });
    expect(result.image).toBe('tiny.png');
  });

  it('returns undefined image when there is no thumbnail data', () => {
    expect(mapKekaEmployeeToOverview({}).image).toBeUndefined();
    expect(mapKekaEmployeeToOverview({ image: {} }).image).toBeUndefined();
  });

  it('sets reports_to to null when there is no reporting manager', () => {
    expect(mapKekaEmployeeToOverview({}).reports_to).toBeNull();
  });

  it('treats empty / whitespace-only strings and null/undefined as undefined (nonEmpty)', () => {
    const result = mapKekaEmployeeToOverview({
      displayName: '   ',
      firstName: null,
      lastName: undefined,
      mobilePhone: '',
      email: null,
      location: undefined,
    });
    // displayName is whitespace -> undefined, and no first/last names -> empty string.
    expect(result.full_name).toBe('');
    expect(result.mobile).toBeUndefined();
    expect(result.email).toBeUndefined();
    expect(result.location).toBeUndefined();
  });

  it('keeps non-string truthy values as-is via nonEmpty', () => {
    // location is a number here; nonEmpty returns it unchanged.
    const result = mapKekaEmployeeToOverview({ location: 12345 });
    expect(result.location).toBe(12345);
  });

  it('returns the original value from formatDateValue when the date is unparseable', () => {
    const result = mapKekaEmployeeToOverview({
      joiningDate: 'not-a-date',
      dateOfBirth: '   ',
    });
    // Unparseable string is passed through nonEmpty -> trimmed original.
    expect(result.joining_date).toBe('not-a-date');
    // Whitespace-only unparseable date -> undefined via nonEmpty.
    expect(result.date_of_birth).toBeUndefined();
  });

  it('uses default empty object when called with no argument', () => {
    const result = mapKekaEmployeeToOverview();
    expect(result.full_name).toBe('');
    expect(result.reports_to).toBeNull();
    expect(result.email).toBeUndefined();
  });
});

describe('useKekaEmployee', () => {
  beforeEach(() => {
    getKekaEmployees.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not fetch when email is falsy (query disabled)', async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useKekaEmployee(''), { wrapper: Wrapper });

    expect(getKekaEmployees).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.refetch).toBe('function');
  });

  it('loads and maps an employee from a nested data.data array response', async () => {
    getKekaEmployees.mockResolvedValue({
      data: {
        data: [
          {
            displayName: 'Jane Doe',
            email: 'jane@example.com',
            joiningDate: '2020-01-15',
          },
        ],
      },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useKekaEmployee('jane@example.com'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(getKekaEmployees).toHaveBeenCalledWith('jane@example.com');
    expect(result.current.data).toMatchObject({
      full_name: 'Jane Doe',
      email: 'jane@example.com',
      joining_date: '15 Jan 2020',
    });
  });

  it('falls back to response.data when nested data.data is absent (object response)', async () => {
    getKekaEmployees.mockResolvedValue({
      data: { displayName: 'Bob Smith', email: 'bob@example.com' },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useKekaEmployee('bob@example.com'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data.full_name).toBe('Bob Smith');
  });

  it('falls back to the bare response when there is no .data wrapper', async () => {
    getKekaEmployees.mockResolvedValue({ displayName: 'Carol King', email: 'carol@x.com' });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useKekaEmployee('carol@x.com'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data.full_name).toBe('Carol King');
  });

  it('returns null when the response yields an empty array (empty case)', async () => {
    getKekaEmployees.mockResolvedValue({ data: { data: [] } });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useKekaEmployee('nobody@example.com'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('returns null when the whole response resolves to a falsy value', async () => {
    // null short-circuits every branch of the response-unwrapping chain.
    getKekaEmployees.mockResolvedValue(null);

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useKekaEmployee('void@example.com'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('exposes the error when the data source rejects (error case)', async () => {
    const boom = new Error('keka down');
    getKekaEmployees.mockRejectedValue(boom);

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useKekaEmployee('err@example.com'), {
      wrapper: Wrapper,
    });

    // Allow extra time: the hook retries twice (retryDelay forced to 0).
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 5000 });
    expect(result.current.error).toBe(boom);
    expect(result.current.data).toBeUndefined();
    // Initial attempt + 2 retries = 3 calls.
    expect(getKekaEmployees).toHaveBeenCalledTimes(3);
  });
});
