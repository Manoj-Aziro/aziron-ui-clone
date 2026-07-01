/**
 * useAgentUploadRehydration
 *
 * On mount, loads any persisted upload records from IndexedDB for the given
 * agent and dispatches them into Redux state so the file UI is restored after
 * a page refresh or tab switch.
 *
 * Only records that are NOT in a terminal state ('completed') are rehydrated —
 * completed files are cleaned up from IDB immediately.
 *
 * The original File Blob is re-registered with the fileRegistry so tools that
 * need the raw bytes (e.g. convertFilesToBase64) can still access it.
 */

import { useEffect } from 'react';
import { useDispatch } from 'react-redux';

import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import { rehydrateAgentUploads } from '@/redux/slices/agentChatSlice';
import { getAgentUploads, removeAgentUpload } from '@/lib/agentUploadStorage';

/**
 * @param {string} agentId
 */
export function useAgentUploadRehydration(agentId) {
  const dispatch = useDispatch();

  useEffect(() => {
    if (!agentId) return;

    let cancelled = false;

    (async () => {
      const records = await getAgentUploads(agentId);
      if (cancelled || !records.length) return;

      const toRestore = [];
      const toDelete = [];

      for (const record of records) {
        // Drop stale completed records — they're already consumed
        if (record.status === 'completed') {
          toDelete.push(record.fileId);
          continue;
        }

        // A record stuck in 'uploading' with no fileMetadataId means the upload
        // request never completed (tab closed mid-flight). The thunk promise is
        // gone so there is no code path to assign a fileMetadataId after refresh.
        // Surface these as 'interrupted' so the UI can inform the user rather
        // than showing an infinite uploading spinner.
        if (record.status === 'uploading' && !record.fileMetadataId) {
          toRestore.push({ ...record, fileRefId: null, status: 'interrupted' });
          continue;
        }

        // Re-register the Blob so in-memory tools can access the file again
        let fileRefId = null;
        if (record.blob) {
          const file = new File([record.blob], record.name, { type: record.type });
          fileRefId = fileRegistry.register(file, record.fileId);
        }

        toRestore.push({ ...record, fileRefId });
      }

      // Clean up completed records from IDB
      await Promise.all(toDelete.map((fileId) => removeAgentUpload(fileId)));

      if (!cancelled && toRestore.length > 0) {
        dispatch(rehydrateAgentUploads({ agentId, files: toRestore }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [agentId, dispatch]);
}
