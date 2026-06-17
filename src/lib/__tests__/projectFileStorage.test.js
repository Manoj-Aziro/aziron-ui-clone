import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Minimal but correct in-memory IndexedDB fake.
 *
 * Supports the surface that src/lib/projectFileStorage.js exercises:
 *  - indexedDB.open(name, version) -> request with onupgradeneeded/onsuccess/onerror
 *  - db.transaction(store, mode) -> tx with oncomplete/onerror + objectStore()
 *  - store.put / get / getAll / delete / clear -> request with onsuccess/onerror
 *  - store.index('byProjectId').getAll(projectId)
 *
 * Each request fires its callbacks asynchronously (microtask) so that the
 * source code has a chance to assign req.onsuccess / tx.oncomplete first,
 * mirroring real IndexedDB semantics.
 */

function makeFakeIndexedDB({ failOpen = false, failRequests = false } = {}) {
  // The persistent data backing all stores: Map<storeName, Map<id, record>>.
  const data = new Map();

  function getStoreData(name) {
    if (!data.has(name)) data.set(name, new Map());
    return data.get(name);
  }

  function makeRequest(executor) {
    const req = { onsuccess: null, onerror: null, result: undefined, error: null };
    queueMicrotask(() => {
      if (failRequests) {
        req.error = new Error('request failed');
        if (req.onerror) req.onerror({ target: req });
        return;
      }
      try {
        req.result = executor();
        if (req.onsuccess) req.onsuccess({ target: req });
      } catch (err) {
        req.error = err;
        if (req.onerror) req.onerror({ target: req });
      }
    });
    return req;
  }

  function makeObjectStore(name) {
    const storeData = getStoreData(name);
    return {
      put: (record) => makeRequest(() => {
        storeData.set(record.id, record);
        return record.id;
      }),
      get: (id) => makeRequest(() => storeData.get(id)),
      getAll: () => makeRequest(() => Array.from(storeData.values())),
      delete: (id) => makeRequest(() => {
        storeData.delete(id);
        return undefined;
      }),
      clear: () => makeRequest(() => {
        storeData.clear();
        return undefined;
      }),
      index: (indexName) => ({
        getAll: (key) =>
          makeRequest(() =>
            Array.from(storeData.values()).filter(
              (r) => r.projectId === key
            )
          ),
        // expose name for assertions if needed
        _name: indexName,
      }),
    };
  }

  function makeTransaction() {
    const tx = { oncomplete: null, onerror: null, error: null };
    let stores = new Map();
    tx.objectStore = (name) => {
      if (!stores.has(name)) stores.set(name, makeObjectStore(name));
      return stores.get(name);
    };
    // Fire oncomplete (or onerror) after the synchronous request chain.
    queueMicrotask(() => {
      // give the request microtasks a chance to run first
      queueMicrotask(() => {
        if (failRequests) {
          tx.error = new Error('tx failed');
          if (tx.onerror) tx.onerror({ target: tx });
        } else if (tx.oncomplete) {
          tx.oncomplete({ target: tx });
        }
      });
    });
    return tx;
  }

  const db = {
    transaction: (storeName, _mode) => makeTransaction(),
    objectStoreNames: {
      _names: new Set(),
      contains(n) {
        return this._names.has(n);
      },
    },
    createObjectStore: (name) => {
      db.objectStoreNames._names.add(name);
      const created = {
        indexNames: {
          _names: new Set(),
          contains(n) {
            return this._names.has(n);
          },
        },
        createIndex(indexName) {
          this.indexNames._names.add(indexName);
        },
      };
      data.set(name, new Map());
      // remember the store object so the upgrade transaction can fetch it
      db._upgradeStores = db._upgradeStores || new Map();
      db._upgradeStores.set(name, created);
      return created;
    },
  };

  const fake = {
    _data: data,
    _db: db,
    open(_name, _version) {
      const req = {
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        result: db,
        error: null,
      };
      queueMicrotask(() => {
        if (failOpen) {
          req.error = new Error('open failed');
          if (req.onerror) req.onerror({ target: req });
          return;
        }
        // Simulate a fresh DB upgrade (oldVersion 0 -> DB_VERSION).
        if (req.onupgradeneeded) {
          // Build the upgrade transaction with objectStore() lookups.
          const upgradeTx = {
            objectStore: (name) => {
              db._upgradeStores = db._upgradeStores || new Map();
              if (!db._upgradeStores.has(name)) {
                // store should exist after createObjectStore; create a stub if not
                db._upgradeStores.set(name, {
                  indexNames: {
                    _names: new Set(),
                    contains(n) {
                      return this._names.has(n);
                    },
                  },
                  createIndex(indexName) {
                    this.indexNames._names.add(indexName);
                  },
                });
              }
              return db._upgradeStores.get(name);
            },
          };
          req.onupgradeneeded({
            target: { result: db, transaction: upgradeTx },
            oldVersion: 0,
          });
        }
        if (req.onsuccess) req.onsuccess({ target: req });
      });
      return req;
    },
  };

  return fake;
}

async function freshModule() {
  vi.resetModules();
  return import('@/lib/projectFileStorage.js');
}

function makeFile(name = 'doc.pdf', type = 'application/pdf', size = 123) {
  return { name, type, size };
}

describe('projectFileStorage', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    globalThis.indexedDB = makeFakeIndexedDB();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete globalThis.indexedDB;
  });

  describe('saveFileToStorage + getFileFromStorage', () => {
    it('persists a file record and reads it back', async () => {
      const mod = await freshModule();
      const file = makeFile('resume.pdf', 'application/pdf', 999);
      await mod.saveFileToStorage('slot-1', file, {
        projectId: 'p1',
        documentType: 'resume',
        savedDocId: 'doc-1',
        extractionStatus: 'done',
      });

      const record = await mod.getFileFromStorage('slot-1');
      expect(record).toMatchObject({
        id: 'slot-1',
        blob: file,
        fileName: 'resume.pdf',
        fileType: 'application/pdf',
        size: 999,
        projectId: 'p1',
        documentType: 'resume',
        savedDocId: 'doc-1',
        extractionStatus: 'done',
      });
      expect(typeof record.savedAt).toBe('string');
    });

    it('defaults meta fields to null when meta omitted', async () => {
      const mod = await freshModule();
      const file = makeFile();
      await mod.saveFileToStorage('slot-2', file);

      const record = await mod.getFileFromStorage('slot-2');
      expect(record.projectId).toBeNull();
      expect(record.documentType).toBeNull();
      expect(record.savedDocId).toBeNull();
      expect(record.extractionStatus).toBeNull();
    });

    it('getFileFromStorage returns null for a missing id', async () => {
      const mod = await freshModule();
      const record = await mod.getFileFromStorage('does-not-exist');
      expect(record).toBeNull();
    });

    it('saveFileToStorage swallows openDB failure (non-fatal)', async () => {
      globalThis.indexedDB = makeFakeIndexedDB({ failOpen: true });
      const mod = await freshModule();
      await expect(
        mod.saveFileToStorage('slot-x', makeFile())
      ).resolves.toBeUndefined();
    });

    it('saveFileToStorage surfaces the tx.onerror reject path', async () => {
      globalThis.indexedDB = makeFakeIndexedDB({ failRequests: true });
      const mod = await freshModule();
      // openDB succeeds (open is not failed) but the transaction errors. The
      // returned Promise is not awaited inside the try/catch, so the
      // tx.onerror -> reject(tx.error) propagates to the caller. This still
      // exercises the reject branch (line 67).
      await expect(
        mod.saveFileToStorage('slot-y', makeFile())
      ).rejects.toThrow('tx failed');
    });

    it('getFileFromStorage returns null when openDB fails', async () => {
      globalThis.indexedDB = makeFakeIndexedDB({ failOpen: true });
      const mod = await freshModule();
      const record = await mod.getFileFromStorage('any');
      expect(record).toBeNull();
    });
  });

  describe('getFileUrl', () => {
    it('returns an object URL for a stored file', async () => {
      const createSpy = vi
        .spyOn(URL, 'createObjectURL')
        .mockReturnValue('blob:fake-url');
      const mod = await freshModule();
      const file = makeFile();
      await mod.saveFileToStorage('slot-url', file);

      const url = await mod.getFileUrl('slot-url');
      expect(url).toBe('blob:fake-url');
      expect(createSpy).toHaveBeenCalledWith(file);
    });

    it('returns null when no record exists', async () => {
      const mod = await freshModule();
      const url = await mod.getFileUrl('missing');
      expect(url).toBeNull();
    });
  });

  describe('deleteFileFromStorage', () => {
    it('removes an existing record', async () => {
      const mod = await freshModule();
      await mod.saveFileToStorage('del-1', makeFile());
      expect(await mod.getFileFromStorage('del-1')).not.toBeNull();

      await mod.deleteFileFromStorage('del-1');
      expect(await mod.getFileFromStorage('del-1')).toBeNull();
    });

    it('swallows openDB failure (non-fatal)', async () => {
      globalThis.indexedDB = makeFakeIndexedDB({ failOpen: true });
      const mod = await freshModule();
      await expect(
        mod.deleteFileFromStorage('whatever')
      ).resolves.toBeUndefined();
    });
  });

  describe('clearAllFiles', () => {
    it('clears all stored records', async () => {
      const mod = await freshModule();
      await mod.saveFileToStorage('c1', makeFile('a'));
      await mod.saveFileToStorage('c2', makeFile('b'));

      await mod.clearAllFiles();
      expect(await mod.getFileFromStorage('c1')).toBeNull();
      expect(await mod.getFileFromStorage('c2')).toBeNull();
    });

    it('swallows openDB failure (non-fatal)', async () => {
      globalThis.indexedDB = makeFakeIndexedDB({ failOpen: true });
      const mod = await freshModule();
      await expect(mod.clearAllFiles()).resolves.toBeUndefined();
    });
  });

  describe('updateFileRecord', () => {
    it('merges updates into an existing record', async () => {
      const mod = await freshModule();
      await mod.saveFileToStorage('u1', makeFile(), {
        projectId: 'p1',
        extractionStatus: 'pending',
      });

      await mod.updateFileRecord('u1', {
        extractionStatus: 'complete',
        savedDocId: 'srv-99',
      });

      const record = await mod.getFileFromStorage('u1');
      expect(record.extractionStatus).toBe('complete');
      expect(record.savedDocId).toBe('srv-99');
      expect(record.projectId).toBe('p1'); // untouched fields preserved
    });

    it('is a no-op when the record does not exist (still resolves)', async () => {
      const mod = await freshModule();
      await expect(
        mod.updateFileRecord('nope', { extractionStatus: 'x' })
      ).resolves.toBeUndefined();
      expect(await mod.getFileFromStorage('nope')).toBeNull();
    });

    it('swallows openDB failure (non-fatal)', async () => {
      globalThis.indexedDB = makeFakeIndexedDB({ failOpen: true });
      const mod = await freshModule();
      await expect(
        mod.updateFileRecord('u1', { extractionStatus: 'y' })
      ).resolves.toBeUndefined();
    });
  });

  describe('getFilesfor project', () => {
    it('returns only records matching the projectId', async () => {
      const mod = await freshModule();
      await mod.saveFileToStorage('f1', makeFile('a'), { projectId: 'P' });
      await mod.saveFileToStorage('f2', makeFile('b'), { projectId: 'P' });
      await mod.saveFileToStorage('f3', makeFile('c'), { projectId: 'OTHER' });

      const files = await mod.getFilesForProject('P');
      expect(files).toHaveLength(2);
      expect(files.map((f) => f.id).sort()).toEqual(['f1', 'f2']);
    });

    it('returns [] when openDB fails', async () => {
      globalThis.indexedDB = makeFakeIndexedDB({ failOpen: true });
      const mod = await freshModule();
      const files = await mod.getFilesForProject('P');
      expect(files).toEqual([]);
    });

    it('returns [] when no records match', async () => {
      const mod = await freshModule();
      await mod.saveFileToStorage('only', makeFile(), { projectId: 'A' });
      const files = await mod.getFilesForProject('Z');
      expect(files).toEqual([]);
    });
  });

  describe('openDB caching', () => {
    it('reuses a single db connection across calls', async () => {
      const fake = makeFakeIndexedDB();
      const openSpy = vi.spyOn(fake, 'open');
      globalThis.indexedDB = fake;
      const mod = await freshModule();

      await mod.saveFileToStorage('k1', makeFile());
      await mod.getFileFromStorage('k1');
      await mod.clearAllFiles();

      // openDB caches dbPromise -> indexedDB.open called exactly once.
      expect(openSpy).toHaveBeenCalledTimes(1);
    });

    it('resets cache so a later call can retry after an open failure', async () => {
      const fake = makeFakeIndexedDB({ failOpen: true });
      globalThis.indexedDB = fake;
      const mod = await freshModule();

      // First call fails to open -> dbPromise reset to null in onerror.
      const r1 = await mod.getFileFromStorage('x');
      expect(r1).toBeNull();

      // Swap in a working fake; because dbPromise was reset, open is retried.
      globalThis.indexedDB = makeFakeIndexedDB();
      await mod.saveFileToStorage('x', makeFile());
      const r2 = await mod.getFileFromStorage('x');
      expect(r2).not.toBeNull();
    });
  });
});
