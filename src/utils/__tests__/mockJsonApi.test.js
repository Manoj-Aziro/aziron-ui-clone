import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { readJson, writeJson, clearJson } from '../mockJsonApi';

// All async fns delay via setTimeout — use fake timers and flush them so the
// promises resolve without waiting the real 1000ms.
const flush = async (promise) => {
  await vi.advanceTimersByTimeAsync(1000);
  return promise;
};

describe('mockJsonApi', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads a known default JSON resource (deep clone)', async () => {
    const p = readJson('documents');
    const data = await flush(p);
    expect(data).toBeDefined();
    // Returned value is a deep clone of the default — mutating it must not affect
    // a subsequent read.
    if (data && typeof data === 'object') {
      const p2 = readJson('documents');
      const data2 = await flush(p2);
      expect(data2).toEqual(data);
      expect(data2).not.toBe(data);
    }
  });

  it('prefers persisted localStorage data over the default', async () => {
    window.localStorage.setItem('mock_json_documents', JSON.stringify({ custom: true }));
    const data = await flush(readJson('documents'));
    expect(data).toEqual({ custom: true });
  });

  it('throws for an unknown path with no default and no stored value', async () => {
    const p = readJson('does-not-exist');
    // Attach the rejection assertion BEFORE advancing timers so the rejection is
    // never observed as unhandled.
    const assertion = expect(p).rejects.toThrow(/No default JSON found/);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it('writes data to localStorage and returns a shallow copy', async () => {
    const payload = { a: 1, b: 'two' };
    const result = await flush(writeJson('my-path', payload));
    expect(result).toEqual(payload);
    expect(result).not.toBe(payload);
    expect(window.localStorage.getItem('mock_json_my-path')).toBe(JSON.stringify(payload));
  });

  it('round-trips write then read', async () => {
    await flush(writeJson('batch-config', { updated: 'yes' }));
    const read = await flush(readJson('batch-config'));
    expect(read).toEqual({ updated: 'yes' });
  });

  it('clears persisted data for a path', async () => {
    await flush(writeJson('employees', { id: 1 }));
    expect(window.localStorage.getItem('mock_json_employees')).not.toBeNull();
    clearJson('employees');
    expect(window.localStorage.getItem('mock_json_employees')).toBeNull();
  });
});
