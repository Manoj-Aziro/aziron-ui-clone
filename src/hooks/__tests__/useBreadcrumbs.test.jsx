import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useLocation, matchPath } from 'react-router-dom';

import { useBreadcrumbs } from '../useBreadcrumbs';

vi.mock('react-router-dom', () => ({
  useLocation: vi.fn(),
  matchPath: vi.fn(),
}));

vi.mock('@/constants/breadcrumbs', () => ({
  ROUTE_BREADCRUMBS: [
    {
      path: '/settings/:section',
      breadcrumbs: [{ title: 'Home' }, { title: 'Section' }],
    },
    {
      path: '/agents',
      breadcrumbs: [{ title: 'Agents' }],
    },
  ],
}));

describe('useBreadcrumbs', () => {
  it('returns transformed Section breadcrumb using route params', () => {
    vi.mocked(useLocation).mockReturnValue({ pathname: '/settings/billing' });
    vi.mocked(matchPath)
      .mockReturnValueOnce({ params: { section: 'billing' } })
      .mockReturnValueOnce(null);

    const { result } = renderHook(() => useBreadcrumbs());

    expect(result.current).toEqual([{ title: 'Home' }, { title: 'Billing' }]);
  });

  it('returns empty array when no route matches', () => {
    vi.mocked(useLocation).mockReturnValue({ pathname: '/unknown' });
    vi.mocked(matchPath).mockReturnValue(null);

    const { result } = renderHook(() => useBreadcrumbs());

    expect(result.current).toEqual([]);
  });
});
