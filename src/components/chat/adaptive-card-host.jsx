import { useEffect, useMemo, useRef } from 'react';
import * as AdaptiveCards from 'adaptivecards';
import { useTheme } from 'next-themes';

import createHostConfig from './adaptive-card-host-config';

import 'adaptivecards/dist/adaptivecards.css';

// Custom styles for text wrapping in Adaptive Cards
const adaptiveCardStyles = `
  .ac-container {
    word-break: break-word !important;
    overflow-wrap: break-word !important;
    hyphens: auto !important;
    max-width: 100% !important;
  }
  
  .ac-textblock, .ac-textrun {
    word-break: break-word !important;
    overflow-wrap: break-word !important;
    white-space: normal !important;
    max-width: 100% !important;
  }
  
  .ac-textblock p {
    word-break: break-word !important;
    overflow-wrap: break-word !important;
    margin: 0 !important;
  }
  
  .ac-input {
    word-break: break-word !important;
    overflow-wrap: break-word !important;
  }
`;

// Inject styles
if (typeof document !== 'undefined') {
  const styleSheet = document.createElement('style');
  styleSheet.textContent = adaptiveCardStyles;
  document.head.appendChild(styleSheet);
}

function AdaptiveCardHost({ payload }) {
  const containerRef = useRef(null);
  const { resolvedTheme } = useTheme();

  const hostConfig = useMemo(
    () => createHostConfig(resolvedTheme === 'dark' ? 'dark' : 'light'),
    [resolvedTheme]
  );

  useEffect(() => {
    const container = containerRef.current;

    if (!payload || !container) {
      return undefined;
    }

    const card = new AdaptiveCards.AdaptiveCard();
    card.hostConfig = new AdaptiveCards.HostConfig(hostConfig);

    card.onExecuteAction = () => {};

    try {
      const clonedPayload = JSON.parse(JSON.stringify(payload));
      card.parse(clonedPayload);
      const rendered = card.render();

      container.innerHTML = '';
      container.appendChild(rendered);

      // Apply additional text wrapping styles to all text elements
      const textElements = container.querySelectorAll('.ac-textblock, .ac-textrun, p, span, div');
      textElements.forEach((element) => {
        element.style.wordBreak = 'break-word';
        element.style.overflowWrap = 'break-word';
        element.style.whiteSpace = 'normal';
        element.style.maxWidth = '100%';
      });
    } catch {
      // Ignore rendering errors and leave the message fallback.
    }

    return () => {
      container.innerHTML = '';
    };
  }, [payload, hostConfig]);

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-3 dark:border-zinc-800 max-w-full overflow-hidden">
      <div 
        ref={containerRef} 
        className="prose max-w-none text-sm dark:prose-invert overflow-hidden break-words w-full"
        style={{
          wordBreak: 'break-word',
          overflowWrap: 'break-word',
          hyphens: 'auto',
          maxWidth: '100%',
          overflow: 'hidden'
        }}
      />
    </div>
  );
}

export default AdaptiveCardHost;
