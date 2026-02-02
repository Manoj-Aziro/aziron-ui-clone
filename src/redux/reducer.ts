import { combineReducers } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import counterReducer from './slices/counterSlice';
import chatReducer from './slices/chatSlice';
import dashboardChatReducer from './slices/dashboardChatSlice';
import documentViewerReducer from './slices/documentViewerSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  counter: counterReducer,
  chat: chatReducer,
  dashboardChat: dashboardChatReducer,
  documentViewer: documentViewerReducer,
});

export type RootState = ReturnType<typeof rootReducer>;

export default rootReducer;
