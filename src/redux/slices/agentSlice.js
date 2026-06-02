import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getAgents, deleteAgent, publishAgent, unpublishAgent } from '@/services/apiService';

export const fetchAgentsList = createAsyncThunk(
  'agent/fetchAgentsList',
  async (_, { signal }) => {
    const { data } = await getAgents(signal);
    return Array.isArray(data) ? data : [];
  }
);

export const removeAgent = createAsyncThunk(
  'agent/removeAgent',
  async (agentId) => {
    await deleteAgent(agentId);
    return agentId;
  }
);

export const publishAgentStatus = createAsyncThunk(
  'agent/publishAgentStatus',
  async (agentId) => {
    await publishAgent(agentId);
    return agentId;
  }
);

export const unpublishAgentStatus = createAsyncThunk(
  'agent/unpublishAgentStatus',
  async (agentId) => {
    await unpublishAgent(agentId);
    return agentId;
  }
);

const agentSlice = createSlice({
  name: 'agent',
  initialState: {
    agents: [],
    loading: false,
    error: null,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAgentsList.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAgentsList.fulfilled, (state, action) => {
        state.loading = false;
        state.agents = action.payload;
      })
      .addCase(fetchAgentsList.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(removeAgent.fulfilled, (state, action) => {
        state.agents = state.agents.filter((a) => a.id !== action.payload);
      })
      .addCase(publishAgentStatus.fulfilled, (state, action) => {
        const agent = state.agents.find((a) => a.id === action.payload);
        if (agent) agent.visibility = 'public';
      })
      .addCase(unpublishAgentStatus.fulfilled, (state, action) => {
        const agent = state.agents.find((a) => a.id === action.payload);
        if (agent) agent.visibility = 'private';
      });
  },
});

export default agentSlice.reducer;
