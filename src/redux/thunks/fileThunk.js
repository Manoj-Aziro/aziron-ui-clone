import { createAsyncThunk } from '@reduxjs/toolkit';
import { fileRegistry } from '../slices/chat/fileRegistry';
import { updateFilesUploadProgress } from '../slices/agentChatActions';
import { extractErrorMessage } from '@/utils/chat-error-utils';

// Helper function to convert File to base64
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// Convert uploaded files to base64 for storage in messages
export const convertFilesToBase64 = createAsyncThunk(
  'chat/convertFilesToBase64',
  async ({ agentId, fileMetadataIds }, { getState, rejectWithValue }) => {
    try {
      const state = getState();
      const agentState = state.agentChat?.chats?.[agentId] ?? state.flowChat?.chats?.[agentId];

      if (!agentState) {
        return { agentId, convertedFiles: [] };
      }

      const filesToConvert = agentState.uploadedFiles.filter((f) =>
        fileMetadataIds.includes(f.fileMetadataId)
      );

      const convertedFiles = await Promise.all(
        filesToConvert.map(async (f) => {
          const file = fileRegistry.get(f.fileRefId);
          if (!file) {
            return { ...f, data: null, error: 'File not found in registry' };
          }

          try {
            const base64Data = await fileToBase64(file);
            return {
              name: f.name,
              size: f.size,
              type: f.type,
              fileMetadataId: f.fileMetadataId,
              data: base64Data,
              uploadStatus: 'completed',
              uploadProgress: 100,
              fileRefId: f.fileRefId,
            };
          } catch {
            return { ...f, data: null, error: 'Failed to convert file' };
          }
        })
      );

      return { agentId, convertedFiles };
    } catch (error) {
      return rejectWithValue({
        agentId,
        error: extractErrorMessage(error, 'Failed to prepare files. Please try again.'),
      });
    }
  }
);

// File upload thunk - uploads files immediately when selected
export const uploadAgentFiles = createAsyncThunk(
  'chat/uploadAgentFiles',
  async ({ agentId, files, onProgress }, { rejectWithValue, getState, dispatch, requestId }) => {
    try {
      const state = getState();
      const isFlowChat = !state.agentChat?.chats?.[agentId] && !!state.flowChat?.chats?.[agentId];
      const agentState = state.agentChat?.chats?.[agentId] ?? state.flowChat?.chats?.[agentId];

      if (!agentState) {
        return rejectWithValue({ agentId, error: 'Agent not found' });
      }

      // Import file upload service and preview generator dynamically
      const fileUploadService = await import('@/services/fileUploadService');
      const { generateFilePreview } = await import('@/lib/filePreviewGenerator');
      const agentUploadStorage = await import('@/lib/agentUploadStorage');

      // Persist each file to IDB so uploads survive a page refresh.
      // Skip IDB persistence for flow chats — rehydration and cleanup are only
      // wired up for agent chats, so flow-chat records would accumulate in IDB
      // indefinitely with no code path to restore or remove them.
      if (!isFlowChat) {
        await Promise.all(
          files.map((file, index) => {
            const fileId = `${requestId}-${index}-${file.name}`;
            return agentUploadStorage.saveAgentUpload(agentId, requestId, file, index, fileId);
          })
        );
      }

      // Generate previews for all files before upload
      const previewPromises = files.map((file) => generateFilePreview(file));
      const previews = await Promise.all(previewPromises);

      // Create simple file info for result mapping (files already registered in pending reducer)
      const fileEntries = files.map((file, index) => ({
        name: file.name,
        size: file.size,
        type: file.type,
        index,
        preview: previews[index], // Store preview data
      }));

      // The pending reducer has already run and added the file entries with generated IDs.
      // Read those IDs from state now (synchronously, before any awaits) so the progress
      // callback can reference them — fileEntries built above has no id field.
      const stateAfterPending = getState();
      const agentStateAfterPending =
        stateAfterPending.agentChat?.chats?.[agentId] ??
        stateAfterPending.flowChat?.chats?.[agentId];
      const uploadingFileIds = (agentStateAfterPending?.uploadedFiles ?? [])
        .filter((f) => f.status === 'uploading' && f.id.startsWith(requestId + '-'))
        .map((f) => f.id);

      // Real-time upload progress tracking using axios onUploadProgress
      const progressCallback = (loaded, total) => {
        // Guard against invalid total (undefined/0) when Content-Length is not computable
        if (!Number.isFinite(total) || total <= 0) {
          return; // Skip update for indeterminate progress
        }
        const percentage = Math.round((loaded / total) * 100);
        // Dispatch progress update for all files being uploaded together
        dispatch(
          updateFilesUploadProgress({
            agentId,
            fileIds: uploadingFileIds,
            progress: percentage,
          })
        );
      };

      const response = await fileUploadService.uploadFiles(
        agentId,
        files,
        onProgress || progressCallback
      );

      // Response structure: { files: [{ file_metadata_id, job_id, file_name, status }] }
      // Extract the files array from response
      const uploadResults = response?.files
        ? response.files
        : Array.isArray(response)
          ? response
          : [response];

      // Map results to file entries - mark as 'uploaded' initially
      const uploadedFiles = fileEntries.map((entry, index) => {
        const result =
          uploadResults[index] || uploadResults.find((r) => r.file_name === entry.name);
        const fileId = `${requestId}-${index}-${entry.name}`;

        if (!result || !result.file_metadata_id) {
          if (!isFlowChat) {
            agentUploadStorage.updateAgentUpload(fileId, {
              status: 'error',
              error: 'Upload failed - no metadata returned',
              progress: 100,
            });
          }
          return {
            ...entry,
            status: 'error',
            fileMetadataId: null,
            progress: 100,
            error: 'Upload failed - no metadata returned',
          };
        }

        const completedStatus = ['uploaded', 'completed'].includes(result.status);
        const finalStatus = completedStatus ? 'uploaded' : 'error';
        if (!isFlowChat) {
          agentUploadStorage.updateAgentUpload(fileId, {
            status: finalStatus,
            fileMetadataId: result.file_metadata_id,
            progress: 100,
            error: completedStatus ? null : 'Upload failed',
            preview: entry.preview,
          });
        }

        return {
          ...entry,
          status: finalStatus,
          fileMetadataId: result.file_metadata_id,
          progress: 100,
          error: completedStatus ? null : 'Upload failed',
          preview: entry.preview, // Include preview data from generation
        };
      });

      return { agentId, files: uploadedFiles };
    } catch (error) {
      return rejectWithValue({
        agentId,
        error: extractErrorMessage(error, 'File upload failed'),
      });
    }
  }
);

// Check status of uploaded files
export const checkFilesStatus = createAsyncThunk(
  'chat/checkFilesStatus',
  async ({ agentId, fileMetadataIds }, { rejectWithValue }) => {
    try {
      const fileUploadService = await import('@/services/fileUploadService');
      const statusResults = await fileUploadService.checkMultipleFileStatus(
        agentId,
        fileMetadataIds
      );

      return { agentId, statusResults };
    } catch (error) {
      return rejectWithValue({
        agentId,
        error: extractErrorMessage(error, 'Status check failed'),
      });
    }
  }
);
