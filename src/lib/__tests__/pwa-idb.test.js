import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  getDismissalState,
  setDismissedAt,
  setPermanentlyDismissed,
  clearDismissalState,
  __resetPwaDBForTesting,
} from '../pwa-idb';
import { PWA_DB_NAME, PWA_STORE_NAME } from '@/constants';

// Mock idb
const mockDb = {
  transaction: vi.fn(),
  objectStoreNames: {
    contains: vi.fn(),
  },
  createObjectStore: vi.fn(),
};

const mockStore = {
  get: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
};

const mockTx = {
  objectStore: vi.fn(),
  store: mockStore,
  done: Promise.resolve(),
};

const mockOpenDB = vi.fn();

vi.mock('idb', () => ({
  openDB: (...args) => mockOpenDB(...args),
}));

describe('pwa-idb', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetPwaDBForTesting();
    mockOpenDB.mockResolvedValue(mockDb);
    mockDb.transaction.mockReturnValue(mockTx);
    mockTx.objectStore.mockReturnValue(mockStore);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('getDismissalState', () => {
    it('returns default values when no data exists', async () => {
      mockStore.get.mockResolvedValue(undefined);

      const result = await getDismissalState();

      expect(result).toEqual({
        dismissedAt: 0,
        permanentlyDismissed: false,
      });
    });

    it('returns stored values', async () => {
      mockStore.get.mockImplementation((key) => {
        if (key === 'dismissedAt') return 1234567890;
        if (key === 'permanentlyDismissed') return true;
        return undefined;
      });

      const result = await getDismissalState();

      expect(result).toEqual({
        dismissedAt: 1234567890,
        permanentlyDismissed: true,
      });
    });

    it('opens database with correct configuration', async () => {
      mockStore.get.mockResolvedValue(undefined);

      await getDismissalState();

      expect(mockOpenDB).toHaveBeenCalledWith(
        PWA_DB_NAME,
        1,
        expect.objectContaining({
          upgrade: expect.any(Function),
        })
      );
    });

    it('creates object store if not exists during upgrade', () => {
      mockDb.objectStoreNames.contains.mockReturnValue(false);
      mockDb.createObjectStore.mockReturnValue({});

      // Capture the upgrade callback
      let capturedUpgrade;
      mockOpenDB.mockImplementation((name, version, options) => {
        capturedUpgrade = options.upgrade;
        return Promise.resolve(mockDb);
      });

      // Trigger the call to capture upgrade callback
      getDismissalState();

      // Verify upgrade function was passed
      expect(mockOpenDB).toHaveBeenCalledWith(
        PWA_DB_NAME,
        1,
        expect.objectContaining({
          upgrade: expect.any(Function),
        })
      );

      // Now test the upgrade function directly
      expect(capturedUpgrade).toBeDefined();
      capturedUpgrade(mockDb);

      expect(mockDb.objectStoreNames.contains).toHaveBeenCalledWith(PWA_STORE_NAME);
      expect(mockDb.createObjectStore).toHaveBeenCalledWith(PWA_STORE_NAME);
    });

    it('does not create object store if already exists', () => {
      mockDb.objectStoreNames.contains.mockReturnValue(true);

      // Capture the upgrade callback
      let capturedUpgrade;
      mockOpenDB.mockImplementation((name, version, options) => {
        capturedUpgrade = options.upgrade;
        return Promise.resolve(mockDb);
      });

      // Trigger the call to capture upgrade callback
      getDismissalState();

      // Now test the upgrade function directly
      expect(capturedUpgrade).toBeDefined();
      capturedUpgrade(mockDb);

      expect(mockDb.createObjectStore).not.toHaveBeenCalled();
    });

    it('returns defaults when IndexedDB fails', async () => {
      mockOpenDB.mockRejectedValue(new Error('IndexedDB unavailable'));

      const result = await getDismissalState();

      expect(result).toEqual({
        dismissedAt: 0,
        permanentlyDismissed: false,
      });
    });

    it('returns defaults in SSR environment', async () => {
      vi.stubGlobal('window', undefined);

      const result = await getDismissalState();

      expect(result).toEqual({
        dismissedAt: 0,
        permanentlyDismissed: false,
      });
    });
  });

  describe('setDismissedAt', () => {
    it('saves timestamp to IndexedDB', async () => {
      mockStore.put.mockResolvedValue(undefined);

      const timestamp = 1234567890;
      await setDismissedAt(timestamp);

      expect(mockStore.put).toHaveBeenCalledWith(timestamp, 'dismissedAt');
    });

    it('uses readwrite transaction', async () => {
      mockStore.put.mockResolvedValue(undefined);

      await setDismissedAt(1234567890);

      expect(mockDb.transaction).toHaveBeenCalledWith(PWA_STORE_NAME, 'readwrite');
    });

    it('silently fails when IndexedDB errors', async () => {
      mockOpenDB.mockRejectedValue(new Error('IndexedDB error'));

      // Should not throw
      await expect(setDismissedAt(1234567890)).resolves.not.toThrow();
    });

    it('silently fails when transaction fails', async () => {
      mockStore.put.mockRejectedValue(new Error('Transaction failed'));

      // Should not throw
      await expect(setDismissedAt(1234567890)).resolves.not.toThrow();
    });
  });

  describe('setPermanentlyDismissed', () => {
    it('saves boolean value to IndexedDB', async () => {
      mockStore.put.mockResolvedValue(undefined);

      await setPermanentlyDismissed(true);

      expect(mockStore.put).toHaveBeenCalledWith(true, 'permanentlyDismissed');
    });

    it('uses readwrite transaction', async () => {
      mockStore.put.mockResolvedValue(undefined);

      await setPermanentlyDismissed(true);

      expect(mockDb.transaction).toHaveBeenCalledWith(PWA_STORE_NAME, 'readwrite');
    });

    it('silently fails when IndexedDB errors', async () => {
      mockOpenDB.mockRejectedValue(new Error('IndexedDB error'));

      // Should not throw
      await expect(setPermanentlyDismissed(true)).resolves.not.toThrow();
    });

    it('silently fails when transaction fails', async () => {
      mockStore.put.mockRejectedValue(new Error('Transaction failed'));

      // Should not throw
      await expect(setPermanentlyDismissed(true)).resolves.not.toThrow();
    });
  });

  describe('clearDismissalState', () => {
    it('deletes both keys from IndexedDB', async () => {
      mockStore.delete.mockResolvedValue(undefined);

      await clearDismissalState();

      expect(mockStore.delete).toHaveBeenCalledTimes(2);
      expect(mockStore.delete).toHaveBeenCalledWith('dismissedAt');
      expect(mockStore.delete).toHaveBeenCalledWith('permanentlyDismissed');
    });

    it('uses readwrite transaction', async () => {
      mockStore.delete.mockResolvedValue(undefined);

      await clearDismissalState();

      expect(mockDb.transaction).toHaveBeenCalledWith(PWA_STORE_NAME, 'readwrite');
    });

    it('waits for transaction to complete', async () => {
      const donePromise = Promise.resolve();
      mockTx.done = donePromise;
      mockStore.delete.mockResolvedValue(undefined);

      await clearDismissalState();

      // Should complete without errors
      expect(mockStore.delete).toHaveBeenCalled();
    });

    it('silently fails when IndexedDB errors', async () => {
      mockOpenDB.mockRejectedValue(new Error('IndexedDB error'));

      // Should not throw
      await expect(clearDismissalState()).resolves.not.toThrow();
    });

    it('silently fails when transaction fails', async () => {
      mockStore.delete.mockRejectedValue(new Error('Transaction failed'));

      // Should not throw
      await expect(clearDismissalState()).resolves.not.toThrow();
    });
  });

  describe('Integration scenarios', () => {
    it('full dismissal lifecycle', async () => {
      // 1. Get initial state (empty)
      mockStore.get.mockResolvedValue(undefined);
      const initialState = await getDismissalState();
      expect(initialState).toEqual({
        dismissedAt: 0,
        permanentlyDismissed: false,
      });

      // 2. Set dismissed at
      const timestamp = Date.now();
      mockStore.put.mockResolvedValue(undefined);
      await setDismissedAt(timestamp);
      expect(mockStore.put).toHaveBeenCalledWith(timestamp, 'dismissedAt');

      // 3. Set permanently dismissed
      await setPermanentlyDismissed(true);
      expect(mockStore.put).toHaveBeenCalledWith(true, 'permanentlyDismissed');

      // 4. Get updated state
      mockStore.get.mockImplementation((key) => {
        if (key === 'dismissedAt') return timestamp;
        if (key === 'permanentlyDismissed') return true;
        return undefined;
      });
      const updatedState = await getDismissalState();
      expect(updatedState).toEqual({
        dismissedAt: timestamp,
        permanentlyDismissed: true,
      });

      // 5. Clear dismissal state
      mockStore.delete.mockResolvedValue(undefined);
      await clearDismissalState();
      expect(mockStore.delete).toHaveBeenCalledWith('dismissedAt');
      expect(mockStore.delete).toHaveBeenCalledWith('permanentlyDismissed');
    });

    it('handles concurrent operations', async () => {
      mockStore.put.mockResolvedValue(undefined);

      // Start multiple operations concurrently
      const ops = [setDismissedAt(1000), setDismissedAt(2000), setPermanentlyDismissed(true)];

      await Promise.all(ops);

      // All operations should complete
      expect(mockStore.put).toHaveBeenCalledTimes(3);
    });
  });
});
