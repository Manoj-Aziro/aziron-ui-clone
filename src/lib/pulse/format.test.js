import { describe, expect, it } from 'vitest';

import { filterInbox, groupByRepo } from '@/lib/pulse/format';

describe('groupByRepo', () => {
  it('keeps linked repositories as lanes even when they have no inbox items', () => {
    const groups = groupByRepo(
      [
        {
          id: 'item-1',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          title: 'Support context listing',
          item_type: 'pull_request',
          status: 'new',
          created_at: '2026-06-17T08:00:00Z',
        },
      ],
      [
        { repo_full_name: 'MsysTechnologiesllc/Aziron' },
        { repo_full_name: 'MsysTechnologiesllc/aziron-ui' },
        { repo_full_name: 'MsysTechnologiesllc/frr' },
      ]
    );

    expect(groups.map((group) => group.repo)).toEqual([
      'MsysTechnologiesllc/Aziron',
      'MsysTechnologiesllc/aziron-ui',
      'MsysTechnologiesllc/frr',
    ]);
    expect(groups.map((group) => group.items.length)).toEqual([0, 1, 0]);
  });

  it('keeps explicitly requested repositories as empty lanes', () => {
    const groups = groupByRepo(
      [
        {
          id: 'item-1',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          title: 'Support context listing',
          item_type: 'pull_request',
          status: 'new',
          created_at: '2026-06-17T08:00:00Z',
        },
      ],
      [],
      ['MsysTechnologiesllc/aziron-ui', 'MsysTechnologiesllc/Aziron', 'MsysTechnologiesllc/frr']
    );

    expect(groups.map((group) => group.repo)).toEqual([
      'MsysTechnologiesllc/aziron-ui',
      'MsysTechnologiesllc/Aziron',
      'MsysTechnologiesllc/frr',
    ]);
    expect(groups.map((group) => group.items.length)).toEqual([1, 0, 0]);
  });
});

describe('filterInbox', () => {
  it('matches repo filters case-insensitively', () => {
    const items = [
      {
        id: 'item-1',
        repo_full_name: 'MsysTechnologiesllc/aziron-ui',
        title: 'Support context listing',
        item_type: 'pull_request',
        status: 'new',
        created_at: '2026-06-17T08:00:00Z',
      },
    ];

    expect(
      filterInbox(items, {
        type: 'all',
        repos: new Set(['MsysTechnologiesllc/AZIRON-UI']),
        statuses: new Set(),
        severities: new Set(),
        q: '',
      })
    ).toHaveLength(1);
  });
});
