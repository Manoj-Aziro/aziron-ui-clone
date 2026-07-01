import { useCallback, useEffect, useRef, useState } from 'react';

export function useSkillUnsavedChangesGuard({ hasUnsavedChanges, onSave, reloadMessage }) {
  const pendingNavigationRef = useRef(null);
  // Suppresses re-entrant popstate fired by our own history.go(-1) call.
  const skipNextPopStateRef = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Block browser back/forward when there are unsaved changes.
  // useBlocker is data-router-only and cannot be used with BrowserRouter/HashRouter,
  // so we intercept popstate directly and restore the URL on the spot.
  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;

    const savedHref = window.location.href;

    const handlePopState = () => {
      if (skipNextPopStateRef.current) {
        skipNextPopStateRef.current = false;
        return;
      }

      // Restore the URL without firing another popstate (pushState is silent).
      window.history.pushState(null, '', savedHref);

      // go(-1) undoes our pushState and lands on the original target.
      pendingNavigationRef.current = () => {
        skipNextPopStateRef.current = true;
        window.history.go(-1);
      };
      setConfirmOpen(true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [hasUnsavedChanges]);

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
