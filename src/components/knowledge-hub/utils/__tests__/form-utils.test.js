import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiPost = vi.fn();
const apiDelete = vi.fn();
const invalidateQueries = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();
const checkFileExtensionsAndSize = vi.fn();
const initDB = vi.fn();
const storeFile = vi.fn();

vi.mock('@/lib/apiClient', () => ({
  default: { post: (...args) => apiPost(...args), delete: (...args) => apiDelete(...args) },
}));
vi.mock('@/lib/queryUtils', () => ({
  queryClient: { invalidateQueries: (...args) => invalidateQueries(...args) },
}));
vi.mock('sonner', () => ({
  toast: {
    success: (...args) => toastSuccess(...args),
    error: (...args) => toastError(...args),
  },
}));
vi.mock('../index', () => ({
  checkFileExtensionsAndSize: (...args) => checkFileExtensionsAndSize(...args),
  initDB: (...args) => initDB(...args),
  storeFile: (...args) => storeFile(...args),
}));

import { tabsList } from '../../comp/tabs-list';
import {
  setFileValidationError,
  setIsLoading,
  setTabValue,
  toggleModal,
} from '@/redux/slices/kHubSlice';
import { buildCollectionName, delCollnsNdInvalQry, handleInput, handleSubmit } from '../form-utils';

describe('knowledge-hub utils/form-utils', () => {
  beforeEach(() => {
    apiPost.mockReset();
    apiDelete.mockReset();
    invalidateQueries.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    checkFileExtensionsAndSize.mockReset();
    initDB.mockReset();
    storeFile.mockReset();
  });

  it('builds deterministic-safe collection names', () => {
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.1234);

    const name = buildCollectionName('My Hub Name!!');

    expect(name).toMatch(/^my_hub_name_\d+$/);

    randomSpy.mockRestore();
  });

  it('handles file input by enriching and dispatching files plus next tab', async () => {
    const dispatch = vi.fn();
    const tableData = [{ id: 1, name: 'old.csv', size: 50, isChecked: false }];
    const files = [
      new File(['a'], 'new-a.csv', { type: 'text/csv' }),
      new File(['b'], 'new-b.pdf', { type: 'application/pdf' }),
    ];

    checkFileExtensionsAndSize.mockReturnValue(123);
    initDB.mockResolvedValue({});
    storeFile.mockResolvedValueOnce(11).mockResolvedValueOnce(12);

    await handleInput({ target: { files } }, tableData, dispatch);

    expect(dispatch).toHaveBeenNthCalledWith(1, setFileValidationError(null));

    const secondAction = dispatch.mock.calls[1][0];
    expect(secondAction.type).toContain('addFilesFromFolders');
    // handleInput now dispatches only the newly enriched files; the reducer
    // appends them to existing tableData, so the payload length equals the
    // number of input files (2), not the merged total.
    expect(secondAction.payload).toHaveLength(2);
    expect(secondAction.payload.map((f) => f.name)).toEqual(['new-a.csv', 'new-b.pdf']);
    expect(secondAction.payload.map((f) => f.id)).toEqual([11, 12]);

    expect(dispatch).toHaveBeenLastCalledWith(setTabValue(tabsList[3].val));
  });

  it('dispatches validation error when file input processing fails', async () => {
    const dispatch = vi.fn();
    checkFileExtensionsAndSize.mockImplementation(() => {
      throw new Error('invalid extension');
    });

    await handleInput({ target: { files: [new File(['x'], 'x.exe')] } }, [], dispatch);

    expect(dispatch).toHaveBeenCalledWith(setFileValidationError('invalid extension'));
  });

  it('handles submit validation failure without calling APIs', async () => {
    const dispatch = vi.fn();
    const setFormErrors = vi.fn();

    const form = document.createElement('form');
    const nameInput = document.createElement('input');
    nameInput.name = 'k-h-name';
    nameInput.value = 'abc';
    form.appendChild(nameInput);

    const descInput = document.createElement('textarea');
    descInput.name = 'k-h-description';
    descInput.value = 'bad';
    form.appendChild(descInput);

    const event = {
      preventDefault: vi.fn(),
      target: form,
    };

    await handleSubmit(event, [], dispatch, setFormErrors, null);

    expect(dispatch).toHaveBeenCalledWith(setIsLoading(true));
    expect(dispatch).toHaveBeenLastCalledWith(setIsLoading(false));
    expect(setFormErrors).toHaveBeenCalled();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('deletes collection batch and can surface deletion errors', async () => {
    apiDelete.mockResolvedValueOnce({});
    await delCollnsNdInvalQry('r1', ['c1']);
    expect(apiDelete).toHaveBeenCalledWith('/api/v1/vectordb/r1/collections/batch', {
      data: { collection_ids: ['c1'] },
    });

    apiDelete.mockRejectedValueOnce(new Error('delete failed'));
    await expect(delCollnsNdInvalQry('r1', ['c1'])).rejects.toThrow('delete failed');
  });

  it('submits create flow and closes modal on successful upload', async () => {
    const dispatch = vi.fn();
    const setFormErrors = vi.fn();

    const form = document.createElement('form');
    const nameInput = document.createElement('input');
    nameInput.name = 'k-h-name';
    nameInput.value = 'Knowledge Hub Test';
    form.appendChild(nameInput);

    const descInput = document.createElement('textarea');
    descInput.name = 'k-h-description';
    descInput.value = 'Valid description text';
    form.appendChild(descInput);

    const event = { preventDefault: vi.fn(), target: form };

    initDB.mockResolvedValue({
      getAll: vi.fn().mockResolvedValue([{ name: 'new.csv' }]),
      // Source now correlates IDB files to tableData by key (id) via getAllKeys,
      // so the mock must expose it or the submit flow throws before success.
      getAllKeys: vi.fn().mockResolvedValue([7]),
    });
    apiPost.mockResolvedValueOnce({ data: { data: { id: 'db-1' } } });
    apiPost.mockResolvedValueOnce({ data: {} });

    const tableData = [{ name: 'new.csv', size: 10 }];
    await handleSubmit(event, tableData, dispatch, setFormErrors, null);

    expect(toastSuccess).toHaveBeenCalledWith('Knowledge Hub created successfully.');
    expect(dispatch).toHaveBeenCalledWith(toggleModal(false));
    expect(invalidateQueries).toHaveBeenCalled();
  });
});
