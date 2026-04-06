/**
 * AppStateContext — shared state for Pulse App components.
 *
 * Provides a simple key-value store that sibling components (sliders, maps,
 * charts, typeaheads) can read from and write to without prop-drilling.
 *
 * Usage:
 *   const { appState, setAppStateKey } = useAppState();
 *   setAppStateKey('selectedZip', '90210');
 */
import { createContext, useContext, useState, useCallback } from 'react';

const AppStateContext = createContext(null);

/**
 * AppStateProvider wraps the component tree that needs shared state.
 *
 * Props:
 *   initialState — optional initial key-value map (e.g. from URL hash)
 *   children
 */
export function AppStateProvider({ initialState = {}, children }) {
  const [appState, setAppState] = useState(initialState);

  const setAppStateKey = useCallback((key, value) => {
    setAppState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const mergeAppState = useCallback((partial) => {
    setAppState((prev) => ({ ...prev, ...partial }));
  }, []);

  return (
    <AppStateContext.Provider value={{ appState, setAppStateKey, mergeAppState }}>
      {children}
    </AppStateContext.Provider>
  );
}

/** Hook to consume AppStateContext. Must be used inside AppStateProvider. */
export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}

export { AppStateContext };
export default AppStateContext;
