/**
 * useFileStatusPoller
 *
 * Continuously polls the backend for file-processing status while any
 * uploaded file for the given agent is in a non-terminal state
 * ('uploading' or 'processing').
 *
 * When all files reach 'completed', the IDB records are removed.
 *
 * Also registers a visibilitychange listener so polling resumes when the
 * user switches back to the tab (covers the service-worker gap in browsers
 * that suspend background tasks).
 *
 * @param {string}  agentId
 * @param {Array}   uploadedFiles  – the current agent's uploadedFiles slice
 * @param {Object}  agent          – agent object (passed through to the thunk)
 * @param {number}  [intervalMs=4000]
 */

import { useCallback, useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';

import { checkFilesStatus } from '@/redux/thunks/fileThunk';
import { removeAgentUpload } from '@/lib/agentUploadStorage';

const TERMINAL_STATUSES = new Set(['completed', 'error']);
const POLL_STATUSES = new Set(['uploading', 'uploaded', 'processing']);

export function useFileStatusPoller(agentId, uploadedFiles, agent, intervalMs = 4000) {
  const dispatch = useDispatch();
  const timerRef = useRef(null);
  const activeRef = useRef(false);

  const filesToPoll = uploadedFiles.filter(
    (f) => f.fileMetadataId && POLL_STATUSES.has(f.status)
  );
  // Stable key based on actual IDs — catches the case where count stays the
  // same but the set of IDs changes (one file finishes, another enters).
  const fileIdsKey = filesToPoll.map((f) => f.fileMetadataId).join(',');

  // Keep a ref so the polling callback always reads the latest list without
  // becoming a stale closure inside setInterval.
  const filesToPollRef = useRef(filesToPoll);
  filesToPollRef.current = filesToPoll;

  const poll = useCallback(async () => {
    const files = filesToPollRef.current;
    if (!agentId || !files.length) return;

    const fileMetadataIds = files.map((f) => f.fileMetadataId);
    try {
      await dispatch(checkFilesStatus({ agentId, fileMetadataIds, agent }));
    } catch {
      // Dispatch errors are handled by the rejected reducer
    }
  }, [agentId, agent, dispatch]);

  // Clear IDB records for any file that just reached a terminal state
  useEffect(() => {
    if (!agentId) return;
    const terminalFiles = uploadedFiles.filter(
      (f) => f.id && TERMINAL_STATUSES.has(f.status)
    );
    terminalFiles.forEach((f) => removeAgentUpload(f.id));
  }, [agentId, uploadedFiles]);

  // Start/stop polling loop
  useEffect(() => {
    const shouldPoll = filesToPoll.length > 0;

    const start = () => {
      if (activeRef.current || !shouldPoll) return;
      activeRef.current = true;
      timerRef.current = setInterval(poll, intervalMs);
    };

    const stop = () => {
      activeRef.current = false;
      clearInterval(timerRef.current);
      timerRef.current = null;
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && shouldPoll) {
        stop();
        start();
      } else if (document.visibilityState === 'hidden') {
        stop();
      }
    };

    if (shouldPoll) {
      start();
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileIdsKey, intervalMs]);
}
