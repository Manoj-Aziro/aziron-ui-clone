import { describe, expect, it, vi } from 'vitest';

import { handleKeyDown, handleUploadClick } from '../edit-modal';

describe('knowledge-hub utils/edit-modal', () => {
  it('opens upload input when available', () => {
    const input = document.createElement('input');
    input.id = 'add-collections';
    const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {});
    document.body.appendChild(input);

    handleUploadClick();

    expect(clickSpy).toHaveBeenCalledTimes(1);
    input.remove();
  });

  it('stops editing on tab and runs callback chain', () => {
    const setIsEditing = vi.fn();
    const registerOnKeyDown = vi.fn();
    const onKeyDown = vi.fn();
    const event = { key: 'Tab' };

    handleKeyDown(event, true, setIsEditing, registerOnKeyDown, onKeyDown);

    expect(setIsEditing).toHaveBeenCalledWith(false);
    expect(registerOnKeyDown).toHaveBeenCalledWith(event);
    expect(onKeyDown).toHaveBeenCalledWith(event);
  });

  it('does not change editing state for non-tab keys', () => {
    const setIsEditing = vi.fn();
    const event = { key: 'Enter' };

    handleKeyDown(event, true, setIsEditing);

    expect(setIsEditing).not.toHaveBeenCalled();
  });
});
