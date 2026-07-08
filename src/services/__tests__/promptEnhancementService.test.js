import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ sendSearchMessage: vi.fn() }));

vi.mock('@/services/searchService', () => ({
  sendMessage: (...args) => mocks.sendSearchMessage(...args),
}));

import { enhancePrompt } from '@/services/promptEnhancementService';

describe('enhancePrompt', () => {
  beforeEach(() => {
    mocks.sendSearchMessage.mockReset();
    mocks.sendSearchMessage.mockResolvedValue({ content: 'improved prompt' });
  });

  it('weaves the context into the instruction message and strips the raw field', async () => {
    await enhancePrompt({
      prompt: 'do x',
      metadata: { model: 'gpt-4', enhancement_context: 'Selected agent context: Research Analyst' },
    });
    const [payload] = mocks.sendSearchMessage.mock.calls[0];
    expect(payload).not.toHaveProperty('enhancement_context');
    expect(payload.model).toBe('gpt-4');
    // Both the instruction and the attachment context are sent.
    expect(payload.message).toMatch(/prompt-improvement assistant/i);
    expect(payload.message).toContain('Selected agent context: Research Analyst');
    expect(payload.message).toContain('Prompt to improve:');
    expect(payload.message).toContain('do x');
  });

  it('sends the instruction unchanged when no context is provided', async () => {
    await enhancePrompt({ prompt: 'do x', metadata: { model: 'gpt-4' } });
    const [payload] = mocks.sendSearchMessage.mock.calls[0];
    expect(payload).not.toHaveProperty('enhancement_context');
    expect(payload.message).toMatch(/prompt-improvement assistant/i);
    expect(payload.message).toContain('do x');
  });

  it('returns the cleaned enhanced text', async () => {
    mocks.sendSearchMessage.mockResolvedValue({ content: '"better prompt"' });
    const result = await enhancePrompt({ prompt: 'do x', metadata: {} });
    expect(result).toBe('better prompt');
  });
});
