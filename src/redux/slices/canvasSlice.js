import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

import { canvasApi } from '@/services/canvasApiService';
import { getDiscoveryModels } from '@/services/apiService';
import {
  GENERATION_STATUS,
  PREVIEW_MODE,
  DEVICE_SIZE,
  DEFAULT_MODEL,
} from '@/constants/canvas-constants';

// Unwrap the { data: ... } envelope. Must check for the `data` key explicitly:
// the backend returns { data: null } for empty lists (Go nil slice -> null), and
// `res?.data ?? res` would wrongly fall back to the wrapper object in that case.
const unwrap = (res) => (res && typeof res === 'object' && 'data' in res ? res.data : res);

const asArray = (v) => (Array.isArray(v) ? v : []);

// Discovery provider key -> { llm: provider string pulse/FusionX expects, label: group heading }.
// The model "key" sent to pulse is `${llm}/${modelId}` so the backend can resolve the real model
// without a hardcoded map (pulse canvas_models.lookupModel parses the provider/model key).
const PROVIDER_META = {
  anthropic: { llm: 'anthropic', label: 'Anthropic' },
  openai: { llm: 'openai', label: 'OpenAI' },
  grok: { llm: 'xai', label: 'xAI' },
};
// Stable render order so the default (first entry) is a Claude model and the groups don't
// reshuffle between loads (Go encodes maps in randomized key order).
const PROVIDER_ORDER = ['anthropic', 'openai', 'grok'];

const prettyModelLabel = (id) =>
  String(id || '')
    .replace(/[-_]/g, ' ')
    .replace(/\bgpt\b/gi, 'GPT')
    .replace(/\bclaude\b/gi, 'Claude')
    .replace(/\bgrok\b/gi, 'Grok')
    .replace(/\s+/g, ' ')
    .trim();

// Build the picker catalog from the user's REAL accessible models
// (GET /api/v1/search/discovery/models — per-user filtered; body.data keyed by provider,
// each value `[{ provider, models: [...] }]`).
const catalogFromDiscovery = (body) => {
  const groups = body?.data || {};
  const order = Object.keys(groups).sort((a, b) => {
    const ia = PROVIDER_ORDER.indexOf(a);
    const ib = PROVIDER_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const out = [];
  for (const prov of order) {
    const meta = PROVIDER_META[prov] || { llm: prov, label: prov };
    const models = groups[prov]?.[0]?.models || [];
    for (const m of models) {
      out.push({ key: `${meta.llm}/${m}`, label: prettyModelLabel(m), group: meta.label });
    }
  }
  return out;
};

// Loads the selectable model catalog (once). Primary source is the user's REAL accessible
// models from the Aziron discovery API; if that is empty/unavailable we fall back to the
// pulse-baked /canvas/models catalog so the picker is never empty. Returns the
// { data: [...], default } envelope fetchModels.fulfilled expects.
export const fetchModels = createAsyncThunk(
  'canvas/fetchModels',
  async (_, { rejectWithValue }) => {
    try {
      const res = await getDiscoveryModels(); // axios response; res.data is the JSON body
      const list = catalogFromDiscovery(res?.data);
      if (list.length > 0) {
        return { data: list, default: list[0].key };
      }
      return await canvasApi.listModels(); // discovery returned nothing -> baked fallback
    } catch (error) {
      try {
        return await canvasApi.listModels(); // discovery unreachable -> baked fallback
      } catch {
        return rejectWithValue(error.message);
      }
    }
  },
  {
    condition: (_, { getState }) => !getState().canvas.modelsLoaded,
  }
);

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

// Published apps shared to the user (org-wide / targeted) but not owned by them.
export const fetchAccessible = createAsyncThunk(
  'canvas/fetchAccessible',
  async (_, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.listAccessible());
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// createProject now returns immediately (status=generating); UI polls via fetchProject.
export const createProject = createAsyncThunk(
  'canvas/createProject',
  async (prompt, { getState, rejectWithValue }) => {
    try {
      const model = getState().canvas.model;
      return unwrap(await canvasApi.createProject(prompt, model));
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
  async ({ id, prompt }, { getState, rejectWithValue }) => {
    try {
      const model = getState().canvas.model;
      return unwrap(await canvasApi.sendMessage(id, prompt, model));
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

export const unpublishProject = createAsyncThunk(
  'canvas/unpublishProject',
  async (id, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.unpublish(id));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const deleteProject = createAsyncThunk(
  'canvas/deleteProject',
  async (id, { rejectWithValue }) => {
    try {
      await canvasApi.deleteProject(id);
      return id;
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
  accessible: [],
  accessibleLoading: false,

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
  model: DEFAULT_MODEL,
  models: [],
  modelsLoaded: false,

  hosting: false,
  publishing: false,
  publishedUrl: null,
  isPublished: false,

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
    setModel(state, action) {
      state.model = action.payload;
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
      state.isPublished = false;
      state.previewMode = PREVIEW_MODE.PREVIEW;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // ── model catalog ────────────────────────────────────────────────────
      .addCase(fetchModels.fulfilled, (state, action) => {
        const list = asArray(action.payload?.data);
        state.models = list;
        state.modelsLoaded = true;
        const keys = list.map((m) => m.key);
        if (list.length > 0 && !keys.includes(state.model)) {
          state.model = action.payload?.default || keys[0];
        }
      })

      // ── projects list ────────────────────────────────────────────────────
      .addCase(fetchProjects.pending, (state) => {
        state.projectsLoading = true;
        state.projectsError = null;
      })
      .addCase(fetchProjects.fulfilled, (state, action) => {
        state.projectsLoading = false;
        state.projects = asArray(action.payload);
      })
      .addCase(fetchProjects.rejected, (state, action) => {
        state.projectsLoading = false;
        state.projectsError = action.payload;
      })

      // ── accessible (shared/published) apps ───────────────────────────────
      .addCase(fetchAccessible.pending, (state) => {
        state.accessibleLoading = true;
      })
      .addCase(fetchAccessible.fulfilled, (state, action) => {
        state.accessibleLoading = false;
        state.accessible = asArray(action.payload);
      })
      .addCase(fetchAccessible.rejected, (state) => {
        state.accessibleLoading = false;
        state.accessible = [];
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
        state.isPublished = Boolean(action.payload?.published_slug);
        state.publishedUrl = action.payload?.published_slug
          ? `/canvas/p/${action.payload.published_slug}`
          : null;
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
        state.messages = asArray(action.payload);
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
        state.files = asArray(action.payload);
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
        state.isPublished = true;
        state.publishedUrl = action.payload?.published_url || state.publishedUrl;
        if (action.payload?.project) state.currentProject = action.payload.project;
      })
      .addCase(publishProject.rejected, (state, action) => {
        state.publishing = false;
        state.error = action.payload;
      })

      // ── unpublish ─────────────────────────────────────────────────────────
      .addCase(unpublishProject.pending, (state) => {
        state.publishing = true;
        state.error = null;
      })
      .addCase(unpublishProject.fulfilled, (state) => {
        state.publishing = false;
        state.isPublished = false;
        state.publishedUrl = null;
        if (state.currentProject) state.currentProject.published_slug = null;
      })
      .addCase(unpublishProject.rejected, (state, action) => {
        state.publishing = false;
        state.error = action.payload;
      })

      // ── delete ────────────────────────────────────────────────────────────
      .addCase(deleteProject.fulfilled, (state, action) => {
        state.projects = state.projects.filter((p) => p.id !== action.payload);
        if (state.currentProject?.id === action.payload) {
          state.currentProject = null;
        }
      });
  },
});

export const {
  setPreviewMode,
  setDeviceSize,
  setModel,
  selectFile,
  appendUserMessage,
  clearCurrentProject,
} = canvasSlice.actions;

export default canvasSlice.reducer;
