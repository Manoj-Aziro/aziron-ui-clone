import { createAction } from '@reduxjs/toolkit';

export const addAgentStreamEvent = createAction('chat/addAgentStreamEvent');
export const setVoiceSummary = createAction('chat/setVoiceSummary');
export const updateFilesUploadProgress = createAction('chat/updateFilesUploadProgress');
