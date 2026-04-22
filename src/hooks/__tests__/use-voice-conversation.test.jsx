import { describe, expect, it, vi } from 'vitest';

import * as realtime from '../use-voice-realtime';
import { useVoiceConversation } from '../use-voice-conversation';

vi.mock('../use-voice-realtime', () => ({
  useVoiceRealtime: vi.fn(),
}));

describe('use-voice-conversation compatibility shim', () => {
  it('re-exports useVoiceRealtime as useVoiceConversation', () => {
    expect(useVoiceConversation).toBe(realtime.useVoiceRealtime);
  });
});
