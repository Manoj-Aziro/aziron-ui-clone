import { describe, expect, it } from 'vitest';

import {
  buildFlowCompletionResponse,
  parseFlowStatusMessage,
  resolveFlowCompletionContent,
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
    expect(
      parseFlowStatusMessage(
        { model: 'flow' },
        '✅ Flow execution completed'
      )
    ).toMatchObject({
      status: 'completed',
      text: 'Flow execution completed',
    });
  });
});
