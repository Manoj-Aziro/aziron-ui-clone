import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

const generateId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const initialState = {
  agentChats: {}, // { [agentId]: { messages: [], currentQuery: '', status: 'idle', error: null } }
};

const ensureAgentState = (state, agentId) => {
  if (!state.agentChats[agentId]) {
    state.agentChats[agentId] = { messages: [], currentQuery: '', status: 'idle', error: null };
  }
  return state.agentChats[agentId];
};

let chatServiceCache;

const getChatService = async () => {
  if (chatServiceCache) {
    return chatServiceCache;
  }

  const module = await import('@/services/chatService');
  chatServiceCache = module.default ?? module;
  return chatServiceCache;
};

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
  async ({ agentId, message, orchestration_mode = 'buffer', agent }, { rejectWithValue, dispatch, getState }) => {
    try {
      // Check if this is a flow
      if (agent?.isFlow) {
        // Execute flow with SSE streaming using fetch
        const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';
        const token = getState().auth.token;
        
        const response = await fetch(
          `${baseUrl}/api/v1/flows/${agentId}/execute/stream`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({ "variables": { user_prompt: message } }),
          }
        );

        if (!response.ok) {
          throw new Error(`Flow execution failed: ${response.statusText}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let hasReceivedData = false;
        let buffer = '';

        const processStream = async () => {
          try {
            while (true) {
              const { done, value } = await reader.read();
              
              if (done) break;
              
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || ''; // Keep incomplete line in buffer

              for (const line of lines) {
                if (!line.trim() || line.startsWith(':')) continue;
                
                if (line.startsWith('event:')) {
                  const eventType = line.substring(6).trim();
                  continue;
                }
                
                if (line.startsWith('data:')) {
                  const data = line.substring(5).trim();
                  
                  try {
                    const parsed = JSON.parse(data);
                    hasReceivedData = true;
                    
                    // Only show notifications with type === 'notification' and priority 'high' or 'medium'
                    if (parsed.type === 'notification') {
                      const priority = parsed.event?.priority || parsed.priority || '';
                      if (priority === 'high' || priority === 'medium') {
                        dispatch(addFlowNotification({ agentId, notification: parsed }));
                      }
                    } else if (parsed.type === 'complete' || parsed.status === 'completed') {
                      // Flow completed
                      return { agentId, response: { content: '✅ Flow execution completed', model: 'flow', data: parsed } };
                    } else if (parsed.type === 'error') {
                      throw new Error(parsed.error || 'Flow execution failed');
                    }
                    // Silently ignore other event types (progress, status updates, low priority notifications, etc.)
                  } catch (parseError) {
                    console.error('Failed to parse SSE data:', parseError, data);
                  }
                }
              }
            }
            
            // Stream ended
            return { 
              agentId, 
              response: { 
                content: hasReceivedData ? '✅ Flow execution completed' : '⚠️ Flow execution completed without notifications', 
                model: 'flow' 
              } 
            };
          } catch (error) {
            console.error('Stream processing error:', error);
            if (!hasReceivedData) {
              throw error;
            }
            return { agentId, response: { content: '⚠️ Flow execution completed with errors', model: 'flow' } };
          }
        };

        return await processStream();
      } else {
        // Regular agent message
        const chatService = await getChatService();
        const response = await chatService.sendMessage({ agentId, message, orchestration_mode });
        return { agentId, response };
      }
    } catch (error) {
      const messageText =
        error?.response?.data?.message ??
        error?.message ??
        'Unable to send message. Please try again.';
      return rejectWithValue({ agentId, error: messageText });
    }
  }
);

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    addUserMessage(state, action) {
      const { agentId, message } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'user',
        data: message,
        model: null,
        error: false,
      });
    },
    addAgentMessage(state, action) {
      const { agentId, response } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: response?.id ?? generateId(),
        sender: 'agent',
        data: response?.content ?? '',
        model: response?.model ?? undefined,
        error: false,
      });
      agentState.currentQuery = '';
      agentState.status = 'succeeded';
      agentState.error = null;
    },
    addFlowNotification(state, action) {
      const { agentId, notification } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      
      // Extract message content from notification
      const messageContent = notification?.message?.content || notification?.event?.message || 'Flow notification received';
      const eventType = notification?.event?.type || notification?.type || 'notification';
      const nodeId = notification?.event?.node_id || notification?.node_id || '';
      const nodeName = notification?.event?.node_name || notification?.node_name || '';
      
      agentState.messages.push({
        id: notification?.event_id || notification?.id || generateId(),
        sender: 'agent',
        data: messageContent,
        model: 'flow-notification',
        error: false,
        metadata: {
          eventType,
          nodeId,
          nodeName,
          timestamp: notification?.timestamp || new Date().toISOString(),
          flowId: notification?.flow_id,
          executionId: notification?.execution_id,
        },
      });
    },
    addErrorMessage(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'agent',
        data: error ?? 'Something went wrong. Please try again.',
        model: undefined,
        error: true,
      });
      agentState.status = 'failed';
      agentState.error = error ?? 'Something went wrong. Please try again.';
    },
    setCurrentQuery(state, action) {
      const { agentId, query } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.currentQuery = query;
    },
    resetChat(state, action) {
      const { agentId } = action.payload;
      state.agentChats[agentId] = { messages: [], currentQuery: '', status: 'idle', error: null };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendAgentMessage.pending, (state, action) => {
        const { agentId, message } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);

        if (message?.trim()) {
          agentState.messages.push({
            id: generateId(),
            sender: 'user',
            data: message,
            model: null,
            error: false,
          });
        }

        agentState.status = 'loading';
        agentState.error = null;
      })
      .addCase(sendAgentMessage.fulfilled, (state, action) => {
        const { agentId, response } = action.payload;
        const agentState = ensureAgentState(state, agentId);

        agentState.messages.push({
          id: response?.id ?? generateId(),
          sender: 'agent',
          data: response?.content ?? '',
          model: response?.model ?? undefined,
          error: false,
        });
        agentState.currentQuery = '';
        agentState.status = 'succeeded';
        agentState.error = null;
      })
      .addCase(sendAgentMessage.rejected, (state, action) => {
        const {
          payload,
          meta: {
            arg: { agentId },
          },
          error,
        } = action;
        const agentState = ensureAgentState(state, agentId);
        const errorMessage =
          payload?.error ?? error?.message ?? 'Something went wrong. Please try again.';

        agentState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: errorMessage,
          model: undefined,
          error: true,
        });
        agentState.status = 'failed';
        agentState.error = errorMessage;
      });
  },
});

export const { addUserMessage, addAgentMessage, addFlowNotification, addErrorMessage, setCurrentQuery, resetChat } =
  chatSlice.actions;

export default chatSlice.reducer;
