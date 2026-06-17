import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---- Mocks for external dependencies ----
vi.mock('@/services/notificationApiService', () => ({
  getNotifications: vi.fn(),
  getUnreadCount: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
  takeAction: vi.fn(),
  dismissNotification: vi.fn(),
}));

// Mock flowChat slice action creators / helper so executeAction can be exercised
// without pulling the entire flowChat machinery into state.
vi.mock('@/redux/slices/flowChatSlice', () => ({
  clearFlowApprovalActionPending: vi.fn((payload) => ({
    type: 'flowChat/clearFlowApprovalActionPending',
    payload,
  })),
  setFlowApprovalActionPending: vi.fn((payload) => ({
    type: 'flowChat/setFlowApprovalActionPending',
    payload,
  })),
  syncFlowApprovalFromNotification: vi.fn((payload) => ({
    type: 'flowChat/syncFlowApprovalFromNotification',
    payload,
  })),
  watchExecutionConversationStream: vi.fn((payload) => ({
    type: 'flowChat/watchExecutionConversationStream',
    payload,
  })),
  findMatchingFlowApprovalAgentId: vi.fn(),
}));

import reducer, {
  fetchNotifications,
  fetchUnreadCount,
  markNotificationRead,
  markAllRead,
  executeAction,
  dismissNotification,
  setActiveTab,
  sseNotificationReceived,
  setSseConnected,
  selectNotifications,
  selectActiveTab,
  selectUnreadCount,
  selectTotalCount,
  selectSseConnected,
  selectPendingActions,
  selectLoading,
  selectError,
  selectFilteredNotifications,
} from '../notificationSlice';

import * as notificationApi from '@/services/notificationApiService';
import {
  clearFlowApprovalActionPending,
  findMatchingFlowApprovalAgentId,
  setFlowApprovalActionPending,
  syncFlowApprovalFromNotification,
  watchExecutionConversationStream,
} from '@/redux/slices/flowChatSlice';

const init = () => reducer(undefined, { type: '@@INIT' });

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('notificationSlice - reducers and simple actions', () => {
  it('has sensible initial state (no mock data outside dev)', () => {
    const state = init();
    expect(state.notifications).toEqual([]);
    expect(state.unreadCount).toBe(0);
    expect(state.activeTab).toBe('all');
    expect(state.currentPage).toBe(1);
    expect(state.hasMore).toBe(true);
    expect(state.limit).toBe(20);
    expect(state.totalCount).toBe(0);
    expect(state.sseConnected).toBe(false);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.pendingActions).toEqual({});
  });

  it('setActiveTab updates active tab', () => {
    const state = reducer(init(), setActiveTab('security'));
    expect(state.activeTab).toBe('security');
  });

  it('setSseConnected updates connection flag', () => {
    const state = reducer(init(), setSseConnected(true));
    expect(state.sseConnected).toBe(true);
  });

  it('sseNotificationReceived normalizes and prepends a new notification', () => {
    const state = reducer(
      init(),
      sseNotificationReceived({ id: 'n1', title: 'Hello', is_read: false })
    );
    expect(state.notifications).toHaveLength(1);
    const n = state.notifications[0];
    // normalizeNotification applies defaults
    expect(n.message).toBe('Hello');
    expect(n.priority).toBe('medium');
    expect(n.category).toBe('all');
    expect(n.type).toBe('info');
    expect(n.status).toBe('unread');
    expect(n.is_read).toBe(false);
    expect(n.actions).toEqual([]);
    expect(state.unreadCount).toBe(1);
    expect(state.totalCount).toBe(1);
  });

  it('sseNotificationReceived normalizes nested actions array', () => {
    const state = reducer(
      init(),
      sseNotificationReceived({
        id: 'n-act',
        message: 'do something',
        actions: [{ label: 'Approve', action_type: 'approve_flow', action_payload: { x: 1 } }, {}],
      })
    );
    const n = state.notifications[0];
    expect(n.actions).toHaveLength(2);
    expect(n.actions[0]).toEqual({
      label: 'Approve',
      action_type: 'approve_flow',
      action_payload: { x: 1 },
    });
    // empty action gets default fields
    expect(n.actions[1]).toEqual({ label: '', action_type: '', action_payload: {} });
  });

  it('sseNotificationReceived does not double-count totalCount for an existing id but merges fields', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'dup', title: 'First', is_read: false, created_at: '2026-01-01' })
    );
    expect(state.totalCount).toBe(1);

    state = reducer(
      state,
      sseNotificationReceived({ id: 'dup', title: 'Updated', is_read: false, created_at: '2026-01-02' })
    );
    // still one notification, totalCount unchanged
    expect(state.notifications).toHaveLength(1);
    expect(state.totalCount).toBe(1);
    expect(state.notifications[0].message).toBe('Updated');
  });
});

describe('notificationSlice - selectors', () => {
  const makeState = (overrides = {}) => ({
    notifications: {
      notifications: [
        { id: 'a', category: 'approvals', type: 'approval' },
        { id: 'b', category: 'security', type: 'security' },
        { id: 'c', category: 'all', type: 'info' },
        { id: 'd', category: 'all', type: 'approval' },
      ],
      activeTab: 'all',
      unreadCount: 3,
      totalCount: 4,
      sseConnected: true,
      pendingActions: { 'x:approve': 'loading' },
      loading: true,
      error: 'boom',
      ...overrides,
    },
  });

  it('basic selectors return the right slices', () => {
    const state = makeState();
    expect(selectNotifications(state)).toHaveLength(4);
    expect(selectActiveTab(state)).toBe('all');
    expect(selectUnreadCount(state)).toBe(3);
    expect(selectTotalCount(state)).toBe(4);
    expect(selectSseConnected(state)).toBe(true);
    expect(selectPendingActions(state)).toEqual({ 'x:approve': 'loading' });
    expect(selectLoading(state)).toBe(true);
    expect(selectError(state)).toBe('boom');
  });

  it('selectFilteredNotifications returns all when activeTab is "all"', () => {
    const state = makeState({ activeTab: 'all' });
    expect(selectFilteredNotifications(state)).toHaveLength(4);
  });

  it('selectFilteredNotifications filters approvals by category OR type', () => {
    const state = makeState({ activeTab: 'approvals' });
    const ids = selectFilteredNotifications(state).map((n) => n.id);
    expect(ids).toEqual(['a', 'd']);
  });

  it('selectFilteredNotifications filters security by category', () => {
    const state = makeState({ activeTab: 'security' });
    const ids = selectFilteredNotifications(state).map((n) => n.id);
    expect(ids).toEqual(['b']);
  });

  it('selectFilteredNotifications returns all for an unknown tab (default branch)', () => {
    const state = makeState({ activeTab: 'something-else' });
    expect(selectFilteredNotifications(state)).toHaveLength(4);
  });
});

describe('notificationSlice - extraReducers (synthetic actions)', () => {
  it('fetchNotifications.pending sets loading and clears error', () => {
    const start = { ...init(), error: 'old' };
    const state = reducer(start, fetchNotifications.pending('rid', {}));
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('fetchNotifications.fulfilled (unfiltered) sets totalCount and hasMore', () => {
    const action = fetchNotifications.fulfilled(
      {
        notifications: [
          { id: '1', is_read: false, created_at: '2026-01-01' },
          { id: '2', is_read: true, read_at: '2026-01-02', created_at: '2026-01-02' },
        ],
        total: 5,
      },
      'rid',
      { offset: 0 }
    );
    const state = reducer(init(), action);
    expect(state.loading).toBe(false);
    expect(state.notifications).toHaveLength(2);
    expect(state.unreadCount).toBe(1);
    expect(state.totalCount).toBe(5);
    // notifications.length(2) + offset(0) < total(5) => hasMore true
    expect(state.hasMore).toBe(true);
  });

  it('fetchNotifications.fulfilled (unfiltered) computes hasMore false when fully loaded', () => {
    const action = fetchNotifications.fulfilled(
      { notifications: [{ id: '1', is_read: true, read_at: '2026-01-01' }], total: 1 },
      'rid',
      { offset: 0 }
    );
    const state = reducer(init(), action);
    expect(state.hasMore).toBe(false);
    expect(state.totalCount).toBe(1);
  });

  it('fetchNotifications.fulfilled defaults total to notifications.length when total missing', () => {
    const action = fetchNotifications.fulfilled(
      { notifications: [{ id: '1' }, { id: '2' }] },
      'rid',
      { offset: 0 }
    );
    const state = reducer(init(), action);
    expect(state.totalCount).toBe(2);
  });

  it('fetchNotifications.fulfilled handles non-array payload notifications gracefully', () => {
    const action = fetchNotifications.fulfilled({ notifications: null, total: 0 }, 'rid', {});
    const state = reducer(init(), action);
    expect(state.notifications).toEqual([]);
    expect(state.unreadCount).toBe(0);
  });

  it('fetchNotifications.fulfilled (filtered) preserves existing notifications and keeps hasMore', () => {
    // seed with a security notification via SSE
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'sec', category: 'security', is_read: false, created_at: '2026-01-01' })
    );
    state = { ...state, hasMore: false };

    const action = fetchNotifications.fulfilled(
      { notifications: [{ id: 'app', category: 'approvals', is_read: false, created_at: '2026-02-01' }], total: 1 },
      'rid',
      { category: 'approvals', offset: 0 }
    );
    state = reducer(state, action);
    const ids = state.notifications.map((n) => n.id);
    expect(ids).toEqual(expect.arrayContaining(['sec', 'app']));
    // filtered branch: hasMore = state.hasMore(false) || (1 + 0 < 1=false) => false
    expect(state.hasMore).toBe(false);
    expect(state.totalCount).toBeGreaterThanOrEqual(2);
  });

  it('fetchNotifications.rejected sets error and clears loading', () => {
    const start = { ...init(), loading: true };
    const action = fetchNotifications.rejected(new Error('x'), 'rid', {}, 'failmsg');
    const state = reducer(start, action);
    expect(state.loading).toBe(false);
    expect(state.error).toBe('failmsg');
  });

  it('fetchUnreadCount.fulfilled sets unread count', () => {
    const state = reducer(init(), fetchUnreadCount.fulfilled(7, 'rid'));
    expect(state.unreadCount).toBe(7);
  });

  it('fetchUnreadCount.fulfilled coerces falsy payload to 0', () => {
    const state = reducer({ ...init(), unreadCount: 4 }, fetchUnreadCount.fulfilled(undefined, 'rid'));
    expect(state.unreadCount).toBe(0);
  });

  it('fetchUnreadCount.rejected keeps last known value', () => {
    const start = { ...init(), unreadCount: 9 };
    const state = reducer(start, fetchUnreadCount.rejected(new Error('x'), 'rid'));
    expect(state.unreadCount).toBe(9);
  });

  it('markNotificationRead.fulfilled marks an unread notification read by payload id', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'm1', is_read: false, created_at: '2026-01-01' })
    );
    expect(state.unreadCount).toBe(1);
    const action = markNotificationRead.fulfilled(
      { id: 'm1', read_at: '2026-03-01T00:00:00Z' },
      'rid',
      'm1'
    );
    state = reducer(state, action);
    const n = state.notifications.find((x) => x.id === 'm1');
    expect(n.is_read).toBe(true);
    expect(n.read_at).toBe('2026-03-01T00:00:00Z');
    expect(state.unreadCount).toBe(0);
  });

  it('markNotificationRead.fulfilled falls back to meta.arg id and generates a read_at', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'm2', is_read: false, created_at: '2026-01-01' })
    );
    // payload has no id => use meta.arg ('m2'); payload has no read_at => generated
    const action = markNotificationRead.fulfilled({}, 'rid', 'm2');
    state = reducer(state, action);
    const n = state.notifications.find((x) => x.id === 'm2');
    expect(n.is_read).toBe(true);
    expect(typeof n.read_at).toBe('string');
    expect(state.unreadCount).toBe(0);
  });

  it('markNotificationRead.fulfilled is a no-op for an already-read notification', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'm3', is_read: true, read_at: '2026-01-01', created_at: '2026-01-01' })
    );
    expect(state.unreadCount).toBe(0);
    state = reducer(state, markNotificationRead.fulfilled({ id: 'm3' }, 'rid', 'm3'));
    expect(state.unreadCount).toBe(0);
  });

  it('markAllRead.fulfilled marks every notification read and zeroes unread count', () => {
    let state = init();
    state = reducer(state, sseNotificationReceived({ id: 'a', is_read: false, created_at: '2026-01-01' }));
    state = reducer(state, sseNotificationReceived({ id: 'b', is_read: false, created_at: '2026-01-02' }));
    expect(state.unreadCount).toBe(2);
    state = reducer(state, markAllRead.fulfilled({}, 'rid'));
    expect(state.unreadCount).toBe(0);
    expect(state.notifications.every((n) => n.is_read)).toBe(true);
    expect(state.notifications.every((n) => !!n.read_at)).toBe(true);
  });

  it('markAllRead.fulfilled preserves existing read_at values', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'x', is_read: true, read_at: '2026-01-01', created_at: '2026-01-01' })
    );
    state = reducer(state, markAllRead.fulfilled({}, 'rid'));
    expect(state.notifications[0].read_at).toBe('2026-01-01');
  });

  it('executeAction.pending records loading in pendingActions', () => {
    const action = executeAction.pending('rid', { notificationId: 'e1', actionType: 'approve_flow' });
    const state = reducer(init(), action);
    expect(state.pendingActions['e1:approve_flow']).toBe('loading');
  });

  it('executeAction.fulfilled marks unread notification actioned and clears pending', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'e1', is_read: false, created_at: '2026-01-01' })
    );
    state = reducer(state, executeAction.pending('rid', { notificationId: 'e1', actionType: 'custom' }));
    const action = executeAction.fulfilled(
      { notificationId: 'e1', actionType: 'custom', result: {} },
      'rid',
      { notificationId: 'e1', actionType: 'custom' }
    );
    state = reducer(state, action);
    const n = state.notifications.find((x) => x.id === 'e1');
    expect(n.status).toBe('actioned');
    expect(n.is_read).toBe(true);
    expect(state.unreadCount).toBe(0);
    expect(state.pendingActions['e1:custom']).toBeUndefined();
  });

  it('executeAction.fulfilled uses result.action_status when present', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'e2', is_read: false, created_at: '2026-01-01' }));
    const action = executeAction.fulfilled(
      { notificationId: 'e2', actionType: 'approve_flow', result: { action_status: 'approved', read_at: '2026-04-01' } },
      'rid',
      { notificationId: 'e2', actionType: 'approve_flow' }
    );
    state = reducer(state, action);
    const n = state.notifications.find((x) => x.id === 'e2');
    expect(n.status).toBe('approved');
    expect(n.read_at).toBe('2026-04-01');
  });

  it('executeAction.fulfilled maps snooze/dismiss action types to statuses', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'e3', is_read: false, created_at: '2026-01-01' }));
    state = reducer(
      state,
      executeAction.fulfilled({ notificationId: 'e3', actionType: 'snooze', result: {} }, 'rid', {
        notificationId: 'e3',
        actionType: 'snooze',
      })
    );
    expect(state.notifications.find((n) => n.id === 'e3').status).toBe('snoozed');

    let s2 = reducer(init(), sseNotificationReceived({ id: 'e4', is_read: false, created_at: '2026-01-01' }));
    s2 = reducer(
      s2,
      executeAction.fulfilled({ notificationId: 'e4', actionType: 'dismiss', result: {} }, 'rid', {
        notificationId: 'e4',
        actionType: 'dismiss',
      })
    );
    expect(s2.notifications.find((n) => n.id === 'e4').status).toBe('dismissed');
  });

  it('executeAction.fulfilled on an already-read notification updates status without decrementing count', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'e5', is_read: true, read_at: '2026-01-01', created_at: '2026-01-01' })
    );
    expect(state.unreadCount).toBe(0);
    state = reducer(
      state,
      executeAction.fulfilled(
        { notificationId: 'e5', actionType: 'snooze', result: { notification_status: 'custom-status' } },
        'rid',
        { notificationId: 'e5', actionType: 'snooze' }
      )
    );
    const n = state.notifications.find((x) => x.id === 'e5');
    expect(n.status).toBe('custom-status');
    // preserves existing read_at
    expect(n.read_at).toBe('2026-01-01');
    expect(state.unreadCount).toBe(0);
  });

  it('executeAction.rejected sets pending error and error message', () => {
    const action = executeAction.rejected(new Error('x'), 'rid', { notificationId: 'e6', actionType: 'approve_flow' }, 'boom');
    const state = reducer(init(), action);
    expect(state.pendingActions['e6:approve_flow']).toBe('error');
    expect(state.error).toBe('boom');
  });

  it('dismissNotification.fulfilled removes an unread notification and decrements counts', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'd1', is_read: false, created_at: '2026-01-01' }));
    expect(state.totalCount).toBe(1);
    expect(state.unreadCount).toBe(1);
    state = reducer(
      state,
      dismissNotification.fulfilled({ notificationId: 'd1' }, 'rid', 'd1')
    );
    expect(state.notifications.find((n) => n.id === 'd1')).toBeUndefined();
    expect(state.unreadCount).toBe(0);
    expect(state.totalCount).toBe(0);
  });

  it('dismissNotification.fulfilled uses payload.id / meta.arg fallbacks and skips count for read items', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'd2', is_read: true, read_at: '2026-01-01', created_at: '2026-01-01' })
    );
    // payload has no notificationId but has id
    state = reducer(state, dismissNotification.fulfilled({ id: 'd2' }, 'rid', 'd2'));
    expect(state.notifications.find((n) => n.id === 'd2')).toBeUndefined();
    // was already read => unreadCount stays 0
    expect(state.unreadCount).toBe(0);
  });

  it('dismissNotification.fulfilled is a no-op when notification not found', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'keep', is_read: false, created_at: '2026-01-01' }));
    const before = state.notifications.length;
    state = reducer(state, dismissNotification.fulfilled({ notificationId: 'missing' }, 'rid', 'missing'));
    expect(state.notifications).toHaveLength(before);
  });
});

describe('notificationSlice - async thunks against mocked API', () => {
  const makeStore = (preloadedFlowChat = { chats: {} }) => {
    const actions = [];
    const dispatched = [];
    const dispatch = (action) => {
      dispatched.push(action);
      // thunk dispatch returns the thunk's result; for our mocked flowChat
      // action creators these are plain objects (no .catch needed except for
      // watchExecutionConversationStream which we handle specially below).
      return action;
    };
    const getState = () => ({ flowChat: preloadedFlowChat });
    return { dispatch, getState, dispatched, actions };
  };

  it('fetchNotifications thunk builds params with filters and returns API result', async () => {
    notificationApi.getNotifications.mockResolvedValue({ notifications: [{ id: 'x' }], total: 1 });
    const thunk = fetchNotifications({ limit: 10, offset: 5, category: 'c', type: 't', status: 's' });
    const result = await thunk(vi.fn(), vi.fn(), undefined);
    expect(notificationApi.getNotifications).toHaveBeenCalledWith({
      limit: 10,
      offset: 5,
      category: 'c',
      type: 't',
      status: 's',
    });
    expect(result.payload).toEqual({ notifications: [{ id: 'x' }], total: 1 });
  });

  it('fetchNotifications thunk omits empty filters and uses defaults', async () => {
    notificationApi.getNotifications.mockResolvedValue({ notifications: [], total: 0 });
    const thunk = fetchNotifications();
    await thunk(vi.fn(), vi.fn(), undefined);
    expect(notificationApi.getNotifications).toHaveBeenCalledWith({ limit: 20, offset: 0 });
  });

  it('fetchNotifications thunk rejects with error message on failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    notificationApi.getNotifications.mockRejectedValue(new Error('net down'));
    const thunk = fetchNotifications({});
    const result = await thunk(vi.fn(), vi.fn(), undefined);
    expect(result.type).toBe('notifications/fetchNotifications/rejected');
    expect(result.payload).toBe('net down');
  });

  it('fetchNotifications thunk rejects with fallback message when error has none', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    notificationApi.getNotifications.mockRejectedValue({});
    const result = await fetchNotifications({})(vi.fn(), vi.fn(), undefined);
    expect(result.payload).toBe('Failed to fetch notifications');
  });

  it('fetchUnreadCount thunk returns unread_count', async () => {
    notificationApi.getUnreadCount.mockResolvedValue({ unread_count: 3 });
    const result = await fetchUnreadCount()(vi.fn(), vi.fn(), undefined);
    expect(result.payload).toBe(3);
  });

  it('fetchUnreadCount thunk defaults missing count to 0', async () => {
    notificationApi.getUnreadCount.mockResolvedValue({});
    const result = await fetchUnreadCount()(vi.fn(), vi.fn(), undefined);
    expect(result.payload).toBe(0);
  });

  it('fetchUnreadCount thunk rejects on error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    notificationApi.getUnreadCount.mockRejectedValue(new Error('boom'));
    const result = await fetchUnreadCount()(vi.fn(), vi.fn(), undefined);
    expect(result.type).toBe('notifications/fetchUnreadCount/rejected');
    expect(result.payload).toBe('boom');
  });

  it('markNotificationRead thunk returns API result', async () => {
    notificationApi.markRead.mockResolvedValue({ id: 'n', read_at: 'x' });
    const result = await markNotificationRead('n')(vi.fn(), vi.fn(), undefined);
    expect(notificationApi.markRead).toHaveBeenCalledWith('n');
    expect(result.payload).toEqual({ id: 'n', read_at: 'x' });
  });

  it('markNotificationRead thunk rejects on error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    notificationApi.markRead.mockRejectedValue(new Error('bad'));
    const result = await markNotificationRead('n')(vi.fn(), vi.fn(), undefined);
    expect(result.payload).toBe('bad');
  });

  it('markAllRead thunk returns API result', async () => {
    notificationApi.markAllRead.mockResolvedValue({ ok: true });
    const result = await markAllRead()(vi.fn(), vi.fn(), undefined);
    expect(result.payload).toEqual({ ok: true });
  });

  it('markAllRead thunk rejects with fallback when error message missing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    notificationApi.markAllRead.mockRejectedValue({});
    const result = await markAllRead()(vi.fn(), vi.fn(), undefined);
    expect(result.payload).toBe('Failed to mark all as read');
  });

  it('dismissNotification thunk returns id and result', async () => {
    notificationApi.dismissNotification.mockResolvedValue({ ok: 1 });
    const result = await dismissNotification('d')(vi.fn(), vi.fn(), undefined);
    expect(notificationApi.dismissNotification).toHaveBeenCalledWith('d');
    expect(result.payload).toEqual({ notificationId: 'd', result: { ok: 1 } });
  });

  it('dismissNotification thunk rejects on error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    notificationApi.dismissNotification.mockRejectedValue(new Error('nope'));
    const result = await dismissNotification('d')(vi.fn(), vi.fn(), undefined);
    expect(result.payload).toBe('nope');
  });

  it('executeAction thunk: no matched agent -> plain API call, no flow dispatches', async () => {
    findMatchingFlowApprovalAgentId.mockReturnValue(null);
    notificationApi.takeAction.mockResolvedValue({ action_status: 'done' });
    const { dispatch, getState } = makeStore();
    const result = await executeAction({
      notificationId: 'n1',
      actionType: 'approve_flow',
      payload: { execution_id: 'ex1', node_id: 'node1' },
    })(dispatch, getState, undefined);

    expect(notificationApi.takeAction).toHaveBeenCalledWith('n1', 'approve_flow', {
      execution_id: 'ex1',
      node_id: 'node1',
    });
    expect(setFlowApprovalActionPending).not.toHaveBeenCalled();
    expect(syncFlowApprovalFromNotification).not.toHaveBeenCalled();
    expect(result.payload).toEqual({
      notificationId: 'n1',
      actionType: 'approve_flow',
      result: { action_status: 'done' },
      executionId: 'ex1',
      nodeId: 'node1',
      matchedAgentId: null,
    });
  });

  it('executeAction thunk: matched agent + approve_flow dispatches pending, sync and stream watch', async () => {
    findMatchingFlowApprovalAgentId.mockReturnValue('agent-9');
    notificationApi.takeAction.mockResolvedValue({ action_status: 'approved' });
    // watch stream creator must return a promise-like with .catch
    const catchable = { catch: vi.fn() };
    watchExecutionConversationStream.mockReturnValue(catchable);
    const dispatched = [];
    const dispatch = vi.fn((action) => {
      dispatched.push(action);
      // when the stream watch object is dispatched, return the catchable
      if (action === catchable) return catchable;
      return action;
    });
    const getState = () => ({ flowChat: { chats: {} } });

    const result = await executeAction({
      notificationId: 'n2',
      actionType: 'approve_flow',
      payload: { executionId: 'ex2', nodeId: 'node2' },
    })(dispatch, getState, undefined);

    expect(setFlowApprovalActionPending).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: 'agent-9',
        executionId: 'ex2',
        nodeId: 'node2',
        actionType: 'approve_flow',
        source: 'notification',
        notificationId: 'n2',
      })
    );
    expect(syncFlowApprovalFromNotification).toHaveBeenCalledWith(
      expect.objectContaining({ agentId: 'agent-9', actionType: 'approve_flow', notificationId: 'n2' })
    );
    expect(watchExecutionConversationStream).toHaveBeenCalledWith({ agentId: 'agent-9', executionId: 'ex2' });
    expect(catchable.catch).toHaveBeenCalled();
    expect(result.payload.matchedAgentId).toBe('agent-9');
  });

  it('executeAction thunk: matched agent but non-approval actionType skips pending dispatch', async () => {
    findMatchingFlowApprovalAgentId.mockReturnValue('agent-x');
    notificationApi.takeAction.mockResolvedValue({});
    const dispatch = vi.fn((a) => a);
    const getState = () => ({ flowChat: { chats: {} } });
    await executeAction({
      notificationId: 'n3',
      actionType: 'snooze',
      payload: {},
    })(dispatch, getState, undefined);
    expect(setFlowApprovalActionPending).not.toHaveBeenCalled();
    expect(syncFlowApprovalFromNotification).not.toHaveBeenCalled();
  });

  it('executeAction thunk: matched agent failure clears pending and rejects with response message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    findMatchingFlowApprovalAgentId.mockReturnValue('agent-7');
    notificationApi.takeAction.mockRejectedValue({ response: { data: { message: 'server says no' } } });
    const dispatch = vi.fn((a) => a);
    const getState = () => ({ flowChat: { chats: {} } });

    const result = await executeAction({
      notificationId: 'n4',
      actionType: 'reject_flow',
      payload: { execution_id: 'ex4', node_id: 'node4' },
    })(dispatch, getState, undefined);

    expect(clearFlowApprovalActionPending).toHaveBeenCalledWith(
      expect.objectContaining({ agentId: 'agent-7', executionId: 'ex4', nodeId: 'node4' })
    );
    expect(result.type).toBe('notifications/executeAction/rejected');
    expect(result.payload).toBe('server says no');
  });

  it('executeAction thunk: failure without matched agent uses error.message fallback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    findMatchingFlowApprovalAgentId.mockReturnValue(null);
    notificationApi.takeAction.mockRejectedValue(new Error('plain failure'));
    const dispatch = vi.fn((a) => a);
    const getState = () => ({ flowChat: { chats: {} } });

    const result = await executeAction({
      notificationId: 'n5',
      actionType: 'approve_flow',
      payload: {},
    })(dispatch, getState, undefined);

    expect(clearFlowApprovalActionPending).not.toHaveBeenCalled();
    expect(result.payload).toBe('plain failure');
  });

  it('executeAction thunk: failure with no message uses generic fallback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    findMatchingFlowApprovalAgentId.mockReturnValue(null);
    notificationApi.takeAction.mockRejectedValue({});
    const result = await executeAction({ notificationId: 'n6', actionType: 'x', payload: {} })(
      vi.fn((a) => a),
      () => ({ flowChat: { chats: {} } }),
      undefined
    );
    expect(result.payload).toBe('Failed to execute action');
  });

  it('executeAction thunk: handles missing payload (null) when extracting ids', async () => {
    findMatchingFlowApprovalAgentId.mockReturnValue(null);
    notificationApi.takeAction.mockResolvedValue({});
    const result = await executeAction({ notificationId: 'n7', actionType: ' approve_flow ', payload: undefined })(
      vi.fn((a) => a),
      () => ({ flowChat: { chats: {} } }),
      undefined
    );
    expect(result.payload.executionId).toBeNull();
    expect(result.payload.nodeId).toBeNull();
  });
});
