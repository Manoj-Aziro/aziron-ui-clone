import { describe, expect, it, beforeEach, vi } from 'vitest';

const { canvasApiMock } = vi.hoisted(() => ({
  canvasApiMock: {
    listModels: vi.fn(),
    listProjects: vi.fn(),
    createProject: vi.fn(),
    getProject: vi.fn(),
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
    getFiles: vi.fn(),
    getFileContent: vi.fn(),
    host: vi.fn(),
    getHost: vi.fn(),
    publish: vi.fn(),
    deleteProject: vi.fn(),
  },
}));

vi.mock('@/services/canvasApiService', () => ({ canvasApi: canvasApiMock }));

import reducer, {
  setPreviewMode,
  setDeviceSize,
  setModel,
  selectFile,
  appendUserMessage,
  clearCurrentProject,
  fetchModels,
  fetchProjects,
  createProject,
  fetchProject,
  fetchMessages,
  sendMessage,
  fetchFiles,
  fetchFileContent,
  hostProject,
  pollHost,
  publishProject,
  deleteProject,
} from '../canvasSlice';
import {
  GENERATION_STATUS,
  PREVIEW_MODE,
  DEVICE_SIZE,
  DEFAULT_MODEL,
} from '@/constants/canvas-constants';

const initial = () => reducer(undefined, { type: '@@INIT' });

describe('canvasSlice reducers', () => {
  beforeEach(() => {
    Object.values(canvasApiMock).forEach((fn) => fn.mockReset());
  });

  it('returns the initial state', () => {
    const state = initial();
    expect(state.projects).toEqual([]);
    expect(state.generationStatus).toBe(GENERATION_STATUS.IDLE);
    expect(state.previewMode).toBe(PREVIEW_MODE.PREVIEW);
    expect(state.deviceSize).toBe(DEVICE_SIZE.DESKTOP);
    expect(state.model).toBe(DEFAULT_MODEL);
    expect(state.modelsLoaded).toBe(false);
  });

  it('setPreviewMode / setDeviceSize / setModel', () => {
    let state = reducer(initial(), setPreviewMode(PREVIEW_MODE.CODE));
    expect(state.previewMode).toBe(PREVIEW_MODE.CODE);
    state = reducer(state, setDeviceSize('mobile'));
    expect(state.deviceSize).toBe('mobile');
    state = reducer(state, setModel('opus'));
    expect(state.model).toBe('opus');
  });

  it('selectFile resets content + error', () => {
    let state = { ...initial(), selectedFileContent: 'old', fileContentError: 'err' };
    state = reducer(state, selectFile('/index.html'));
    expect(state.selectedFilePath).toBe('/index.html');
    expect(state.selectedFileContent).toBeNull();
    expect(state.fileContentError).toBeNull();
  });

  it('appendUserMessage pushes a local user message', () => {
    const state = reducer(initial(), appendUserMessage('hi there'));
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0]).toMatchObject({ role: 'user', content: 'hi there' });
    expect(state.messages[0].id).toMatch(/^local-/);
  });

  it('clearCurrentProject resets project-scoped fields', () => {
    let state = {
      ...initial(),
      currentProject: { id: 'p1' },
      messages: [{ id: 'm1' }],
      files: [{ path: 'a' }],
      publishedUrl: '/x',
      error: 'boom',
    };
    state = reducer(state, clearCurrentProject());
    expect(state.currentProject).toBeNull();
    expect(state.messages).toEqual([]);
    expect(state.files).toEqual([]);
    expect(state.publishedUrl).toBeNull();
    expect(state.error).toBeNull();
    expect(state.generationStatus).toBe(GENERATION_STATUS.IDLE);
    expect(state.previewMode).toBe(PREVIEW_MODE.PREVIEW);
  });
});

describe('canvasSlice extraReducers', () => {
  it('fetchModels.fulfilled sets models and seeds default when current model not in list', () => {
    const state = reducer(
      { ...initial(), model: 'not-in-list' },
      fetchModels.fulfilled({ data: [{ key: 'a' }, { key: 'b' }], default: 'b' }, 'r')
    );
    expect(state.models).toHaveLength(2);
    expect(state.modelsLoaded).toBe(true);
    expect(state.model).toBe('b');
  });

  it('fetchModels.fulfilled keeps current model if already in list', () => {
    const state = reducer(
      { ...initial(), model: 'a' },
      fetchModels.fulfilled({ data: [{ key: 'a' }] }, 'r')
    );
    expect(state.model).toBe('a');
  });

  it('fetchModels.fulfilled falls back to keys[0] when no default given', () => {
    const state = reducer(
      { ...initial(), model: 'zzz' },
      fetchModels.fulfilled({ data: [{ key: 'first' }, { key: 'second' }] }, 'r')
    );
    expect(state.model).toBe('first');
  });

  it('fetchModels.fulfilled handles empty/missing payload', () => {
    const state = reducer(initial(), fetchModels.fulfilled(undefined, 'r'));
    expect(state.models).toEqual([]);
    expect(state.modelsLoaded).toBe(true);
  });

  it('fetchModels.fulfilled coerces non-array data to an empty model list', () => {
    const state = reducer(initial(), fetchModels.fulfilled({ data: {}, default: 'x' }, 'r'));
    expect(state.models).toEqual([]);
    expect(state.modelsLoaded).toBe(true);
    expect(state.model).toBe(initial().model);
  });

  it('fetchProjects pending/fulfilled/rejected', () => {
    let state = reducer(initial(), fetchProjects.pending('r'));
    expect(state.projectsLoading).toBe(true);
    state = reducer(state, fetchProjects.fulfilled([{ id: 'p1' }], 'r'));
    expect(state.projectsLoading).toBe(false);
    expect(state.projects).toEqual([{ id: 'p1' }]);
    // non-array payload coerced to []
    state = reducer(state, fetchProjects.fulfilled(null, 'r'));
    expect(state.projects).toEqual([]);
    state = reducer(state, fetchProjects.rejected(null, 'r', undefined, 'oops'));
    expect(state.projectsError).toBe('oops');
  });

  it('createProject pending/fulfilled/rejected', () => {
    let state = reducer(initial(), createProject.pending('r'));
    expect(state.generationStatus).toBe(GENERATION_STATUS.GENERATING);
    state = reducer(state, createProject.fulfilled({ id: 'p1', status: 'ready' }, 'r'));
    expect(state.currentProject).toEqual({ id: 'p1', status: 'ready' });
    expect(state.generationStatus).toBe(GENERATION_STATUS.READY);
    state = reducer(state, createProject.rejected(null, 'r', undefined, 'fail'));
    expect(state.generationStatus).toBe(GENERATION_STATUS.ERROR);
    expect(state.error).toBe('fail');
  });

  it('fetchProject maps status variants and published_slug', () => {
    let state = reducer(initial(), fetchProject.pending('r'));
    expect(state.projectLoading).toBe(true);
    state = reducer(
      state,
      fetchProject.fulfilled({ id: 'p1', status: 'error', published_slug: 'abc' }, 'r')
    );
    expect(state.generationStatus).toBe(GENERATION_STATUS.ERROR);
    expect(state.publishedUrl).toBe('/canvas/p/abc');
    // generating
    state = reducer(state, fetchProject.fulfilled({ id: 'p1', status: 'generating' }, 'r'));
    expect(state.generationStatus).toBe(GENERATION_STATUS.GENERATING);
    // unknown -> idle, no slug clears stale published URL state
    state = reducer(state, fetchProject.fulfilled({ id: 'p1', status: 'weird' }, 'r'));
    expect(state.generationStatus).toBe(GENERATION_STATUS.IDLE);
    expect(state.publishedUrl).toBeNull();
    expect(state.isPublished).toBe(false);
    state = reducer(state, fetchProject.rejected(null, 'r', undefined, 'err'));
    expect(state.error).toBe('err');
  });

  it('fetchMessages pending/fulfilled/rejected', () => {
    let state = reducer(initial(), fetchMessages.pending('r'));
    expect(state.messagesLoading).toBe(true);
    state = reducer(state, fetchMessages.fulfilled([{ id: 'm1' }], 'r'));
    expect(state.messages).toEqual([{ id: 'm1' }]);
    state = reducer(state, fetchMessages.fulfilled(undefined, 'r'));
    expect(state.messages).toEqual([]);
    state = reducer(state, fetchMessages.rejected(null, 'r', undefined, 'mErr'));
    expect(state.messagesError).toBe('mErr');
  });

  it('sendMessage pending/fulfilled/rejected', () => {
    let state = reducer(initial(), sendMessage.pending('r'));
    expect(state.sending).toBe(true);
    expect(state.generationStatus).toBe(GENERATION_STATUS.GENERATING);
    state = reducer(state, sendMessage.fulfilled(undefined, 'r'));
    expect(state.sending).toBe(false);
    state = reducer(state, sendMessage.rejected(null, 'r', undefined, 'sErr'));
    expect(state.sending).toBe(false);
    expect(state.generationStatus).toBe(GENERATION_STATUS.ERROR);
    expect(state.error).toBe('sErr');
  });

  it('fetchFiles pending/fulfilled/rejected', () => {
    let state = reducer(initial(), fetchFiles.pending('r'));
    expect(state.filesLoading).toBe(true);
    state = reducer(state, fetchFiles.fulfilled([{ path: 'a' }], 'r'));
    expect(state.files).toEqual([{ path: 'a' }]);
    state = reducer(state, fetchFiles.fulfilled('not-array', 'r'));
    expect(state.files).toEqual([]);
    state = reducer(state, fetchFiles.rejected(null, 'r', undefined, 'fErr'));
    expect(state.filesError).toBe('fErr');
  });

  it('fetchFileContent fulfilled/rejected', () => {
    let state = reducer(
      initial(),
      fetchFileContent.fulfilled({ path: '/a.js', content: 'x' }, 'r')
    );
    expect(state.selectedFilePath).toBe('/a.js');
    expect(state.selectedFileContent).toBe('x');
    // missing content defaults to '' and keeps prior path
    state = reducer(state, fetchFileContent.fulfilled({}, 'r'));
    expect(state.selectedFileContent).toBe('');
    expect(state.selectedFilePath).toBe('/a.js');
    state = reducer(state, fetchFileContent.rejected(null, 'r', undefined, 'cErr'));
    expect(state.fileContentError).toBe('cErr');
  });

  it('hostProject pending/fulfilled/rejected and pollHost', () => {
    let state = reducer(initial(), hostProject.pending('r'));
    expect(state.hosting).toBe(true);
    state = reducer(state, hostProject.fulfilled({ id: 'p1' }, 'r'));
    expect(state.hosting).toBe(false);
    expect(state.currentProject).toEqual({ id: 'p1' });
    // null payload leaves currentProject untouched
    state = reducer(state, hostProject.fulfilled(null, 'r'));
    expect(state.currentProject).toEqual({ id: 'p1' });
    state = reducer(state, hostProject.rejected(null, 'r', undefined, 'hErr'));
    expect(state.error).toBe('hErr');

    state = reducer(state, pollHost.fulfilled({ id: 'p2' }, 'r'));
    expect(state.currentProject).toEqual({ id: 'p2' });
    state = reducer(state, pollHost.fulfilled(null, 'r'));
    expect(state.currentProject).toEqual({ id: 'p2' });
    state = reducer(state, pollHost.rejected(null, 'r', undefined, 'pErr'));
    expect(state.error).toBe('pErr');
  });

  it('publishProject pending/fulfilled/rejected', () => {
    let state = reducer(initial(), publishProject.pending('r'));
    expect(state.publishing).toBe(true);
    state = reducer(
      state,
      publishProject.fulfilled({ published_url: '/u', project: { id: 'p9' } }, 'r')
    );
    expect(state.publishing).toBe(false);
    expect(state.publishedUrl).toBe('/u');
    expect(state.currentProject).toEqual({ id: 'p9' });
    // empty payload keeps existing publishedUrl
    state = reducer(state, publishProject.fulfilled({}, 'r'));
    expect(state.publishedUrl).toBe('/u');
    state = reducer(state, publishProject.rejected(null, 'r', undefined, 'pubErr'));
    expect(state.error).toBe('pubErr');
  });

  it('deleteProject removes the project and clears current when it matches', () => {
    let state = {
      ...initial(),
      projects: [{ id: 'p1' }, { id: 'p2' }],
      currentProject: { id: 'p1' },
    };
    state = reducer(state, deleteProject.fulfilled('p1', 'r'));
    expect(state.projects).toEqual([{ id: 'p2' }]);
    expect(state.currentProject).toBeNull();
    // deleting a non-current id leaves currentProject alone
    state = { ...state, currentProject: { id: 'p2' } };
    state = reducer(state, deleteProject.fulfilled('nope', 'r'));
    expect(state.currentProject).toEqual({ id: 'p2' });
  });
});

describe('canvasSlice thunks', () => {
  beforeEach(() => {
    Object.values(canvasApiMock).forEach((fn) => fn.mockReset());
  });

  const run = (thunk, arg, state = { canvas: { model: 'sonnet', modelsLoaded: false } }) => {
    const dispatch = vi.fn();
    const getState = vi.fn(() => state);
    return thunk(arg)(dispatch, getState, undefined);
  };

  it('fetchModels returns raw envelope', async () => {
    canvasApiMock.listModels.mockResolvedValue({ data: [{ key: 'a' }], default: 'a' });
    const res = await run(fetchModels);
    expect(res.payload).toEqual({ data: [{ key: 'a' }], default: 'a' });
    expect(res.type).toBe('canvas/fetchModels/fulfilled');
  });

  it('fetchModels is skipped when modelsLoaded is true (condition)', async () => {
    const res = await run(fetchModels, undefined, { canvas: { modelsLoaded: true } });
    expect(res.meta.condition).toBe(true);
    expect(canvasApiMock.listModels).not.toHaveBeenCalled();
  });

  it('fetchProjects unwraps the data envelope', async () => {
    canvasApiMock.listProjects.mockResolvedValue({ data: [{ id: 'p1' }] });
    const res = await run(fetchProjects);
    expect(res.payload).toEqual([{ id: 'p1' }]);
  });

  it('fetchProjects rejects with error message on failure', async () => {
    canvasApiMock.listProjects.mockRejectedValue(new Error('down'));
    const res = await run(fetchProjects);
    expect(res.type).toBe('canvas/fetchProjects/rejected');
    expect(res.payload).toBe('down');
  });

  it('createProject passes model from state and unwraps', async () => {
    canvasApiMock.createProject.mockResolvedValue({ data: { id: 'new' } });
    const res = await run(createProject, 'make a site');
    expect(canvasApiMock.createProject).toHaveBeenCalledWith('make a site', 'sonnet');
    expect(res.payload).toEqual({ id: 'new' });
  });

  it('createProject rejects on error', async () => {
    canvasApiMock.createProject.mockRejectedValue(new Error('boom'));
    const res = await run(createProject, 'x');
    expect(res.payload).toBe('boom');
  });

  it('fetchProject unwraps and rejects', async () => {
    canvasApiMock.getProject.mockResolvedValue({ data: { id: 'p1' } });
    expect((await run(fetchProject, 'p1')).payload).toEqual({ id: 'p1' });
    canvasApiMock.getProject.mockRejectedValue(new Error('nf'));
    expect((await run(fetchProject, 'p1')).payload).toBe('nf');
  });

  it('fetchMessages, fetchFiles, fetchFileContent unwrap', async () => {
    canvasApiMock.getMessages.mockResolvedValue({ data: [{ id: 'm' }] });
    expect((await run(fetchMessages, 'p1')).payload).toEqual([{ id: 'm' }]);
    canvasApiMock.getFiles.mockResolvedValue({ data: [{ path: 'a' }] });
    expect((await run(fetchFiles, 'p1')).payload).toEqual([{ path: 'a' }]);
    canvasApiMock.getFileContent.mockResolvedValue({ data: { content: 'c' } });
    expect((await run(fetchFileContent, { id: 'p1', path: 'a' })).payload).toEqual({
      content: 'c',
    });
  });

  it('fetchMessages/fetchFiles/fetchFileContent reject on error', async () => {
    canvasApiMock.getMessages.mockRejectedValue(new Error('m'));
    expect((await run(fetchMessages, 'p1')).payload).toBe('m');
    canvasApiMock.getFiles.mockRejectedValue(new Error('f'));
    expect((await run(fetchFiles, 'p1')).payload).toBe('f');
    canvasApiMock.getFileContent.mockRejectedValue(new Error('c'));
    expect((await run(fetchFileContent, { id: 'p1', path: 'a' })).payload).toBe('c');
  });

  it('sendMessage passes model and unwraps + rejects', async () => {
    canvasApiMock.sendMessage.mockResolvedValue({ data: { ok: true } });
    const res = await run(sendMessage, { id: 'p1', prompt: 'hi' });
    expect(canvasApiMock.sendMessage).toHaveBeenCalledWith('p1', 'hi', 'sonnet');
    expect(res.payload).toEqual({ ok: true });
    canvasApiMock.sendMessage.mockRejectedValue(new Error('se'));
    expect((await run(sendMessage, { id: 'p1', prompt: 'hi' })).payload).toBe('se');
  });

  it('hostProject/pollHost/publishProject unwrap + reject', async () => {
    canvasApiMock.host.mockResolvedValue({ data: { id: 'h' } });
    expect((await run(hostProject, 'p1')).payload).toEqual({ id: 'h' });
    canvasApiMock.host.mockRejectedValue(new Error('he'));
    expect((await run(hostProject, 'p1')).payload).toBe('he');

    canvasApiMock.getHost.mockResolvedValue({ data: { id: 'g' } });
    expect((await run(pollHost, 'p1')).payload).toEqual({ id: 'g' });
    canvasApiMock.getHost.mockRejectedValue(new Error('ge'));
    expect((await run(pollHost, 'p1')).payload).toBe('ge');

    canvasApiMock.publish.mockResolvedValue({ data: { published_url: '/u' } });
    expect((await run(publishProject, 'p1')).payload).toEqual({ published_url: '/u' });
    canvasApiMock.publish.mockRejectedValue(new Error('pe'));
    expect((await run(publishProject, 'p1')).payload).toBe('pe');
  });

  it('deleteProject returns the id and rejects on error', async () => {
    canvasApiMock.deleteProject.mockResolvedValue(undefined);
    expect((await run(deleteProject, 'p1')).payload).toBe('p1');
    canvasApiMock.deleteProject.mockRejectedValue(new Error('de'));
    expect((await run(deleteProject, 'p1')).payload).toBe('de');
  });

  it('unwrap handles { data: null } and bare values', async () => {
    canvasApiMock.listProjects.mockResolvedValue({ data: null });
    expect((await run(fetchProjects)).payload).toBeNull();
    canvasApiMock.getProject.mockResolvedValue({ id: 'bare' });
    expect((await run(fetchProject, 'p1')).payload).toEqual({ id: 'bare' });
  });
});
