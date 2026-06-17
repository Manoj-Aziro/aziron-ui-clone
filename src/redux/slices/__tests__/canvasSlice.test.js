import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  GENERATION_STATUS,
  PREVIEW_MODE,
  DEVICE_SIZE,
  DEFAULT_MODEL,
} from '@/constants/canvas-constants';

// Mock the canvas API service so each thunk's payload creator resolves/rejects deterministically.
vi.mock('@/services/canvasApiService', () => ({
  canvasApi: {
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

import { canvasApi } from '@/services/canvasApiService';

import reducer, {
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
  setPreviewMode,
  setDeviceSize,
  setModel,
  selectFile,
  appendUserMessage,
  clearCurrentProject,
} from '../canvasSlice';

// Helper to drive a thunk's payload creator directly (covers the async function body).
const runThunk = (thunk, arg, api) => thunk(arg, api)(api.dispatch, api.getState, undefined);

const makeApi = (state = {}) => ({
  dispatch: vi.fn((a) => a),
  getState: vi.fn(() => state),
});

const seed = () => reducer(undefined, { type: '@@INIT' });

describe('canvasSlice', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('initial state', () => {
    it('has the expected defaults', () => {
      const state = seed();
      expect(state.projects).toEqual([]);
      expect(state.projectsLoading).toBe(false);
      expect(state.currentProject).toBeNull();
      expect(state.generationStatus).toBe(GENERATION_STATUS.IDLE);
      expect(state.previewMode).toBe(PREVIEW_MODE.PREVIEW);
      expect(state.deviceSize).toBe(DEVICE_SIZE.DESKTOP);
      expect(state.model).toBe(DEFAULT_MODEL);
      expect(state.modelsLoaded).toBe(false);
    });
  });

  describe('sync reducers', () => {
    it('setPreviewMode / setDeviceSize / setModel', () => {
      let state = seed();
      state = reducer(state, setPreviewMode(PREVIEW_MODE.CODE));
      expect(state.previewMode).toBe(PREVIEW_MODE.CODE);

      state = reducer(state, setDeviceSize(DEVICE_SIZE.MOBILE));
      expect(state.deviceSize).toBe(DEVICE_SIZE.MOBILE);

      state = reducer(state, setModel('opus'));
      expect(state.model).toBe('opus');
    });

    it('selectFile sets path and clears content/error', () => {
      const start = {
        ...seed(),
        selectedFileContent: 'old',
        fileContentError: 'boom',
      };
      const state = reducer(start, selectFile('src/App.jsx'));
      expect(state.selectedFilePath).toBe('src/App.jsx');
      expect(state.selectedFileContent).toBeNull();
      expect(state.fileContentError).toBeNull();
    });

    it('appendUserMessage pushes a local user message', () => {
      const state = reducer(seed(), appendUserMessage('hello there'));
      expect(state.messages).toHaveLength(1);
      const msg = state.messages[0];
      expect(msg.role).toBe('user');
      expect(msg.content).toBe('hello there');
      expect(msg.id).toMatch(/^local-/);
      expect(typeof msg.created_at).toBe('string');
    });

    it('clearCurrentProject resets project-scoped fields', () => {
      const start = {
        ...seed(),
        currentProject: { id: 'p1' },
        messages: [{ id: 'm1' }],
        messagesError: 'e',
        files: [{ path: 'a' }],
        filesError: 'e',
        selectedFilePath: 'a',
        selectedFileContent: 'x',
        fileContentError: 'e',
        generationStatus: GENERATION_STATUS.READY,
        publishedUrl: '/canvas/p/abc',
        previewMode: PREVIEW_MODE.CODE,
        error: 'e',
      };
      const state = reducer(start, clearCurrentProject());
      expect(state.currentProject).toBeNull();
      expect(state.messages).toEqual([]);
      expect(state.messagesError).toBeNull();
      expect(state.files).toEqual([]);
      expect(state.filesError).toBeNull();
      expect(state.selectedFilePath).toBeNull();
      expect(state.selectedFileContent).toBeNull();
      expect(state.fileContentError).toBeNull();
      expect(state.generationStatus).toBe(GENERATION_STATUS.IDLE);
      expect(state.publishedUrl).toBeNull();
      expect(state.previewMode).toBe(PREVIEW_MODE.PREVIEW);
      expect(state.error).toBeNull();
    });
  });

  describe('fetchModels', () => {
    it('payload creator returns the raw envelope and respects condition guard', async () => {
      const envelope = { data: [{ key: 'sonnet' }], default: 'sonnet' };
      canvasApi.listModels.mockResolvedValue(envelope);
      const api = makeApi({ canvas: { modelsLoaded: false } });
      const action = await runThunk(fetchModels, undefined, api);
      expect(action.payload).toEqual(envelope);
      expect(canvasApi.listModels).toHaveBeenCalled();
    });

    it('payload creator rejects with message', async () => {
      canvasApi.listModels.mockRejectedValue(new Error('models down'));
      const api = makeApi({ canvas: { modelsLoaded: false } });
      const action = await runThunk(fetchModels, undefined, api);
      expect(action.payload).toBe('models down');
    });

    it('condition prevents dispatch when models already loaded', async () => {
      // The `condition` short-circuits the thunk: the API is never called and the
      // resulting action is a condition-rejection (no payload).
      const api = makeApi({ canvas: { modelsLoaded: true } });
      const action = await runThunk(fetchModels, undefined, api);
      expect(canvasApi.listModels).not.toHaveBeenCalled();
      expect(action?.type).toMatch(/rejected/);
      expect(action?.meta?.condition).toBe(true);
    });

    it('fulfilled seeds models and picks default when current model not in list', () => {
      const start = { ...seed(), model: 'not-in-list' };
      const state = reducer(
        start,
        fetchModels.fulfilled({ data: [{ key: 'sonnet' }, { key: 'opus' }], default: 'opus' }, 'r')
      );
      expect(state.models).toHaveLength(2);
      expect(state.modelsLoaded).toBe(true);
      expect(state.model).toBe('opus');
    });

    it('fulfilled falls back to first key when no default given', () => {
      const start = { ...seed(), model: 'gone' };
      const state = reducer(
        start,
        fetchModels.fulfilled({ data: [{ key: 'sonnet' }, { key: 'opus' }] }, 'r')
      );
      expect(state.model).toBe('sonnet');
    });

    it('fulfilled keeps current model when it is in the list', () => {
      const start = { ...seed(), model: 'opus' };
      const state = reducer(
        start,
        fetchModels.fulfilled({ data: [{ key: 'sonnet' }, { key: 'opus' }], default: 'sonnet' }, 'r')
      );
      expect(state.model).toBe('opus');
    });

    it('fulfilled with empty list keeps existing model', () => {
      const start = { ...seed(), model: DEFAULT_MODEL };
      const state = reducer(start, fetchModels.fulfilled({ data: [] }, 'r'));
      expect(state.models).toEqual([]);
      expect(state.modelsLoaded).toBe(true);
      expect(state.model).toBe(DEFAULT_MODEL);
    });

    it('fulfilled with missing payload uses empty list', () => {
      const state = reducer(seed(), fetchModels.fulfilled(undefined, 'r'));
      expect(state.models).toEqual([]);
      expect(state.modelsLoaded).toBe(true);
    });
  });

  describe('fetchProjects', () => {
    it('payload creator unwraps the data envelope', async () => {
      canvasApi.listProjects.mockResolvedValue({ data: [{ id: 'p1' }] });
      const action = await runThunk(fetchProjects, undefined, makeApi());
      expect(action.payload).toEqual([{ id: 'p1' }]);
    });

    it('payload creator unwraps null data to null', async () => {
      canvasApi.listProjects.mockResolvedValue({ data: null });
      const action = await runThunk(fetchProjects, undefined, makeApi());
      expect(action.payload).toBeNull();
    });

    it('payload creator returns raw value when no data key', async () => {
      canvasApi.listProjects.mockResolvedValue([{ id: 'raw' }]);
      const action = await runThunk(fetchProjects, undefined, makeApi());
      expect(action.payload).toEqual([{ id: 'raw' }]);
    });

    it('payload creator rejects with message', async () => {
      canvasApi.listProjects.mockRejectedValue(new Error('list fail'));
      const action = await runThunk(fetchProjects, undefined, makeApi());
      expect(action.payload).toBe('list fail');
    });

    it('pending / fulfilled / rejected lifecycle', () => {
      let state = reducer(seed(), fetchProjects.pending('r'));
      expect(state.projectsLoading).toBe(true);
      expect(state.projectsError).toBeNull();

      state = reducer(state, fetchProjects.fulfilled([{ id: 'p1' }], 'r'));
      expect(state.projectsLoading).toBe(false);
      expect(state.projects).toEqual([{ id: 'p1' }]);

      state = reducer(seed(), fetchProjects.fulfilled(null, 'r'));
      expect(state.projects).toEqual([]);

      state = reducer(seed(), fetchProjects.rejected(new Error('x'), 'r', undefined, 'oops'));
      expect(state.projectsLoading).toBe(false);
      expect(state.projectsError).toBe('oops');
    });
  });

  describe('createProject', () => {
    it('payload creator passes the model from state and unwraps', async () => {
      canvasApi.createProject.mockResolvedValue({ data: { id: 'new', status: 'generating' } });
      const api = makeApi({ canvas: { model: 'opus' } });
      const action = await runThunk(createProject, 'build me a site', api);
      expect(canvasApi.createProject).toHaveBeenCalledWith('build me a site', 'opus');
      expect(action.payload).toEqual({ id: 'new', status: 'generating' });
    });

    it('payload creator rejects with message', async () => {
      canvasApi.createProject.mockRejectedValue(new Error('create fail'));
      const api = makeApi({ canvas: { model: 'sonnet' } });
      const action = await runThunk(createProject, 'p', api);
      expect(action.payload).toBe('create fail');
    });

    it('pending sets generating and clears error', () => {
      const start = { ...seed(), error: 'old' };
      const state = reducer(start, createProject.pending('r', 'prompt'));
      expect(state.generationStatus).toBe(GENERATION_STATUS.GENERATING);
      expect(state.error).toBeNull();
    });

    it('fulfilled stores project and derives status (generating)', () => {
      const state = reducer(
        seed(),
        createProject.fulfilled({ id: 'p1', status: 'generating' }, 'r')
      );
      expect(state.currentProject).toEqual({ id: 'p1', status: 'generating' });
      expect(state.generationStatus).toBe(GENERATION_STATUS.GENERATING);
    });

    it('rejected sets error status', () => {
      const state = reducer(
        seed(),
        createProject.rejected(new Error('x'), 'r', 'prompt', 'create fail')
      );
      expect(state.generationStatus).toBe(GENERATION_STATUS.ERROR);
      expect(state.error).toBe('create fail');
    });
  });

  describe('fetchProject (status mapping)', () => {
    it('payload creator unwraps', async () => {
      canvasApi.getProject.mockResolvedValue({ data: { id: 'p1', status: 'ready' } });
      const action = await runThunk(fetchProject, 'p1', makeApi());
      expect(action.payload).toEqual({ id: 'p1', status: 'ready' });
    });

    it('payload creator rejects with message', async () => {
      canvasApi.getProject.mockRejectedValue(new Error('get fail'));
      const action = await runThunk(fetchProject, 'p1', makeApi());
      expect(action.payload).toBe('get fail');
    });

    it('pending sets projectLoading', () => {
      const state = reducer(seed(), fetchProject.pending('r', 'p1'));
      expect(state.projectLoading).toBe(true);
    });

    it.each([
      ['ready', GENERATION_STATUS.READY],
      ['error', GENERATION_STATUS.ERROR],
      ['generating', GENERATION_STATUS.GENERATING],
      ['something-else', GENERATION_STATUS.IDLE],
      [undefined, GENERATION_STATUS.IDLE],
    ])('fulfilled maps project.status=%s to %s', (status, expected) => {
      const state = reducer(seed(), fetchProject.fulfilled({ id: 'p1', status }, 'r'));
      expect(state.projectLoading).toBe(false);
      expect(state.currentProject).toEqual({ id: 'p1', status });
      expect(state.generationStatus).toBe(expected);
    });

    it('fulfilled with null payload maps to idle', () => {
      const state = reducer(seed(), fetchProject.fulfilled(null, 'r'));
      expect(state.generationStatus).toBe(GENERATION_STATUS.IDLE);
    });

    it('fulfilled sets publishedUrl from published_slug', () => {
      const state = reducer(
        seed(),
        fetchProject.fulfilled({ id: 'p1', status: 'ready', published_slug: 'abc' }, 'r')
      );
      expect(state.publishedUrl).toBe('/canvas/p/abc');
    });

    it('fulfilled without slug retains existing publishedUrl', () => {
      const start = { ...seed(), publishedUrl: '/canvas/p/keep' };
      const state = reducer(start, fetchProject.fulfilled({ id: 'p1', status: 'ready' }, 'r'));
      expect(state.publishedUrl).toBe('/canvas/p/keep');
    });

    it('rejected sets error', () => {
      const state = reducer(seed(), fetchProject.rejected(new Error('x'), 'r', 'p1', 'get fail'));
      expect(state.projectLoading).toBe(false);
      expect(state.error).toBe('get fail');
    });
  });

  describe('fetchMessages', () => {
    it('payload creator unwraps', async () => {
      canvasApi.getMessages.mockResolvedValue({ data: [{ id: 'm1' }] });
      const action = await runThunk(fetchMessages, 'p1', makeApi());
      expect(action.payload).toEqual([{ id: 'm1' }]);
    });

    it('payload creator rejects with message', async () => {
      canvasApi.getMessages.mockRejectedValue(new Error('msg fail'));
      const action = await runThunk(fetchMessages, 'p1', makeApi());
      expect(action.payload).toBe('msg fail');
    });

    it('pending / fulfilled / rejected lifecycle', () => {
      let state = reducer(seed(), fetchMessages.pending('r', 'p1'));
      expect(state.messagesLoading).toBe(true);
      expect(state.messagesError).toBeNull();

      state = reducer(state, fetchMessages.fulfilled([{ id: 'm1' }], 'r'));
      expect(state.messagesLoading).toBe(false);
      expect(state.messages).toEqual([{ id: 'm1' }]);

      state = reducer(seed(), fetchMessages.fulfilled(null, 'r'));
      expect(state.messages).toEqual([]);

      state = reducer(seed(), fetchMessages.rejected(new Error('x'), 'r', 'p1', 'msg fail'));
      expect(state.messagesLoading).toBe(false);
      expect(state.messagesError).toBe('msg fail');
    });
  });

  describe('sendMessage', () => {
    it('payload creator passes model from state and unwraps', async () => {
      canvasApi.sendMessage.mockResolvedValue({ data: { status: 'generating' } });
      const api = makeApi({ canvas: { model: 'opus' } });
      const action = await runThunk(sendMessage, { id: 'p1', prompt: 'hi' }, api);
      expect(canvasApi.sendMessage).toHaveBeenCalledWith('p1', 'hi', 'opus');
      expect(action.payload).toEqual({ status: 'generating' });
    });

    it('payload creator rejects with message', async () => {
      canvasApi.sendMessage.mockRejectedValue(new Error('send fail'));
      const api = makeApi({ canvas: { model: 'sonnet' } });
      const action = await runThunk(sendMessage, { id: 'p1', prompt: 'hi' }, api);
      expect(action.payload).toBe('send fail');
    });

    it('pending sets sending and generating', () => {
      const state = reducer(seed(), sendMessage.pending('r', { id: 'p1', prompt: 'hi' }));
      expect(state.sending).toBe(true);
      expect(state.generationStatus).toBe(GENERATION_STATUS.GENERATING);
    });

    it('fulfilled clears sending', () => {
      const start = { ...seed(), sending: true };
      const state = reducer(start, sendMessage.fulfilled({ status: 'generating' }, 'r'));
      expect(state.sending).toBe(false);
    });

    it('rejected clears sending and sets error status', () => {
      const start = { ...seed(), sending: true };
      const state = reducer(
        start,
        sendMessage.rejected(new Error('x'), 'r', { id: 'p1', prompt: 'hi' }, 'send fail')
      );
      expect(state.sending).toBe(false);
      expect(state.generationStatus).toBe(GENERATION_STATUS.ERROR);
      expect(state.error).toBe('send fail');
    });
  });

  describe('fetchFiles', () => {
    it('payload creator unwraps', async () => {
      canvasApi.getFiles.mockResolvedValue({ data: [{ path: 'a' }] });
      const action = await runThunk(fetchFiles, 'p1', makeApi());
      expect(action.payload).toEqual([{ path: 'a' }]);
    });

    it('payload creator rejects with message', async () => {
      canvasApi.getFiles.mockRejectedValue(new Error('files fail'));
      const action = await runThunk(fetchFiles, 'p1', makeApi());
      expect(action.payload).toBe('files fail');
    });

    it('pending / fulfilled / rejected lifecycle', () => {
      let state = reducer(seed(), fetchFiles.pending('r', 'p1'));
      expect(state.filesLoading).toBe(true);
      expect(state.filesError).toBeNull();

      state = reducer(state, fetchFiles.fulfilled([{ path: 'a' }], 'r'));
      expect(state.filesLoading).toBe(false);
      expect(state.files).toEqual([{ path: 'a' }]);

      state = reducer(seed(), fetchFiles.fulfilled(null, 'r'));
      expect(state.files).toEqual([]);

      state = reducer(seed(), fetchFiles.rejected(new Error('x'), 'r', 'p1', 'files fail'));
      expect(state.filesLoading).toBe(false);
      expect(state.filesError).toBe('files fail');
    });
  });

  describe('fetchFileContent', () => {
    it('payload creator unwraps', async () => {
      canvasApi.getFileContent.mockResolvedValue({ data: { path: 'a', content: 'x' } });
      const action = await runThunk(fetchFileContent, { id: 'p1', path: 'a' }, makeApi());
      expect(canvasApi.getFileContent).toHaveBeenCalledWith('p1', 'a');
      expect(action.payload).toEqual({ path: 'a', content: 'x' });
    });

    it('payload creator rejects with message', async () => {
      canvasApi.getFileContent.mockRejectedValue(new Error('content fail'));
      const action = await runThunk(fetchFileContent, { id: 'p1', path: 'a' }, makeApi());
      expect(action.payload).toBe('content fail');
    });

    it('fulfilled sets path and content', () => {
      const state = reducer(
        seed(),
        fetchFileContent.fulfilled({ path: 'src/App.jsx', content: 'code' }, 'r')
      );
      expect(state.selectedFilePath).toBe('src/App.jsx');
      expect(state.selectedFileContent).toBe('code');
      expect(state.fileContentError).toBeNull();
    });

    it('fulfilled with no path keeps existing path; empty content falls back to ""', () => {
      const start = { ...seed(), selectedFilePath: 'keep' };
      const state = reducer(start, fetchFileContent.fulfilled({}, 'r'));
      expect(state.selectedFilePath).toBe('keep');
      expect(state.selectedFileContent).toBe('');
    });

    it('fulfilled with null payload falls back to empty content', () => {
      const start = { ...seed(), selectedFilePath: 'keep' };
      const state = reducer(start, fetchFileContent.fulfilled(null, 'r'));
      expect(state.selectedFileContent).toBe('');
      expect(state.selectedFilePath).toBe('keep');
    });

    it('rejected sets fileContentError', () => {
      const state = reducer(
        seed(),
        fetchFileContent.rejected(new Error('x'), 'r', { id: 'p1', path: 'a' }, 'content fail')
      );
      expect(state.fileContentError).toBe('content fail');
    });
  });

  describe('hostProject', () => {
    it('payload creator unwraps', async () => {
      canvasApi.host.mockResolvedValue({ data: { id: 'p1', host_status: 'provisioning' } });
      const action = await runThunk(hostProject, 'p1', makeApi());
      expect(action.payload).toEqual({ id: 'p1', host_status: 'provisioning' });
    });

    it('payload creator rejects with message', async () => {
      canvasApi.host.mockRejectedValue(new Error('host fail'));
      const action = await runThunk(hostProject, 'p1', makeApi());
      expect(action.payload).toBe('host fail');
    });

    it('pending sets hosting and clears error', () => {
      const start = { ...seed(), error: 'old' };
      const state = reducer(start, hostProject.pending('r', 'p1'));
      expect(state.hosting).toBe(true);
      expect(state.error).toBeNull();
    });

    it('fulfilled clears hosting and sets currentProject when payload present', () => {
      const state = reducer(seed(), hostProject.fulfilled({ id: 'p1' }, 'r'));
      expect(state.hosting).toBe(false);
      expect(state.currentProject).toEqual({ id: 'p1' });
    });

    it('fulfilled with empty payload does not overwrite currentProject', () => {
      const start = { ...seed(), currentProject: { id: 'kept' }, hosting: true };
      const state = reducer(start, hostProject.fulfilled(null, 'r'));
      expect(state.hosting).toBe(false);
      expect(state.currentProject).toEqual({ id: 'kept' });
    });

    it('rejected clears hosting and sets error', () => {
      const start = { ...seed(), hosting: true };
      const state = reducer(start, hostProject.rejected(new Error('x'), 'r', 'p1', 'host fail'));
      expect(state.hosting).toBe(false);
      expect(state.error).toBe('host fail');
    });
  });

  describe('pollHost', () => {
    it('payload creator unwraps', async () => {
      canvasApi.getHost.mockResolvedValue({ data: { id: 'p1', host_status: 'live' } });
      const action = await runThunk(pollHost, 'p1', makeApi());
      expect(action.payload).toEqual({ id: 'p1', host_status: 'live' });
    });

    it('payload creator rejects with message', async () => {
      canvasApi.getHost.mockRejectedValue(new Error('poll fail'));
      const action = await runThunk(pollHost, 'p1', makeApi());
      expect(action.payload).toBe('poll fail');
    });

    it('fulfilled sets currentProject when payload present', () => {
      const state = reducer(seed(), pollHost.fulfilled({ id: 'p1', host_status: 'live' }, 'r'));
      expect(state.currentProject).toEqual({ id: 'p1', host_status: 'live' });
    });

    it('fulfilled with empty payload leaves currentProject untouched', () => {
      const start = { ...seed(), currentProject: { id: 'kept' } };
      const state = reducer(start, pollHost.fulfilled(null, 'r'));
      expect(state.currentProject).toEqual({ id: 'kept' });
    });

    it('rejected stores error', () => {
      const state = reducer(seed(), pollHost.rejected(new Error('x'), 'r', 'p1', 'poll fail'));
      expect(state.error).toBe('poll fail');
    });
  });

  describe('publishProject', () => {
    it('payload creator unwraps', async () => {
      canvasApi.publish.mockResolvedValue({ data: { published_url: 'https://x' } });
      const action = await runThunk(publishProject, 'p1', makeApi());
      expect(action.payload).toEqual({ published_url: 'https://x' });
    });

    it('payload creator rejects with message', async () => {
      canvasApi.publish.mockRejectedValue(new Error('publish fail'));
      const action = await runThunk(publishProject, 'p1', makeApi());
      expect(action.payload).toBe('publish fail');
    });

    it('pending sets publishing and clears error', () => {
      const start = { ...seed(), error: 'old' };
      const state = reducer(start, publishProject.pending('r', 'p1'));
      expect(state.publishing).toBe(true);
      expect(state.error).toBeNull();
    });

    it('fulfilled sets publishedUrl and currentProject', () => {
      const state = reducer(
        seed(),
        publishProject.fulfilled(
          { published_url: 'https://x', project: { id: 'p1' } },
          'r'
        )
      );
      expect(state.publishing).toBe(false);
      expect(state.publishedUrl).toBe('https://x');
      expect(state.currentProject).toEqual({ id: 'p1' });
    });

    it('fulfilled without url/project keeps existing values', () => {
      const start = { ...seed(), publishedUrl: '/keep', currentProject: { id: 'kept' } };
      const state = reducer(start, publishProject.fulfilled({}, 'r'));
      expect(state.publishedUrl).toBe('/keep');
      expect(state.currentProject).toEqual({ id: 'kept' });
    });

    it('fulfilled with null payload keeps existing values', () => {
      const start = { ...seed(), publishedUrl: '/keep', currentProject: { id: 'kept' } };
      const state = reducer(start, publishProject.fulfilled(null, 'r'));
      expect(state.publishedUrl).toBe('/keep');
      expect(state.currentProject).toEqual({ id: 'kept' });
    });

    it('rejected clears publishing and sets error', () => {
      const start = { ...seed(), publishing: true };
      const state = reducer(
        start,
        publishProject.rejected(new Error('x'), 'r', 'p1', 'publish fail')
      );
      expect(state.publishing).toBe(false);
      expect(state.error).toBe('publish fail');
    });
  });

  describe('deleteProject', () => {
    it('payload creator returns the id on success', async () => {
      canvasApi.deleteProject.mockResolvedValue(undefined);
      const action = await runThunk(deleteProject, 'p1', makeApi());
      expect(canvasApi.deleteProject).toHaveBeenCalledWith('p1');
      expect(action.payload).toBe('p1');
    });

    it('payload creator rejects with message', async () => {
      canvasApi.deleteProject.mockRejectedValue(new Error('del fail'));
      const action = await runThunk(deleteProject, 'p1', makeApi());
      expect(action.payload).toBe('del fail');
    });

    it('fulfilled removes the project from the list', () => {
      const start = { ...seed(), projects: [{ id: 'p1' }, { id: 'p2' }] };
      const state = reducer(start, deleteProject.fulfilled('p1', 'r'));
      expect(state.projects).toEqual([{ id: 'p2' }]);
    });

    it('fulfilled clears currentProject when it is the deleted one', () => {
      const start = {
        ...seed(),
        projects: [{ id: 'p1' }],
        currentProject: { id: 'p1' },
      };
      const state = reducer(start, deleteProject.fulfilled('p1', 'r'));
      expect(state.currentProject).toBeNull();
    });

    it('fulfilled keeps currentProject when a different project is deleted', () => {
      const start = {
        ...seed(),
        projects: [{ id: 'p1' }, { id: 'p2' }],
        currentProject: { id: 'p2' },
      };
      const state = reducer(start, deleteProject.fulfilled('p1', 'r'));
      expect(state.currentProject).toEqual({ id: 'p2' });
    });
  });
});
