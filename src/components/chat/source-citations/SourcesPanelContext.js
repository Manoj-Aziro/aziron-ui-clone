import { createContext, useContext } from 'react';

/**
 * Provides an `openSources(sources)` function when the surrounding surface has a
 * place to render the sources panel (the dashboard's docked right panel, or the
 * agents left preview panel). It is `null` everywhere else, so the "N sources"
 * pill only appears — and is only clickable — where a panel exists.
 */
export const SourcesPanelContext = createContext(null);

export const useOpenSources = () => useContext(SourcesPanelContext);
