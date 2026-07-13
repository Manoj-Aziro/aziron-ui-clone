import { describe, expect, it } from 'vitest';

import rootReducer from '../reducer';

describe('rootReducer', () => {
  it('creates expected top-level state shape', () => {
    const state = rootReducer(undefined, { type: '@@INIT' });

    expect(state).toHaveProperty('auth');
    expect(state).toHaveProperty('counter');
    expect(state).toHaveProperty('chat');
    expect(state).toHaveProperty('flowExecution');
    expect(state).toHaveProperty('dashboardChat');
    expect(state).toHaveProperty('documentViewer');
    expect(state).toHaveProperty('kHub');
    expect(state).toHaveProperty('invoice');
    expect(state).toHaveProperty('customer');
    expect(state).toHaveProperty('project');
    expect(state).toHaveProperty('currency');
    expect(state).toHaveProperty('payment');
    expect(state).toHaveProperty('creditNote');
    expect(state).toHaveProperty('report');
    expect(state).toHaveProperty('createAgent');
    expect(state).toHaveProperty('notifications');
    expect(state).toHaveProperty('flowBuilder');
    expect(state).toHaveProperty('vectorDb');
    expect(state).toHaveProperty('voiceUi');
    expect(state).toHaveProperty('conversationHistory');
    expect(state).toHaveProperty('documentPreview');
    expect(state).toHaveProperty('canvas');
    expect(state).toHaveProperty('canvasStudio');
  });
});
