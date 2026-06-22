import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

// --- Mock services ---
const mockPrecheckAgent = vi.fn();
const mockPrecheckFlow = vi.fn();
const mockCreateVault = vi.fn();
const mockUpdateVault = vi.fn();

vi.mock('@/services/apiService', () => ({
  precheckMarketplaceAgent: (...args) => mockPrecheckAgent(...args),
  precheckMarketplaceFlow: (...args) => mockPrecheckFlow(...args),
  createVault: (...args) => mockCreateVault(...args),
  updateVault: (...args) => mockUpdateVault(...args),
}));

// --- Mock OpenTelemetry tracer ---
// Hoisted so the factory (which runs before module-level declarations) can
// safely reference them; the tracer span is created at import time.
const { mockAddEvent, mockEnd, mockStartSpan } = vi.hoisted(() => {
  const addEvent = vi.fn();
  const end = vi.fn();
  const startSpan = vi.fn(() => ({ addEvent, end }));
  return { mockAddEvent: addEvent, mockEnd: end, mockStartSpan: startSpan };
});

vi.mock('@opentelemetry/api', () => ({
  trace: {
    getTracer: () => ({ startSpan: mockStartSpan }),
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

const renderPrecheck = (overrides = {}) =>
  renderHook((props) => useMarketplacePrecheck(props), {
    initialProps: { ...baseProps, ...overrides },
  });

beforeEach(() => {
  mockPrecheckAgent.mockReset();
  mockPrecheckFlow.mockReset();
  mockCreateVault.mockReset();
  mockUpdateVault.mockReset();
  mockAddEvent.mockClear();
  mockEnd.mockClear();
  mockStartSpan.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useMarketplacePrecheck - module exports', () => {
  it('exposes the PRECHECK_STATES enum', () => {
    expect(PRECHECK_STATES.IDLE).toBe('idle');
    expect(PRECHECK_STATES.PRECHECK_PASSED).toBe('precheck_passed');
    expect(PRECHECK_STATES.PRECHECK_BLOCKED).toBe('precheck_blocked');
    expect(PRECHECK_STATES.PRECHECK_FAILED).toBe('precheck_failed');
  });
});

describe('useMarketplacePrecheck - precheck on open', () => {
  it('does not run when not open', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'passed' } });
    const { result } = renderPrecheck({ open: false });

    // wait a tick to ensure no async work scheduled
    await act(async () => {
      await Promise.resolve();
    });

    expect(mockPrecheckAgent).not.toHaveBeenCalled();
    expect(result.current.uiState).toBe(PRECHECK_STATES.IDLE);
  });

  it('does not run when assetId missing', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'passed' } });
    renderPrecheck({ assetId: '' });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockPrecheckAgent).not.toHaveBeenCalled();
  });

  it('runs precheck and resolves to PASSED', async () => {
    mockPrecheckAgent.mockResolvedValue({
      data: { overall_status: 'passed', can_fork: true, can_execute: true, checks: [] },
    });

    const { result } = renderPrecheck();

    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));

    expect(mockPrecheckAgent).toHaveBeenCalledWith('asset-1', { action: 'execute' });
    expect(result.current.precheckResult.overall_status).toBe('passed');
    expect(result.current.precheckError).toBe('');
    // canContinue: status passed + can_execute !== false
    expect(result.current.canContinue).toBe(true);
  });

  it('passes a trimmed message into the precheck request', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'passed' } });
    const { result } = renderPrecheck({ message: '  hello  ' });
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    expect(mockPrecheckAgent).toHaveBeenCalledWith('asset-1', {
      action: 'execute',
      message: 'hello',
    });
  });

  it('uses the flow precheck request when assetType is flow', async () => {
    mockPrecheckFlow.mockResolvedValue({ data: { overall_status: 'passed' } });
    const { result } = renderPrecheck({ assetType: 'flow' });
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    expect(mockPrecheckFlow).toHaveBeenCalledTimes(1);
    expect(mockPrecheckAgent).not.toHaveBeenCalled();
  });

  it('resolves to BLOCKED and exposes blockedChecks', async () => {
    mockPrecheckAgent.mockResolvedValue({
      data: {
        overall_status: 'blocked',
        checks: [
          { status: 'blocked', code: 'something' },
          { status: 'BLOCKED', code: 'other' },
          { status: 'passed', code: 'ok' },
        ],
      },
    });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_BLOCKED));
    expect(result.current.blockedChecks).toHaveLength(2);
    expect(result.current.canContinue).toBe(false);
  });

  it('resolves to FAILED when overall_status is unknown', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'weird', checks: [] } });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));
    expect(result.current.canContinue).toBe(false);
  });

  it('resolves to FAILED when result is null (no data)', async () => {
    mockPrecheckAgent.mockResolvedValue(null);
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));
    expect(result.current.precheckResult).toBeNull();
  });

  it('falls back to the response itself when there is no data field', async () => {
    mockPrecheckAgent.mockResolvedValue({ overall_status: 'passed' });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    expect(result.current.precheckResult.overall_status).toBe('passed');
  });

  it('handles precheck error and uses response.data.message', async () => {
    mockPrecheckAgent.mockRejectedValue({
      response: { data: { message: 'server boom' } },
    });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));
    expect(result.current.precheckError).toBe('server boom');
    expect(result.current.canContinue).toBe(false);
  });

  it('falls back to default error message when nothing provided', async () => {
    mockPrecheckAgent.mockRejectedValue({});
    const { result } = renderPrecheck();
    await waitFor(() =>
      expect(result.current.precheckError).toBe(
        'Unable to run precheck right now. Please try again.'
      )
    );
  });
});

describe('useMarketplacePrecheck - rerun + reset', () => {
  it('reruns the precheck via rerunPrecheck', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'passed' } });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    expect(mockPrecheckAgent).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.rerunPrecheck();
    });
    expect(mockPrecheckAgent).toHaveBeenCalledTimes(2);
  });

  it('resets state when open becomes false', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'passed' } });
    const { result, rerender } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));

    rerender({ ...baseProps, open: false });
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.IDLE));
    expect(result.current.precheckResult).toBeNull();
    expect(result.current.precheckError).toBe('');
  });
});

describe('useMarketplacePrecheck - canContinue branches', () => {
  it('returns false while loading', async () => {
    // never-resolving precheck keeps state in PRECHECK_LOADING
    let resolveFn;
    mockPrecheckAgent.mockReturnValue(
      new Promise((resolve) => {
        resolveFn = resolve;
      })
    );
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_LOADING));
    expect(result.current.canContinue).toBe(false);
    // clean up the dangling promise
    await act(async () => {
      resolveFn({ data: { overall_status: 'passed' } });
    });
  });

  it('fork action: continues when status passed', async () => {
    mockPrecheckAgent.mockResolvedValue({
      data: { overall_status: 'passed', can_fork: true },
    });
    const { result } = renderPrecheck({ action: 'fork' });
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    expect(result.current.canContinue).toBe(true);
  });

  it('fork action: continues when status failed (still forkable)', async () => {
    mockPrecheckAgent.mockResolvedValue({
      data: { overall_status: 'failed', can_fork: true, checks: [] },
    });
    const { result } = renderPrecheck({ action: 'fork' });
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));
    expect(result.current.canContinue).toBe(true);
  });

  it('fork action: blocked when can_fork is false', async () => {
    mockPrecheckAgent.mockResolvedValue({
      data: { overall_status: 'failed', can_fork: false, checks: [] },
    });
    const { result } = renderPrecheck({ action: 'fork' });
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));
    expect(result.current.canContinue).toBe(false);
  });

  it('execute action: cannot continue when can_execute is false', async () => {
    mockPrecheckAgent.mockResolvedValue({
      data: { overall_status: 'passed', can_execute: false },
    });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    expect(result.current.canContinue).toBe(false);
  });
});

describe('useMarketplacePrecheck - derived check lists', () => {
  it('computes failedChecks, variableChecks and toolCapabilityChecks', async () => {
    mockPrecheckAgent.mockResolvedValue({
      data: {
        overall_status: 'failed',
        checks: [
          { status: 'failed', code: 'tool_capability_missing' },
          { status: 'failed', code: 'missing_variable', metadata: { variable_key: 'A' } },
          { status: 'passed', code: 'optional_variable', metadata: { variable_key: 'B' } },
          { status: 'failed', code: 'inaccessible_variable', metadata: { variable_key: 'C' } },
          { status: 'ok', code: null },
        ],
      },
    });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));
    expect(result.current.failedChecks).toHaveLength(3);
    expect(result.current.variableChecks).toHaveLength(3);
    expect(result.current.toolCapabilityChecks).toHaveLength(1);
    expect(result.current.showSaveVariables).toBe(true);
  });

  it('updateVariableValue updates value and resets row status', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'passed' } });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));

    act(() => {
      result.current.updateVariableValue('A', 'val-a');
    });
    expect(result.current.variableValues.A).toBe('val-a');
    expect(result.current.variableRowStatus.A).toEqual({ status: 'idle', message: '' });
  });

  it('markContinueClicked emits a telemetry event without throwing', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'passed' } });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_PASSED));
    mockAddEvent.mockClear();
    act(() => {
      result.current.markContinueClicked();
    });
    expect(mockAddEvent).toHaveBeenCalledWith(
      'marketplace_precheck_continue_clicked',
      expect.objectContaining({ action: 'execute' })
    );
  });
});

describe('useMarketplacePrecheck - saveVariables', () => {
  const variableResult = {
    data: {
      overall_status: 'failed',
      checks: [
        {
          status: 'failed',
          code: 'missing_variable',
          metadata: { variable_key: 'API_KEY', description: 'desc' },
        },
        {
          status: 'failed',
          code: 'optional_variable',
          metadata: { variable_key: 'OPT', description: 'opt desc' },
        },
      ],
    },
  };

  it('returns early when there are no variable checks', async () => {
    mockPrecheckAgent.mockResolvedValue({ data: { overall_status: 'failed', checks: [] } });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED));

    await act(async () => {
      await result.current.saveVariables();
    });
    expect(mockCreateVault).not.toHaveBeenCalled();
  });

  it('sets validation error when a required value is empty', async () => {
    mockPrecheckAgent.mockResolvedValue(variableResult);
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.variableChecks).toHaveLength(2));

    await act(async () => {
      await result.current.saveVariables();
    });
    expect(result.current.uiState).toBe(PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR);
    expect(result.current.variableRowStatus.API_KEY).toEqual({
      status: 'error',
      message: 'Value is required.',
    });
    expect(mockCreateVault).not.toHaveBeenCalled();
  });

  it('saves all variables successfully and skips empty optional ones', async () => {
    mockPrecheckAgent.mockResolvedValue(variableResult);
    mockCreateVault.mockResolvedValue({});
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.variableChecks).toHaveLength(2));

    act(() => {
      result.current.updateVariableValue('API_KEY', 'secret');
    });

    await act(async () => {
      await result.current.saveVariables();
    });

    expect(mockCreateVault).toHaveBeenCalledTimes(1);
    expect(mockCreateVault).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'API_KEY', value: 'secret', category: 'agent' })
    );
    expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED);
    expect(result.current.variableRowStatus.API_KEY).toEqual({
      status: 'success',
      message: 'Saved.',
    });
  });

  it('updates via updateVault on a 409 conflict', async () => {
    mockPrecheckAgent.mockResolvedValue(variableResult);
    mockCreateVault.mockRejectedValue({ response: { status: 409 } });
    mockUpdateVault.mockResolvedValue({});
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.variableChecks).toHaveLength(2));

    act(() => {
      result.current.updateVariableValue('API_KEY', 'secret');
    });
    await act(async () => {
      await result.current.saveVariables();
    });

    expect(mockUpdateVault).toHaveBeenCalledWith(
      'API_KEY',
      expect.objectContaining({ key: 'API_KEY' })
    );
    expect(result.current.variableRowStatus.API_KEY).toEqual({
      status: 'success',
      message: 'Updated.',
    });
    expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED);
  });

  it('marks partial error when updateVault fails after 409', async () => {
    mockPrecheckAgent.mockResolvedValue(variableResult);
    mockCreateVault.mockRejectedValue({ response: { status: 409 } });
    mockUpdateVault.mockRejectedValue({ response: { data: { error: 'update failed' } } });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.variableChecks).toHaveLength(2));

    act(() => {
      result.current.updateVariableValue('API_KEY', 'secret');
    });
    await act(async () => {
      await result.current.saveVariables();
    });

    expect(result.current.uiState).toBe(PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR);
    expect(result.current.variableRowStatus.API_KEY).toEqual({
      status: 'error',
      message: 'update failed',
    });
  });

  it('marks partial error when createVault fails with a non-409 error', async () => {
    mockPrecheckAgent.mockResolvedValue(variableResult);
    mockCreateVault.mockRejectedValue({ message: 'network down' });
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.variableChecks).toHaveLength(2));

    act(() => {
      result.current.updateVariableValue('API_KEY', 'secret');
    });
    await act(async () => {
      await result.current.saveVariables();
    });

    expect(result.current.uiState).toBe(PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR);
    expect(result.current.variableRowStatus.API_KEY).toEqual({
      status: 'error',
      message: 'network down',
    });
  });

  it('targets a single variable when targetVariableKey is provided', async () => {
    mockPrecheckAgent.mockResolvedValue(variableResult);
    mockCreateVault.mockResolvedValue({});
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.variableChecks).toHaveLength(2));

    act(() => {
      result.current.updateVariableValue('API_KEY', 'secret');
    });
    await act(async () => {
      await result.current.saveVariables('API_KEY');
    });

    expect(mockCreateVault).toHaveBeenCalledTimes(1);
    expect(result.current.uiState).toBe(PRECHECK_STATES.PRECHECK_FAILED);
  });

  it('returns early when targetVariableKey matches no checks', async () => {
    mockPrecheckAgent.mockResolvedValue(variableResult);
    const { result } = renderPrecheck();
    await waitFor(() => expect(result.current.variableChecks).toHaveLength(2));

    await act(async () => {
      await result.current.saveVariables('DOES_NOT_EXIST');
    });
    expect(mockCreateVault).not.toHaveBeenCalled();
  });
});
