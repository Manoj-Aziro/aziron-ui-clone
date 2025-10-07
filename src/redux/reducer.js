import { combineReducers } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import counterReducer from './slices/counterSlice';
import chatReducer from './slices/chatSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  counter: counterReducer,
  chat: chatReducer,
});

export default rootReducer;
