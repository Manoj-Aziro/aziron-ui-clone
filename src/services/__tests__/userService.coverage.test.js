import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mock the apiClient default export (get/post/put/delete).
vi.mock('@/lib/apiClient', () => ({
  default: {
    get: vi.fn(),
  },
}));

import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import userService, {
  fetchUserProfile,
  searchUsers,
  fetchProfileOverview,
  fetchGmiUserDetails,
  fetchProfileActivity,
} from '@/services/userService';

describe('userService', () => {
  beforeEach(() => {
    apiClient.get.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('fetchUserProfile', () => {
    it('throws when userId is missing', async () => {
      await expect(fetchUserProfile()).rejects.toThrow('Missing user id');
      await expect(fetchUserProfile('')).rejects.toThrow('Missing user id');
      expect(apiClient.get).not.toHaveBeenCalled();
    });

    it('calls the GET_ONE endpoint and unwraps response.data', async () => {
      const data = { id: 'u1', name: 'Ada' };
      apiClient.get.mockResolvedValue({ data });

      const result = await fetchUserProfile('u1');

      expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.USERS.GET_ONE('u1'));
      expect(result).toEqual(data);
    });

    it('returns the raw response when data is absent', async () => {
      const raw = { id: 'u2' };
      apiClient.get.mockResolvedValue(raw);

      const result = await fetchUserProfile('u2');

      expect(result).toBe(raw);
    });
  });

  describe('searchUsers', () => {
    it('uses default params when none are provided', async () => {
      apiClient.get.mockResolvedValue({ data: [] });

      const result = await searchUsers();

      expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.USERS.SEARCH, {
        params: { search: '', limit: 30, offset: 0 },
      });
      expect(result).toEqual([]);
    });

    it('passes through provided search, limit and offset', async () => {
      const data = [{ id: 'u9' }];
      apiClient.get.mockResolvedValue({ data });

      const result = await searchUsers('ada', 5, 10);

      expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.USERS.SEARCH, {
        params: { search: 'ada', limit: 5, offset: 10 },
      });
      expect(result).toEqual(data);
    });

    it('returns the raw response when data is absent', async () => {
      const raw = [{ id: 'raw' }];
      apiClient.get.mockResolvedValue(raw);

      const result = await searchUsers('x');

      expect(result).toBe(raw);
    });
  });

  describe('fetchProfileOverview', () => {
    it('throws when userId is missing', async () => {
      await expect(fetchProfileOverview()).rejects.toThrow('Missing user id');
      expect(apiClient.get).not.toHaveBeenCalled();
    });

    it('calls the GET_OVERVIEW endpoint and unwraps response.data', async () => {
      const data = { stats: 1 };
      apiClient.get.mockResolvedValue({ data });

      const result = await fetchProfileOverview('u3');

      expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.USERS.GET_OVERVIEW('u3'));
      expect(result).toEqual(data);
    });

    it('returns raw response when data is absent', async () => {
      const raw = { stats: 0 };
      apiClient.get.mockResolvedValue(raw);

      expect(await fetchProfileOverview('u4')).toBe(raw);
    });
  });

  describe('fetchGmiUserDetails', () => {
    it('calls the GMI USER_DETAILS endpoint and unwraps response.data', async () => {
      const data = { gmi: true };
      apiClient.get.mockResolvedValue({ data });

      const result = await fetchGmiUserDetails();

      expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.GMI.USER_DETAILS);
      expect(result).toEqual(data);
    });

    it('returns raw response when data is absent', async () => {
      const raw = { gmi: false };
      apiClient.get.mockResolvedValue(raw);

      expect(await fetchGmiUserDetails()).toBe(raw);
    });
  });

  describe('fetchProfileActivity', () => {
    it('throws when userId is missing', async () => {
      await expect(fetchProfileActivity()).rejects.toThrow('Missing user id');
      expect(apiClient.get).not.toHaveBeenCalled();
    });

    it('calls the GET_ACTIVITY endpoint and unwraps response.data', async () => {
      const data = [{ event: 'login' }];
      apiClient.get.mockResolvedValue({ data });

      const result = await fetchProfileActivity('u5');

      expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.USERS.GET_ACTIVITY('u5'));
      expect(result).toEqual(data);
    });

    it('returns raw response when data is absent', async () => {
      const raw = [{ event: 'raw' }];
      apiClient.get.mockResolvedValue(raw);

      expect(await fetchProfileActivity('u6')).toBe(raw);
    });
  });

  describe('default export', () => {
    it('exposes all service functions', () => {
      expect(userService.fetchUserProfile).toBe(fetchUserProfile);
      expect(userService.searchUsers).toBe(searchUsers);
      expect(userService.fetchProfileActivity).toBe(fetchProfileActivity);
      expect(userService.fetchProfileOverview).toBe(fetchProfileOverview);
      expect(userService.fetchGmiUserDetails).toBe(fetchGmiUserDetails);
    });
  });
});
