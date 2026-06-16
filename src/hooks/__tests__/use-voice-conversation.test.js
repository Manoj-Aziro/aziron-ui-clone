import { describe, expect, it, vi } from 'vitest';

const { useVoiceRealtimeMock } = vi.hoisted(() => ({
  useVoiceRealtimeMock: vi.fn(() => ({ live: true })),
}));

vi.mock('../use-voice-realtime', () => ({
  useVoiceRealtime: useVoiceRealtimeMock,
}));

import { useVoiceConversation } from '../use-voice-conversation';

describe('use-voice-conversation shim', () => {
  it('re-exports useVoiceRealtime under the legacy name', () => {
    expect(useVoiceConversation).toBe(useVoiceRealtimeMock);
  });

  it('forwards args and returns the underlying hook result', () => {
    const result = useVoiceConversation('agent-1', { isFlow: false });
    expect(useVoiceRealtimeMock).toHaveBeenCalledWith('agent-1', { isFlow: false });
    expect(result).toEqual({ live: true });
  });
});
