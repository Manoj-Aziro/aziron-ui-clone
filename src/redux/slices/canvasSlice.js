import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

import { canvasApi } from '@/services/canvasApiService';
import { GENERATION_STATUS, PREVIEW_MODE, DEVICE_SIZE } from '@/constants/canvas-constants';

const unwrap = (res) => res?.data ?? res;

export const fetchProjects = createAsyncThunk(
  'canvas/fetchProjects',
  async (_, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.listProjects());
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// createProject now returns immediately (status=generating); UI polls via fetchProject.
export const createProject = createAsyncThunk(
  'canvas/createProject',
  async (prompt, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.createProject(prompt));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchProject = createAsyncThunk(
  'canvas/fetchProject',
  async (id, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.getProject(id));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchMessages = createAsyncThunk(
  'canvas/fetchMessages',
  async (id, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.getMessages(id));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// sendMessage now returns immediately (status=generating); UI polls via fetchProject + fetchMessages.
export const sendMessage = createAsyncThunk(
  'canvas/sendMessage',
  async ({ id, prompt }, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.sendMessage(id, prompt));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchFiles = createAsyncThunk('canvas/fetchFiles', async (id, { rejectWithValue }) => {
  try {
    return unwrap(await canvasApi.getFiles(id));
  } catch (error) {
    return rejectWithValue(error.message);
  }
});

export const fetchFileContent = createAsyncThunk(
  'canvas/fetchFileContent',
  async ({ id, path }, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.getFileContent(id, path));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const hostProject = createAsyncThunk(
  'canvas/hostProject',
  async (id, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.host(id));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const pollHost = createAsyncThunk('canvas/pollHost', async (id, { rejectWithValue }) => {
  try {
    return unwrap(await canvasApi.getHost(id));
  } catch (error) {
    return rejectWithValue(error.message);
  }
});

export const publishProject = createAsyncThunk(
  'canvas/publishProject',
  async (id, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.publish(id));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

const statusFromProject = (project) => {
  switch (project?.status) {
    case 'ready':
      return GENERATION_STATUS.READY;
    case 'error':
      return GENERATION_STATUS.ERROR;
    case 'generating':
      return GENERATION_STATUS.GENERATING;
    default:
      return GENERATION_STATUS.IDLE;
  }
};

const initialState = {
  projects: [],
  projectsLoading: false,
  projectsError: null,

  currentProject: null,
  projectLoading: false,

  messages: [],
  messagesLoading: false,
  messagesError: null,

  files: [],
  filesLoading: false,
  filesError: null,
  selectedFilePath: null,
  selectedFileContent: null,
  fileContentError: null,

  generationStatus: GENERATION_STATUS.IDLE,
  sending: false,

  previewMode: PREVIEW_MODE.PREVIEW,
  deviceSize: DEVICE_SIZE.DESKTOP,

  hosting: false,
  publishing: false,
  publishedUrl: null,

  error: null,
};

const canvasSlice = createSlice({
  name: 'canvas',
  initialState,
  reducers: {
    setPreviewMode(state, action) {
      state.previewMode = action.payload;
    },
    setDeviceSize(state, action) {
      state.deviceSize = action.payload;
    },
    selectFile(state, action) {
      state.selectedFilePath = action.payload;
      state.selectedFileContent = null;
      state.fileContentError = null;
    },
    appendUserMessage(state, action) {
      state.messages.push({
        id: `local-${Date.now()}`,
        role: 'user',
        content: action.payload,
        created_at: new Date().toISOString(),
      });
    },
    clearCurrentProject(state) {
      state.currentProject = null;
      state.messages = [];
      state.messagesError = null;
      state.files = [];
      state.filesError = null;
      state.selectedFilePath = null;
      state.selectedFileContent = null;
      state.fileContentError = null;
      state.generationStatus = GENERATION_STATUS.IDLE;
      state.publishedUrl = null;
      state.previewMode = PREVIEW_MODE.PREVIEW;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // ── projects list ────────────────────────────────────────────────────
      .addCase(fetchProjects.pending, (state) => {
        state.projectsLoading = true;
        state.projectsError = null;
      })
      .addCase(fetchProjects.fulfilled, (state, action) => {
        state.projectsLoading = false;
        state.projects = action.payload || [];
      })
      .addCase(fetchProjects.rejected, (state, action) => {
        state.projectsLoading = false;
        state.projectsError = action.payload;
      })

      // ── create (returns immediately; status=generating; UI polls) ────────
      .addCase(createProject.pending, (state) => {
        state.generationStatus = GENERATION_STATUS.GENERATING;
        state.error = null;
      })
      .addCase(createProject.fulfilled, (state, action) => {
        state.currentProject = action.payload;
        state.generationStatus = statusFromProject(action.payload);
      })
      .addCase(createProject.rejected, (state, action) => {
        state.generationStatus = GENERATION_STATUS.ERROR;
        state.error = action.payload;
      })

      // ── poll / load one project ──────────────────────────────────────────
      .addCase(fetchProject.pending, (state) => {
        state.projectLoading = true;
      })
      .addCase(fetchProject.fulfilled, (state, action) => {
        state.projectLoading = false;
        state.currentProject = action.payload;
        const newStatus = statusFromProject(action.payload);
        state.generationStatus = newStatus;
        state.publishedUrl = action.payload?.published_slug
          ? `/canvas/p/${action.payload.published_slug}`
          : state.publishedUrl;
      })
      .addCase(fetchProject.rejected, (state, action) => {
        state.projectLoading = false;
        state.error = action.payload;
      })

      // ── messages ─────────────────────────────────────────────────────────
      .addCase(fetchMessages.pending, (state) => {
        state.messagesLoading = true;
        state.messagesError = null;
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        state.messagesLoading = false;
        state.messages = action.payload || [];
      })
      .addCase(fetchMessages.rejected, (state, action) => {
        state.messagesLoading = false;
        state.messagesError = action.payload;
      })

      // ── send message (returns immediately; polls via fetchProject) ────────
      .addCase(sendMessage.pending, (state) => {
        state.sending = true;
        state.generationStatus = GENERATION_STATUS.GENERATING;
      })
      .addCase(sendMessage.fulfilled, (state) => {
        // The backend now returns immediately with just the user_message + status=generating.
        // The UI polls fetchProject + fetchMessages until status=ready/error.
        state.sending = false;
      })
      .addCase(sendMessage.rejected, (state, action) => {
        state.sending = false;
        state.generationStatus = GENERATION_STATUS.ERROR;
        state.error = action.payload;
      })

      // ── files ─────────────────────────────────────────────────────────────
      .addCase(fetchFiles.pending, (state) => {
        state.filesLoading = true;
        state.filesError = null;
      })
      .addCase(fetchFiles.fulfilled, (state, action) => {
        state.filesLoading = false;
        state.files = action.payload || [];
      })
      .addCase(fetchFiles.rejected, (state, action) => {
        state.filesLoading = false;
        state.filesError = action.payload;
      })
      .addCase(fetchFileContent.fulfilled, (state, action) => {
        state.selectedFilePath = action.payload?.path || state.selectedFilePath;
        state.selectedFileContent = action.payload?.content ?? '';
        state.fileContentError = null;
      })
      .addCase(fetchFileContent.rejected, (state, action) => {
        state.fileContentError = action.payload;
      })

      // ── host ──────────────────────────────────────────────────────────────
      .addCase(hostProject.pending, (state) => {
        state.hosting = true;
        state.error = null;
      })
      .addCase(hostProject.fulfilled, (state, action) => {
        state.hosting = false;
        if (action.payload) state.currentProject = action.payload;
      })
      .addCase(hostProject.rejected, (state, action) => {
        state.hosting = false;
        state.error = action.payload;
      })
      .addCase(pollHost.fulfilled, (state, action) => {
        if (action.payload) state.currentProject = action.payload;
      })
      .addCase(pollHost.rejected, (state, action) => {
        // Don't surface host-poll errors as top-level error; just log.
        state.error = action.payload;
      })

      // ── publish ───────────────────────────────────────────────────────────
      .addCase(publishProject.pending, (state) => {
        state.publishing = true;
        state.error = null;
      })
      .addCase(publishProject.fulfilled, (state, action) => {
        state.publishing = false;
        state.publishedUrl = action.payload?.published_url || state.publishedUrl;
        if (action.payload?.project) state.currentProject = action.payload.project;
      })
      .addCase(publishProject.rejected, (state, action) => {
        state.publishing = false;
        state.error = action.payload;
      });
  },
});

export const { setPreviewMode, setDeviceSize, selectFile, appendUserMessage, clearCurrentProject } =
  canvasSlice.actions;

export default canvasSlice.reducer;
