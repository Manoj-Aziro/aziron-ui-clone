import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isMac,
  SHORTCUT_LABELS,
  useNotebookHotkeys,
} from '../useNotebookHotkeys';

/**
 * In jsdom, navigator.platform is "" so isMac === false at module load,
 * which means modKey() reads e.ctrlKey. Tests in this suite therefore use
 * ctrlKey to trigger the mod-key shortcuts. The Mac branch is exercised via a
 * separate dynamic re-import block at the bottom.
 */

function dispatchKeydownOn(target, init = {}) {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  const preventDefaultSpy = vi.spyOn(event, 'preventDefault');
  target.dispatchEvent(event);
  return { event, preventDefaultSpy };
}

function makeHandlers() {
  return {
    onSave: vi.fn(),
    onRunAll: vi.fn(),
    onStop: vi.fn(),
    onAIToggle: vi.fn(),
    onShowShortcuts: vi.fn(),
  };
}

describe('useNotebookHotkeys', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('confirms test environment is non-Mac so ctrlKey is the mod key', () => {
    expect(isMac).toBe(false);
  });

  it('calls onSave for Ctrl+S and prevents default', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const { preventDefaultSpy } = dispatchKeydownOn(window, {
      key: 's',
      ctrlKey: true,
    });

    expect(handlers.onSave).toHaveBeenCalledTimes(1);
    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
    expect(handlers.onRunAll).not.toHaveBeenCalled();
  });

  it('handles uppercase S (case-insensitive) for save', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    dispatchKeydownOn(window, { key: 'S', ctrlKey: true });

    expect(handlers.onSave).toHaveBeenCalledTimes(1);
  });

  it('calls onRunAll for Ctrl+Shift+Enter and prevents default', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const { preventDefaultSpy } = dispatchKeydownOn(window, {
      key: 'Enter',
      ctrlKey: true,
      shiftKey: true,
    });

    expect(handlers.onRunAll).toHaveBeenCalledTimes(1);
    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
    expect(handlers.onSave).not.toHaveBeenCalled();
  });

  it('does NOT call onRunAll for Ctrl+Enter without shift', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    dispatchKeydownOn(window, { key: 'Enter', ctrlKey: true });

    expect(handlers.onRunAll).not.toHaveBeenCalled();
  });

  it('calls onStop for Ctrl+. and prevents default', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const { preventDefaultSpy } = dispatchKeydownOn(window, {
      key: '.',
      ctrlKey: true,
    });

    expect(handlers.onStop).toHaveBeenCalledTimes(1);
    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
  });

  it('calls onAIToggle for Ctrl+I (case-insensitive) and prevents default', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const { preventDefaultSpy } = dispatchKeydownOn(window, {
      key: 'I',
      ctrlKey: true,
    });

    expect(handlers.onAIToggle).toHaveBeenCalledTimes(1);
    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
  });

  it('calls onShowShortcuts for "?" when target is not an editable field', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const { preventDefaultSpy } = dispatchKeydownOn(window, { key: '?' });

    expect(handlers.onShowShortcuts).toHaveBeenCalledTimes(1);
    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
  });

  it('ignores "?" when target is an INPUT', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const input = document.createElement('input');
    document.body.appendChild(input);

    dispatchKeydownOn(input, { key: '?' });

    expect(handlers.onShowShortcuts).not.toHaveBeenCalled();
  });

  it('ignores "?" when target is a TEXTAREA', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);

    dispatchKeydownOn(textarea, { key: '?' });

    expect(handlers.onShowShortcuts).not.toHaveBeenCalled();
  });

  it('ignores "?" when target is contentEditable', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    // jsdom does not derive isContentEditable from the attribute reliably,
    // so define it explicitly to exercise that branch.
    Object.defineProperty(div, 'isContentEditable', {
      value: true,
      configurable: true,
    });
    document.body.appendChild(div);

    dispatchKeydownOn(div, { key: '?' });

    expect(handlers.onShowShortcuts).not.toHaveBeenCalled();
  });

  it('ignores "?" when target is inside a .cm-editor (codemirror)', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    const editor = document.createElement('div');
    editor.className = 'cm-editor';
    const inner = document.createElement('span');
    editor.appendChild(inner);
    document.body.appendChild(editor);

    dispatchKeydownOn(inner, { key: '?' });

    expect(handlers.onShowShortcuts).not.toHaveBeenCalled();
  });

  it('does nothing for unmapped key combos', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    dispatchKeydownOn(window, { key: 'a', ctrlKey: true });
    dispatchKeydownOn(window, { key: 'Enter' });

    expect(handlers.onSave).not.toHaveBeenCalled();
    expect(handlers.onRunAll).not.toHaveBeenCalled();
    expect(handlers.onStop).not.toHaveBeenCalled();
    expect(handlers.onAIToggle).not.toHaveBeenCalled();
    expect(handlers.onShowShortcuts).not.toHaveBeenCalled();
  });

  it('does NOT call save shortcut when mod key is absent', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys(handlers));

    dispatchKeydownOn(window, { key: 's' });

    expect(handlers.onSave).not.toHaveBeenCalled();
  });

  it('does not attach a listener when enabled=false', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys({ ...handlers, enabled: false }));

    const keydownAdds = addSpy.mock.calls.filter(([type]) => type === 'keydown');
    expect(keydownAdds).toHaveLength(0);

    dispatchKeydownOn(window, { key: 's', ctrlKey: true });
    expect(handlers.onSave).not.toHaveBeenCalled();
  });

  it('removes the keydown listener on unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const handlers = makeHandlers();
    const { unmount } = renderHook(() => useNotebookHotkeys(handlers));

    unmount();

    const keydownRemoves = removeSpy.mock.calls.filter(
      ([type]) => type === 'keydown',
    );
    expect(keydownRemoves.length).toBeGreaterThanOrEqual(1);

    dispatchKeydownOn(window, { key: 's', ctrlKey: true });
    expect(handlers.onSave).not.toHaveBeenCalled();
  });

  it('does not throw when optional callbacks are omitted', () => {
    renderHook(() => useNotebookHotkeys({}));

    expect(() => {
      dispatchKeydownOn(window, { key: 's', ctrlKey: true });
      dispatchKeydownOn(window, { key: 'Enter', ctrlKey: true, shiftKey: true });
      dispatchKeydownOn(window, { key: '.', ctrlKey: true });
      dispatchKeydownOn(window, { key: 'i', ctrlKey: true });
      dispatchKeydownOn(window, { key: '?' });
    }).not.toThrow();
  });

  it('defaults enabled to true when not provided', () => {
    const handlers = makeHandlers();
    renderHook(() => useNotebookHotkeys({ onSave: handlers.onSave }));

    dispatchKeydownOn(window, { key: 's', ctrlKey: true });
    expect(handlers.onSave).toHaveBeenCalledTimes(1);
  });

  describe('SHORTCUT_LABELS (non-Mac defaults from module load)', () => {
    it('exposes the expected non-Mac labels', () => {
      expect(SHORTCUT_LABELS.save).toBe('Ctrl+S');
      expect(SHORTCUT_LABELS.runCell).toBe('Shift+Enter');
      expect(SHORTCUT_LABELS.runCellStay).toBe('Ctrl+Enter');
      expect(SHORTCUT_LABELS.runAll).toBe('Ctrl+Shift+Enter');
      expect(SHORTCUT_LABELS.stop).toBe('Ctrl+.');
      expect(SHORTCUT_LABELS.aiPrompt).toBe('Ctrl+I');
      expect(SHORTCUT_LABELS.shortcuts).toBe('?');
    });
  });
});

describe('useNotebookHotkeys on Mac (re-imported module with stubbed platform)', () => {
  let macModule;
  const originalPlatform = navigator.platform;

  beforeEach(async () => {
    document.body.innerHTML = '';
    // Force the module-level isMac to be true by re-evaluating the module
    // with a Mac platform value.
    Object.defineProperty(navigator, 'platform', {
      value: 'MacIntel',
      configurable: true,
    });
    vi.resetModules();
    macModule = await import('../useNotebookHotkeys');
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'platform', {
      value: originalPlatform,
      configurable: true,
    });
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('computes isMac=true and Mac SHORTCUT_LABELS', () => {
    expect(macModule.isMac).toBe(true);
    expect(macModule.SHORTCUT_LABELS.save).toBe('⌘S');
    expect(macModule.SHORTCUT_LABELS.runCellStay).toBe('⌘↵');
    expect(macModule.SHORTCUT_LABELS.runAll).toBe('⌘⇧↵');
    expect(macModule.SHORTCUT_LABELS.stop).toBe('⌘.');
    expect(macModule.SHORTCUT_LABELS.aiPrompt).toBe('⌘I');
  });

  it('uses metaKey (not ctrlKey) as the mod key on Mac', () => {
    const onSave = vi.fn();
    const onStop = vi.fn();
    renderHook(() => macModule.useNotebookHotkeys({ onSave, onStop }));

    dispatchKeydownOn(window, { key: 's', metaKey: true });
    expect(onSave).toHaveBeenCalledTimes(1);

    dispatchKeydownOn(window, { key: '.', metaKey: true });
    expect(onStop).toHaveBeenCalledTimes(1);

    onSave.mockClear();
    dispatchKeydownOn(window, { key: 's', ctrlKey: true });
    expect(onSave).not.toHaveBeenCalled();
  });
});
