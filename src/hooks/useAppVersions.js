/**
 * useAppVersions — hooks for fetching and restoring Pulse App versions.
 *
 * Mirrors the pattern from useFlowVersions.js but for the pulse apps API.
 *
 * Returns:
 *   versions         — array of AppVersion objects
 *   versionsLoading  — boolean
 *   versionsError    — string | null
 *   fetchVersions()  — load/reload versions for the given appId
 *   handleVersionChange(versionNumber) — fetch and return that version's record
 *   handleRestore(versionNumber)       — restore a version and return confirmation
 */
import { useState, useCallback } from 'react';
import { API_ENDPOINTS } from '@/constants';
import { getVersion, restoreVersion } from '@/services/pulseAppApiService';
import apiClient from '@/lib/apiClient';

export function useAppVersions(appId) {
  const [versions, setVersions] = useState([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState(null);

  const fetchVersions = useCallback(async () => {
    if (!appId) return;
    setVersionsLoading(true);
    setVersionsError(null);
    try {
      const url = API_ENDPOINTS.PULSE_APPS.VERSIONS(appId);
      const res = await apiClient.get(url);
      setVersions(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setVersionsError(err?.response?.data?.error ?? err?.message ?? 'Failed to load versions');
    } finally {
      setVersionsLoading(false);
    }
  }, [appId]);

  /**
   * Fetch a specific version record.
   * Does NOT mutate local versions state.
   */
  const handleVersionChange = useCallback(
    async (versionNumber) => {
      if (!appId || versionNumber == null) return null;
      try {
        return await getVersion(appId, versionNumber);
      } catch {
        return null;
      }
    },
    [appId]
  );

  /**
   * Restore a specific version as the app's current spec.
   * Returns the confirmation payload on success, null on failure.
   */
  const handleRestore = useCallback(
    async (versionNumber) => {
      if (!appId || versionNumber == null) return null;
      try {
        return await restoreVersion(appId, versionNumber);
      } catch {
        return null;
      }
    },
    [appId]
  );

  return { versions, versionsLoading, versionsError, fetchVersions, handleVersionChange, handleRestore };
}

export default useAppVersions;
