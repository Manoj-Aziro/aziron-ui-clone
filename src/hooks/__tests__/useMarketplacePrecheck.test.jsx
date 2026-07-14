import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { apiMock, spanMock } = vi.hoisted(() => {
  const span = { addEvent: vi.fn(), end: vi.fn() };
  return {
    spanMock: span,
    apiMock: {
      precheckMarketplaceAgent: vi.fn(),
      precheckMarketplaceFlow: vi.fn(),
      createVault: vi.fn(),
      updateVault: vi.fn(),
    },
  };
});

vi.mock('@/services/apiService', () => apiMock);

vi.mock('@opentelemetry/api', () => ({
  trace: {
    getTracer: () => ({ startSpan: () => spanMock }),
  },
}));

import { useMarketplacePrecheck, PRECHECK_STATES } from '../useMarketplacePrecheck';

const baseProps = {
  open: true,
  assetId: 'asset-1',
  action: 'execute',
  message: '',
  assetType: 'agent',
};

describe('useMarketplacePrecheck', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not run precheck when closed', () => {
    renderHook(() => useMarketplacePrecheck({ ...baseProps, open: false }));
    expect(apiMock.precheckMarketplaceAgent).not.toHaveBeenCalled();
  });

  it('runs precheck on open and resolves to PASSED with derived check lists', async () => {
    apiMock.precheckMarketplaceAgent.mockResolvedValue({
      data: {
        overall_status: 'passed',
        can_execute: true,
        checks: [
          { status: 'blocked', code: 'x' },
          { status: 'failed', code: 'tool_capability_missing' },
          { status: 'ok', code: 'missing_variable', metadata: { variable_key: 'VK' } },
        ],
      },
    });

    const { result } = renderHook(() => useMarketplacePrecheck(baseProps));

    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    expect(apiMock.precheckMarketplaceAgent).toHaveBeenCalledWith('asset-1', { action: 'execute' });
    expect(result.current.blockedChecks).toHaveLength(1);
    expect(result.current.failedChecks).toHaveLength(1);
    expect(result.current.toolCapabilityChecks).toHaveLength(1);
    expect(result.current.variableChecks).toHaveLength(1);
    expect(result.current.showSaveVariables).toBe(true);
    expect(result.current.canContinue).toBe(true);
  });

  it('uses the flow precheck endpoint and trims the message', async () => {
    apiMock.precheckMarketplaceFlow.mockResolvedValue({
      overall_status: 'passed',
      can_execute: true,
    });

    renderHook(() =>
      useMarketplacePrecheck({ ...baseProps, assetType: 'flow', message: '  hi  ' })
    );

    await waitFor(() =>
      expect(apiMock.precheckMarketplaceFlow).toHaveBeenCalledWith('asset-1', {
        action: 'execute',
        message: 'hi',
      })
    );
  });

  it('maps overall_status blocked to PRECHECK_BLOCKED', async () => {
    apiMock.precheckMarketplaceAgent.mockResolvedValue({ overall_status: 'blocked', checks: [] });
    const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_BLOCKED));
    expect(result.current.canContinue).toBe(false);
  });

  it('maps a null result to PRECHECK_FAILED', async () => {
    apiMock.precheckMarketplaceAgent.mockResolvedValue(null);
    const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));
  });

  it('sets precheckError and FAILED on API rejection', async () => {
    apiMock.precheckMarketplaceAgent.mockRejectedValue({
      response: { data: { message: 'precheck blew up' } },
    });
    const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));
    expect(result.current.precheckError).toBe('precheck blew up');
    expect(result.current.canContinue).toBe(false);
  });

  it('falls back to default error message when none provided', async () => {
    apiMock.precheckMarketplaceAgent.mockRejectedValue({});
    const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
    await waitFor(() =>
      expect(result.current.precheckError).toBe(
        'Unable to run precheck right now. Please try again.'
      )
    );
  });

  it('rerunPrecheck re-invokes the API', async () => {
    apiMock.precheckMarketplaceAgent.mockResolvedValue({
      overall_status: 'passed',
      can_execute: true,
    });
    const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));

    apiMock.precheckMarketplaceAgent.mockClear();
    await act(async () => {
      await result.current.rerunPrecheck();
    });
    expect(apiMock.precheckMarketplaceAgent).toHaveBeenCalledTimes(1);
  });

  it('updateVariableValue tracks values and resets row status', async () => {
    apiMock.precheckMarketplaceAgent.mockResolvedValue({
      overall_status: 'passed',
      can_execute: true,
    });
    const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));

    act(() => result.current.updateVariableValue('VK', 'val'));
    expect(result.current.variableValues.VK).toBe('val');
    expect(result.current.variableRowStatus.VK).toEqual({ status: 'idle', message: '' });
  });

  it('canContinue for fork: false when can_fork is false, true for passed/failed otherwise', async () => {
    apiMock.precheckMarketplaceAgent.mockResolvedValue({
      overall_status: 'failed',
      can_fork: true,
      checks: [],
    });
    const { result } = renderHook(() => useMarketplacePrecheck({ ...baseProps, action: 'fork' }));
    await waitFor(() => expect(result.current.precheckResult).not.toBeNull());
    expect(result.current.canContinue).toBe(true);
  });

  it('canContinue false for fork when blocked', async () => {
    apiMock.precheckMarketplaceAgent.mockResolvedValue({ overall_status: 'blocked', checks: [] });
    const { result } = renderHook(() => useMarketplacePrecheck({ ...baseProps, action: 'fork' }));
    await waitFor(() => expect(result.current.precheckResult).not.toBeNull());
    expect(result.current.canContinue).toBe(false);
  });

  it('markContinueClicked records a telemetry event without throwing', async () => {
    apiMock.precheckMarketplaceAgent.mockResolvedValue({
      overall_status: 'passed',
      can_execute: true,
    });
    const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    act(() => result.current.markContinueClicked());
    expect(spanMock.addEvent).toHaveBeenCalled();
  });

  describe('saveVariables', () => {
    const withVariableCheck = (overrides = {}) => ({
      overall_status: 'failed',
      checks: [
        {
          status: 'failed',
          code: 'missing_variable',
          metadata: { variable_key: 'VK', description: 'desc' },
          ...overrides,
        },
      ],
    });

    it('no-ops when there are no variable checks', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue({ overall_status: 'failed', checks: [] });
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.precheckResult).not.toBeNull());

      await act(async () => {
        await result.current.saveVariables();
      });
      expect(apiMock.createVault).not.toHaveBeenCalled();
    });

    it('flags a validation error when a required variable is empty', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue(withVariableCheck());
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.variableChecks).toHaveLength(1));

      await act(async () => {
        await result.current.saveVariables();
      });
      expect(result.current.uiState).toBe(PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR);
      expect(result.current.variableRowStatus.VK.status).toBe('error');
      expect(apiMock.createVault).not.toHaveBeenCalled();
    });

    it('creates a vault successfully for a filled variable', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue(withVariableCheck());
      apiMock.createVault.mockResolvedValue({});
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.variableChecks).toHaveLength(1));

      act(() => result.current.updateVariableValue('VK', 'secret'));
      await act(async () => {
        await result.current.saveVariables();
      });

      expect(apiMock.createVault).toHaveBeenCalledWith(
        expect.objectContaining({ key: 'VK', value: 'secret', category: 'agent' })
      );
      expect(result.current.variableRowStatus.VK.status).toBe('success');
      expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED);
    });

    it('updates an existing vault on 409 conflict', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue(withVariableCheck());
      apiMock.createVault.mockRejectedValue({ response: { status: 409 } });
      apiMock.updateVault.mockResolvedValue({});
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.variableChecks).toHaveLength(1));

      act(() => result.current.updateVariableValue('VK', 'secret'));
      await act(async () => {
        await result.current.saveVariables();
      });

      expect(apiMock.updateVault).toHaveBeenCalledWith(
        'VK',
        expect.objectContaining({ value: 'secret' })
      );
      expect(result.current.variableRowStatus.VK.status).toBe('success');
      expect(result.current.variableRowStatus.VK.message).toBe('Updated.');
    });

    it('marks a failure when the 409 update itself fails', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue(withVariableCheck());
      apiMock.createVault.mockRejectedValue({ response: { status: 409 } });
      apiMock.updateVault.mockRejectedValue({ message: 'update failed' });
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.variableChecks).toHaveLength(1));

      act(() => result.current.updateVariableValue('VK', 'secret'));
      await act(async () => {
        await result.current.saveVariables();
      });

      expect(result.current.uiState).toBe(PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR);
      expect(result.current.variableRowStatus.VK.status).toBe('error');
      expect(result.current.variableRowStatus.VK.message).toBe('update failed');
    });

    it('marks a failure on a non-409 create error', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue(withVariableCheck());
      apiMock.createVault.mockRejectedValue({ response: { status: 500, data: { error: 'boom' } } });
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.variableChecks).toHaveLength(1));

      act(() => result.current.updateVariableValue('VK', 'secret'));
      await act(async () => {
        await result.current.saveVariables();
      });

      expect(result.current.uiState).toBe(PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR);
      expect(result.current.variableRowStatus.VK.message).toBe('boom');
    });

    it('skips an optional variable left empty and succeeds', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue(
        withVariableCheck({ code: 'optional_variable' })
      );
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.variableChecks).toHaveLength(1));

      await act(async () => {
        await result.current.saveVariables();
      });
      expect(apiMock.createVault).not.toHaveBeenCalled();
      expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED);
    });

    it('filters to a single target variable key when provided', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue({
        overall_status: 'failed',
        checks: [
          { status: 'failed', code: 'missing_variable', metadata: { variable_key: 'VK1' } },
          { status: 'failed', code: 'missing_variable', metadata: { variable_key: 'VK2' } },
        ],
      });
      apiMock.createVault.mockResolvedValue({});
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.variableChecks).toHaveLength(2));

      act(() => result.current.updateVariableValue('VK1', 'v1'));
      await act(async () => {
        await result.current.saveVariables('VK1');
      });

      expect(apiMock.createVault).toHaveBeenCalledTimes(1);
      expect(apiMock.createVault).toHaveBeenCalledWith(expect.objectContaining({ key: 'VK1' }));
    });

    it('no-ops when a target key matches no checks', async () => {
      apiMock.precheckMarketplaceAgent.mockResolvedValue({
        overall_status: 'failed',
        checks: [{ status: 'failed', code: 'missing_variable', metadata: { variable_key: 'VK1' } }],
      });
      const { result } = renderHook(() => useMarketplacePrecheck(baseProps));
      await waitFor(() => expect(result.current.variableChecks).toHaveLength(1));

      await act(async () => {
        await result.current.saveVariables('NOPE');
      });
      expect(apiMock.createVault).not.toHaveBeenCalled();
    });
  });
});
