import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as invoiceApi from '@/services/invoiceApiService';

export const initialProjectState = {
  projects: [],
  currentProject: null,
  loading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  },
};

export const fetchProjects = createAsyncThunk(
  'project/fetchProjects',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getProjects(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchProject = createAsyncThunk(
  'project/fetchProject',
  async (id, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getProject(id);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const createProject = createAsyncThunk(
  'project/createProject',
  async (data, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.createProject(data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const updateProject = createAsyncThunk(
  'project/updateProject',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.updateProject(id, data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const deleteProject = createAsyncThunk(
  'project/deleteProject',
  async (id, { rejectWithValue }) => {
    try {
      await invoiceApi.deleteProject(id);
      return id;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

const projectSlice = createSlice({
  name: 'project',
  initialState: initialProjectState,
  reducers: {
    setCurrentProject: (state, action) => {
      state.currentProject = action.payload;
    },
    clearCurrentProject: (state) => {
      state.currentProject = null;
    },
    setPagination: (state, action) => {
      state.pagination = { ...state.pagination, ...action.payload };
    },
    setPage: (state, action) => {
      state.pagination.page = action.payload;
    },
    setPageSize: (state, action) => {
      state.pagination.limit = action.payload;
      state.pagination.page = 1; // Reset to first page on size change
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProjects.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchProjects.fulfilled, (state, action) => {
        state.loading = false;
        state.projects = action.payload.data || [];
        // Update pagination if provided by backend
        if (action.payload.pagination) {
          state.pagination = {
            ...state.pagination,
            ...action.payload.pagination,
          };
        }
      })
      .addCase(fetchProjects.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchProject.fulfilled, (state, action) => {
        state.currentProject = action.payload.data;
      })
      .addCase(createProject.fulfilled, (state, action) => {
        state.projects.push(action.payload.data);
      })
      .addCase(updateProject.fulfilled, (state, action) => {
        const index = state.projects.findIndex((p) => p.id === action.payload.data.id);
        if (index !== -1) {
          state.projects[index] = action.payload.data;
        }
      })
      .addCase(deleteProject.fulfilled, (state, action) => {
        state.projects = state.projects.filter((p) => p.id !== action.payload);
      });
  },
});

export const { setCurrentProject, clearCurrentProject, setPagination, setPage, setPageSize } =
  projectSlice.actions;
export default projectSlice.reducer;
