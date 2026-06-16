import { beforeEach, describe, expect, it, vi } from 'vitest';

const openDB = vi.fn();
const deleteDB = vi.fn();
const logIfNotProd = vi.fn();
const getVectorDatabases = vi.fn();

vi.mock('idb', () => ({
  openDB: (...args) => openDB(...args),
  deleteDB: (...args) => deleteDB(...args),
}));
vi.mock('@/utils', async () => {
  const actual = await vi.importActual('@/utils');
  return { ...actual, logIfNotProd: (...args) => logIfNotProd(...args) };
});
vi.mock('@/services/apiService', () => ({
  getVectorDatabases: (...args) => getVectorDatabases(...args),
}));

import { setResourcesData, toggleInitialPage } from '@/redux/slices/kHubSlice';
import {
  checkFileExtensionsAndSize,
  convertBytesToMB,
  formatToDDMMYYYY,
  getVecDbOrDispatch,
  handleFileUpload,
  initDB,
  removeDb,
  storeFile,
} from '../index';

describe('knowledge-hub utils/index', () => {
  beforeEach(() => {
    openDB.mockReset();
    deleteDB.mockReset();
    logIfNotProd.mockReset();
  });

  it('clicks the hidden upload input', () => {
    const input = document.createElement('input');
    input.id = 'k-h-upload';
    const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {});
    document.body.appendChild(input);

    handleFileUpload();

    expect(clickSpy).toHaveBeenCalledTimes(1);
    input.remove();
  });

  it('validates file extension and cumulative size', () => {
    const files = [
      { name: 'a.csv', size: 100 },
      { name: 'b.pdf', size: 200 },
    ];

    expect(checkFileExtensionsAndSize(files, 5)).toBe(300);

    expect(() => checkFileExtensionsAndSize([{ name: 'a.exe', size: 10 }], 5)).toThrow(
      'File type .exe is not supported.'
    );

    expect(() =>
      checkFileExtensionsAndSize([{ name: 'big.pdf', size: 6 * 1024 * 1024 }], 5)
    ).toThrow('File size must not exceed 5 MB.');
  });

  it('formats dates and byte conversions with fallbacks', () => {
    expect(formatToDDMMYYYY('2026-04-20')).toBe('20/04/2026');
    expect(formatToDDMMYYYY('not-a-date', 'fallback')).toBe('fallback');

    expect(convertBytesToMB(1024)).toBe('1.00 KB');
    expect(convertBytesToMB(2 * 1024 * 1024)).toBe('2.00 MB');
    expect(convertBytesToMB('bad')).toBeNull();
    expect(convertBytesToMB(null)).toBeNull();
  });

  it('initializes indexed db store and logs errors', async () => {
    openDB.mockResolvedValueOnce({ ok: true });
    await expect(initDB('db-1')).resolves.toEqual({ ok: true });

    openDB.mockRejectedValueOnce(new Error('db failed'));
    await expect(initDB('db-2')).rejects.toThrow('db failed');
    expect(logIfNotProd).toHaveBeenCalled();
  });

  it('stores files by reusing existing record or creating a new id', async () => {
    const txExisting = {
      store: {
        index: () => ({ get: vi.fn().mockResolvedValue({ id: 22, name: 'a.csv' }) }),
        add: vi.fn(),
      },
      done: Promise.resolve(),
    };
    const dbExisting = { transaction: vi.fn().mockReturnValue(txExisting) };

    await expect(storeFile(dbExisting, { name: 'a.csv' })).resolves.toBe(22);
    expect(txExisting.store.add).not.toHaveBeenCalled();

    const txNew = {
      store: {
        index: () => ({ get: vi.fn().mockResolvedValue(null) }),
        add: vi.fn().mockResolvedValue(77),
      },
      done: Promise.resolve(),
    };
    const dbNew = { transaction: vi.fn().mockReturnValue(txNew) };

    await expect(storeFile(dbNew, { name: 'b.csv' })).resolves.toBe(77);
    expect(txNew.store.add).toHaveBeenCalledWith({ name: 'b.csv' });
  });

  it('deletes an indexed db by name', async () => {
    deleteDB.mockResolvedValueOnce();
    await removeDb('my-db');
    expect(deleteDB).toHaveBeenCalledWith('my-db');
  });

  it('also formats Date instances and sub-KB byte values', () => {
    expect(formatToDDMMYYYY(new Date('2026-04-20T00:00:00Z'))).toMatch(/\/04\/2026$/);
    expect(formatToDDMMYYYY(null, 'NA')).toBe('NA');
    expect(convertBytesToMB(512)).toBe('0.50 KB');
  });

  it('fetches vector databases and dispatches resources (non-empty)', async () => {
    getVectorDatabases.mockResolvedValueOnce({ data: { data: [{ id: 1 }, { id: 2 }] } });
    const dispatch = vi.fn();

    const result = await getVecDbOrDispatch(dispatch);

    expect(result).toEqual([{ id: 1 }, { id: 2 }]);
    expect(dispatch).toHaveBeenCalledWith(toggleInitialPage(false));
    expect(dispatch).toHaveBeenCalledWith(setResourcesData([{ id: 1 }, { id: 2 }]));
  });

  it('toggles the initial page when there are no vector databases', async () => {
    getVectorDatabases.mockResolvedValueOnce({ data: { data: [] } });
    const dispatch = vi.fn();

    await getVecDbOrDispatch(dispatch);

    expect(dispatch).toHaveBeenCalledWith(toggleInitialPage(true));
  });
});
