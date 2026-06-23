import { createAction } from '@reduxjs/toolkit';

export const addAgentStreamEvent = createAction('agentChat/addAgentStreamEvent');
export const setVoiceSummary = createAction('agentChat/setVoiceSummary');
export const updateFilesUploadProgress = createAction('agentChat/updateFilesUploadProgress');
