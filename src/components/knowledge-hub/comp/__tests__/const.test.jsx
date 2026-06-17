import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  apiDelete: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  invalidateQueries: vi.fn(),
  logIfNotProd: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    delete: (...args) => mocks.apiDelete(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: (...args) => mocks.invalidateQueries(...args),
  },
}));

vi.mock('@/utils', () => ({
  logIfNotProd: (...args) => mocks.logIfNotProd(...args),
}));

import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { setResource, setTabValue, toggleModal } from '@/redux/slices/kHubSlice';
import { deleteKnowledgeHub, handleViewOrEdit, POPOVER_BTNS, sortObj } from '../const';

describe('knowledge-hub comp/const', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exposes sorting icon map and popover buttons', () => {
    expect(sortObj.asc).toBeTruthy();
    expect(sortObj.desc).toBeTruthy();
    expect(POPOVER_BTNS).toHaveLength(2);
    expect(POPOVER_BTNS[0].key).toBe('edit');
    expect(POPOVER_BTNS[1].key).toBe('delete');
  });

  it('dispatches view/edit actions in proper order', () => {
    const dispatch = vi.fn();
    const info = { row: { original: { id: 'hub-1', name: 'Hub One' } } };

    handleViewOrEdit(info, dispatch, FILE_UPLOAD_MODE.EDIT);

    expect(dispatch).toHaveBeenNthCalledWith(1, setResource(info.row.original));
    expect(dispatch).toHaveBeenNthCalledWith(2, setTabValue('edit-list'));
    expect(dispatch).toHaveBeenNthCalledWith(3, toggleModal(FILE_UPLOAD_MODE.EDIT));
  });

  it('deletes knowledge hub successfully and invalidates query', async () => {
    mocks.apiDelete.mockResolvedValueOnce({});

    await deleteKnowledgeHub('hub-2');

    expect(mocks.apiDelete).toHaveBeenCalledWith('/api/v1/vectordb/hub-2');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Knowledge hub deleted successfully.');
    expect(mocks.invalidateQueries).toHaveBeenCalled();
  });

  it('handles delete errors with toast and logging', async () => {
    mocks.apiDelete.mockRejectedValueOnce(new Error('boom'));

    await deleteKnowledgeHub('hub-3');

    expect(mocks.toastError).toHaveBeenCalledWith('Failed to delete the knowledge hub');
    expect(mocks.logIfNotProd).toHaveBeenCalled();
  });

  it('runs the edit popover button onClick (dispatches view/edit actions)', () => {
    const dispatch = vi.fn();
    const info = { row: { original: { id: 'hub-9', name: 'Hub Nine' } } };

    POPOVER_BTNS[0].onClick(info, dispatch);

    expect(dispatch).toHaveBeenNthCalledWith(1, setResource(info.row.original));
    expect(dispatch).toHaveBeenNthCalledWith(2, setTabValue('edit-list'));
    expect(dispatch).toHaveBeenNthCalledWith(3, toggleModal(FILE_UPLOAD_MODE.EDIT));
  });

  it('runs the delete popover button onClick (deletes by id)', async () => {
    mocks.apiDelete.mockResolvedValueOnce({});
    const info = { row: { original: { id: 'hub-del' } } };

    await POPOVER_BTNS[1].onClick(info);

    expect(mocks.apiDelete).toHaveBeenCalledWith('/api/v1/vectordb/hub-del');
  });
});
