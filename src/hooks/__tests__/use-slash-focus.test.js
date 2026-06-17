import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSlashFocus } from '../use-slash-focus';

/**
 * Helper: create a focusable element, attach it to the document, and return
 * a ref-like object pointing at it (mirrors what useRef gives the hook).
 */
function makeFocusableRef() {
  const el = document.createElement('input');
  document.body.appendChild(el);
  return { ref: { current: el }, el };
}

/**
 * Dispatch a keydown event with a specific target. jsdom's dispatchEvent on an
 * element bubbles to document, where the hook's listener lives, and sets
 * event.target to the element it was dispatched on.
 */
function dispatchKeydownOn(target, init = {}) {
  const event = new KeyboardEvent('keydown', {
    key: '/',
    bubbles: true,
    cancelable: true,
    ...init,
  });
  // Spy on preventDefault so tests can assert it was (or was not) called.
  const preventDefaultSpy = vi.spyOn(event, 'preventDefault');
  target.dispatchEvent(event);
  return { event, preventDefaultSpy };
}

describe('useSlashFocus', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('focuses the ref element when "/" is pressed outside an editable field', () => {
    const { ref, el } = makeFocusableRef();
    // A separate, non-editable element to be the event target.
    const trigger = document.createElement('div');
    document.body.appendChild(trigger);

    renderHook(() => useSlashFocus(ref));

    expect(document.activeElement).not.toBe(el);

    const { preventDefaultSpy } = dispatchKeydownOn(trigger);

    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(el);
  });

  it('ignores non-"/" keys (early return, no focus, no preventDefault)', () => {
    const { ref, el } = makeFocusableRef();
    const trigger = document.createElement('div');
    document.body.appendChild(trigger);

    renderHook(() => useSlashFocus(ref));

    const { preventDefaultSpy } = dispatchKeydownOn(trigger, { key: 'a' });

    expect(preventDefaultSpy).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(el);
  });

  it.each([
    ['ctrlKey', { ctrlKey: true }],
    ['metaKey', { metaKey: true }],
    ['altKey', { altKey: true }],
  ])('ignores "/" pressed with %s held (modifier early return)', (_label, modifier) => {
    const { ref, el } = makeFocusableRef();
    const trigger = document.createElement('div');
    document.body.appendChild(trigger);

    renderHook(() => useSlashFocus(ref));

    const { preventDefaultSpy } = dispatchKeydownOn(trigger, modifier);

    expect(preventDefaultSpy).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(el);
  });

  it.each([['INPUT'], ['TEXTAREA'], ['SELECT']])(
    'does not focus or preventDefault when typing inside a %s (editable branch)',
    (tagName) => {
      const { ref, el } = makeFocusableRef();
      const editable = document.createElement(tagName.toLowerCase());
      document.body.appendChild(editable);

      renderHook(() => useSlashFocus(ref));

      const { preventDefaultSpy } = dispatchKeydownOn(editable);

      expect(preventDefaultSpy).not.toHaveBeenCalled();
      expect(document.activeElement).not.toBe(el);
    }
  );

  it('does not focus when target is contentEditable', () => {
    const { ref, el } = makeFocusableRef();
    const editable = document.createElement('div');
    // jsdom does not derive isContentEditable from the attribute, so define it.
    Object.defineProperty(editable, 'isContentEditable', {
      value: true,
      configurable: true,
    });
    document.body.appendChild(editable);

    renderHook(() => useSlashFocus(ref));

    const { preventDefaultSpy } = dispatchKeydownOn(editable);

    expect(preventDefaultSpy).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(el);
  });

  it('preventDefaults but does not focus when target is inside a dialog', () => {
    const { ref, el } = makeFocusableRef();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const inner = document.createElement('div');
    dialog.appendChild(inner);
    document.body.appendChild(dialog);

    renderHook(() => useSlashFocus(ref));

    const { preventDefaultSpy } = dispatchKeydownOn(inner);

    // Non-editable "/" always prevents default...
    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
    // ...but focus is skipped because the target is inside a dialog.
    expect(document.activeElement).not.toBe(el);
  });

  it('handles a target without a closest method (defensive isInsideDialog branch)', () => {
    const { ref, el } = makeFocusableRef();
    renderHook(() => useSlashFocus(ref));

    // Build a target whose closest is not a function so the Boolean(...) guard
    // evaluates to false and the hook proceeds to focus.
    const event = new KeyboardEvent('keydown', {
      key: '/',
      bubbles: true,
      cancelable: true,
    });
    const fakeTarget = { tagName: 'DIV', isContentEditable: false, closest: null };
    Object.defineProperty(event, 'target', { value: fakeTarget });
    const preventDefaultSpy = vi.spyOn(event, 'preventDefault');

    document.dispatchEvent(event);

    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(el);
  });

  it('does nothing harmful when ref.current is null (optional chaining on focus)', () => {
    const ref = { current: null };
    const trigger = document.createElement('div');
    document.body.appendChild(trigger);

    renderHook(() => useSlashFocus(ref));

    expect(() => dispatchKeydownOn(trigger)).not.toThrow();
  });

  it('removes the keydown listener on unmount (cleanup)', () => {
    const { ref, el } = makeFocusableRef();
    const trigger = document.createElement('div');
    document.body.appendChild(trigger);

    const removeSpy = vi.spyOn(document, 'removeEventListener');

    const { unmount } = renderHook(() => useSlashFocus(ref));
    unmount();

    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function));

    // After unmount, pressing "/" should no longer focus the element.
    el.blur();
    dispatchKeydownOn(trigger);
    expect(document.activeElement).not.toBe(el);
  });

  it('re-binds the listener when the ref identity changes (effect dependency)', () => {
    const first = makeFocusableRef();
    const { rerender } = renderHook(({ r }) => useSlashFocus(r), {
      initialProps: { r: first.ref },
    });

    const trigger = document.createElement('div');
    document.body.appendChild(trigger);

    dispatchKeydownOn(trigger);
    expect(document.activeElement).toBe(first.el);

    const second = makeFocusableRef();
    rerender({ r: second.ref });

    first.el.blur();
    dispatchKeydownOn(trigger);
    expect(document.activeElement).toBe(second.el);
  });
});
