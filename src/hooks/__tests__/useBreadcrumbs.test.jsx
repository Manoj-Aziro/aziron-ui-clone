import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ location: { pathname: '/', state: null } }));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useLocation: () => mocks.location,
  };
});

import { useBreadcrumbs } from '../useBreadcrumbs';

const setLocation = (pathname, state = null) => {
  mocks.location = { pathname, state };
};

describe('useBreadcrumbs', () => {
  beforeEach(() => {
    setLocation('/', null);
  });

  it('returns an empty array when no route matches', () => {
    setLocation('/no-such-route');
    const { result } = renderHook(() => useBreadcrumbs());
    expect(result.current).toEqual([]);
  });

  it('returns static breadcrumbs for a simple matched route', () => {
    setLocation('/create-agent');
    const { result } = renderHook(() => useBreadcrumbs());
    expect(result.current).toEqual([
      { title: 'Agents', href: '/agents' },
      { title: 'Create Agent' },
    ]);
  });

  it('capitalizes the Section crumb from the :section param', () => {
    setLocation('/settings/profile');
    const { result } = renderHook(() => useBreadcrumbs());
    expect(result.current).toEqual([
      { title: 'Settings', href: '/settings' },
      { title: 'Profile' },
    ]);
  });

  it('returns flow breadcrumbs without override when there is no referrer', () => {
    setLocation('/flows/abc123');
    const { result } = renderHook(() => useBreadcrumbs());
    expect(result.current).toEqual([
      { title: 'Flows', href: '/flows' },
      { title: 'Edit Flow' },
    ]);
  });

  it('overrides the first flow crumb from the marketplace referrer', () => {
    setLocation('/flows/abc123', { from: 'marketplace' });
    const { result } = renderHook(() => useBreadcrumbs());
    expect(result.current[0]).toEqual({ title: 'Marketplace', href: '/marketplace' });
    expect(result.current[1]).toEqual({ title: 'Edit Flow' });
  });

  it('overrides the first flow crumb from the flows referrer', () => {
    setLocation('/flows/abc123', { from: 'flows' });
    const { result } = renderHook(() => useBreadcrumbs());
    expect(result.current[0]).toEqual({ title: 'Flows', href: '/flows' });
  });

  it('ignores an unknown referrer override', () => {
    setLocation('/flows/abc123', { from: 'unknown-place' });
    const { result } = renderHook(() => useBreadcrumbs());
    expect(result.current[0]).toEqual({ title: 'Flows', href: '/flows' });
  });

  it('returns multi-level static breadcrumbs for nested settings routes', () => {
    setLocation('/settings/api-keys/create');
    const { result } = renderHook(() => useBreadcrumbs());
    expect(result.current).toEqual([
      { title: 'Settings', href: '/settings' },
      { title: 'API Keys', href: '/settings/api-keys' },
      { title: 'Create Key' },
    ]);
  });
});
