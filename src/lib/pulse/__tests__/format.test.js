import { describe, expect, it } from 'vitest';

import {
  deriveSeverity,
  relativeTime,
  sortInbox,
  githubAvatarUrl,
  initials,
  inboxOwner,
  findingTone,
  filterInbox,
  groupByRepo,
  findingSeverityTone,
  severityTone,
} from '../format';

describe('deriveSeverity', () => {
  it.each([
    [['critical'], 'P0'],
    [['outage'], 'P0'],
    [['P1', 'extra'], 'P1'],
    [['urgent'], 'P1'],
    [['bug'], 'P2'],
    [['low'], 'P3'],
    [['chore'], 'P3'],
    [['random'], 'Unprioritized'],
  ])('labels %j as %s', (labels, key) => {
    expect(deriveSeverity({ labels }).key).toBe(key);
  });

  it('handles missing labels safely', () => {
    expect(deriveSeverity(undefined).key).toBe('Unprioritized');
    expect(deriveSeverity({}).key).toBe('Unprioritized');
  });

  it('carries the correct tone', () => {
    expect(deriveSeverity({ labels: ['p0'] }).tone).toBe(severityTone.P0);
  });
});

describe('relativeTime', () => {
  it('returns empty string for falsy', () => {
    expect(relativeTime(null)).toBe('');
    expect(relativeTime('')).toBe('');
  });
  it('formats a valid date', () => {
    const out = relativeTime(new Date(Date.now() - 60 * 1000).toISOString());
    expect(out).toContain('ago');
  });
  it('returns empty string for invalid date', () => {
    expect(relativeTime('not-a-date')).toBe('');
  });
});

describe('sortInbox', () => {
  it('orders by severity rank then recency, without mutating input', () => {
    const items = [
      { id: 'a', labels: ['low'], created_at: '2024-01-01' }, // P3
      { id: 'b', labels: ['critical'], created_at: '2024-01-01' }, // P0
      { id: 'c', labels: ['critical'], created_at: '2024-02-01' }, // P0 newer
    ];
    const sorted = sortInbox(items);
    expect(sorted.map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(items[0].id).toBe('a'); // original untouched
  });

  it('handles missing created_at', () => {
    const items = [
      { id: 'x', labels: [] },
      { id: 'y', labels: [] },
    ];
    const sorted = sortInbox(items);
    expect(sorted).toHaveLength(2);
  });
});

describe('githubAvatarUrl', () => {
  it('builds url for a clean handle and strips leading @', () => {
    expect(githubAvatarUrl('@octocat')).toBe('https://github.com/octocat.png?size=64');
  });
  it('returns null for empty or multi-handle strings', () => {
    expect(githubAvatarUrl('')).toBeNull();
    expect(githubAvatarUrl(null)).toBeNull();
    expect(githubAvatarUrl('Mruthula, Dominic')).toBeNull();
    expect(githubAvatarUrl('two words')).toBeNull();
  });
});

describe('initials', () => {
  it.each([
    ['John Doe', 'JD'],
    ['single', 'S'],
    ['under_score', 'US'],
    ['', '?'],
    [null, '?'],
  ])('initials(%s) = %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});

describe('inboxOwner', () => {
  it('prefers assignee, then author, else empty', () => {
    expect(inboxOwner({ assignee: 'a', author: 'b' })).toBe('a');
    expect(inboxOwner({ author: 'b' })).toBe('b');
    expect(inboxOwner({})).toBe('');
    expect(inboxOwner(null)).toBe('');
  });
});

describe('findingTone', () => {
  it('maps known severities and falls back to note', () => {
    expect(findingTone('critical')).toBe(findingSeverityTone.critical);
    expect(findingTone('WARNING')).toBe(findingSeverityTone.warning);
    expect(findingTone('unknown')).toBe(findingSeverityTone.note);
    expect(findingTone(null)).toBe(findingSeverityTone.note);
  });
});

describe('filterInbox', () => {
  const items = [
    {
      title: 'Fix bug',
      item_type: 'issue',
      repo_full_name: 'org/repo1',
      status: 'new',
      labels: ['bug'],
      author: 'alice',
    },
    {
      title: 'Add feature',
      item_type: 'pull_request',
      repo_full_name: 'org/repo2',
      status: 'completed',
      labels: ['p0'],
      author: 'bob',
    },
  ];

  it('returns all with empty filters', () => {
    expect(filterInbox(items)).toHaveLength(2);
    expect(filterInbox(null)).toEqual([]);
  });

  it('filters by type (ignores all)', () => {
    expect(filterInbox(items, { type: 'all' })).toHaveLength(2);
    expect(filterInbox(items, { type: 'issue' })).toHaveLength(1);
  });

  it('filters by repos set, with Other fallback', () => {
    expect(filterInbox(items, { repos: new Set(['org/repo1']) })).toHaveLength(1);
    const noRepo = [{ title: 'x', labels: [] }];
    expect(filterInbox(noRepo, { repos: new Set(['Other']) })).toHaveLength(1);
  });

  it('filters by statuses set with new fallback', () => {
    expect(filterInbox(items, { statuses: new Set(['completed']) })).toHaveLength(1);
    const noStatus = [{ title: 'x', labels: [] }];
    expect(filterInbox(noStatus, { statuses: new Set(['new']) })).toHaveLength(1);
  });

  it('filters by severities set', () => {
    expect(filterInbox(items, { severities: new Set(['P0']) })).toHaveLength(1);
  });

  it('filters by free-text query against title/repo/owner', () => {
    expect(filterInbox(items, { q: 'feature' })).toHaveLength(1);
    expect(filterInbox(items, { q: 'alice' })).toHaveLength(1);
    expect(filterInbox(items, { q: 'nomatch' })).toHaveLength(0);
  });
});

describe('groupByRepo', () => {
  it('groups items into repo lanes, sorted by connection order then size', () => {
    const items = [
      { repo_full_name: 'org/a', labels: [], created_at: '2024-01-01' },
      { repo_full_name: 'org/b', labels: [], created_at: '2024-01-01' },
      { repo_full_name: 'org/b', labels: [], created_at: '2024-01-02' },
      { labels: [] }, // -> Other
    ];
    const connections = [{ repo_full_name: 'org/a' }];
    const lanes = groupByRepo(items, connections);
    expect(lanes[0].repo).toBe('org/a'); // connection order wins
    const repos = lanes.map((l) => l.repo);
    expect(repos).toContain('Other');
    // org/b has 2 items vs Other 1 -> org/b before Other
    expect(repos.indexOf('org/b')).toBeLessThan(repos.indexOf('Other'));
  });

  it('handles empty/missing inputs', () => {
    expect(groupByRepo(null)).toEqual([]);
    expect(groupByRepo([], [])).toEqual([]);
  });
});
