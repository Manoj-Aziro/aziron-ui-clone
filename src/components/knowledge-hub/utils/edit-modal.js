import { ADD_COLLECTIONS } from '@/constants';

export function handleUploadClick() {
  const input = document.getElementById(ADD_COLLECTIONS);

  if (input) {
    input.click();
  }
}

// keep a stable handler so React won't recreate the callback unnecessarily
export const handleKeyDown = (e, isEditing, setIsEditing, registerOnKeyDown, onKeyDown) => {
  // When user presses Tab (including Shift+Tab), treat as click-outside: stop editing and let browser move focus.
  if (e.key === 'Tab' && isEditing) {
    setIsEditing(false);
    // do not call e.preventDefault() so focus moves naturally
  }

  // call register's onKeyDown if provided (preserves RHF behavior)
  if (typeof registerOnKeyDown === 'function') {
    registerOnKeyDown(e);
  }

  // call any onKeyDown passed via props
  if (typeof onKeyDown === 'function') {
    onKeyDown(e);
  }
};
