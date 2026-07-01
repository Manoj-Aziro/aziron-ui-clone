import { useEffect } from 'react';

export const isMacPlatform = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform);

export const getSaveShortcutLabel = () => (isMacPlatform() ? 'Cmd+S' : 'Ctrl+S');

export function useSkillHotkeys({ onSave, enabled = true }) {
  useEffect(() => {
    if (!enabled) return undefined;

    const handler = (event) => {
      const usesModKey = isMacPlatform() ? event.metaKey : event.ctrlKey;

      if (usesModKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        onSave?.();
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled, onSave]);
}
