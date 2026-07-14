import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import {
  saveAgentUpload,
  updateAgentUpload,
  getAgentUploads,
  removeAgentUpload,
  clearAgentUploads,
  __resetAgentUploadsDBForTesting,
} from '../agentUploadStorage';

/**
 * Minimal in-memory fake of the raw IndexedDB API surface that the module touches:
 *   indexedDB.open() -> request {onsuccess,onerror,onupgradeneeded}
 *   db.transaction(store, mode) -> tx {objectStore, oncomplete, onerror}
 *   store.put/get/delete  + index('byAgentId').getAll(agentId)
 */
function createFakeIndexedDB() {
  const records = new Map();

  const makeRequestResult = (result) => {
    const req = { onsuccess: null, onerror: null, result };
    queueMicrotask(() => req.onsuccess?.());
    return req;
  };

  const store = {
    put: vi.fn((record) => {
      records.set(record.fileId, record);
      return makeRequestResult(undefined);
    }),
    get: vi.fn((fileId) => makeRequestResult(records.get(fileId))),
    delete: vi.fn((fileId) => {
      records.delete(fileId);
      return makeRequestResult(undefined);
    }),
    index: vi.fn(() => ({
      getAll: vi.fn((agentId) =>
        makeRequestResult([...records.values()].filter((r) => r.agentId === agentId))
      ),
    })),
  };

  const makeTransaction = () => {
    const tx = {
      objectStore: vi.fn(() => store),
      oncomplete: null,
      onerror: null,
      error: null,
    };
    queueMicrotask(() => tx.oncomplete?.());
    return tx;
  };

  const db = {
    objectStoreNames: { contains: vi.fn(() => false) },
    createObjectStore: vi.fn(() => ({ createIndex: vi.fn() })),
    transaction: vi.fn(() => makeTransaction()),
  };

  const indexedDB = {
    open: vi.fn(() => {
      const req = {
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        error: null,
        result: db,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.({ target: { result: db } });
        req.onsuccess?.({ target: { result: db } });
      });
      return req;
    }),
  };

  return { indexedDB, db, store, records };
}

describe('agentUploadStorage', () => {
  let fake;

  beforeEach(() => {
    __resetAgentUploadsDBForTesting();
    fake = createFakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.indexedDB);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  const makeFile = (name, size = 10, type = 'application/pdf') => ({ name, size, type });

  it('saveAgentUpload persists a record with default fields', async () => {
    await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'req-1-0-a.pdf');

    const record = fake.records.get('req-1-0-a.pdf');
    expect(record).toMatchObject({
      fileId: 'req-1-0-a.pdf',
      agentId: 'agent-1',
      requestId: 'req-1',
      name: 'a.pdf',
      size: 10,
      type: 'application/pdf',
      status: 'uploading',
      progress: 0,
      fileMetadataId: null,
      error: null,
      preview: null,
    });
    expect(typeof record.savedAt).toBe('string');
  });

  it('saveAgentUpload swallows errors (non-fatal) when the DB cannot open', async () => {
    fake.indexedDB.open.mockImplementation(() => {
      const req = { onsuccess: null, onerror: null, error: new Error('open failed') };
      queueMicrotask(() => req.onerror?.());
      return req;
    });
    __resetAgentUploadsDBForTesting();

    await expect(
      saveAgentUpload('agent-x', 'req-x', makeFile('x.pdf'), 0, 'fid-x')
    ).resolves.toBeUndefined();
  });

  it('updateAgentUpload merges updates onto an existing record', async () => {
    await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'fid-1');

    await updateAgentUpload('fid-1', { status: 'completed', progress: 100 });

    const record = fake.records.get('fid-1');
    expect(record.status).toBe('completed');
    expect(record.progress).toBe(100);
  });

  it('updateAgentUpload is a no-op when the record does not exist', async () => {
    await expect(updateAgentUpload('missing', { status: 'error' })).resolves.toBeUndefined();
    expect(fake.records.has('missing')).toBe(false);
  });

  it('getAgentUploads returns records filtered by agentId', async () => {
    await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'fid-1');
    await saveAgentUpload('agent-1', 'req-1', makeFile('b.pdf'), 1, 'fid-2');
    await saveAgentUpload('agent-2', 'req-2', makeFile('c.pdf'), 0, 'fid-3');

    const result = await getAgentUploads('agent-1');
    expect(result.map((r) => r.fileId).sort()).toEqual(['fid-1', 'fid-2']);
  });

  it('getAgentUploads returns [] when the DB cannot open', async () => {
    fake.indexedDB.open.mockImplementation(() => {
      const req = { onsuccess: null, onerror: null, error: new Error('boom') };
      queueMicrotask(() => req.onerror?.());
      return req;
    });
    __resetAgentUploadsDBForTesting();

    await expect(getAgentUploads('agent-1')).resolves.toEqual([]);
  });

  it('removeAgentUpload deletes a single record', async () => {
    await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'fid-1');
    expect(fake.records.has('fid-1')).toBe(true);

    await removeAgentUpload('fid-1');
    expect(fake.records.has('fid-1')).toBe(false);
  });

  it('clearAgentUploads deletes every record for an agent', async () => {
    await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'fid-1');
    await saveAgentUpload('agent-1', 'req-1', makeFile('b.pdf'), 1, 'fid-2');

    await clearAgentUploads('agent-1');

    expect(fake.records.has('fid-1')).toBe(false);
    expect(fake.records.has('fid-2')).toBe(false);
  });

  it('clearAgentUploads returns early when there are no records', async () => {
    await expect(clearAgentUploads('empty-agent')).resolves.toBeUndefined();
  });

  it('reuses the same DB promise across calls (open invoked once)', async () => {
    await saveAgentUpload('agent-1', 'req-1', makeFile('a.pdf'), 0, 'fid-1');
    await getAgentUploads('agent-1');
    await removeAgentUpload('fid-1');

    expect(fake.indexedDB.open).toHaveBeenCalledTimes(1);
  });
});
