import { describe, expect, it, vi, beforeEach } from 'vitest';

const { notificationApiMock, flowExecutionMock, flowChatThunkMock, chatSliceMock } = vi.hoisted(
  () => ({
    notificationApiMock: {
      getNotifications: vi.fn(),
      getUnreadCount: vi.fn(),
      markRead: vi.fn(),
      markAllRead: vi.fn(),
      takeAction: vi.fn(),
      dismissNotification: vi.fn(),
    },
    flowExecutionMock: {
      setFlowApprovalActionPending: vi.fn((p) => ({
        type: 'flowExecution/setFlowApprovalActionPending',
        payload: p,
      })),
      clearFlowApprovalActionPending: vi.fn((p) => ({
        type: 'flowExecution/clearFlowApprovalActionPending',
        payload: p,
      })),
      applyExecutionApprovalSync: vi.fn((p) => ({
        type: 'flowExecution/applyExecutionApprovalSync',
        payload: p,
      })),
    },
    flowChatThunkMock: {
      watchExecutionConversationStream: vi.fn(() => {
        const promise = Promise.resolve();
        promise.catch = vi.fn();
        return promise;
      }),
    },
    chatSliceMock: {
      syncFlowApprovalFromNotification: vi.fn((p) => ({
        type: 'chat/syncFlowApprovalFromNotification',
        payload: p,
      })),
    },
  })
);

vi.mock('@/services/notificationApiService', () => notificationApiMock);
vi.mock('@/redux/slices/chatSlice', () => chatSliceMock);
vi.mock('@/redux/slices/flowExecutionSlice', () => flowExecutionMock);
vi.mock('@/redux/thunks/flowChatThunk', () => flowChatThunkMock);

import reducer, {
  setActiveTab,
  sseNotificationReceived,
  setSseConnected,
  fetchNotifications,
  fetchUnreadCount,
  markNotificationRead,
  markAllRead,
  executeAction,
  dismissNotification,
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

const init = () => reducer(undefined, { type: '@@INIT' });

describe('notificationSlice - initial state and sync reducers', () => {
  it('produces the expected initial state', () => {
    const state = init();
    expect(state).toMatchObject({
      notifications: [],
      unreadCount: 0,
      activeTab: 'all',
      currentPage: 1,
      hasMore: true,
      limit: 20,
      totalCount: 0,
      sseConnected: false,
      loading: false,
      error: null,
      pendingActions: {},
    });
  });

  it('setActiveTab updates active tab', () => {
    const state = reducer(init(), setActiveTab('approvals'));
    expect(state.activeTab).toBe('approvals');
  });

  it('setSseConnected toggles the connection flag', () => {
    expect(reducer(init(), setSseConnected(true)).sseConnected).toBe(true);
    expect(reducer(init(), setSseConnected(false)).sseConnected).toBe(false);
  });

  it('sseNotificationReceived prepends and counts an unread notification', () => {
    const state = reducer(
      init(),
      sseNotificationReceived({ id: 'n1', title: 'hi', is_read: false })
    );
    expect(state.notifications).toHaveLength(1);
    expect(state.unreadCount).toBe(1);
    expect(state.totalCount).toBe(1);
  });

  it('sseNotificationReceived does not increment totalCount for an existing id', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'n1', is_read: false }));
    state = reducer(state, sseNotificationReceived({ id: 'n1', is_read: true }));
    expect(state.notifications).toHaveLength(1);
    expect(state.totalCount).toBe(1);
    expect(state.unreadCount).toBe(0);
  });

  it('normalizes a notification with read markers via read_at / readAt', () => {
    const withReadAt = reducer(
      init(),
      sseNotificationReceived({ id: 'r1', read_at: '2026-01-01T00:00:00Z' })
    );
    expect(withReadAt.notifications[0].is_read).toBe(true);
    const withReadAtCamel = reducer(
      init(),
      sseNotificationReceived({ id: 'r2', readAt: '2026-01-01T00:00:00Z' })
    );
    expect(withReadAtCamel.notifications[0].is_read).toBe(true);
  });

  it('normalizes notification actions array', () => {
    const state = reducer(
      init(),
      sseNotificationReceived({
        id: 'a1',
        actions: [{ label: 'Approve', action_type: 'approve', action_payload: { x: 1 } }, {}],
      })
    );
    expect(state.notifications[0].actions).toEqual([
      { label: 'Approve', action_type: 'approve', action_payload: { x: 1 } },
      { label: '', action_type: '', action_payload: {} },
    ]);
  });
});

describe('notificationSlice - fetchNotifications extraReducers', () => {
  it('pending sets loading and clears error', () => {
    const state = reducer({ ...init(), error: 'boom' }, fetchNotifications.pending('rid', {}));
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('fulfilled (unfiltered) merges results and sets hasMore', () => {
    const state = reducer(
      init(),
      fetchNotifications.fulfilled(
        {
          notifications: [
            { id: 'a', is_read: false, created_at: '2026-01-02T00:00:00Z' },
            { id: 'b', is_read: true, created_at: '2026-01-01T00:00:00Z' },
          ],
          total: 5,
        },
        'rid',
        { offset: 0 }
      )
    );
    expect(state.loading).toBe(false);
    expect(state.notifications).toHaveLength(2);
    expect(state.unreadCount).toBe(1);
    expect(state.totalCount).toBe(5);
    expect(state.hasMore).toBe(true);
  });

  it('fulfilled with no notifications array yields empty list', () => {
    const state = reducer(init(), fetchNotifications.fulfilled({}, 'rid', { offset: 0 }));
    expect(state.notifications).toEqual([]);
    expect(state.totalCount).toBe(0);
  });

  it('fulfilled (filtered) keeps prior totalCount and ORs hasMore', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'existing', is_read: false }));
    state = { ...state, totalCount: 10, hasMore: false };
    state = reducer(
      state,
      fetchNotifications.fulfilled(
        { notifications: [{ id: 'c', is_read: false }], total: 1 },
        'rid',
        { category: 'approvals', offset: 0 }
      )
    );
    expect(state.totalCount).toBe(10);
    expect(state.hasMore).toBe(false);
  });

  it('rejected sets error and clears loading', () => {
    const state = reducer(
      { ...init(), loading: true },
      fetchNotifications.rejected(new Error('x'), 'rid', {}, 'fetch failed')
    );
    expect(state.loading).toBe(false);
    expect(state.error).toBe('fetch failed');
  });
});

describe('notificationSlice - other extraReducers', () => {
  it('fetchUnreadCount fulfilled sets count, rejected keeps it', () => {
    let state = reducer(init(), fetchUnreadCount.fulfilled(7, 'rid'));
    expect(state.unreadCount).toBe(7);
    state = reducer(state, fetchUnreadCount.fulfilled(undefined, 'rid'));
    expect(state.unreadCount).toBe(0);
    const before = { ...init(), unreadCount: 3 };
    const after = reducer(before, fetchUnreadCount.rejected(new Error('e'), 'rid'));
    expect(after.unreadCount).toBe(3);
  });

  it('markNotificationRead fulfilled marks an unread notification read', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'm1', is_read: false }));
    expect(state.unreadCount).toBe(1);
    state = reducer(
      state,
      markNotificationRead.fulfilled({ id: 'm1', read_at: '2026-02-01T00:00:00Z' }, 'rid', 'm1')
    );
    expect(state.notifications[0].is_read).toBe(true);
    expect(state.unreadCount).toBe(0);
  });

  it('markNotificationRead fulfilled falls back to meta.arg id and default read_at', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'm2', is_read: false }));
    state = reducer(state, markNotificationRead.fulfilled({}, 'rid', 'm2'));
    expect(state.notifications[0].is_read).toBe(true);
    expect(state.notifications[0].read_at).toBeTruthy();
  });

  it('markAllRead fulfilled marks everything read and zeroes count', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'x', is_read: false }));
    state = reducer(state, sseNotificationReceived({ id: 'y', is_read: false }));
    state = reducer(state, markAllRead.fulfilled({}, 'rid'));
    expect(state.unreadCount).toBe(0);
    expect(state.notifications.every((n) => n.is_read)).toBe(true);
  });

  it('executeAction pending sets loading marker in pendingActions', () => {
    const state = reducer(
      init(),
      executeAction.pending('rid', { notificationId: 'e1', actionType: 'approve' })
    );
    expect(state.pendingActions['e1:approve']).toBe('loading');
  });

  it('executeAction fulfilled on unread notification sets actioned status and decrements count', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'e1', is_read: false }));
    state = reducer(
      state,
      executeAction.fulfilled({ notificationId: 'e1', actionType: 'approve', result: {} }, 'rid', {
        notificationId: 'e1',
        actionType: 'approve',
      })
    );
    expect(state.notifications[0].status).toBe('actioned');
    expect(state.notifications[0].is_read).toBe(true);
    expect(state.unreadCount).toBe(0);
  });

  it('executeAction fulfilled snooze and dismiss derive status', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 's1', is_read: false }));
    state = reducer(
      state,
      executeAction.fulfilled({ notificationId: 's1', actionType: 'snooze', result: {} }, 'rid', {
        notificationId: 's1',
        actionType: 'snooze',
      })
    );
    expect(state.notifications[0].status).toBe('snoozed');

    let state2 = reducer(init(), sseNotificationReceived({ id: 'd1', is_read: false }));
    state2 = reducer(
      state2,
      executeAction.fulfilled(
        { notificationId: 'd1', actionType: 'dismiss', result: { action_status: 'dismissed' } },
        'rid',
        { notificationId: 'd1', actionType: 'dismiss' }
      )
    );
    expect(state2.notifications[0].status).toBe('dismissed');
  });

  it('executeAction fulfilled on already-read notification keeps existing read_at', () => {
    let state = reducer(
      init(),
      sseNotificationReceived({ id: 'r1', is_read: true, read_at: '2026-01-01T00:00:00Z' })
    );
    state = reducer(
      state,
      executeAction.fulfilled(
        { notificationId: 'r1', actionType: 'approve', result: { notification_status: 'done' } },
        'rid',
        { notificationId: 'r1', actionType: 'approve' }
      )
    );
    expect(state.notifications[0].status).toBe('done');
    expect(state.notifications[0].read_at).toBe('2026-01-01T00:00:00Z');
  });

  it('executeAction rejected marks error and records error payload', () => {
    const state = reducer(
      init(),
      executeAction.rejected(
        new Error('x'),
        'rid',
        { notificationId: 'e1', actionType: 'approve' },
        'fail'
      )
    );
    expect(state.pendingActions['e1:approve']).toBe('error');
    expect(state.error).toBe('fail');
  });

  it('dismissNotification fulfilled removes the notification and decrements counts', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'dn1', is_read: false }));
    expect(state.unreadCount).toBe(1);
    state = reducer(state, dismissNotification.fulfilled({ notificationId: 'dn1' }, 'rid', 'dn1'));
    expect(state.notifications).toHaveLength(0);
    expect(state.unreadCount).toBe(0);
    expect(state.totalCount).toBe(0);
  });

  it('dismissNotification fulfilled is a no-op for unknown id', () => {
    let state = reducer(init(), sseNotificationReceived({ id: 'known', is_read: false }));
    const before = state;
    state = reducer(
      state,
      dismissNotification.fulfilled({ notificationId: 'missing' }, 'rid', 'missing')
    );
    expect(state.notifications).toHaveLength(before.notifications.length);
  });
});

describe('notificationSlice - selectors', () => {
  const buildState = () => {
    let s = init();
    s = reducer(
      s,
      sseNotificationReceived({ id: 'a', category: 'approvals', type: 'approval', is_read: false })
    );
    s = reducer(s, sseNotificationReceived({ id: 's', category: 'security', is_read: false }));
    s = reducer(s, sseNotificationReceived({ id: 'g', category: 'general', is_read: true }));
    return { notifications: s };
  };

  it('basic selectors return their slice fields', () => {
    const root = buildState();
    expect(selectNotifications(root)).toHaveLength(3);
    expect(selectActiveTab(root)).toBe('all');
    expect(selectUnreadCount(root)).toBe(2);
    expect(selectTotalCount(root)).toBe(3);
    expect(selectSseConnected(root)).toBe(false);
    expect(selectPendingActions(root)).toEqual({});
    expect(selectLoading(root)).toBe(false);
    expect(selectError(root)).toBeNull();
  });

  it('selectFilteredNotifications filters by active tab', () => {
    const root = buildState();
    expect(selectFilteredNotifications(root)).toHaveLength(3);

    const approvals = { notifications: reducer(root.notifications, setActiveTab('approvals')) };
    expect(selectFilteredNotifications(approvals).map((n) => n.id)).toEqual(['a']);

    const security = { notifications: reducer(root.notifications, setActiveTab('security')) };
    expect(selectFilteredNotifications(security).map((n) => n.id)).toEqual(['s']);

    const unknown = { notifications: reducer(root.notifications, setActiveTab('unknown')) };
    expect(selectFilteredNotifications(unknown)).toHaveLength(3);
  });
});

describe('notificationSlice - thunk dispatch behavior', () => {
  beforeEach(() => {
    Object.values(notificationApiMock).forEach((fn) => fn.mockReset());
    flowChatThunkMock.watchExecutionConversationStream.mockReset().mockReturnValue({
      catch: vi.fn(),
    });
  });

  it('fetchNotifications thunk builds params and resolves with result', async () => {
    notificationApiMock.getNotifications.mockResolvedValue({ notifications: [], total: 0 });
    const dispatch = vi.fn();
    const result = await fetchNotifications({
      limit: 5,
      offset: 10,
      category: 'c',
      type: 't',
      status: 's',
    })(dispatch, () => ({}), undefined);
    expect(notificationApiMock.getNotifications).toHaveBeenCalledWith({
      limit: 5,
      offset: 10,
      category: 'c',
      type: 't',
      status: 's',
    });
    expect(result.payload).toEqual({ notifications: [], total: 0 });
  });

  it('fetchNotifications thunk rejects with message on error', async () => {
    notificationApiMock.getNotifications.mockRejectedValue(new Error('nope'));
    const result = await fetchNotifications()(vi.fn(), () => ({}), undefined);
    expect(result.type).toContain('rejected');
    expect(result.payload).toBe('nope');
  });

  it('fetchUnreadCount thunk maps unread_count and handles errors', async () => {
    notificationApiMock.getUnreadCount.mockResolvedValue({ unread_count: 9 });
    const ok = await fetchUnreadCount()(vi.fn(), () => ({}), undefined);
    expect(ok.payload).toBe(9);

    notificationApiMock.getUnreadCount.mockRejectedValue(new Error('bad'));
    const fail = await fetchUnreadCount()(vi.fn(), () => ({}), undefined);
    expect(fail.payload).toBe('bad');
  });

  it('markNotificationRead and markAllRead thunks resolve/reject', async () => {
    notificationApiMock.markRead.mockResolvedValue({ id: 'm1' });
    expect((await markNotificationRead('m1')(vi.fn(), () => ({}), undefined)).payload).toEqual({
      id: 'm1',
    });
    notificationApiMock.markRead.mockRejectedValue(new Error('mr'));
    expect((await markNotificationRead('m1')(vi.fn(), () => ({}), undefined)).payload).toBe('mr');

    notificationApiMock.markAllRead.mockResolvedValue({ ok: true });
    expect((await markAllRead()(vi.fn(), () => ({}), undefined)).payload).toEqual({ ok: true });
    notificationApiMock.markAllRead.mockRejectedValue(new Error('ma'));
    expect((await markAllRead()(vi.fn(), () => ({}), undefined)).payload).toBe('ma');
  });

  it('dismissNotification thunk resolves and rejects', async () => {
    notificationApiMock.dismissNotification.mockResolvedValue({ ok: 1 });
    const ok = await dismissNotification('dn1')(vi.fn(), () => ({}), undefined);
    expect(ok.payload).toEqual({ notificationId: 'dn1', result: { ok: 1 } });
    notificationApiMock.dismissNotification.mockRejectedValue(new Error('dis'));
    const fail = await dismissNotification('dn1')(vi.fn(), () => ({}), undefined);
    expect(fail.payload).toBe('dis');
  });

  it('executeAction thunk without matched agent just takes action', async () => {
    notificationApiMock.takeAction.mockResolvedValue({ action_status: 'done' });
    const dispatch = vi.fn();
    const result = await executeAction({
      notificationId: 'e1',
      actionType: 'approve_flow',
      payload: { execution_id: 'ex1', node_id: 'nd1' },
    })(dispatch, () => ({ flowExecution: { awaitingApproval: null } }), undefined);
    expect(notificationApiMock.takeAction).toHaveBeenCalledWith('e1', 'approve_flow', {
      execution_id: 'ex1',
      node_id: 'nd1',
    });
    expect(result.payload.isFlowApprovalAction).toBe(false);
    expect(flowExecutionMock.setFlowApprovalActionPending).not.toHaveBeenCalled();
  });

  it('executeAction thunk with matched agent dispatches flow approval side effects', async () => {
    notificationApiMock.takeAction.mockResolvedValue({ action_status: 'done' });
    const dispatch = vi.fn((action) =>
      action?.type === 'flowChat/watchExecutionConversationStream' ? Promise.resolve() : action
    );
    flowChatThunkMock.watchExecutionConversationStream.mockReturnValue({
      type: 'flowChat/watchExecutionConversationStream',
      catch: vi.fn(),
    });
    const result = await executeAction({
      notificationId: 'e2',
      actionType: 'approve_flow',
      payload: { executionId: 'ex2', nodeId: 'nd2' },
    })(
      dispatch,
      () => ({
        flowExecution: {
          awaitingApproval: { executionId: 'ex2', nodeId: 'nd2' },
        },
      }),
      undefined
    );

    expect(flowExecutionMock.setFlowApprovalActionPending).toHaveBeenCalled();
    expect(chatSliceMock.syncFlowApprovalFromNotification).toHaveBeenCalled();
    expect(flowChatThunkMock.watchExecutionConversationStream).toHaveBeenCalled();
    expect(result.payload.isFlowApprovalAction).toBe(true);
  });

  it('executeAction thunk clears pending and rejects with response message on error', async () => {
    notificationApiMock.takeAction.mockRejectedValue({
      response: { data: { message: 'server error' } },
    });
    const dispatch = vi.fn();
    const result = await executeAction({
      notificationId: 'e3',
      actionType: 'reject_flow',
      payload: { execution_id: 'ex3', node_id: 'nd3' },
    })(
      dispatch,
      () => ({
        flowExecution: {
          awaitingApproval: { executionId: 'ex3', nodeId: 'nd3' },
        },
      }),
      undefined
    );

    expect(flowExecutionMock.clearFlowApprovalActionPending).toHaveBeenCalled();
    expect(result.payload).toBe('server error');
  });
});
