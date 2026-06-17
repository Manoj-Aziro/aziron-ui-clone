import { describe, it, expect } from 'vitest';

import { getDisplayName, getInitials, getProfileMeta } from '../profile.utils';

describe('profile.utils — getDisplayName', () => {
  it('joins first and last name when both present', () => {
    expect(getDisplayName({ first_name: 'Ada', last_name: 'Lovelace' })).toBe('Ada Lovelace');
  });

  it('falls back to name when first/last incomplete', () => {
    expect(getDisplayName({ first_name: 'Ada', name: 'AdaL' })).toBe('AdaL');
    expect(getDisplayName({ last_name: 'Lovelace', name: 'AdaL' })).toBe('AdaL');
    expect(getDisplayName({ name: 'OnlyName' })).toBe('OnlyName');
  });

  it('defaults to Admin when nothing usable provided', () => {
    expect(getDisplayName({})).toBe('Admin');
    expect(getDisplayName(null)).toBe('Admin');
    expect(getDisplayName(undefined)).toBe('Admin');
  });
});

describe('profile.utils — getInitials', () => {
  it('builds two-letter uppercase initials from a name', () => {
    expect(getInitials('Ada Lovelace')).toBe('AL');
  });

  it('caps initials at two characters', () => {
    expect(getInitials('John Ronald Reuel Tolkien')).toBe('JR');
  });

  it('handles single word names', () => {
    expect(getInitials('Cher')).toBe('C');
  });

  it('ignores extra whitespace between words', () => {
    expect(getInitials('  Ada   Lovelace  ')).toBe('AL');
  });

  it('returns empty string for non-string or empty input', () => {
    expect(getInitials('')).toBe('');
    expect(getInitials(null)).toBe('');
    expect(getInitials(undefined)).toBe('');
    expect(getInitials(42)).toBe('');
  });
});

describe('profile.utils — getProfileMeta', () => {
  it('prefers role, location, department and avatar fields', () => {
    const meta = getProfileMeta({
      role: 'Engineer',
      location: 'NYC',
      department: 'Platform',
      avatar: 'http://img/a.png',
    });
    expect(meta).toEqual({
      userTitle: 'Engineer',
      userLocation: 'NYC',
      userDepartment: 'Platform',
      avatarUrl: 'http://img/a.png',
    });
  });

  it('falls back to title and alternate avatar keys', () => {
    expect(getProfileMeta({ title: 'CTO', avatar_url: 'b.png' })).toEqual({
      userTitle: 'CTO',
      userLocation: '-',
      userDepartment: '-',
      avatarUrl: 'b.png',
    });
    expect(getProfileMeta({ profile_picture: 'c.png' }).avatarUrl).toBe('c.png');
    expect(getProfileMeta({ photo_url: 'd.png' }).avatarUrl).toBe('d.png');
  });

  it('returns placeholders when no profile data present', () => {
    expect(getProfileMeta({})).toEqual({
      userTitle: '-',
      userLocation: '-',
      userDepartment: '-',
      avatarUrl: '-',
    });
    expect(getProfileMeta(null)).toEqual({
      userTitle: '-',
      userLocation: '-',
      userDepartment: '-',
      avatarUrl: '-',
    });
  });
});
