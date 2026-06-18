import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readJson, writeJson, clearJson } from '@/utils/mockJsonApi';
import insurerDefault from '@/data/insurer-default.json';

const STORAGE_PREFIX = 'mock_json_';

describe('mockJsonApi', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    window.localStorage.clear();
  });

  // Helper: advance the internal delay() timer so the awaited promise resolves.
  async function flush(promise) {
    await vi.advanceTimersByTimeAsync(1000);
    return promise;
  }

  describe('readJson', () => {
    it('returns a deep copy of the default JSON when nothing is stored', async () => {
      const promise = readJson('insurer-default');
      const result = await flush(promise);

      expect(result).toEqual(insurerDefault);
      // Must be a deep copy, not the same reference.
      expect(result).not.toBe(insurerDefault);
    });

    it('returns persisted localStorage data over the default when present', async () => {
      const custom = { custom: true, value: 42 };
      window.localStorage.setItem(
        `${STORAGE_PREFIX}insurer-default`,
        JSON.stringify(custom),
      );

      const result = await flush(readJson('insurer-default'));
      expect(result).toEqual(custom);
    });

    it('resolves keys that use the object shorthand (documents, employees)', async () => {
      const docs = await flush(readJson('documents'));
      const emps = await flush(readJson('employees'));
      expect(docs).toBeDefined();
      expect(emps).toBeDefined();
    });

    it('throws when no default JSON exists for the path', async () => {
      const promise = readJson('does-not-exist');
      // Attach a catch handler before advancing timers to avoid unhandled rejection.
      const expectation = expect(promise).rejects.toThrow(
        'No default JSON found for path: does-not-exist',
      );
      await vi.advanceTimersByTimeAsync(1000);
      await expectation;
    });
  });

  describe('writeJson', () => {
    it('persists data to localStorage and returns a shallow clone', async () => {
      const data = { name: 'acme', items: [1, 2, 3] };
      const result = await flush(writeJson('insurer-default', data));

      expect(result).toEqual(data);
      expect(result).not.toBe(data);

      const raw = window.localStorage.getItem(`${STORAGE_PREFIX}insurer-default`);
      expect(JSON.parse(raw)).toEqual(data);
    });

    it('makes a subsequent readJson return the written data', async () => {
      const data = { written: 'yes', n: 7 };
      await flush(writeJson('premium-slabs', data));
      const read = await flush(readJson('premium-slabs'));
      expect(read).toEqual(data);
    });
  });

  describe('clearJson', () => {
    it('removes persisted data so readJson falls back to default', async () => {
      const custom = { temp: true };
      await flush(writeJson('documents', custom));

      // Confirm it was stored.
      expect(
        window.localStorage.getItem(`${STORAGE_PREFIX}documents`),
      ).not.toBeNull();

      clearJson('documents');

      expect(
        window.localStorage.getItem(`${STORAGE_PREFIX}documents`),
      ).toBeNull();

      // Falls back to the default file now.
      const read = await flush(readJson('documents'));
      expect(read).toBeDefined();
    });

    it('is a no-op when there is nothing to clear', () => {
      expect(() => clearJson('never-stored')).not.toThrow();
      expect(
        window.localStorage.getItem(`${STORAGE_PREFIX}never-stored`),
      ).toBeNull();
    });
  });
});
