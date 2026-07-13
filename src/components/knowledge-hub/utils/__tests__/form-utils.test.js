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

import { tabsList } from '../../comp/tab-config';
import {
  setFileValidationError,
  setIsLoading,
  setTabValue,
  toggleModal,
} from '@/redux/slices/kHubSlice';
import {
  buildCollectionName,
  delCollnsNdInvalQry,
  handleInput,
  handleSubmit,
  uploadFiles,
} from '../form-utils';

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

  it('falls back to a default slug when the name has no alphanumerics', () => {
    expect(buildCollectionName('!!!')).toMatch(/^collection_\d+$/);
    expect(buildCollectionName()).toMatch(/^collection_\d+$/);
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
    // handleInput dispatches ONLY the newly enriched files; the reducer appends them to
    // existing tableData, so the payload length equals the number of input files (2), not the
    // pre-merged total. See the "Dispatch only the new files" comment in form-utils.js.
    expect(secondAction.payload).toHaveLength(2);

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

    // handleSubmit correlates IDB files to tableData by key (id), not by filename:
    // it reads db.getAll + db.getAllKeys and keeps files whose key is in the tableData id set.
    initDB.mockResolvedValue({
      getAll: vi.fn().mockResolvedValue([{ name: 'new.csv' }]),
      getAllKeys: vi.fn().mockResolvedValue([42]),
    });
    apiPost.mockResolvedValueOnce({ data: { data: { id: 'db-1' } } });
    apiPost.mockResolvedValueOnce({ data: {} });

    const tableData = [{ id: 42, name: 'new.csv', size: 10 }];
    await handleSubmit(event, tableData, dispatch, setFormErrors, null);

    expect(toastSuccess).toHaveBeenCalledWith('Knowledge Hub created successfully.');
    expect(dispatch).toHaveBeenCalledWith(toggleModal(false));
    expect(invalidateQueries).toHaveBeenCalled();
  });

  it('uploadFiles posts multipart form data to the upload endpoint', async () => {
    apiPost.mockResolvedValueOnce({});
    const fd = new FormData();
    await uploadFiles(fd, 'db-77');
    expect(apiPost).toHaveBeenCalledWith(
      '/api/v1/vectordb/db-77/upload/multiple',
      fd,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
  });

  it('reuses an existing resource id in edit mode without creating a hub', async () => {
    const dispatch = vi.fn();
    const setFormErrors = vi.fn();

    const form = document.createElement('form');
    const nameInput = document.createElement('input');
    nameInput.name = 'k-h-name';
    nameInput.value = 'Existing Hub Name';
    form.appendChild(nameInput);

    const descInput = document.createElement('textarea');
    descInput.name = 'k-h-description';
    descInput.value = 'Existing description text';
    form.appendChild(descInput);

    const event = { preventDefault: vi.fn(), target: form };

    initDB.mockResolvedValue({
      getAll: vi.fn().mockResolvedValue([]),
      getAllKeys: vi.fn().mockResolvedValue([]),
    });

    const resource = { id: 'existing-1' };
    const dbId = await handleSubmit(event, [], dispatch, setFormErrors, resource);

    expect(dbId).toBe('existing-1');
    // No hub-create POST should fire (resource already has an id) and no files → no upload.
    expect(apiPost).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalled();
  });

  it('logs an unexpected error and resets loading when submit throws', async () => {
    const dispatch = vi.fn();
    const setFormErrors = vi.fn();

    const form = document.createElement('form');
    const nameInput = document.createElement('input');
    nameInput.name = 'k-h-name';
    nameInput.value = 'A Valid Hub Name';
    form.appendChild(nameInput);
    const descInput = document.createElement('textarea');
    descInput.name = 'k-h-description';
    descInput.value = 'A valid description';
    form.appendChild(descInput);

    const event = { preventDefault: vi.fn(), target: form };

    initDB.mockRejectedValueOnce(new Error('init failed'));

    await handleSubmit(event, [], dispatch, setFormErrors, null);

    expect(dispatch).toHaveBeenLastCalledWith(setIsLoading(false));
  });

  it('rejects duplicate file names during input handling', async () => {
    const dispatch = vi.fn();
    checkFileExtensionsAndSize.mockReturnValue(10);

    const files = [new File(['x'], 'dup.csv', { type: 'text/csv' })];
    const tableData = [{ id: 1, name: 'dup.csv' }];

    await handleInput({ target: { files } }, tableData, dispatch);

    expect(dispatch).toHaveBeenCalledWith(
      setFileValidationError('File with same name already exists: dup.csv')
    );
  });

  it('returns early when input has no files', async () => {
    const dispatch = vi.fn();
    await handleInput({ target: { files: [] } }, [], dispatch);
    // only the initial reset dispatch fires
    expect(dispatch).toHaveBeenCalledWith(setFileValidationError(null));
    expect(checkFileExtensionsAndSize).not.toHaveBeenCalled();
  });
});
