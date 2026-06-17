import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useSlashFocus } from '../use-slash-focus';

/**
 * Dispatches a keydown event with a fully-controllable target/event shape.
 * We build a plain object (not a real KeyboardEvent) so we can attach an
 * arbitrary `target` with the tag / contentEditable / closest behavior the
 * hook inspects.
 */
function dispatchKeyDown(overrides = {}) {
  const event = {
    key: '/',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    preventDefault: vi.fn(),
    target: { tagName: 'BODY' },
    ...overrides,
  };

  // Grab the handler registered on document and call it directly.
  // This avoids needing a real DOM Event while still exercising the listener.
  handler(event);
  return event;
}

let handler;

function renderWithRef(ref) {
  const addSpy = vi.spyOn(document, 'addEventListener').mockImplementation((type, cb) => {
    if (type === 'keydown') handler = cb;
  });
  const removeSpy = vi.spyOn(document, 'removeEventListener');
  const utils = renderHook(({ r }) => useSlashFocus(r), { initialProps: { r: ref } });
  addSpy.mockRestore();
  return { ...utils, removeSpy };
}

describe('useSlashFocus', () => {
  it('focuses the ref element on a plain "/" press from a non-editable target', () => {
    const focus = vi.fn();
    const ref = { current: { focus } };
    renderWithRef(ref);

    const event = dispatchKeyDown();

    expect(event.preventDefault).toHaveBeenCalled();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('ignores keys other than "/"', () => {
    const focus = vi.fn();
    renderWithRef({ current: { focus } });

    const event = dispatchKeyDown({ key: 'a' });

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });

  it.each([['ctrlKey'], ['metaKey'], ['altKey']])(
    'ignores "/" when %s modifier is held',
    (modifier) => {
      const focus = vi.fn();
      renderWithRef({ current: { focus } });

      const event = dispatchKeyDown({ [modifier]: true });

      expect(event.preventDefault).not.toHaveBeenCalled();
      expect(focus).not.toHaveBeenCalled();
    }
  );

  it.each([['INPUT'], ['TEXTAREA'], ['SELECT']])(
    'does not focus when the target is a %s element',
    (tagName) => {
      const focus = vi.fn();
      renderWithRef({ current: { focus } });

      const event = dispatchKeyDown({ target: { tagName } });

      expect(event.preventDefault).not.toHaveBeenCalled();
      expect(focus).not.toHaveBeenCalled();
    }
  );

  it('does not focus when the target is contentEditable', () => {
    const focus = vi.fn();
    renderWithRef({ current: { focus } });

    const event = dispatchKeyDown({ target: { tagName: 'DIV', isContentEditable: true } });

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });

  it('prevents default but does not focus when inside a dialog', () => {
    const focus = vi.fn();
    renderWithRef({ current: { focus } });

    const closest = vi.fn().mockReturnValue({});
    const event = dispatchKeyDown({ target: { tagName: 'BODY', closest } });

    expect(closest).toHaveBeenCalledWith('[role="dialog"]');
    expect(event.preventDefault).toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses when closest returns null (not inside a dialog)', () => {
    const focus = vi.fn();
    renderWithRef({ current: { focus } });

    const closest = vi.fn().mockReturnValue(null);
    const event = dispatchKeyDown({ target: { tagName: 'BODY', closest } });

    expect(event.preventDefault).toHaveBeenCalled();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('handles a null ref current without throwing', () => {
    renderWithRef({ current: null });

    expect(() => dispatchKeyDown()).not.toThrow();
  });

  it('handles a target without a tagName or closest gracefully', () => {
    const focus = vi.fn();
    renderWithRef({ current: { focus } });

    // target with no tagName and no closest fn -> not editable, not dialog -> focus
    const event = dispatchKeyDown({ target: {} });

    expect(event.preventDefault).toHaveBeenCalled();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('removes the document listener on unmount', () => {
    const { unmount, removeSpy } = renderWithRef({ current: { focus: vi.fn() } });
    unmount();
    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function));
    removeSpy.mockRestore();
  });
});
