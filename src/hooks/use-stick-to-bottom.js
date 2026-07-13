import { StickToBottomContext } from '@/utils/stick-to-bottom-utils';
import { useContext } from 'react';

export function useStickToBottomContext() {
  const context = useContext(StickToBottomContext);

  if (!context) {
    throw new Error(
      'use-stick-to-bottom component context must be used within a StickToBottom component'
    );
  }

  return context;
}
