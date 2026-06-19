import { configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mock the API service so we can drive thunk success/error paths deterministically.
vi.mock('@/services/invoiceApiService', () => ({
  getProjects: vi.fn(),
  getProject: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
}));

import * as invoiceApi from '@/services/invoiceApiService';
import projectReducer, {
  initialProjectState,
  fetchProjects,
  fetchAllProjects,
  fetchProject,
  createProject,
  updateProject,
  deleteProject,
  setCurrentProject,
  clearCurrentProject,
  setPagination,
  setPage,
  setPageSize,
} from '../projectSlice';

const makeStore = (preloadedState) =>
  configureStore({
    reducer: { project: projectReducer },
    preloadedState: preloadedState ? { project: preloadedState } : undefined,
  });

const baseState = () => ({
  ...initialProjectState,
  pagination: { ...initialProjectState.pagination },
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('projectSlice synchronous reducers', () => {
  it('returns the initial state by default', () => {
    const state = projectReducer(undefined, { type: '@@INIT' });
    expect(state).toEqual(initialProjectState);
  });

  it('setCurrentProject stores the payload', () => {
    const project = { id: 'p1', name: 'Alpha' };
    const state = projectReducer(baseState(), setCurrentProject(project));
    expect(state.currentProject).toEqual(project);
  });

  it('clearCurrentProject resets currentProject to null', () => {
    const start = { ...baseState(), currentProject: { id: 'p1' } };
    const state = projectReducer(start, clearCurrentProject());
    expect(state.currentProject).toBeNull();
  });

  it('setPagination merges the provided pagination fields', () => {
    const state = projectReducer(baseState(), setPagination({ total: 42, totalPages: 3 }));
    expect(state.pagination).toEqual({ page: 1, limit: 25, total: 42, totalPages: 3 });
  });

  it('setPage updates only the page', () => {
    const state = projectReducer(baseState(), setPage(5));
    expect(state.pagination.page).toBe(5);
    expect(state.pagination.limit).toBe(25);
  });

  it('setPageSize updates limit and resets page to 1', () => {
    const start = { ...baseState(), pagination: { page: 7, limit: 25, total: 0, totalPages: 0 } };
    const state = projectReducer(start, setPageSize(50));
    expect(state.pagination.limit).toBe(50);
    expect(state.pagination.page).toBe(1);
  });
});

describe('projectSlice async thunks - success paths', () => {
  let store;

  beforeEach(() => {
    store = makeStore();
  });

  it('fetchProjects fulfilled stores data and merges pagination', async () => {
    const response = {
      data: [{ id: 'p1' }, { id: 'p2' }],
      pagination: { total: 2, totalPages: 1 },
    };
    invoiceApi.getProjects.mockResolvedValue(response);

    const result = await store.dispatch(fetchProjects({ page: 1, limit: 25 }));

    expect(invoiceApi.getProjects).toHaveBeenCalledWith({ page: 1, limit: 25 });
    expect(result.type).toBe('project/fetchProjects/fulfilled');
    const state = store.getState().project;
    expect(state.loading).toBe(false);
    expect(state.projects).toEqual(response.data);
    expect(state.pagination).toEqual({ page: 1, limit: 25, total: 2, totalPages: 1 });
  });

  it('fetchProjects fulfilled defaults data to [] and skips pagination when absent', async () => {
    invoiceApi.getProjects.mockResolvedValue({});

    await store.dispatch(fetchProjects());

    const state = store.getState().project;
    expect(state.projects).toEqual([]);
    // Pagination unchanged from initial since none was provided.
    expect(state.pagination).toEqual(initialProjectState.pagination);
  });

  it('fetchProjects pending sets loading true and clears error', () => {
    const start = { ...baseState(), error: 'old', loading: false };
    const state = projectReducer(start, { type: fetchProjects.pending.type });
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('fetchProject fulfilled sets currentProject from data', async () => {
    invoiceApi.getProject.mockResolvedValue({ data: { id: 'p9', name: 'Gamma' } });

    const result = await store.dispatch(fetchProject('p9'));

    expect(invoiceApi.getProject).toHaveBeenCalledWith('p9');
    expect(result.type).toBe('project/fetchProject/fulfilled');
    expect(store.getState().project.currentProject).toEqual({ id: 'p9', name: 'Gamma' });
  });

  it('fetchAllProjects fulfilled stores allProjects and clears loading', async () => {
    invoiceApi.getProjects.mockResolvedValue({ data: [{ id: 'a1' }] });

    const result = await store.dispatch(fetchAllProjects());

    expect(invoiceApi.getProjects).toHaveBeenCalledWith();
    expect(result.type).toBe('project/fetchAllProjects/fulfilled');
    const state = store.getState().project;
    expect(state.allProjects).toEqual([{ id: 'a1' }]);
    expect(state.allProjectsLoading).toBe(false);
  });

  it('fetchAllProjects fulfilled defaults allProjects to [] when no data', async () => {
    invoiceApi.getProjects.mockResolvedValue({});
    await store.dispatch(fetchAllProjects());
    expect(store.getState().project.allProjects).toEqual([]);
  });

  it('createProject fulfilled pushes into projects and allProjects', async () => {
    invoiceApi.createProject.mockResolvedValue({ data: { id: 'new' } });

    const result = await store.dispatch(createProject({ name: 'New' }));

    expect(invoiceApi.createProject).toHaveBeenCalledWith({ name: 'New' });
    expect(result.type).toBe('project/createProject/fulfilled');
    const state = store.getState().project;
    expect(state.projects).toContainEqual({ id: 'new' });
    expect(state.allProjects).toContainEqual({ id: 'new' });
  });

  it('updateProject fulfilled replaces matching entries in both lists', async () => {
    const preloaded = {
      ...baseState(),
      projects: [{ id: 'p1', name: 'old' }],
      allProjects: [{ id: 'p1', name: 'old' }],
    };
    store = makeStore(preloaded);
    invoiceApi.updateProject.mockResolvedValue({ data: { id: 'p1', name: 'updated' } });

    const result = await store.dispatch(updateProject({ id: 'p1', data: { name: 'updated' } }));

    expect(invoiceApi.updateProject).toHaveBeenCalledWith('p1', { name: 'updated' });
    expect(result.type).toBe('project/updateProject/fulfilled');
    const state = store.getState().project;
    expect(state.projects[0]).toEqual({ id: 'p1', name: 'updated' });
    expect(state.allProjects[0]).toEqual({ id: 'p1', name: 'updated' });
  });

  it('updateProject fulfilled leaves lists untouched when id not found', async () => {
    const preloaded = {
      ...baseState(),
      projects: [{ id: 'pX', name: 'keep' }],
      allProjects: [{ id: 'pX', name: 'keep' }],
    };
    store = makeStore(preloaded);
    invoiceApi.updateProject.mockResolvedValue({ data: { id: 'missing', name: 'nope' } });

    await store.dispatch(updateProject({ id: 'missing', data: {} }));

    const state = store.getState().project;
    expect(state.projects).toEqual([{ id: 'pX', name: 'keep' }]);
    expect(state.allProjects).toEqual([{ id: 'pX', name: 'keep' }]);
  });

  it('deleteProject fulfilled removes the id from both lists', async () => {
    const preloaded = {
      ...baseState(),
      projects: [{ id: 'p1' }, { id: 'p2' }],
      allProjects: [{ id: 'p1' }, { id: 'p2' }],
    };
    store = makeStore(preloaded);
    invoiceApi.deleteProject.mockResolvedValue(undefined);

    const result = await store.dispatch(deleteProject('p1'));

    expect(invoiceApi.deleteProject).toHaveBeenCalledWith('p1');
    expect(result.type).toBe('project/deleteProject/fulfilled');
    expect(result.payload).toBe('p1');
    const state = store.getState().project;
    expect(state.projects).toEqual([{ id: 'p2' }]);
    expect(state.allProjects).toEqual([{ id: 'p2' }]);
  });
});

describe('projectSlice async thunks - error paths', () => {
  let store;

  beforeEach(() => {
    store = makeStore();
  });

  it('fetchProjects rejected stores error.response.data', async () => {
    invoiceApi.getProjects.mockRejectedValue({ response: { data: 'boom' } });

    const result = await store.dispatch(fetchProjects());

    expect(result.type).toBe('project/fetchProjects/rejected');
    expect(result.payload).toBe('boom');
    const state = store.getState().project;
    expect(state.loading).toBe(false);
    expect(state.error).toBe('boom');
  });

  it('fetchProjects rejected falls back to error.message when no response', async () => {
    invoiceApi.getProjects.mockRejectedValue(new Error('network down'));

    const result = await store.dispatch(fetchProjects());

    expect(result.payload).toBe('network down');
    expect(store.getState().project.error).toBe('network down');
  });

  it('fetchAllProjects rejected stores allProjectsError and clears loading', async () => {
    invoiceApi.getProjects.mockRejectedValue({ response: { data: 'all-fail' } });

    const result = await store.dispatch(fetchAllProjects());

    expect(result.type).toBe('project/fetchAllProjects/rejected');
    const state = store.getState().project;
    expect(state.allProjectsError).toBe('all-fail');
    expect(state.allProjectsLoading).toBe(false);
  });

  it('fetchProject rejected returns rejectWithValue payload', async () => {
    invoiceApi.getProject.mockRejectedValue(new Error('nope'));
    const result = await store.dispatch(fetchProject('x'));
    expect(result.type).toBe('project/fetchProject/rejected');
    expect(result.payload).toBe('nope');
  });

  it('createProject rejected returns rejectWithValue payload', async () => {
    invoiceApi.createProject.mockRejectedValue({ response: { data: 'create-fail' } });
    const result = await store.dispatch(createProject({}));
    expect(result.type).toBe('project/createProject/rejected');
    expect(result.payload).toBe('create-fail');
  });

  it('updateProject rejected returns rejectWithValue payload', async () => {
    invoiceApi.updateProject.mockRejectedValue(new Error('update-fail'));
    const result = await store.dispatch(updateProject({ id: 'p1', data: {} }));
    expect(result.type).toBe('project/updateProject/rejected');
    expect(result.payload).toBe('update-fail');
  });

  it('deleteProject rejected returns rejectWithValue payload', async () => {
    invoiceApi.deleteProject.mockRejectedValue({ response: { data: 'delete-fail' } });
    const result = await store.dispatch(deleteProject('p1'));
    expect(result.type).toBe('project/deleteProject/rejected');
    expect(result.payload).toBe('delete-fail');
  });
});

describe('fetchAllProjects condition guard', () => {
  it('does not dispatch when allProjects already populated', async () => {
    const store = makeStore({
      ...baseState(),
      allProjects: [{ id: 'existing' }],
    });
    invoiceApi.getProjects.mockResolvedValue({ data: [{ id: 'new' }] });

    const result = await store.dispatch(fetchAllProjects());

    // Condition returns false -> thunk is aborted before the payload creator runs.
    // RTK marks the dispatch result as rejected with meta.condition === true.
    expect(invoiceApi.getProjects).not.toHaveBeenCalled();
    expect(result.meta.condition).toBe(true);
    expect(result.type).toBe('project/fetchAllProjects/rejected');
    expect(store.getState().project.allProjects).toEqual([{ id: 'existing' }]);
  });

  it('does not dispatch when allProjectsLoading is true', async () => {
    const store = makeStore({
      ...baseState(),
      allProjects: [],
      allProjectsLoading: true,
    });
    invoiceApi.getProjects.mockResolvedValue({ data: [] });

    const result = await store.dispatch(fetchAllProjects());

    expect(invoiceApi.getProjects).not.toHaveBeenCalled();
    expect(result.meta.condition).toBe(true);
    expect(result.type).toBe('project/fetchAllProjects/rejected');
  });

  it('dispatches when allProjects empty and not loading', async () => {
    const store = makeStore({ ...baseState(), allProjects: [], allProjectsLoading: false });
    invoiceApi.getProjects.mockResolvedValue({ data: [{ id: 'fresh' }] });

    const result = await store.dispatch(fetchAllProjects());

    expect(invoiceApi.getProjects).toHaveBeenCalled();
    expect(result.type).toBe('project/fetchAllProjects/fulfilled');
    expect(store.getState().project.allProjects).toEqual([{ id: 'fresh' }]);
  });
});
