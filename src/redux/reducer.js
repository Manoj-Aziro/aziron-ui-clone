import { combineReducers } from '@reduxjs/toolkit';

import authReducer from './slices/authSlice';
import counterReducer from './slices/counterSlice';
import chatReducer from './slices/chatSlice';
import dashboardChatReducer from './slices/dashboardChatSlice';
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
import pulseDashboardReducer from './slices/pulseDashboardSlice';
import pulseIDEReducer from './slices/pulseIDESlice';
import pulseAppsReducer from './slices/pulseAppsSlice';
import queryReducer from './slices/querySlice';

const rootReducer = combineReducers({
  auth: authReducer,
  counter: counterReducer,
  chat: chatReducer,
  dashboardChat: dashboardChatReducer,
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
  pulse: pulseDashboardReducer,
  pulseIDE: pulseIDEReducer,
  pulseApps: pulseAppsReducer,
  query: queryReducer,
});

export default rootReducer;
