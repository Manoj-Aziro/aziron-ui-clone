// useStateXPane — hook for managing the State-X / FusionX session pane modal state.
// Provides open/close functions and returns the current pane state (which action,
// incident, target, runbook, and the catalog entry's advisory warnings — the
// acknowledge-sheet fallback for when the pre-flight probe itself fails).

import { useState, useCallback } from 'react';

export function useStateXPane() {
  const [isOpen, setIsOpen] = useState(false);
  const [paneData, setPaneData] = useState(null);

  const openPane = useCallback((incident, action, target, runbook, warnings = []) => {
    setPaneData({
      incident,
      action,
      target,
      runbook,
      warnings,
    });
    setIsOpen(true);
  }, []);

  const closePane = useCallback(() => {
    // Clear synchronously — a delayed clear can null the data of a pane that
    // was reopened inside the delay window, and fires setState after unmount.
    setIsOpen(false);
    setPaneData(null);
  }, []);

  return {
    isOpen,
    paneData,
    openPane,
    closePane,
  };
}

export default useStateXPane;
