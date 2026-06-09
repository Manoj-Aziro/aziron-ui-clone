import { useEffect } from 'react';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform);
const modKey = (e) => (isMac ? e.metaKey : e.ctrlKey);

export function useNotebookHotkeys({
  onSave,
  onRunAll,
  onStop,
  onAIToggle,
  onShowShortcuts,
  enabled = true,
}) {
  useEffect(() => {
    if (!enabled) return undefined;

    const handler = (e) => {
      const target = e.target;
      const tag = target?.tagName;
      const inEditableField =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        target?.isContentEditable ||
        target?.closest?.('.cm-editor');

      if (modKey(e) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onSave?.();
        return;
      }
      if (modKey(e) && e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        onRunAll?.();
        return;
      }
      if (modKey(e) && e.key === '.') {
        e.preventDefault();
        onStop?.();
        return;
      }
      if (modKey(e) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        onAIToggle?.();
        return;
      }
      if (e.key === '?' && !inEditableField) {
        e.preventDefault();
        onShowShortcuts?.();
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled, onSave, onRunAll, onStop, onAIToggle, onShowShortcuts]);
}

export const SHORTCUT_LABELS = {
  save: isMac ? '⌘S' : 'Ctrl+S',
  runCell: 'Shift+Enter',
  runCellStay: isMac ? '⌘↵' : 'Ctrl+Enter',
  runAll: isMac ? '⌘⇧↵' : 'Ctrl+Shift+Enter',
  stop: isMac ? '⌘.' : 'Ctrl+.',
  aiPrompt: isMac ? '⌘I' : 'Ctrl+I',
  shortcuts: '?',
};

export { isMac };
