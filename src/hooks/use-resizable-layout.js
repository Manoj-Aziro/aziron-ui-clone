import { createContext, useContext } from 'react';

export const ResizableLayoutContext = createContext({
  rightRef: null,
  leftRef: null,
  setRightRef: null,
  setLeftRef: null,
  onToggle: null,
  setPreview: null,
  closePan: null,
  isFullWidth: null,
});

export function useResizableLayout() {
  const context = useContext(ResizableLayoutContext);

  return context;
}
