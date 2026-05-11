import { createContext } from 'react';

export const StickToBottomContext = createContext(null);

export const SENTINEL_ID = 'sentinel';
export const CONTAINER_ID = 'stick-to-bottom-content';

export function getSentinelEl() {
  return window.document.getElementById(SENTINEL_ID);
}

export function getContainerEl() {
  return window.document.getElementById(CONTAINER_ID);
}
