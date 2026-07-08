import { describe, expect, it } from 'vitest';

import {
  createConversationId,
  formatProviderLabel,
  normalizeDatabaseOptions,
  normalizeModelSections,
  normalizeToolCategories,
} from '../dashboard-data';

describe('dashboard-data utils', () => {
  it('formats provider labels safely', () => {
    expect(formatProviderLabel('open_ai-provider')).toBe('Open Ai Provider');
    expect(formatProviderLabel('')).toBe('Unknown Provider');
    expect(formatProviderLabel(null)).toBe('Unknown Provider');
  });

  it('normalizes model sections with deduped provider models', () => {
    const raw = {
      alpha: [
        { provider: 'open_ai', models: ['gpt-4', 'gpt-4'] },
        { provider: 'open_ai', models: ['gpt-3.5'] },
      ],
      beta: [{ provider: 'anthropic', models: ['claude-3'] }],
      gamma: 'invalid',
    };

    expect(normalizeModelSections(raw)).toEqual([
      {
        provider: 'open_ai',
        providerLabel: 'Open Ai',
        models: ['gpt-4', 'gpt-3.5'],
      },
      {
        provider: 'anthropic',
        providerLabel: 'Anthropic',
        models: ['claude-3'],
      },
    ]);
  });

  it('normalizes tool categories and filters invalid tools', () => {
    const raw = {
      web_tools: [{ name: 'web_search', description: 'Find pages' }, { name: '  ' }],
      empty: [],
      bad: 'invalid',
    };

    expect(normalizeToolCategories(raw)).toEqual([
      {
        category: 'web_tools',
        categoryLabel: 'Web Tools',
        tools: [{ value: 'web_search', label: 'Web Search', description: 'Find pages' }],
      },
    ]);
  });

  it('normalizes database options', () => {
    const raw = [
      { id: 'db-1', name: ' Primary DB ', collections: [{ id: 'col-1' }] },
      { name: 'Fallback DB' },
      { id: 'x' },
    ];
    expect(normalizeDatabaseOptions(raw)).toEqual([
      { id: 'db-1', name: 'Primary DB', collections: [{ id: 'col-1' }] },
      { id: 'Fallback DB', name: 'Fallback DB', collections: [] },
    ]);
    expect(normalizeDatabaseOptions(null)).toEqual([]);
  });

  it('creates valid UUID conversation ids (crypto.randomUUID when available, UUID fallback otherwise)', () => {
    const originalCrypto = globalThis.crypto;
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    Object.defineProperty(globalThis, 'crypto', {
      value: { randomUUID: () => 'uuid-1' },
      configurable: true,
    });
    expect(createConversationId()).toBe('uuid-1');

    // Without crypto.randomUUID (e.g. non-secure HTTP host) it must still return a
    // valid UUID — never the old `conv_…` format the DB's uuid column rejects.
    Object.defineProperty(globalThis, 'crypto', {
      value: undefined,
      configurable: true,
    });
    const fallback = createConversationId();
    expect(fallback).toMatch(UUID_RE);

    Object.defineProperty(globalThis, 'crypto', {
      value: originalCrypto,
      configurable: true,
    });
  });
});
