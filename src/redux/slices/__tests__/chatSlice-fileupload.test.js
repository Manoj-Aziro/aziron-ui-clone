import { describe, it, expect, vi, beforeEach } from 'vitest';

import {
  sendAgentMessage,
  addUserMessage,
  addAgentMessage,
  updateFileUploadProgress,
  resetChat,
} from '../chatSlice';

import { configureStore } from '@reduxjs/toolkit';

import chatReducer from '../chatSlice';

// Mock fetch

global.fetch = vi.fn();

global.XMLHttpRequest = vi.fn(() => ({
  open: vi.fn(),

  send: vi.fn(),

  setRequestHeader: vi.fn(),

  upload: {
    addEventListener: vi.fn(),
  },

  addEventListener: vi.fn(),

  status: 200,

  statusText: 'OK',

  responseText: '{"content": "test response"}',
}));

describe('chatSlice - File Upload Features', () => {
  let store;

  beforeEach(() => {
    store = configureStore({
      reducer: {
        chat: chatReducer,

        auth: () => ({ token: 'test-token' }),
      },
    });

    vi.clearAllMocks();
  });

  describe('File Upload Progress Tracking', () => {
    it('should update file upload progress', () => {
      const agentId = 'agent-1';

      // Add a user message with file attachments

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Analyze this file',

          fileAttachments: [
            {
              name: 'test.pdf',

              size: 1024,

              type: 'application/pdf',

              uploadProgress: 0,

              uploadStatus: 'idle',
            },
          ],
        })
      );

      // Update progress

      store.dispatch(
        updateFileUploadProgress({
          agentId,

          fileAttachments: [
            {
              name: 'test.pdf',

              size: 1024,

              type: 'application/pdf',

              uploadProgress: 50,

              uploadStatus: 'uploading',
            },
          ],
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const lastUserMessage = [...messages].reverse().find((msg) => msg.sender === 'user');

      expect(lastUserMessage.fileAttachments[0].uploadProgress).toBe(50);

      expect(lastUserMessage.fileAttachments[0].uploadStatus).toBe('uploading');
    });

    it('should update progress for multiple files', () => {
      const agentId = 'agent-1';

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Analyze files',

          fileAttachments: [
            {
              name: 'file1.pdf',

              size: 1024,

              uploadProgress: 0,

              uploadStatus: 'idle',
            },

            {
              name: 'file2.pdf',

              size: 2048,

              uploadProgress: 0,

              uploadStatus: 'idle',
            },
          ],
        })
      );

      store.dispatch(
        updateFileUploadProgress({
          agentId,

          fileAttachments: [
            {
              name: 'file1.pdf',

              size: 1024,

              uploadProgress: 100,

              uploadStatus: 'completed',
            },

            {
              name: 'file2.pdf',

              size: 2048,

              uploadProgress: 45,

              uploadStatus: 'uploading',
            },
          ],
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const lastUserMessage = [...messages].reverse().find((msg) => msg.sender === 'user');

      expect(lastUserMessage.fileAttachments[0].uploadProgress).toBe(100);

      expect(lastUserMessage.fileAttachments[0].uploadStatus).toBe('completed');

      expect(lastUserMessage.fileAttachments[1].uploadProgress).toBe(45);

      expect(lastUserMessage.fileAttachments[1].uploadStatus).toBe('uploading');
    });

    it('should handle progress completion', () => {
      const agentId = 'agent-1';

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Upload file',

          fileAttachments: [
            {
              name: 'test.pdf',

              uploadProgress: 0,

              uploadStatus: 'idle',
            },
          ],
        })
      );

      store.dispatch(
        updateFileUploadProgress({
          agentId,

          fileAttachments: [
            {
              name: 'test.pdf',

              uploadProgress: 100,

              uploadStatus: 'completed',
            },
          ],
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const lastUserMessage = [...messages].reverse().find((msg) => msg.sender === 'user');

      expect(lastUserMessage.fileAttachments[0].uploadStatus).toBe('completed');
    });

    it('should handle upload errors', () => {
      const agentId = 'agent-1';

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Upload file',

          fileAttachments: [
            {
              name: 'test.pdf',

              uploadProgress: 0,

              uploadStatus: 'uploading',
            },
          ],
        })
      );

      store.dispatch(
        updateFileUploadProgress({
          agentId,

          fileAttachments: [
            {
              name: 'test.pdf',

              uploadProgress: 0,

              uploadStatus: 'error',
            },
          ],
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const lastUserMessage = [...messages].reverse().find((msg) => msg.sender === 'user');

      expect(lastUserMessage.fileAttachments[0].uploadStatus).toBe('error');
    });
  });

  describe('sendAgentMessage with Files', () => {
    it('should handle file upload in pending state', () => {
      const agentId = 'agent-1';

      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });

      store.dispatch(
        sendAgentMessage({
          agentId,

          message: 'Analyze this',

          files: [file],

          fileAttachments: [
            {
              name: 'test.pdf',

              size: file.size,

              type: file.type,

              uploadProgress: 0,

              uploadStatus: 'idle',
            },
          ],

          agent: { id: agentId, name: 'Test Agent' },
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      expect(messages.length).toBeGreaterThan(0);

      expect(state.agentChats[agentId].status).toBe('loading');
    });

    it('should include file attachments in user message', () => {
      const agentId = 'agent-1';

      const fileAttachments = [
        {
          name: 'document.pdf',

          size: 1024 * 500,

          type: 'application/pdf',

          uploadProgress: 0,

          uploadStatus: 'idle',
        },
      ];

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Review this document',

          fileAttachments,
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const userMessage = messages[messages.length - 1];

      expect(userMessage.sender).toBe('user');

      expect(userMessage.fileAttachments).toEqual(fileAttachments);
    });
  });

  describe('Document Processing Responses', () => {
    it('should handle document preview adaptive card response', () => {
      const agentId = 'agent-1';

      const adaptiveCard = {
        type: 'AdaptiveCard',

        version: '1.3',

        body: [
          {
            type: 'TextBlock',

            text: 'Document Preview',
          },
        ],
      };

      store.dispatch(
        addAgentMessage({
          agentId,

          response: {
            content: JSON.stringify({ payload: adaptiveCard }),

            model: 'document-processor',
          },
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const agentMessage = messages[messages.length - 1];

      expect(agentMessage.sender).toBe('agent');

      expect(agentMessage.model).toBe('document-processor');

      expect(agentMessage.data).toContain('Document Preview');
    });

    it('should handle document processing errors', () => {
      const agentId = 'agent-1';

      const errorCard = {
        type: 'AdaptiveCard',

        body: [
          {
            type: 'TextBlock',

            text: '⚠️ Document Processing Failed',
          },
        ],
      };

      store.dispatch(
        addAgentMessage({
          agentId,

          response: {
            content: JSON.stringify({ payload: errorCard }),

            model: 'document-processor-error',
          },
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const agentMessage = messages[messages.length - 1];

      expect(agentMessage.model).toBe('document-processor-error');

      expect(agentMessage.data).toContain('Document Processing Failed');
    });
  });

  describe('Chat State Management', () => {
    it('should initialize agent chat state', () => {
      const agentId = 'agent-1';

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Hello',
        })
      );

      const state = store.getState().chat;

      expect(state.agentChats[agentId]).toBeDefined();

      expect(state.agentChats[agentId].messages).toBeInstanceOf(Array);

      expect(state.agentChats[agentId].status).toBeDefined();

      expect(state.agentChats[agentId].conversationId).toBeDefined();
    });

    it('should reset chat and clear file attachments', () => {
      const agentId = 'agent-1';

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Test',

          fileAttachments: [{ name: 'test.pdf' }],
        })
      );

      store.dispatch(resetChat({ agentId }));

      const state = store.getState().chat;

      expect(state.agentChats[agentId].messages).toHaveLength(0);

      expect(state.agentChats[agentId].status).toBe('idle');
    });

    it('should maintain conversation ID across messages', () => {
      const agentId = 'agent-1';

      const conversationId = 'conv-123';

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'First message',
        })
      );

      store.dispatch(
        addAgentMessage({
          agentId,

          response: {
            content: 'Response',

            conversation_id: conversationId,
          },
        })
      );

      const state = store.getState().chat;

      expect(state.agentChats[agentId].conversationId).toBe(conversationId);
    });
  });

  describe('File Attachment Validation', () => {
    it('should handle empty file attachments array', () => {
      const agentId = 'agent-1';

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'No files',

          fileAttachments: [],
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const userMessage = messages[messages.length - 1];

      expect(userMessage.fileAttachments).toEqual([]);
    });

    it('should handle undefined file attachments', () => {
      const agentId = 'agent-1';

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'No files',
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const userMessage = messages[messages.length - 1];

      expect(userMessage.fileAttachments).toEqual([]);
    });

    it('should preserve file attachment metadata', () => {
      const agentId = 'agent-1';

      const fileAttachment = {
        name: 'resume.pdf',

        size: 1024 * 300,

        type: 'application/pdf',

        preview: 'data:application/pdf;base64,...',

        uploadProgress: 0,

        uploadStatus: 'idle',
      };

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Review resume',

          fileAttachments: [fileAttachment],
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const userMessage = messages[messages.length - 1];

      expect(userMessage.fileAttachments[0]).toEqual(fileAttachment);
    });
  });

  describe('Progress Update Edge Cases', () => {
    it('should handle progress update for non-existent agent', () => {
      const agentId = 'non-existent';

      store.dispatch(
        updateFileUploadProgress({
          agentId,

          fileAttachments: [
            {
              name: 'test.pdf',

              uploadProgress: 50,
            },
          ],
        })
      );

      const state = store.getState().chat;

      // Should create agent state if it doesn't exist

      expect(state.agentChats[agentId]).toBeDefined();
    });

    it('should handle progress update with no user messages', () => {
      const agentId = 'agent-1';

      store.dispatch(
        updateFileUploadProgress({
          agentId,

          fileAttachments: [],
        })
      );

      const state = store.getState().chat;

      // Should not crash

      expect(state.agentChats[agentId]).toBeDefined();
    });

    it('should update only the last user message with files', () => {
      const agentId = 'agent-1';

      // First message with files

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'First',

          fileAttachments: [{ name: 'file1.pdf', uploadProgress: 0 }],
        })
      );

      // Agent response

      store.dispatch(
        addAgentMessage({
          agentId,

          response: { content: 'Response 1' },
        })
      );

      // Second message with files

      store.dispatch(
        addUserMessage({
          agentId,

          message: 'Second',

          fileAttachments: [{ name: 'file2.pdf', uploadProgress: 0 }],
        })
      );

      // Update progress

      store.dispatch(
        updateFileUploadProgress({
          agentId,

          fileAttachments: [{ name: 'file2.pdf', uploadProgress: 75 }],
        })
      );

      const state = store.getState().chat;

      const messages = state.agentChats[agentId].messages;

      const lastUserMessage = [...messages].reverse().find((msg) => msg.sender === 'user');

      // Should update the last user message (file2.pdf)

      expect(lastUserMessage.fileAttachments[0].name).toBe('file2.pdf');

      expect(lastUserMessage.fileAttachments[0].uploadProgress).toBe(75);
    });
  });
});

