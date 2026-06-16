import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockApi = vi.hoisted(() => ({
  getProjects: vi.fn(),
  getProject: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
}));
vi.mock('@/services/invoiceApiService', () => mockApi);

import reducer, {
  initialProjectState,
  setCurrentProject,
  clearCurrentProject,
  setPagination,
  setPage,
  setPageSize,
  fetchProjects,
  fetchAllProjects,
  fetchProject,
  createProject,
  updateProject,
  deleteProject,
} from '../projectSlice';

const init = () => reducer(undefined, { type: '@@INIT' });

describe('projectSlice reducers', () => {
  it('initial state', () => {
    const s = init();
    expect(s.projects).toEqual([]);
    expect(s.pagination).toEqual({ page: 1, limit: 25, total: 0, totalPages: 0 });
    expect(initialProjectState.currentProject).toBeNull();
  });

  it('setCurrentProject / clearCurrentProject', () => {
    let s = reducer(init(), setCurrentProject({ id: 'p1' }));
    expect(s.currentProject).toEqual({ id: 'p1' });
    s = reducer(s, clearCurrentProject());
    expect(s.currentProject).toBeNull();
  });

  it('pagination reducers', () => {
    let s = reducer(init(), setPagination({ total: 99 }));
    expect(s.pagination.total).toBe(99);
    s = reducer(s, setPage(4));
    expect(s.pagination.page).toBe(4);
    s = reducer(s, setPageSize(10));
    expect(s.pagination.limit).toBe(10);
    expect(s.pagination.page).toBe(1);
  });
});

describe('projectSlice extraReducers', () => {
  it('fetchProjects pending/fulfilled (with + without pagination)/rejected', () => {
    let s = reducer(init(), fetchProjects.pending('', {}));
    expect(s.loading).toBe(true);
    expect(s.error).toBeNull();

    s = reducer(
      s,
      fetchProjects.fulfilled({ data: [{ id: 'a' }], pagination: { total: 5 } }, '', {})
    );
    expect(s.loading).toBe(false);
    expect(s.projects).toEqual([{ id: 'a' }]);
    expect(s.pagination.total).toBe(5);

    // no data -> []
    s = reducer(s, fetchProjects.fulfilled({}, '', {}));
    expect(s.projects).toEqual([]);

    s = reducer(s, fetchProjects.rejected(null, '', {}, 'err'));
    expect(s.error).toBe('err');
  });

  it('fetchProject.fulfilled sets currentProject', () => {
    const s = reducer(init(), fetchProject.fulfilled({ data: { id: 'p1' } }, '', 'p1'));
    expect(s.currentProject).toEqual({ id: 'p1' });
  });

  it('fetchAllProjects pending/fulfilled/rejected', () => {
    let s = reducer(init(), fetchAllProjects.pending('', undefined));
    expect(s.allProjectsLoading).toBe(true);
    expect(s.allProjectsError).toBeNull();

    s = reducer(s, fetchAllProjects.fulfilled({ data: [{ id: 'x' }] }, '', undefined));
    expect(s.allProjectsLoading).toBe(false);
    expect(s.allProjects).toEqual([{ id: 'x' }]);

    s = reducer(s, fetchAllProjects.fulfilled({}, '', undefined));
    expect(s.allProjects).toEqual([]);

    s = reducer(s, fetchAllProjects.rejected(null, '', undefined, 'e'));
    expect(s.allProjectsError).toBe('e');
  });

  it('createProject pushes to projects and allProjects', () => {
    const s = reducer(init(), createProject.fulfilled({ data: { id: 'n' } }, '', {}));
    expect(s.projects).toEqual([{ id: 'n' }]);
    expect(s.allProjects).toEqual([{ id: 'n' }]);
  });

  it('updateProject updates matching entries in both lists (and no-ops when absent)', () => {
    let s = reducer(init(), createProject.fulfilled({ data: { id: 'n', v: 1 } }, '', {}));
    s = reducer(s, updateProject.fulfilled({ data: { id: 'n', v: 2 } }, '', {}));
    expect(s.projects[0].v).toBe(2);
    expect(s.allProjects[0].v).toBe(2);

    // id not present -> no change/crash
    s = reducer(s, updateProject.fulfilled({ data: { id: 'zzz', v: 9 } }, '', {}));
    expect(s.projects).toHaveLength(1);
  });

  it('deleteProject removes from both lists', () => {
    let s = reducer(init(), createProject.fulfilled({ data: { id: 'n' } }, '', {}));
    s = reducer(s, deleteProject.fulfilled('n', '', 'n'));
    expect(s.projects).toEqual([]);
    expect(s.allProjects).toEqual([]);
  });
});

describe('projectSlice thunks (async bodies)', () => {
  beforeEach(() => vi.clearAllMocks());

  const run = (thunk, arg, state = {}) => thunk(arg)(vi.fn(), () => state, undefined);

  it('fetchProjects resolves and rejects', async () => {
    mockApi.getProjects.mockResolvedValue({ data: [] });
    const ok = await run(fetchProjects, { page: 1 });
    expect(ok.payload).toEqual({ data: [] });

    mockApi.getProjects.mockRejectedValue({ response: { data: 'pe' } });
    const bad = await run(fetchProjects, { page: 1 });
    expect(bad.payload).toBe('pe');
  });

  it('fetchAllProjects runs when no allProjects and not loading', async () => {
    mockApi.getProjects.mockResolvedValue({ data: [{ id: 'x' }] });
    const res = await run(fetchAllProjects, undefined, {
      project: { allProjects: [], allProjectsLoading: false },
    });
    expect(res.type).toContain('fulfilled');
    expect(res.payload).toEqual({ data: [{ id: 'x' }] });
  });

  it('fetchAllProjects condition blocks when already loaded', async () => {
    mockApi.getProjects.mockResolvedValue({ data: [] });
    const res = await run(fetchAllProjects, undefined, {
      project: { allProjects: [{ id: 'x' }], allProjectsLoading: false },
    });
    // condition false -> aborted, service not called
    expect(mockApi.getProjects).not.toHaveBeenCalled();
    expect(res.meta.condition).toBe(true);
    expect(res.type).toContain('rejected');
  });

  it('fetchAllProjects condition blocks while loading', async () => {
    const res = await run(fetchAllProjects, undefined, {
      project: { allProjects: [], allProjectsLoading: true },
    });
    expect(res.meta.condition).toBe(true);
    expect(res.type).toContain('rejected');
  });

  it('fetchAllProjects rejects on error', async () => {
    mockApi.getProjects.mockRejectedValue(new Error('allfail'));
    const res = await run(fetchAllProjects, undefined, {
      project: { allProjects: [], allProjectsLoading: false },
    });
    expect(res.payload).toBe('allfail');
  });

  it('fetchProject resolves and rejects', async () => {
    mockApi.getProject.mockResolvedValue({ data: { id: 'p' } });
    const ok = await run(fetchProject, 'p');
    expect(ok.payload).toEqual({ data: { id: 'p' } });
    mockApi.getProject.mockRejectedValue(new Error('gone'));
    const bad = await run(fetchProject, 'p');
    expect(bad.payload).toBe('gone');
  });

  it('createProject resolves and rejects', async () => {
    mockApi.createProject.mockResolvedValue({ data: { id: 'c' } });
    const ok = await run(createProject, { name: 'n' });
    expect(ok.payload.data.id).toBe('c');
    mockApi.createProject.mockRejectedValue({ response: { data: 'ce' } });
    const bad = await run(createProject, {});
    expect(bad.payload).toBe('ce');
  });

  it('updateProject resolves and rejects', async () => {
    mockApi.updateProject.mockResolvedValue({ data: { id: 'u' } });
    const ok = await run(updateProject, { id: 'u', data: {} });
    expect(ok.payload.data.id).toBe('u');
    mockApi.updateProject.mockRejectedValue(new Error('ue'));
    const bad = await run(updateProject, { id: 'u', data: {} });
    expect(bad.payload).toBe('ue');
  });

  it('deleteProject returns id and rejects', async () => {
    mockApi.deleteProject.mockResolvedValue(undefined);
    const ok = await run(deleteProject, 'd');
    expect(ok.payload).toBe('d');
    mockApi.deleteProject.mockRejectedValue(new Error('de'));
    const bad = await run(deleteProject, 'd');
    expect(bad.payload).toBe('de');
  });
});
