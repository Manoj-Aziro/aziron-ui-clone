import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

/**
 * Upload files to the agent files endpoint
 * @param {string} agentId - The agent ID
 * @param {File[]} files - Array of File objects to upload
 * @param {Function} onProgress - Optional callback for upload progress (loaded, total, fileIndex)
 * @returns {Promise} Response containing file_metadata_ids and upload status
 */
export async function uploadFiles(agentId, files, onProgress = null) {
  const formData = new FormData();

  files.forEach((file) => {
    formData.append('files', file);
  });

  const config = {};

  // Add upload progress tracking if callback provided
  if (onProgress && typeof onProgress === 'function') {
    config.onUploadProgress = (progressEvent) => {
      const { loaded, total } = progressEvent;
      onProgress(loaded, total);
    };
  }

  const response = await apiClient.post(
    API_ENDPOINTS.AGENTS.UPLOAD_FILES(agentId),
    formData,
    config
  );

  return response?.data ?? response;
}

/**
 * Check the status of an uploaded file
 * @param {string} agentId - The agent ID
 * @param {string} fileMetadataId - The file metadata ID to check
 * @returns {Promise} File status information
 */
export async function checkFileStatus(agentId, fileMetadataId) {
  const response = await apiClient.get(API_ENDPOINTS.AGENTS.FILE_STATUS(agentId, fileMetadataId));

  return response?.data ?? response;
}

/**
 * Check status of multiple files
 * @param {string} agentId - The agent ID
 * @param {string[]} fileMetadataIds - Array of file metadata IDs
 * @returns {Promise} Array of file status information
 */
export async function checkMultipleFileStatus(agentId, fileMetadataIds) {
  const statusChecks = fileMetadataIds.map((id) => checkFileStatus(agentId, id));
  return Promise.all(statusChecks);
}

/**
 * Fetch the content of an uploaded file by its metadata ID
 * @param {string} fileId - The file metadata ID
 * @param {AbortSignal} [signal] - Optional abort signal for cancellation
 * @returns {Promise} Response containing base64_content, content_type, file_id, filename, size
 */
export async function getFileContent(fileId, signal) {
  const response = await apiClient.get(API_ENDPOINTS.AGENTS.GET_FILE_CONTENT(fileId), { signal });
  return response?.data ?? response;
}

export default {
  uploadFiles,
  checkFileStatus,
  checkMultipleFileStatus,
  getFileContent,
};
