import { describe, expect, it } from 'vitest';

import {
  buildFlowCompletionResponse,
  extractFlowEventState,
  parseFlowStatusMessage,
  resolveFlowCompletionContent,
  FLOW_COMPLETION_MESSAGES,
} from '../flow-completion';

describe('flow-completion', () => {
  it('builds failed completion responses with a concise message', () => {
    expect(
      buildFlowCompletionResponse({
        flowStatus: 'failed',
        errorMessage: 'SyntaxError: invalid syntax',
      })
    ).toMatchObject({
      content: 'Flow failed',
      model: 'flow',
      metadata: {
        flowStatus: 'failed',
        flowError: 'SyntaxError: invalid syntax',
      },
    });
  });

  it('resolves completed fallback when stream had data but no terminal status', () => {
    expect(resolveFlowCompletionContent({ hasReceivedData: true })).toMatchObject({
      content: 'Flow execution completed',
      flowStatus: 'completed',
    });
  });

  it('preserves error flow status instead of normalizing it to completed', () => {
    expect(buildFlowCompletionResponse({ flowStatus: 'error' })).toMatchObject({
      content: 'Flow execution completed with errors',
      model: 'flow',
      metadata: {
        flowStatus: 'error',
      },
    });
  });

  it('parses failed flow status messages from metadata', () => {
    expect(
      parseFlowStatusMessage(
        {
          model: 'flow',
          metadata: { flowStatus: 'failed' },
        },
        'SyntaxError: invalid syntax'
      )
    ).toMatchObject({
      status: 'failed',
      text: 'Flow failed',
    });
  });

  it('parses legacy completed messages without metadata', () => {
    expect(parseFlowStatusMessage({ model: 'flow' }, '✅ Flow execution completed')).toMatchObject({
      status: 'completed',
      text: 'Flow execution completed',
    });
  });

  describe('resolveFlowCompletionContent status branches', () => {
    it('maps error status', () => {
      expect(resolveFlowCompletionContent({ flowStatus: 'error' })).toEqual({
        content: FLOW_COMPLETION_MESSAGES.withErrors,
        flowStatus: 'error',
      });
    });

    it('maps cancelled status', () => {
      expect(resolveFlowCompletionContent({ flowStatus: 'CANCELLED' })).toEqual({
        content: FLOW_COMPLETION_MESSAGES.cancelled,
        flowStatus: 'cancelled',
      });
    });

    it('maps completed status', () => {
      expect(resolveFlowCompletionContent({ flowStatus: 'completed' })).toEqual({
        content: FLOW_COMPLETION_MESSAGES.completed,
        flowStatus: 'completed',
      });
    });

    it('uses without-notifications message when no data received and no status', () => {
      expect(resolveFlowCompletionContent({ hasReceivedData: false })).toEqual({
        content: FLOW_COMPLETION_MESSAGES.withoutNotifications,
        flowStatus: 'completed',
      });
    });

    it('defaults to completed for unknown/empty input', () => {
      expect(resolveFlowCompletionContent()).toEqual({
        content: FLOW_COMPLETION_MESSAGES.completed,
        flowStatus: 'completed',
      });
    });
  });

  describe('buildFlowCompletionResponse', () => {
    it('attaches the data block when provided and omits flowError when no message', () => {
      const result = buildFlowCompletionResponse({
        flowStatus: 'completed',
        data: { id: 'x' },
      });
      expect(result.data).toEqual({ id: 'x' });
      expect(result.metadata).toEqual({ flowStatus: 'completed' });
    });

    it('omits the data key when no data is given', () => {
      const result = buildFlowCompletionResponse({ flowStatus: 'completed' });
      expect(result).not.toHaveProperty('data');
    });
  });

  describe('extractFlowEventState', () => {
    it('returns flow status from parsed status block', () => {
      expect(extractFlowEventState({ status: { flow_status: 'running' } }, '')).toEqual({
        flowStatus: 'running',
      });
    });

    it('marks failed and extracts error message for flow_failed event', () => {
      expect(extractFlowEventState({ event: { error: 'boom' } }, 'flow_failed')).toEqual({
        flowStatus: 'failed',
        errorMessage: 'boom',
      });
    });

    it('treats status failed as failed and falls through message content for error', () => {
      expect(
        extractFlowEventState(
          { status: { flow_status: 'failed' }, message: { content: 'kaboom' } },
          'flow_error'
        )
      ).toEqual({ flowStatus: 'failed', errorMessage: 'kaboom' });
    });

    it('extracts node error for node_failed events', () => {
      expect(
        extractFlowEventState({ event: { node_error: 'node went bad' } }, 'node_failed')
      ).toEqual({ errorMessage: 'node went bad' });
    });

    it('extracts node error from generic error for node_error events', () => {
      expect(extractFlowEventState({ event: { error: 'oops' } }, 'node_error')).toEqual({
        errorMessage: 'oops',
      });
    });

    it('returns empty object for benign events', () => {
      expect(extractFlowEventState({}, 'node_started')).toEqual({});
    });
  });

  describe('parseFlowStatusMessage extra branches', () => {
    it('returns null for non-flow models', () => {
      expect(parseFlowStatusMessage({ model: 'chat' }, 'anything')).toBeNull();
    });

    it('maps cancelled metadata status', () => {
      expect(
        parseFlowStatusMessage(
          { model: 'flow', metadata: { flowStatus: 'cancelled' } },
          'Run cancelled'
        )
      ).toEqual({ status: 'cancelled', text: 'Run cancelled' });
    });

    it('maps error metadata status', () => {
      expect(
        parseFlowStatusMessage({ model: 'flow', metadata: { flowStatus: 'error' } }, '')
      ).toEqual({ status: 'error', text: FLOW_COMPLETION_MESSAGES.withErrors });
    });

    it('maps completed metadata status with empty stripped content fallback', () => {
      expect(
        parseFlowStatusMessage({ model: 'flow', metadata: { flowStatus: 'completed' } }, '')
      ).toEqual({ status: 'completed', text: FLOW_COMPLETION_MESSAGES.completed });
    });

    it('detects failed from content text', () => {
      expect(parseFlowStatusMessage({ model: 'flow' }, '❌ Flow failed badly')).toEqual({
        status: 'failed',
        text: FLOW_COMPLETION_MESSAGES.failed,
      });
    });

    it('detects cancelled from content text', () => {
      expect(parseFlowStatusMessage({ model: 'flow' }, 'Run was cancelled')).toEqual({
        status: 'cancelled',
        text: 'Run was cancelled',
      });
    });

    it('detects "with errors" content', () => {
      expect(
        parseFlowStatusMessage({ model: 'flow' }, 'Flow execution completed with errors')
      ).toEqual({
        status: 'error',
        text: 'Flow execution completed with errors',
      });
    });

    it('detects "without notifications" content as completed', () => {
      expect(
        parseFlowStatusMessage({ model: 'flow' }, 'Flow execution completed without notifications')
      ).toEqual({
        status: 'completed',
        text: 'Flow execution completed without notifications',
      });
    });

    it('returns null when no status can be inferred', () => {
      expect(parseFlowStatusMessage({ model: 'flow' }, 'just some chatter')).toBeNull();
    });
  });
});
