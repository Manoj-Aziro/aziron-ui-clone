import { describe, it, expect, beforeEach, vi } from 'vitest';

const { apiClientMock } = vi.hoisted(() => ({
  apiClientMock: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClientMock }));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    USERS: {
      GET_ONE: (id) => `/api/v1/users/${id}`,
      SEARCH: '/api/v1/users/search',
      GET_OVERVIEW: (id) => `/api/v1/users/${id}/overview`,
      GET_ACTIVITY: (id) => `/api/v1/users/${id}/activity`,
    },
    GMI: { USER_DETAILS: '/api/v1/gmi/user-details' },
  },
}));

import {
  fetchUserProfile,
  searchUsers,
  fetchProfileOverview,
  fetchGmiUserDetails,
  fetchProfileActivity,
} from '../userService';
import userServiceDefault from '../userService';

describe('userService', () => {
  beforeEach(() => vi.clearAllMocks());

  describe('fetchUserProfile', () => {
    it('GETs the user endpoint and unwraps data', async () => {
      apiClientMock.get.mockResolvedValue({ data: { id: 'u1' } });
      const result = await fetchUserProfile('u1');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/users/u1');
      expect(result).toEqual({ id: 'u1' });
    });

    it('returns raw response when no data field', async () => {
      apiClientMock.get.mockResolvedValue('raw');
      expect(await fetchUserProfile('u1')).toBe('raw');
    });

    it('throws when userId is missing', async () => {
      await expect(fetchUserProfile()).rejects.toThrow('Missing user id');
      await expect(fetchUserProfile('')).rejects.toThrow('Missing user id');
      expect(apiClientMock.get).not.toHaveBeenCalled();
    });
  });

  describe('searchUsers', () => {
    it('uses default params', async () => {
      apiClientMock.get.mockResolvedValue({ data: [] });
      await searchUsers();
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/users/search', {
        params: { search: '', limit: 30, offset: 0 },
      });
    });

    it('forwards provided params and unwraps data', async () => {
      apiClientMock.get.mockResolvedValue({ data: [{ id: 'a' }] });
      const result = await searchUsers('bob', 10, 5);
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/users/search', {
        params: { search: 'bob', limit: 10, offset: 5 },
      });
      expect(result).toEqual([{ id: 'a' }]);
    });

    it('returns raw response when no data', async () => {
      apiClientMock.get.mockResolvedValue('list');
      expect(await searchUsers('x')).toBe('list');
    });
  });

  describe('fetchProfileOverview', () => {
    it('GETs overview and unwraps data', async () => {
      apiClientMock.get.mockResolvedValue({ data: { score: 1 } });
      const result = await fetchProfileOverview('u2');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/users/u2/overview');
      expect(result).toEqual({ score: 1 });
    });

    it('throws when userId missing', async () => {
      await expect(fetchProfileOverview()).rejects.toThrow('Missing user id');
    });
  });

  describe('fetchGmiUserDetails', () => {
    it('GETs the GMI endpoint and unwraps data', async () => {
      apiClientMock.get.mockResolvedValue({ data: { email: 'x@y.z' } });
      const result = await fetchGmiUserDetails();
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/gmi/user-details');
      expect(result).toEqual({ email: 'x@y.z' });
    });

    it('returns raw response when no data', async () => {
      apiClientMock.get.mockResolvedValue('details');
      expect(await fetchGmiUserDetails()).toBe('details');
    });
  });

  describe('fetchProfileActivity', () => {
    it('GETs activity and unwraps data', async () => {
      apiClientMock.get.mockResolvedValue({ data: [{ type: 'login' }] });
      const result = await fetchProfileActivity('u3');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/users/u3/activity');
      expect(result).toEqual([{ type: 'login' }]);
    });

    it('throws when userId missing', async () => {
      await expect(fetchProfileActivity()).rejects.toThrow('Missing user id');
    });
  });

  it('default export exposes all functions', () => {
    expect(userServiceDefault.fetchUserProfile).toBe(fetchUserProfile);
    expect(userServiceDefault.searchUsers).toBe(searchUsers);
    expect(userServiceDefault.fetchProfileActivity).toBe(fetchProfileActivity);
    expect(userServiceDefault.fetchProfileOverview).toBe(fetchProfileOverview);
    expect(userServiceDefault.fetchGmiUserDetails).toBe(fetchGmiUserDetails);
  });
});
