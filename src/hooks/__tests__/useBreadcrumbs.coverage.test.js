import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useBreadcrumbs } from '@/hooks/useBreadcrumbs';

// Helper: render the hook with a MemoryRouter at a given location entry.
// `entry` can be a string path or a location object ({ pathname, state }).
// Use React.createElement (no JSX) so this stays a plain .js test file.
const renderAt = (entry) => {
  const wrapper = ({ children }) =>
    React.createElement(MemoryRouter, { initialEntries: [entry] }, children);
  return renderHook(() => useBreadcrumbs(), { wrapper });
};

describe('useBreadcrumbs', () => {
  it('returns an empty array when no route matches', () => {
    const { result } = renderAt('/some/unknown/path');
    expect(result.current).toEqual([]);
  });

  it('returns static breadcrumbs for a simple matched route', () => {
    const { result } = renderAt('/create-agent');
    expect(result.current).toEqual([
      { title: 'Agents', href: '/agents' },
      { title: 'Create Agent' },
    ]);
  });

  it('returns breadcrumbs for /create-flow', () => {
    const { result } = renderAt('/create-flow');
    expect(result.current).toEqual([
      { title: 'Flows', href: '/flows' },
      { title: 'Create Flow' },
    ]);
  });

  it('returns the default Edit Flow breadcrumb for /flows/:flowId without referrer state', () => {
    const { result } = renderAt('/flows/abc123');
    expect(result.current).toEqual([
      { title: 'Flows', href: '/flows' },
      { title: 'Edit Flow' },
    ]);
  });

  it('overrides the parent crumb when navigating to /flows/:flowId from marketplace', () => {
    const { result } = renderAt({
      pathname: '/flows/xyz',
      state: { from: 'marketplace' },
    });
    expect(result.current[0]).toEqual({ title: 'Marketplace', href: '/marketplace' });
    // The second (child) crumb stays the route default.
    expect(result.current[1]).toEqual({ title: 'Edit Flow' });
  });

  it('overrides the parent crumb when navigating to /flows/:flowId from flows', () => {
    const { result } = renderAt({
      pathname: '/flows/xyz',
      state: { from: 'flows' },
    });
    expect(result.current[0]).toEqual({ title: 'Flows', href: '/flows' });
  });

  it('does NOT override the parent crumb when the referrer is unknown', () => {
    const { result } = renderAt({
      pathname: '/flows/xyz',
      state: { from: 'someUnknownReferrer' },
    });
    // Falls through to the route default parent crumb.
    expect(result.current[0]).toEqual({ title: 'Flows', href: '/flows' });
    expect(result.current[1]).toEqual({ title: 'Edit Flow' });
  });

  it('capitalizes the dynamic Section crumb from the :section param', () => {
    const { result } = renderAt('/settings/billing');
    expect(result.current).toEqual([
      { title: 'Settings', href: '/settings' },
      { title: 'Billing' },
    ]);
  });

  it('capitalizes a single-character section value', () => {
    const { result } = renderAt('/settings/x');
    expect(result.current[1].title).toBe('X');
  });

  it('does not break for a section route whose breadcrumbs preserve extra crumb fields', () => {
    const { result } = renderAt('/settings/profile');
    // The Section crumb keeps the original href-less shape but gets a capitalized title.
    expect(result.current[1]).toEqual({ title: 'Profile' });
  });

  it('matches a more specific nested route (api-keys/create) over the :section route', () => {
    const { result } = renderAt('/settings/api-keys/create');
    expect(result.current).toEqual([
      { title: 'Settings', href: '/settings' },
      { title: 'API Keys', href: '/settings/api-keys' },
      { title: 'Create Key' },
    ]);
  });

  it('returns breadcrumbs for a parameterized api-keys view route', () => {
    const { result } = renderAt('/settings/api-keys/view/my-key');
    expect(result.current).toEqual([
      { title: 'Settings', href: '/settings' },
      { title: 'API Keys', href: '/settings/api-keys' },
      { title: 'View', paramKey: 'keyName' },
    ]);
  });

  it('returns breadcrumbs for the invoice details route (:invoiceId)', () => {
    const { result } = renderAt('/invoices/inv-42');
    expect(result.current).toEqual([
      { title: 'Invoices', href: '/invoices/list' },
      { title: 'Invoice Details' },
    ]);
  });

  it('returns breadcrumbs for the invoice edit route (:invoiceId/edit)', () => {
    const { result } = renderAt('/invoices/inv-42/edit');
    expect(result.current).toEqual([
      { title: 'Invoices', href: '/invoices/list' },
      { title: 'Edit Invoice' },
    ]);
  });

  it('returns breadcrumbs for a report route', () => {
    const { result } = renderAt('/invoice-reports/aging');
    expect(result.current).toEqual([
      { title: 'Reports', href: '/invoice-reports' },
      { title: 'Aging Report' },
    ]);
  });

  it('does not apply the FROM override when the matched route has no flowId param', () => {
    // /create-flow has no :flowId, so a `from` state must be ignored.
    const { result } = renderAt({
      pathname: '/create-flow',
      state: { from: 'marketplace' },
    });
    expect(result.current).toEqual([
      { title: 'Flows', href: '/flows' },
      { title: 'Create Flow' },
    ]);
  });
});
