export const CHAT_COMPOSER_INPUT_ID = 'chat-composer-input';

/**
 * Focuses the main chat composer input without needing a React ref.
 */
export function focusChatComposer() {
  if (typeof document === 'undefined') return;

  const el = document.getElementById(CHAT_COMPOSER_INPUT_ID);
  if (el && typeof el.focus === 'function') {
    el.focus();
  }
}
