import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useNotebookHotkeys, SHORTCUT_LABELS, isMac } from '../useNotebookHotkeys';

// In jsdom navigator.platform is not 'Mac', so the modifier key resolves to ctrlKey.
const fireKey = (init) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  window.dispatchEvent(event);
  return event;
};

const makeHandlers = () => ({
  onSave: vi.fn(),
  onRunAll: vi.fn(),
  onStop: vi.fn(),
  onAIToggle: vi.fn(),
  onShowShortcuts: vi.fn(),
});

describe('useNotebookHotkeys', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not register listeners when disabled', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys({ ...handlers, enabled: false }));
    fireKey({ key: 's', ctrlKey: true });
    expect(handlers.onSave).not.toHaveBeenCalled();
  });

  it('triggers onSave on Ctrl+S and prevents default', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));
    const event = fireKey({ key: 's', ctrlKey: true });
    expect(handlers.onSave).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('triggers onRunAll on Ctrl+Shift+Enter', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));
    fireKey({ key: 'Enter', ctrlKey: true, shiftKey: true });
    expect(handlers.onRunAll).toHaveBeenCalledTimes(1);
  });

  it('triggers onStop on Ctrl+.', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));
    fireKey({ key: '.', ctrlKey: true });
    expect(handlers.onStop).toHaveBeenCalledTimes(1);
  });

  it('triggers onAIToggle on Ctrl+I', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));
    fireKey({ key: 'i', ctrlKey: true });
    expect(handlers.onAIToggle).toHaveBeenCalledTimes(1);
  });

  it('triggers onShowShortcuts on ? when not in an editable field', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));
    fireKey({ key: '?' });
    expect(handlers.onShowShortcuts).toHaveBeenCalledTimes(1);
  });

  it('does not trigger onShowShortcuts on ? when target is an input', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));
    const input = document.createElement('input');
    document.body.appendChild(input);
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '?' });
    input.dispatchEvent(event);
    expect(handlers.onShowShortcuts).not.toHaveBeenCalled();
    document.body.removeChild(input);
  });

  it('does not trigger onShowShortcuts on ? when target is a textarea', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));
    const ta = document.createElement('textarea');
    document.body.appendChild(ta);
    ta.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '?' }));
    expect(handlers.onShowShortcuts).not.toHaveBeenCalled();
    document.body.removeChild(ta);
  });

  it('ignores unrelated keys', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));
    fireKey({ key: 'a', ctrlKey: true });
    fireKey({ key: 'x' });
    expect(handlers.onSave).not.toHaveBeenCalled();
    expect(handlers.onRunAll).not.toHaveBeenCalled();
    expect(handlers.onStop).not.toHaveBeenCalled();
    expect(handlers.onAIToggle).not.toHaveBeenCalled();
    expect(handlers.onShowShortcuts).not.toHaveBeenCalled();
  });

  it('does not throw when optional callbacks are omitted', () => {
    renderHook(() => useNotebookHotkeys({ enabled: true }));
    expect(() => fireKey({ key: 's', ctrlKey: true })).not.toThrow();
    expect(() => fireKey({ key: '?' })).not.toThrow();
  });

  it('removes the listener on unmount', () => {
    const handlers = makeHandlers();
    const { unmount } = renderHook(() => useNotebookHotkeys(handlers));
    unmount();
    fireKey({ key: 's', ctrlKey: true });
    expect(handlers.onSave).not.toHaveBeenCalled();
  });

  it('exports shortcut labels and isMac flag', () => {
    expect(typeof isMac).toBe('boolean');
    expect(SHORTCUT_LABELS.runCell).toBe('Shift+Enter');
    expect(SHORTCUT_LABELS.shortcuts).toBe('?');
    expect(SHORTCUT_LABELS.save).toMatch(/S$/);
  });
});
