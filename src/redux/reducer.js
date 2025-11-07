import { combineReducers } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import counterReducer from './slices/counterSlice';
import chatReducer from './slices/chatSlice';
import dashboardChatReducer from './slices/dashboardChatSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  counter: counterReducer,
  chat: chatReducer,
  dashboardChat: dashboardChatReducer,
});

export default rootReducer;
