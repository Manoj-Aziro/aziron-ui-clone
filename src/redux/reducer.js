import { combineReducers } from '@reduxjs/toolkit';

import authReducer from './slices/authSlice';
import counterReducer from './slices/counterSlice';
import agentChatReducer from './slices/agentChatSlice';
import flowChatReducer from './slices/flowChatSlice';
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
import notificationReducer from './slices/notificationSlice';
import flowBuilderReducer from './slices/flowBuilderSlice';

import pwaReducer from './slices/pwaSlice';
import agentReducer from './slices/agentSlice';
import insuranceGmiReducer from './slices/insuranceGmiSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  counter: counterReducer,
  agentChat: agentChatReducer,
  flowChat: flowChatReducer,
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
  notifications: notificationReducer,
  flowBuilder: flowBuilderReducer,
  pwa: pwaReducer,
  agent: agentReducer,
  insuranceGmi: insuranceGmiReducer,
});

export default rootReducer;
