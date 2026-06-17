import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AGENT_UPLOADS_DB_NAME, AGENT_UPLOADS_STORE } from '@/constants';
import {
  saveAgentUpload,
  updateAgentUpload,
  getAgentUploads,
  removeAgentUpload,
  clearAgentUploads,
  __resetAgentUploadsDBForTesting,
} from '../agentUploadStorage';

/**
 * Minimal in-memory IndexedDB fake.
 *
 * It supports exactly the surface area the source uses:
 *   indexedDB.open -> onupgradeneeded / onsuccess / onerror
 *   db.objectStoreNames.contains, db.createObjectStore
 *   db.transaction -> oncomplete / onerror
 *   tx.objectStore -> put / get / delete / index
 *   index.getAll
 *
 * Request-style async results are delivered on the microtask queue so the
 * source's onsuccess / oncomplete handlers fire after they are attached.
 */
function createFakeIndexedDB() {
  // Backing store: Map<fileId, record>
  const data = new Map();

  // Toggles to force error branches.
  const fail = {
    open: false,
    tx: false, // transaction-level error (oncomplete -> onerror)
    get: false, // getReq.onerror
    getAll: false, // index.getAll req.onerror
  };

  function makeRequest(resultFn, errorFlag) {
    const req = { onsuccess: null, onerror: null, result: undefined, error: null };
    queueMicrotask(() => {
      if (errorFlag) {
        req.error = new Error('request failed');
        if (req.onerror) req.onerror({ target: req });
      } else {
        req.result = resultFn();
        if (req.onsuccess) req.onsuccess({ target: req });
      }
    });
    return req;
  }

  function makeIndex() {
    return {
      getAll: (agentId) =>
        makeRequest(() => {
          const out = [];
          for (const rec of data.values()) {
            if (rec.agentId === agentId) out.push(rec);
          }
          return out;
        }, fail.getAll),
    };
  }

  function makeObjectStore() {
    return {
      put: (record) => {
        data.set(record.fileId, record);
        return makeRequest(() => undefined, false);
      },
      get: (fileId) => makeRequest(() => data.get(fileId), fail.get),
      delete: (fileId) => {
        data.delete(fileId);
        return makeRequest(() => undefined, false);
      },
      createIndex: vi.fn(),
      index: () => makeIndex(),
    };
  }

  function makeTransaction() {
    const tx = {
      oncomplete: null,
      onerror: null,
      error: null,
      objectStore: () => makeObjectStore(),
    };
    queueMicrotask(() => {
      if (fail.tx) {
        tx.error = new Error('tx failed');
        if (tx.onerror) tx.onerror({ target: tx });
      } else if (tx.oncomplete) {
        tx.oncomplete({ target: tx });
      }
    });
    return tx;
  }

  const storeNames = new Set();
  const db = {
    objectStoreNames: {
      contains: (name) => storeNames.has(name),
    },
    createObjectStore: (name) => {
      storeNames.add(name);
      return makeObjectStore();
    },
    transaction: () => makeTransaction(),
  };

  const indexedDB = {
    open: () => {
      const req = {
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        result: db,
        error: null,
      };
      queueMicrotask(() => {
        if (fail.open) {
          req.error = new Error('open failed');
          if (req.onerror) req.onerror({ target: req });
          return;
        }
        // Simulate first-time upgrade.
        if (req.onupgradeneeded) req.onupgradeneeded({ target: req });
        if (req.onsuccess) req.onsuccess({ target: req });
      });
      return req;
    },
  };

  return { indexedDB, data, fail, db };
}

describe('agentUploadStorage', () => {
  let fake;

  function makeFile(name = 'doc.pdf', size = 1234, type = 'application/pdf') {
    return { name, size, type };
  }

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    __resetAgentUploadsDBForTesting();
    fake = createFakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.indexedDB);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    __resetAgentUploadsDBForTesting();
  });

  describe('saveAgentUpload', () => {
    it('persists a full record with derived blob/status fields', async () => {
      const file = makeFile('report.pdf', 4096, 'application/pdf');
      await saveAgentUpload('agent-1', 'req-1', file, 0, 'req-1-0-report.pdf');

      const rec = fake.data.get('req-1-0-report.pdf');
      expect(rec).toBeDefined();
      expect(rec).toMatchObject({
        fileId: 'req-1-0-report.pdf',
        agentId: 'agent-1',
        requestId: 'req-1',
        name: 'report.pdf',
        size: 4096,
        type: 'application/pdf',
        status: 'uploading',
        progress: 0,
        fileMetadataId: null,
        error: null,
        preview: null,
        blob: file,
      });
      expect(typeof rec.savedAt).toBe('string');
    });

    it('swallows errors when the transaction fails (non-fatal)', async () => {
      fake.fail.tx = true;
      await expect(
        saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'fid-err')
      ).resolves.toBeUndefined();
    });

    it('swallows errors when opening the DB fails (non-fatal)', async () => {
      fake.fail.open = true;
      await expect(
        saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'fid-open-err')
      ).resolves.toBeUndefined();
    });
  });

  describe('updateAgentUpload', () => {
    it('merges updates into an existing record', async () => {
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'fid-1');
      await updateAgentUpload('fid-1', {
        status: 'completed',
        progress: 100,
        fileMetadataId: 'meta-99',
      });

      const rec = fake.data.get('fid-1');
      expect(rec.status).toBe('completed');
      expect(rec.progress).toBe(100);
      expect(rec.fileMetadataId).toBe('meta-99');
      // Untouched fields preserved.
      expect(rec.agentId).toBe('agent-1');
    });

    it('is a no-op when the record does not exist (no throw)', async () => {
      await expect(
        updateAgentUpload('missing', { status: 'error' })
      ).resolves.toBeUndefined();
      expect(fake.data.has('missing')).toBe(false);
    });

    it('swallows errors when the get request fails (non-fatal)', async () => {
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'fid-2');
      fake.fail.get = true;
      await expect(
        updateAgentUpload('fid-2', { status: 'error' })
      ).resolves.toBeUndefined();
    });

    it('swallows errors when opening the DB fails (non-fatal)', async () => {
      fake.fail.open = true;
      await expect(
        updateAgentUpload('fid-2', { status: 'error' })
      ).resolves.toBeUndefined();
    });
  });

  describe('getAgentUploads', () => {
    it('returns only records for the requested agent', async () => {
      await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'a');
      await saveAgentUpload('agent-1', 'req-1', makeFile('b.pdf'), 1, 'b');
      await saveAgentUpload('agent-2', 'req-2', makeFile('c.pdf'), 0, 'c');

      const result = await getAgentUploads('agent-1');
      expect(result).toHaveLength(2);
      expect(result.map((r) => r.fileId).sort()).toEqual(['a', 'b']);
    });

    it('returns an empty array when there are no matches', async () => {
      const result = await getAgentUploads('nobody');
      expect(result).toEqual([]);
    });

    it('rejects when the getAll request errors (returned promise is not caught)', async () => {
      // The function returns the IDB promise directly, so its rejection is
      // surfaced rather than swallowed by the surrounding try/catch.
      fake.fail.getAll = true;
      await expect(getAgentUploads('agent-1')).rejects.toThrow('request failed');
    });

    it('returns [] when opening the DB fails', async () => {
      fake.fail.open = true;
      const result = await getAgentUploads('agent-1');
      expect(result).toEqual([]);
    });
  });

  describe('removeAgentUpload', () => {
    it('deletes a single record by fileId', async () => {
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'del-me');
      expect(fake.data.has('del-me')).toBe(true);

      await removeAgentUpload('del-me');
      expect(fake.data.has('del-me')).toBe(false);
    });

    it('swallows errors when the transaction fails (non-fatal)', async () => {
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'keep');
      fake.fail.tx = true;
      await expect(removeAgentUpload('keep')).resolves.toBeUndefined();
    });

    it('swallows errors when opening the DB fails (non-fatal)', async () => {
      fake.fail.open = true;
      await expect(removeAgentUpload('whatever')).resolves.toBeUndefined();
    });
  });

  describe('clearAgentUploads', () => {
    it('deletes every record belonging to the agent', async () => {
      await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'a1');
      await saveAgentUpload('agent-1', 'req-1', makeFile('b.pdf'), 1, 'b1');
      await saveAgentUpload('agent-2', 'req-2', makeFile('c.pdf'), 0, 'c1');

      await clearAgentUploads('agent-1');

      expect(fake.data.has('a1')).toBe(false);
      expect(fake.data.has('b1')).toBe(false);
      // Other agent untouched.
      expect(fake.data.has('c1')).toBe(true);
    });

    it('returns early without a readwrite transaction when the agent has no records', async () => {
      const txSpy = vi.spyOn(fake.db, 'transaction');
      await clearAgentUploads('empty-agent');
      // getAgentUploads opens one readonly tx; the early return means no
      // additional readwrite (delete) transaction is opened.
      const calls = txSpy.mock.calls;
      expect(calls.every((c) => c[1] === 'readonly')).toBe(true);
    });

    it('swallows errors when the clearing transaction fails (non-fatal)', async () => {
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'x1');
      fake.fail.tx = true;
      await expect(clearAgentUploads('agent-1')).resolves.toBeUndefined();
    });

    it('swallows errors when the underlying list lookup fails', async () => {
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'y1');
      // getAgentUploads catches getAll errors and returns [], so clear early-returns.
      fake.fail.getAll = true;
      await expect(clearAgentUploads('agent-1')).resolves.toBeUndefined();
    });
  });

  describe('db caching / config', () => {
    it('uses the configured DB name and store via constants', async () => {
      const openSpy = vi.spyOn(fake.indexedDB, 'open');
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'cfg-1');
      expect(openSpy).toHaveBeenCalledWith(AGENT_UPLOADS_DB_NAME, 1);
      expect(AGENT_UPLOADS_STORE).toBe('agentUploads');
    });

    it('reuses the cached db promise across calls (open invoked once)', async () => {
      const openSpy = vi.spyOn(fake.indexedDB, 'open');
      await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'r1');
      await saveAgentUpload('agent-1', 'req-1', makeFile('b.pdf'), 1, 'r2');
      expect(openSpy).toHaveBeenCalledTimes(1);
    });

    it('does not recreate the object store when it already exists on upgrade', async () => {
      // First open creates the store; reset the cached promise but keep storeNames.
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 0, 'first');
      __resetAgentUploadsDBForTesting();
      const createSpy = vi.spyOn(fake.db, 'createObjectStore');
      await saveAgentUpload('agent-1', 'req-1', makeFile(), 1, 'second');
      // Store already in storeNames -> contains() true -> createObjectStore not called.
      expect(createSpy).not.toHaveBeenCalled();
    });
  });
});
