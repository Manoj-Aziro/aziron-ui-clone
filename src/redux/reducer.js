import { combineReducers } from '@reduxjs/toolkit';

import authReducer from './slices/authSlice';
import counterReducer from './slices/counterSlice';
import chatReducer from './slices/chatSlice';
import dashboardChatReducer from './slices/dashboardChatSlice';
import documentViewerReducer from './slices/documentViewerSlice';
import kHubReducer from './slices/kHubSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  counter: counterReducer,
  chat: chatReducer,
  dashboardChat: dashboardChatReducer,
  documentViewer: documentViewerReducer,
  kHub: kHubReducer,
});

export default rootReducer;
