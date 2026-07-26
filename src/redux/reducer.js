import { combineReducers } from '@reduxjs/toolkit';

import authReducer from './slices/authSlice';
import counterReducer from './slices/counterSlice';
import chatReducer from './slices/chatSlice';
import flowExecutionReducer from './slices/flowExecutionSlice';
import dashboardChatReducer from './slices/dashboardChatSlice';
import canvasReducer from './slices/canvasSlice';
import canvasStudioReducer from './slices/canvasStudioSlice';
import documentViewerReducer from './slices/documentViewerSlice';
import kHubReducer from './slices/kHubSlice';

// Invoice Management Reducers
import invoiceReducer from './slices/invoiceSlice';
import customerReducer from './slices/customerSlice';
import projectReducer from './slices/projectSlice';
import currencyReducer from './slices/currencySlice';
import paymentReducer from './slices/paymentSlice';
import creditNoteReducer from './slices/creditNoteSlice';
import reportReducer from './slices/reportSlice';
import createAgentReducer from './slices/createAgentSlice';
import notificationReducer from './slices/notificationSlice';
import flowBuilderReducer from './slices/flowBuilderSlice';
import vectorDbReducer from './slices/vectorDbSlice';
import voiceUiReducer from './slices/voiceUiSlice';
import conversationHistoryReducer from './slices/conversationHistorySlice';
import documentPreviewReducer from './slices/documentPreviewSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  counter: counterReducer,
  chat: chatReducer,
  flowExecution: flowExecutionReducer,
  dashboardChat: dashboardChatReducer,
  canvas: canvasReducer,
  canvasStudio: canvasStudioReducer,
  documentViewer: documentViewerReducer,
  kHub: kHubReducer,
  // Invoice Management
  invoice: invoiceReducer,
  customer: customerReducer,
  project: projectReducer,
  currency: currencyReducer,
  payment: paymentReducer,
  creditNote: creditNoteReducer,
  report: reportReducer,
  createAgent: createAgentReducer,
  notifications: notificationReducer,
  flowBuilder: flowBuilderReducer,
  vectorDb: vectorDbReducer,
  voiceUi: voiceUiReducer,
  conversationHistory: conversationHistoryReducer,
  documentPreview: documentPreviewReducer,
});

export default rootReducer;
