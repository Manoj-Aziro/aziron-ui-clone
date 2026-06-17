import { describe, it, expect } from 'vitest';

import { emptyFilters } from '../filters';

describe('pulse/filters emptyFilters', () => {
  it('returns the default filter shape', () => {
    const filters = emptyFilters();
    expect(filters.type).toBe('all');
    expect(filters.q).toBe('');
    expect(filters.repos).toBeInstanceOf(Set);
    expect(filters.statuses).toBeInstanceOf(Set);
    expect(filters.severities).toBeInstanceOf(Set);
    expect(filters.repos.size).toBe(0);
    expect(filters.statuses.size).toBe(0);
    expect(filters.severities.size).toBe(0);
  });

  it('returns a fresh object with independent Sets each call', () => {
    const a = emptyFilters();
    const b = emptyFilters();
    expect(a).not.toBe(b);
    expect(a.repos).not.toBe(b.repos);

    a.repos.add('repo-1');
    a.type = 'issues';
    expect(b.repos.size).toBe(0);
    expect(b.type).toBe('all');
  });
});
