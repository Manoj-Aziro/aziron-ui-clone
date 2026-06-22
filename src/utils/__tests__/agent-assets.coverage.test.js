import { describe, expect, it } from 'vitest';

import { getAgentAvatar, getAgentAvatarAlt, getAgentAvatarSrc } from '../agent-assets';

describe('agent-assets getAgentAvatar', () => {
  it('returns base64 avatar when avatar lacks data prefix', () => {
    const result = getAgentAvatar({ name: 'Alpha', avatar: 'rawbase64' });
    expect(result).toEqual({
      type: 'base64',
      src: 'data:image/webp;base64,rawbase64',
      alt: 'Alpha avatar',
    });
  });

  it('returns base64 avatar untouched when already prefixed', () => {
    const result = getAgentAvatar({ avatar: 'data:image/png;base64,zzz' });
    expect(result.type).toBe('base64');
    expect(result.src).toBe('data:image/png;base64,zzz');
    expect(result.alt).toBe('Agent avatar');
  });

  it('returns icon avatar with named ariaLabel when no avatar', () => {
    const result = getAgentAvatar({ name: 'Beta' });
    expect(result.type).toBe('icon');
    expect(result.alt).toBe('Beta avatar');
    expect(result.ariaLabel).toBe('Beta provider icon');
    expect(result.className).toBe('text-emerald-500');
  });

  it('returns icon avatar with generic aria label when agent has no name', () => {
    const result = getAgentAvatar({});
    expect(result.type).toBe('icon');
    expect(result.alt).toBe('Agent avatar');
    expect(result.ariaLabel).toBe('Agent provider icon');
  });

  it('handles null/undefined agent', () => {
    expect(getAgentAvatar(null).type).toBe('icon');
    expect(getAgentAvatar(undefined).alt).toBe('Agent avatar');
  });
});

describe('agent-assets getAgentAvatarSrc', () => {
  it('returns null for base64 avatars (type is not "image")', () => {
    expect(getAgentAvatarSrc({ name: 'X', avatar: 'abc' })).toBeNull();
  });

  it('returns null for icon avatars', () => {
    expect(getAgentAvatarSrc({ name: 'X' })).toBeNull();
  });
});

describe('agent-assets getAgentAvatarAlt', () => {
  it('returns the alt string for base64 avatars', () => {
    expect(getAgentAvatarAlt({ name: 'X', avatar: 'abc' })).toBe('X avatar');
  });

  it('returns the ariaLabel for icon avatars', () => {
    expect(getAgentAvatarAlt({ name: 'X' })).toBe('X provider icon');
  });

  it('returns the generic ariaLabel for nameless icon avatars', () => {
    expect(getAgentAvatarAlt({})).toBe('Agent provider icon');
  });
});
