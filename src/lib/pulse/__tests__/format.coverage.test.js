import { describe, it, expect } from 'vitest';

import {
  statusTone,
  severityTone,
  SEVERITY_RANK,
  ITEM_TYPE_FILTERS,
  STATUS_OPTIONS,
  SEVERITY_OPTIONS,
  deriveSeverity,
  relativeTime,
  sortInbox,
  githubAvatarUrl,
  initials,
  inboxOwner,
  verdictTone,
  verdictLabel,
  findingSeverityTone,
  findingTone,
  filterInbox,
  groupByRepo,
} from '@/lib/pulse/format.js';

describe('pulse/format constants', () => {
  it('exposes status tones for every known status', () => {
    expect(Object.keys(statusTone)).toEqual(
      expect.arrayContaining(['completed', 'running', 'pending', 'failed', 'new', 'queued']),
    );
    expect(statusTone.completed).toContain('emerald');
    expect(statusTone.failed).toContain('red');
  });

  it('exposes severity tones and ranks', () => {
    expect(Object.keys(severityTone)).toEqual(['P0', 'P1', 'P2', 'P3', 'Unprioritized']);
    expect(SEVERITY_RANK).toEqual({ P0: 0, P1: 1, P2: 2, P3: 3, Unprioritized: 4 });
  });

  it('exposes item type filters with all option first', () => {
    expect(ITEM_TYPE_FILTERS[0]).toEqual({ value: 'all', label: 'All' });
    expect(ITEM_TYPE_FILTERS.map((f) => f.value)).toEqual([
      'all',
      'pull_request',
      'issue',
      'incident',
    ]);
  });

  it('exposes status and severity option lists', () => {
    expect(STATUS_OPTIONS).toEqual(['new', 'queued', 'completed', 'failed']);
    expect(SEVERITY_OPTIONS).toEqual(['P0', 'P1', 'P2', 'P3', 'Unprioritized']);
  });

  it('exposes verdict tones and labels', () => {
    expect(verdictLabel).toEqual({
      approve: 'APPROVE',
      comment: 'COMMENT',
      request_changes: 'CHANGES',
    });
    expect(verdictTone.approve).toContain('emerald');
    expect(verdictTone.comment).toContain('blue');
    expect(verdictTone.request_changes).toContain('amber');
  });
});

describe('deriveSeverity', () => {
  it('returns Unprioritized for missing / empty / non-matching labels', () => {
    expect(deriveSeverity(undefined)).toEqual({
      key: 'Unprioritized',
      label: 'Unprioritized',
      tone: severityTone.Unprioritized,
    });
    expect(deriveSeverity({}).key).toBe('Unprioritized');
    expect(deriveSeverity({ labels: [] }).key).toBe('Unprioritized');
    expect(deriveSeverity({ labels: ['nothing-matches'] }).key).toBe('Unprioritized');
  });

  it('maps P0-ish keywords', () => {
    expect(deriveSeverity({ labels: ['P0'] }).key).toBe('P0');
    expect(deriveSeverity({ labels: ['critical'] }).key).toBe('P0');
    expect(deriveSeverity({ labels: ['SEV1'] }).key).toBe('P0');
    expect(deriveSeverity({ labels: ['Outage now'] }).key).toBe('P0');
    expect(deriveSeverity({ labels: ['P0'] }).tone).toBe(severityTone.P0);
  });

  it('maps P1-ish keywords', () => {
    expect(deriveSeverity({ labels: ['p1'] }).key).toBe('P1');
    expect(deriveSeverity({ labels: ['High'] }).key).toBe('P1');
    expect(deriveSeverity({ labels: ['urgent'] }).key).toBe('P1');
  });

  it('maps P2-ish keywords', () => {
    expect(deriveSeverity({ labels: ['p2'] }).key).toBe('P2');
    expect(deriveSeverity({ labels: ['bug'] }).key).toBe('P2');
    expect(deriveSeverity({ labels: ['medium'] }).key).toBe('P2');
  });

  it('maps P3-ish keywords', () => {
    expect(deriveSeverity({ labels: ['p3'] }).key).toBe('P3');
    expect(deriveSeverity({ labels: ['low'] }).key).toBe('P3');
    expect(deriveSeverity({ labels: ['chore'] }).key).toBe('P3');
  });

  it('prioritizes higher severities when multiple match', () => {
    expect(deriveSeverity({ labels: ['low', 'critical'] }).key).toBe('P0');
    expect(deriveSeverity({ labels: ['bug', 'high'] }).key).toBe('P1');
  });

  it('coerces non-string labels to strings', () => {
    expect(deriveSeverity({ labels: [{ toString: () => 'P0' }] }).key).toBe('P0');
    expect(deriveSeverity({ labels: [123] }).key).toBe('Unprioritized');
  });
});

describe('relativeTime', () => {
  it('returns empty string for falsy input', () => {
    expect(relativeTime(undefined)).toBe('');
    expect(relativeTime(null)).toBe('');
    expect(relativeTime('')).toBe('');
    expect(relativeTime(0)).toBe('');
  });

  it('returns a humanized distance for a valid date', () => {
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const out = relativeTime(past);
    expect(out).toMatch(/ago/);
    expect(out.length).toBeGreaterThan(0);
  });

  it('returns empty string for an invalid date (catch branch)', () => {
    expect(relativeTime('not-a-real-date')).toBe('');
  });
});

describe('sortInbox', () => {
  it('orders by severity rank then recency, without mutating input', () => {
    const items = [
      { id: 'a', labels: ['low'], created_at: '2024-01-01T00:00:00Z' },
      { id: 'b', labels: ['critical'], created_at: '2024-01-01T00:00:00Z' },
      { id: 'c', labels: ['high'], created_at: '2024-01-01T00:00:00Z' },
    ];
    const original = [...items];
    const sorted = sortInbox(items);
    expect(sorted.map((i) => i.id)).toEqual(['b', 'c', 'a']);
    expect(items).toEqual(original);
  });

  it('breaks ties within same severity by newest created_at first', () => {
    const items = [
      { id: 'older', labels: ['critical'], created_at: '2024-01-01T00:00:00Z' },
      { id: 'newer', labels: ['critical'], created_at: '2024-06-01T00:00:00Z' },
    ];
    expect(sortInbox(items).map((i) => i.id)).toEqual(['newer', 'older']);
  });

  it('treats missing created_at as epoch 0', () => {
    const items = [
      { id: 'withDate', labels: ['critical'], created_at: '2024-06-01T00:00:00Z' },
      { id: 'noDate', labels: ['critical'] },
    ];
    expect(sortInbox(items).map((i) => i.id)).toEqual(['withDate', 'noDate']);
  });
});

describe('githubAvatarUrl', () => {
  it('returns null for empty / falsy values', () => {
    expect(githubAvatarUrl('')).toBeNull();
    expect(githubAvatarUrl(undefined)).toBeNull();
    expect(githubAvatarUrl(null)).toBeNull();
    expect(githubAvatarUrl('   ')).toBeNull();
  });

  it('returns null for values containing spaces or commas', () => {
    expect(githubAvatarUrl('Mruthula, Dominic')).toBeNull();
    expect(githubAvatarUrl('two words')).toBeNull();
  });

  it('builds an encoded avatar url for a plausible single handle', () => {
    expect(githubAvatarUrl('octocat')).toBe('https://github.com/octocat.png?size=64');
  });

  it('strips a leading @ and trims', () => {
    expect(githubAvatarUrl('  @octocat ')).toBe('https://github.com/octocat.png?size=64');
  });

  it('encodes special characters in the handle', () => {
    expect(githubAvatarUrl('a%b')).toBe('https://github.com/a%25b.png?size=64');
  });
});

describe('initials', () => {
  it('returns ? for empty / falsy names', () => {
    expect(initials('')).toBe('?');
    expect(initials(undefined)).toBe('?');
    expect(initials(null)).toBe('?');
    expect(initials('   ')).toBe('?');
  });

  it('uses the first letter for a single-word name', () => {
    expect(initials('octocat')).toBe('O');
  });

  it('uses first letters of first two words', () => {
    expect(initials('Dominic Aziro')).toBe('DA');
  });

  it('splits on spaces, underscores, slashes and hyphens', () => {
    expect(initials('jane_doe')).toBe('JD');
    expect(initials('a/b')).toBe('AB');
    expect(initials('foo-bar')).toBe('FB');
  });
});

describe('inboxOwner', () => {
  it('prefers assignee, then author, then empty', () => {
    expect(inboxOwner({ assignee: 'a', author: 'b' })).toBe('a');
    expect(inboxOwner({ author: 'b' })).toBe('b');
    expect(inboxOwner({})).toBe('');
    expect(inboxOwner(undefined)).toBe('');
    expect(inboxOwner(null)).toBe('');
  });
});

describe('findingTone', () => {
  it('maps known finding severities', () => {
    expect(findingTone('critical')).toBe(findingSeverityTone.critical);
    expect(findingTone('error')).toBe(findingSeverityTone.error);
    expect(findingTone('warning')).toBe(findingSeverityTone.warning);
    expect(findingTone('info')).toBe(findingSeverityTone.info);
    expect(findingTone('note')).toBe(findingSeverityTone.note);
  });

  it('is case-insensitive', () => {
    expect(findingTone('CRITICAL')).toBe(findingSeverityTone.critical);
  });

  it('falls back to note for unknown / missing severity', () => {
    expect(findingTone('whatever')).toBe(findingSeverityTone.note);
    expect(findingTone(undefined)).toBe(findingSeverityTone.note);
    expect(findingTone(null)).toBe(findingSeverityTone.note);
    expect(findingTone('')).toBe(findingSeverityTone.note);
  });
});

describe('filterInbox', () => {
  const items = [
    {
      id: 1,
      item_type: 'pull_request',
      repo_full_name: 'org/web',
      status: 'completed',
      labels: ['critical'],
      title: 'Fix login',
      author: 'octocat',
    },
    {
      id: 2,
      item_type: 'issue',
      repo_full_name: 'org/api',
      status: 'new',
      labels: ['low'],
      title: 'Docs typo',
      assignee: 'jane',
    },
    {
      id: 3,
      item_type: 'incident',
      labels: [],
      title: 'Outage report',
    },
  ];

  it('returns all items with empty / default filters', () => {
    expect(filterInbox(items).map((i) => i.id)).toEqual([1, 2, 3]);
    expect(filterInbox(items, {}).map((i) => i.id)).toEqual([1, 2, 3]);
  });

  it('returns empty array for null / undefined items', () => {
    expect(filterInbox(null)).toEqual([]);
    expect(filterInbox(undefined)).toEqual([]);
  });

  it('filters by item type (and ignores "all")', () => {
    expect(filterInbox(items, { type: 'issue' }).map((i) => i.id)).toEqual([2]);
    expect(filterInbox(items, { type: 'all' }).map((i) => i.id)).toEqual([1, 2, 3]);
  });

  it('filters by repos set (defaulting missing repo to "Other")', () => {
    expect(filterInbox(items, { repos: new Set(['org/api']) }).map((i) => i.id)).toEqual([2]);
    expect(filterInbox(items, { repos: new Set(['Other']) }).map((i) => i.id)).toEqual([3]);
    expect(filterInbox(items, { repos: new Set() }).map((i) => i.id)).toEqual([1, 2, 3]);
  });

  it('filters by statuses set (defaulting missing status to "new")', () => {
    expect(filterInbox(items, { statuses: new Set(['new']) }).map((i) => i.id)).toEqual([2, 3]);
    expect(filterInbox(items, { statuses: new Set(['completed']) }).map((i) => i.id)).toEqual([1]);
  });

  it('filters by severities set', () => {
    expect(filterInbox(items, { severities: new Set(['P0']) }).map((i) => i.id)).toEqual([1]);
    expect(filterInbox(items, { severities: new Set(['Unprioritized']) }).map((i) => i.id)).toEqual([
      3,
    ]);
  });

  it('filters by free-text query across title, repo and owner', () => {
    expect(filterInbox(items, { q: 'login' }).map((i) => i.id)).toEqual([1]);
    expect(filterInbox(items, { q: 'org/api' }).map((i) => i.id)).toEqual([2]);
    expect(filterInbox(items, { q: 'jane' }).map((i) => i.id)).toEqual([2]);
    expect(filterInbox(items, { q: 'nomatch' })).toEqual([]);
  });

  it('treats whitespace-only query as no filter', () => {
    expect(filterInbox(items, { q: '   ' }).map((i) => i.id)).toEqual([1, 2, 3]);
  });

  it('combines multiple filters', () => {
    const out = filterInbox(items, {
      type: 'pull_request',
      statuses: new Set(['completed']),
      severities: new Set(['P0']),
      q: 'fix',
    });
    expect(out.map((i) => i.id)).toEqual([1]);
  });
});

describe('groupByRepo', () => {
  const items = [
    { id: 1, repo_full_name: 'org/web', labels: ['critical'], created_at: '2024-01-02T00:00:00Z' },
    { id: 2, repo_full_name: 'org/web', labels: ['low'], created_at: '2024-01-01T00:00:00Z' },
    { id: 3, repo_full_name: 'org/api', labels: ['high'], created_at: '2024-01-03T00:00:00Z' },
    { id: 4, labels: [], created_at: '2024-01-04T00:00:00Z' },
  ];

  it('returns empty array for null / undefined items', () => {
    expect(groupByRepo(null)).toEqual([]);
    expect(groupByRepo(undefined)).toEqual([]);
  });

  it('groups items into repo lanes and sorts items within a lane', () => {
    const lanes = groupByRepo(items);
    const web = lanes.find((l) => l.repo === 'org/web');
    expect(web.items.map((i) => i.id)).toEqual([1, 2]);
    expect(lanes.find((l) => l.repo === 'Other')).toBeTruthy();
  });

  it('orders lanes by connection order first', () => {
    const connections = [{ repo_full_name: 'org/api' }, { repo_full_name: 'org/web' }];
    const lanes = groupByRepo(items, connections);
    expect(lanes.slice(0, 2).map((l) => l.repo)).toEqual(['org/api', 'org/web']);
    expect(lanes[lanes.length - 1].repo).toBe('Other');
  });

  it('falls back to lane size ordering when connections are equal/absent', () => {
    const lanes = groupByRepo(items);
    expect(lanes[0].repo).toBe('org/web');
  });

  it('defaults missing connections argument', () => {
    expect(() => groupByRepo(items)).not.toThrow();
    expect(groupByRepo(items).length).toBe(3);
  });
});
