import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

// ─────────────────────────────────────────────────────────────────────────────
// Minimal in-memory IndexedDB mock.
// projectFileStorage.js talks to the raw `indexedDB` global (request/event model),
// so we stub just enough of that surface to drive every code path.
// ─────────────────────────────────────────────────────────────────────────────

let requestsShouldFail = false;

function makeRequest(resultFactory) {
  const req = { onsuccess: null, onerror: null, result: undefined, error: null };
  queueMicrotask(() => {
    if (requestsShouldFail) {
      req.error = new Error('request-failed');
      req.onerror?.({ target: req });
      return;
    }
    try {
      req.result = resultFactory();
      req.onsuccess?.({ target: req });
    } catch (e) {
      req.error = e;
      req.onerror?.({ target: req });
    }
  });
  return req;
}

function makeStore(records, indexName) {
  return {
    put: vi.fn((rec) => {
      records.set(rec.id, rec);
      return makeRequest(() => undefined);
    }),
    get: vi.fn((id) => makeRequest(() => records.get(id))),
    delete: vi.fn((id) => {
      records.delete(id);
      return makeRequest(() => undefined);
    }),
    clear: vi.fn(() => {
      records.clear();
      return makeRequest(() => undefined);
    }),
    index: vi.fn(() => ({
      getAll: (projectId) =>
        makeRequest(() => [...records.values()].filter((r) => r.projectId === projectId)),
    })),
    indexNames: { contains: () => Boolean(indexName) },
    createIndex: vi.fn(),
  };
}

function makeTransaction(store, { fail = false } = {}) {
  const tx = {
    objectStore: vi.fn(() => store),
    oncomplete: null,
    onerror: null,
    error: fail || requestsShouldFail ? new Error('tx-failed') : null,
  };
  queueMicrotask(() => {
    if (fail || requestsShouldFail) tx.onerror?.();
    else tx.oncomplete?.();
  });
  return tx;
}

function makeDB(records, { txFail = false } = {}) {
  return {
    objectStoreNames: { contains: () => true },
    createObjectStore: vi.fn(() => makeStore(records)),
    transaction: vi.fn(() => makeTransaction(makeStore(records), { fail: txFail })),
  };
}

let storeRecords;
let openShouldError = false;
let txFail = false;

function installIndexedDB() {
  storeRecords = new Map();
  openShouldError = false;
  txFail = false;
  requestsShouldFail = false;

  const indexedDBMock = {
    open: vi.fn(() => {
      const req = {
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        result: null,
        error: null,
      };
      queueMicrotask(() => {
        if (openShouldError) {
          req.error = new Error('open-failed');
          req.onerror?.();
          return;
        }
        // simulate upgrade for branch coverage of onupgradeneeded
        const upgradeStore = makeStore(storeRecords, null);
        const upgradeDB = {
          objectStoreNames: { contains: () => false },
          createObjectStore: vi.fn(() => upgradeStore),
        };
        req.result = makeDB(storeRecords, { txFail });
        req.onupgradeneeded?.({
          target: {
            result: upgradeDB,
            transaction: { objectStore: () => upgradeStore },
          },
          oldVersion: 0,
        });
        req.onsuccess?.({ target: req });
      });
      return req;
    }),
  };
  vi.stubGlobal('indexedDB', indexedDBMock);
}

describe('projectFileStorage', () => {
  let mod;

  beforeEach(async () => {
    vi.resetModules();
    installIndexedDB();
    mod = await import('../projectFileStorage');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const fakeFile = (name = 'doc.pdf') => ({
    name,
    type: 'application/pdf',
    size: 1024,
  });

  it('saveFileToStorage persists a record with defaulted meta', async () => {
    await mod.saveFileToStorage('id1', fakeFile());
    expect(storeRecords.get('id1')).toMatchObject({
      id: 'id1',
      fileName: 'doc.pdf',
      fileType: 'application/pdf',
      size: 1024,
      projectId: null,
      documentType: null,
      savedDocId: null,
      extractionStatus: null,
    });
  });

  it('saveFileToStorage stores supplied meta', async () => {
    await mod.saveFileToStorage('id2', fakeFile(), {
      projectId: 'proj-1',
      documentType: 'invoice',
      savedDocId: 'doc-9',
      extractionStatus: 'done',
    });
    expect(storeRecords.get('id2')).toMatchObject({
      projectId: 'proj-1',
      documentType: 'invoice',
      savedDocId: 'doc-9',
      extractionStatus: 'done',
    });
  });

  it('getFileFromStorage returns the stored record or null', async () => {
    await mod.saveFileToStorage('id3', fakeFile('a.png'));
    const rec = await mod.getFileFromStorage('id3');
    expect(rec.fileName).toBe('a.png');

    const missing = await mod.getFileFromStorage('nope');
    expect(missing).toBeNull();
  });

  it('getFileUrl creates an object URL for an existing record', async () => {
    const createObjectURL = vi.fn(() => 'blob:fake-url');
    vi.stubGlobal('URL', { createObjectURL });
    await mod.saveFileToStorage('id4', fakeFile());
    const url = await mod.getFileUrl('id4');
    expect(url).toBe('blob:fake-url');
    expect(createObjectURL).toHaveBeenCalled();
  });

  it('getFileUrl returns null when record absent', async () => {
    const url = await mod.getFileUrl('missing');
    expect(url).toBeNull();
  });

  it('deleteFileFromStorage removes the record', async () => {
    await mod.saveFileToStorage('id5', fakeFile());
    expect(storeRecords.has('id5')).toBe(true);
    await mod.deleteFileFromStorage('id5');
    expect(storeRecords.has('id5')).toBe(false);
  });

  it('clearAllFiles wipes the store', async () => {
    await mod.saveFileToStorage('id6', fakeFile());
    await mod.saveFileToStorage('id7', fakeFile());
    await mod.clearAllFiles();
    expect(storeRecords.size).toBe(0);
  });

  it('updateFileRecord merges updates into an existing record', async () => {
    await mod.saveFileToStorage('id8', fakeFile(), { projectId: 'p1' });
    await mod.updateFileRecord('id8', { extractionStatus: 'complete', savedDocId: 'srv-1' });
    expect(storeRecords.get('id8')).toMatchObject({
      projectId: 'p1',
      extractionStatus: 'complete',
      savedDocId: 'srv-1',
    });
  });

  it('updateFileRecord is a no-op for a missing record', async () => {
    await mod.updateFileRecord('ghost', { extractionStatus: 'x' });
    expect(storeRecords.has('ghost')).toBe(false);
  });

  it('getFilesForProject returns records filtered by projectId', async () => {
    await mod.saveFileToStorage('a', fakeFile(), { projectId: 'pX' });
    await mod.saveFileToStorage('b', fakeFile(), { projectId: 'pX' });
    await mod.saveFileToStorage('c', fakeFile(), { projectId: 'pY' });
    const files = await mod.getFilesForProject('pX');
    expect(files).toHaveLength(2);
    expect(files.every((f) => f.projectId === 'pX')).toBe(true);
  });

  it('drives transaction/request error callbacks', async () => {
    // DB opens fine, but every transaction + request fires its error handler.
    await mod.saveFileToStorage('seed', fakeFile(), { projectId: 'pX' });
    requestsShouldFail = true;

    // These return the inner Promise directly, so the tx.onerror reject surfaces.
    await expect(mod.saveFileToStorage('x', fakeFile())).rejects.toThrow();
    await expect(mod.getFileFromStorage('x')).rejects.toThrow();
    await expect(mod.deleteFileFromStorage('x')).rejects.toThrow();
    await expect(mod.clearAllFiles()).rejects.toThrow();

    await expect(mod.getFilesForProject('pX')).rejects.toThrow();

    // updateFileRecord awaits the inner Promise inside a try/catch, so its
    // rejection is swallowed and it resolves to undefined.
    await expect(mod.updateFileRecord('seed', { a: 1 })).resolves.toBeUndefined();
  });

  it('swallows open() failure on save (non-fatal) and returns null from getters', async () => {
    vi.resetModules();
    installIndexedDB();
    openShouldError = true;
    const mod2 = await import('../projectFileStorage');

    // saveFileToStorage swallows the error (resolves to undefined)
    await expect(mod2.saveFileToStorage('z', fakeFile())).resolves.toBeUndefined();
    await expect(mod2.getFileFromStorage('z')).resolves.toBeNull();
    await expect(mod2.getFilesForProject('p')).resolves.toEqual([]);
    await expect(mod2.deleteFileFromStorage('z')).resolves.toBeUndefined();
    await expect(mod2.clearAllFiles()).resolves.toBeUndefined();
    await expect(mod2.updateFileRecord('z', {})).resolves.toBeUndefined();
  });
});
