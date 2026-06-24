import { beforeEach, describe, expect, it, vi } from 'vitest';

const getVectorDatabases = vi.fn();

vi.mock('@/services/apiService', () => ({
  getVectorDatabases: (...args) => getVectorDatabases(...args),
}));

import { setResourcesData, toggleInitialPage } from '@/redux/slices/kHubSlice';
import { getVecDbOrDispatch } from '../resource-fetcher';

describe('knowledge-hub utils/resource-fetcher', () => {
  beforeEach(() => {
    getVectorDatabases.mockReset();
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
