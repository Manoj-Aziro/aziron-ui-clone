import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useClickOutsideEditing } from '../use-click-outside-editing';

describe('useClickOutsideEditing', () => {
  it('turns off editing when clicking outside target element', () => {
    const wrapper = document.createElement('div');
    wrapper.id = 'editable-id';
    const child = document.createElement('span');
    wrapper.appendChild(child);
    document.body.appendChild(wrapper);

    const setIsEditing = vi.fn();

    renderHook(() => useClickOutsideEditing('editable-id', true, setIsEditing));

    fireEvent.mouseDown(document.body);

    expect(setIsEditing).toHaveBeenCalledWith(false);
    wrapper.remove();
  });

  it('does not toggle when click is inside the element', () => {
    const wrapper = document.createElement('div');
    wrapper.id = 'editable-id-2';
    const child = document.createElement('button');
    wrapper.appendChild(child);
    document.body.appendChild(wrapper);

    const setIsEditing = vi.fn();

    renderHook(() => useClickOutsideEditing('editable-id-2', true, setIsEditing));

    fireEvent.mouseDown(child);

    expect(setIsEditing).not.toHaveBeenCalled();
    wrapper.remove();
  });

  it('does nothing when not in editing mode', () => {
    const setIsEditing = vi.fn();

    renderHook(() => useClickOutsideEditing('missing-id', false, setIsEditing));

    fireEvent.mouseDown(document.body);

    expect(setIsEditing).not.toHaveBeenCalled();
  });
});
