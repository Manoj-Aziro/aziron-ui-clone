import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/assets/png/bot.png', () => ({ default: 'bot-icon' }));

import { getAgentAvatar, getAgentAvatarAlt, getAgentAvatarSrc } from '../agent-assets';
import {
  resolveAgentStreamContent,
  resolveAgentStreamEventType,
  resolveAgentStreamPayload,
} from '../agent-util';
import { getLoadingMessage, LOADING_MESSAGES } from '../chat-loading';
import { formatValue, getInitials } from '../profile';
import {
  clearVaultCache,
  getCachedValue,
  hasCachedValue,
  invalidateVaultCache,
  isCacheValid,
  setCachedValue,
} from '../vault-cache';
import { convertVaultMentions } from '../vault-mentions';

describe('agent/cache/profile/loading utils', () => {
  beforeEach(() => {
    clearVaultCache();
  });

  it('builds agent avatar variants and alt/src helpers', () => {
    const avatar = getAgentAvatar({ name: 'Alpha', avatar: 'abc123' });
    expect(avatar.type).toBe('base64');
    expect(avatar.src).toBe('data:image/webp;base64,abc123');

    const alreadyData = getAgentAvatar({ name: 'Beta', avatar: 'data:image/webp;base64,xyz' });
    expect(alreadyData.src).toBe('data:image/webp;base64,xyz');

    const iconAvatar = getAgentAvatar({ name: 'Gamma' });
    expect(iconAvatar).toEqual(
      expect.objectContaining({ type: 'icon', icon: 'bot-icon', ariaLabel: 'Gamma provider icon' })
    );

    expect(getAgentAvatarSrc({ name: 'NoImage' })).toBeNull();
    expect(getAgentAvatarAlt({ name: 'NoImage' })).toBe('NoImage provider icon');
  });

  it('resolves agent stream payload/type/content in priority order', () => {
    const event = { chunk: { type: 'evt', content: 'chunk-content' }, message: 'fallback-msg' };
    expect(resolveAgentStreamPayload(event)).toEqual(event.chunk);
    expect(resolveAgentStreamEventType(event)).toBe('evt');
    expect(resolveAgentStreamContent(event)).toBe('chunk-content');

    const noChunk = { event_type: 'x', message: 'message-only' };
    expect(resolveAgentStreamPayload(noChunk)).toEqual(noChunk);
    expect(resolveAgentStreamEventType(noChunk)).toBe('x');
    expect(resolveAgentStreamContent(noChunk)).toBe('message-only');

    expect(resolveAgentStreamContent({})).toBe('');

    expect(resolveAgentStreamContent({ content: 'from-event' }, { content: 1 })).toBe('from-event');
    expect(resolveAgentStreamContent({ message: 'from-event-message' }, { message: 1 })).toBe(
      'from-event-message'
    );
  });

  it('returns cyclic loading messages', () => {
    expect(LOADING_MESSAGES.length).toBeGreaterThan(0);
    expect(getLoadingMessage(0)).toBe(LOADING_MESSAGES[0]);
    expect(getLoadingMessage(5)).toBe(LOADING_MESSAGES[5 % LOADING_MESSAGES.length]);
    expect(getLoadingMessage(-1)).toBe(LOADING_MESSAGES[1]);

    const originalLength = LOADING_MESSAGES.length;
    LOADING_MESSAGES.length = 0;
    expect(getLoadingMessage(2)).toBe('Thinking');
    LOADING_MESSAGES.push('Thinking', 'Generating response', 'Synthesizing ideas', 'Working on it');
    expect(LOADING_MESSAGES.length).toBe(originalLength);
  });

  it('formats profile values and initials with fallbacks', () => {
    expect(formatValue('A')).toBe('A');
    expect(formatValue('')).toBe('--');

    expect(getInitials({ firstName: 'John', lastName: 'Doe' })).toBe('JD');
    expect(getInitials({ firstName: '', lastName: '', username: 'alpha' })).toBe('AL');
    expect(getInitials({ username: ' ', email: 'a@example.com' })).toBe('A');
    expect(getInitials({})).toBe('U');
  });

  it('handles vault cache set/get/ttl/invalidate/clear', () => {
    setCachedValue('API_KEY', '123');
    expect(hasCachedValue('API_KEY')).toBe(true);
    expect(getCachedValue('API_KEY')).toBe('123');

    invalidateVaultCache('API_KEY');
    expect(getCachedValue('API_KEY')).toBeNull();

    const nowSpy = vi.spyOn(Date, 'now');
    nowSpy.mockReturnValue(1000);
    setCachedValue('TOKEN', 'abc');
    nowSpy.mockReturnValue(1000 + 6 * 60 * 1000);
    expect(isCacheValid({ timestamp: 1000, value: 'abc' })).toBe(false);
    expect(getCachedValue('TOKEN')).toBeNull();
    nowSpy.mockRestore();

    setCachedValue('A', '1');
    clearVaultCache();
    expect(getCachedValue('A')).toBeNull();
  });

  it('converts vault mentions safely with optional key whitelist', () => {
    const msg = 'Use /API_KEY then /MISSING and visit https://example.com/path';
    const out = convertVaultMentions(msg, ['API_KEY']);

    expect(out).toContain('{{API_KEY}}');
    expect(out).toContain('/MISSING');
    expect(out).toContain('https://example.com/path');

    expect(convertVaultMentions('')).toBe('');
  });
});
