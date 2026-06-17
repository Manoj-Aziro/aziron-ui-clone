import { describe, expect, it, beforeEach, vi } from 'vitest';

const { postMessageMock } = vi.hoisted(() => ({ postMessageMock: vi.fn() }));

vi.mock('@/services/apiService', () => ({
  postMessage: (...args) => postMessageMock(...args),
}));

import chatService, { sendMessage } from '../chatService';

describe('chatService.sendMessage', () => {
  beforeEach(() => {
    postMessageMock.mockReset();
  });

  it('posts the message with the default orchestration_mode and unwraps response.data', async () => {
    postMessageMock.mockResolvedValue({ data: { id: 'm1', content: 'reply' } });
    const result = await sendMessage({ agentId: 'a1', message: 'hi' });

    expect(postMessageMock).toHaveBeenCalledWith('a1', {
      agentId: 'a1',
      message: 'hi',
      orchestration_mode: 'buffer',
    });
    expect(result).toEqual({ id: 'm1', content: 'reply' });
  });

  it('passes a custom orchestration_mode through', async () => {
    postMessageMock.mockResolvedValue({ data: { id: 'm2' } });
    await sendMessage({ agentId: 'a2', message: 'yo', orchestration_mode: 'stream' });
    expect(postMessageMock).toHaveBeenCalledWith('a2', {
      agentId: 'a2',
      message: 'yo',
      orchestration_mode: 'stream',
    });
  });

  it('falls back to the bare response when there is no data envelope', async () => {
    postMessageMock.mockResolvedValue({ id: 'm3', content: 'bare' });
    const result = await sendMessage({ agentId: 'a3', message: 'q' });
    expect(result).toEqual({ id: 'm3', content: 'bare' });
  });

  it('is also exported as the default object', () => {
    expect(typeof chatService.sendMessage).toBe('function');
  });
});
