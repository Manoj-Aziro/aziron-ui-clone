import { useCallback, useEffect, useRef, useState } from 'react';

export function useSkillUnsavedChangesGuard({ hasUnsavedChanges, onSave, reloadMessage }) {
  const pendingNavigationRef = useRef(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;

    const warnBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = reloadMessage;
      return reloadMessage;
    };

    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
    };
  }, [hasUnsavedChanges, reloadMessage]);

  const requestNavigation = useCallback(
    (navigateAction) => {
      if (!hasUnsavedChanges) {
        navigateAction();
        return;
      }

      pendingNavigationRef.current = navigateAction;
      setConfirmOpen(true);
    },
    [hasUnsavedChanges]
  );

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;

    const requestReload = (event) => {
      const key = String(event.key || '').toLowerCase();
      const isReloadShortcut =
        event.key === 'F5' || ((event.ctrlKey || event.metaKey) && key === 'r');

      if (!isReloadShortcut) return;

      event.preventDefault();
      requestNavigation(() => window.location.reload());
    };

    window.addEventListener('keydown', requestReload, true);
    return () => {
      window.removeEventListener('keydown', requestReload, true);
    };
  }, [hasUnsavedChanges, requestNavigation]);

  const stay = useCallback(() => {
    pendingNavigationRef.current = null;
    setConfirmOpen(false);
  }, []);

  const discardAndContinue = useCallback(() => {
    const navigateAction = pendingNavigationRef.current;
    pendingNavigationRef.current = null;
    setConfirmOpen(false);
    navigateAction?.();
  }, []);

  const saveAndContinue = useCallback(async () => {
    const saved = await onSave();

    if (!saved) return;

    const navigateAction = pendingNavigationRef.current;
    pendingNavigationRef.current = null;
    setConfirmOpen(false);
    navigateAction?.();
  }, [onSave]);

  return {
    confirmOpen: hasUnsavedChanges && confirmOpen,
    requestNavigation,
    stay,
    discardAndContinue,
    saveAndContinue,
  };
}
