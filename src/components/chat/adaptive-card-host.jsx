import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as AdaptiveCards from 'adaptivecards';
import { useTheme } from 'next-themes';
import { Loader2 } from 'lucide-react';

import createHostConfig from './adaptive-card-host-config';

import 'adaptivecards/dist/adaptivecards.css';

// Custom styles for text wrapping and dark mode in Adaptive Cards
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

  /* Dark mode text color fixes */
  .dark .ac-container .ac-textblock,
  .dark .ac-container .ac-textrun,
  .dark .ac-container .ac-input,
  .dark .ac-container .ac-factset,
  .dark .ac-container .ac-columnset,
  .dark .ac-container .ac-column,
  .dark .ac-container .ac-actionset,
  .dark .ac-container .ac-actionset .ac-action {
    color: #ffffff !important;
  }

  /* Ensure subtitles and labels are also visible in dark mode */
  .dark .ac-container .ac-textblock[data-size="small"],
  .dark .ac-container .ac-textblock[data-weight="lighter"],
  .dark .ac-container .ac-factset .ac-fact .ac-fact-title,
  .dark .ac-container .ac-factset .ac-fact .ac-fact-value {
    color: #d1d5db !important;
  }

  /* Links in dark mode */
  .dark .ac-container a {
    color: #60a5fa !important;
  }

  /* Buttons - prevent ALL text breaking and ellipsis */
  .ac-container .ac-action,
  .ac-container .ac-pushButton,
  .ac-container button {
    white-space: nowrap !important;
    word-break: normal !important;
    overflow-wrap: normal !important;
    hyphens: none !important;
    overflow: visible !important;
    text-overflow: clip !important;
    width: auto !important;
    max-width: none !important;
    flex: 0 0 auto !important;
  }
  
  /* Button text content - prevent breaking */
  .ac-container .ac-action *,
  .ac-container .ac-pushButton *,
  .ac-container button * {
    white-space: nowrap !important;
    word-break: normal !important;
    overflow-wrap: normal !important;
    hyphens: none !important;
    overflow: visible !important;
    text-overflow: clip !important;
  }
  
  /* Action sets should not constrain buttons */
  .ac-container .ac-actionSet {
    width: auto !important;
    max-width: none !important;
  }

  /* Buttons in dark mode */
  .dark .ac-container .ac-action {
    background-color: #3b82f6 !important;
    color: #ffffff !important;
    border-color: #3b82f6 !important;
  }

  .dark .ac-container .ac-action:hover {
    background-color: #2563eb !important;
    border-color: #2563eb !important;
  }
`;

// Inject styles
if (typeof document !== 'undefined') {
  const styleSheet = document.createElement('style');
  styleSheet.textContent = adaptiveCardStyles;
  document.head.appendChild(styleSheet);
}

function AdaptiveCardHost({ payload, onAction, isLoading = false, loadingAction = null }) {
  const containerRef = useRef(null);
  const { resolvedTheme } = useTheme();
  const [executingAction, setExecutingAction] = useState(null);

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

    card.onExecuteAction = (action) => {
      if (onAction && action.data) {
        // Track which action is executing
        setExecutingAction(action.data.action);

        // Call the action handler
        onAction(action.data);

        // Reset after a delay (will be cleared if parent updates loadingAction)
        setTimeout(() => {
          if (!isLoading) {
            setExecutingAction(null);
          }
        }, 100);
      }
    };

    try {
      const clonedPayload = JSON.parse(JSON.stringify(payload));
      card.parse(clonedPayload);
      const rendered = card.render();

      container.innerHTML = '';
      container.appendChild(rendered);

      // Apply additional text wrapping styles to text elements (but NOT buttons or button content)
      const textElements = container.querySelectorAll('.ac-textblock, .ac-textrun, p, span, div');
      textElements.forEach((element) => {
        // Skip if element is a button or inside a button
        if (
          element.classList.contains('ac-action') ||
          element.classList.contains('ac-pushButton') ||
          element.tagName === 'BUTTON' ||
          element.closest('.ac-action, .ac-pushButton, button')
        ) {
          return;
        }
        element.style.wordBreak = 'break-word';
        element.style.overflowWrap = 'break-word';
        element.style.whiteSpace = 'normal';
        element.style.maxWidth = '100%';
      });

      // Explicitly protect button text from breaking and remove ellipsis
      const buttonElements = container.querySelectorAll('.ac-action, .ac-pushButton, button');
      buttonElements.forEach((button) => {
        button.style.whiteSpace = 'nowrap';
        button.style.wordBreak = 'normal';
        button.style.overflowWrap = 'normal';
        button.style.hyphens = 'none';
        button.style.overflow = 'visible';
        button.style.textOverflow = 'clip';
        button.style.width = 'auto';
        button.style.maxWidth = 'none';
        button.style.flex = '0 0 auto';

        // Protect all children inside buttons
        const buttonChildren = button.querySelectorAll('*');
        buttonChildren.forEach((child) => {
          child.style.whiteSpace = 'nowrap';
          child.style.wordBreak = 'normal';
          child.style.overflowWrap = 'normal';
          child.style.hyphens = 'none';
          child.style.overflow = 'visible';
          child.style.textOverflow = 'clip';
        });
      });

      // Apply dark mode text colors if in dark mode
      if (resolvedTheme === 'dark') {
        const allTextElements = container.querySelectorAll(
          '.ac-textblock, .ac-textrun, .ac-input, .ac-factset, .ac-columnset, .ac-column, .ac-actionset'
        );
        allTextElements.forEach((element) => {
          element.style.color = '#ffffff';
        });

        // Apply lighter colors to subtitles and labels
        const subtitleElements = container.querySelectorAll(
          '.ac-textblock[data-size="small"], .ac-factset .ac-fact .ac-fact-title, .ac-factset .ac-fact .ac-fact-value'
        );
        subtitleElements.forEach((element) => {
          element.style.color = '#d1d5db';
        });

        // Apply blue color to links
        const linkElements = container.querySelectorAll('a');
        linkElements.forEach((element) => {
          element.style.color = '#60a5fa';
        });

        // Apply button styles
        const buttonElements = container.querySelectorAll('.ac-action');
        buttonElements.forEach((element) => {
          element.style.backgroundColor = '#3b82f6';
          element.style.color = '#ffffff';
          element.style.borderColor = '#3b82f6';
        });
      }

      // Force change of the specific inline text color if present
      const targetColor = 'rgb(51, 51, 51)';
      const sanitizedTarget = targetColor.replace(/\s+/g, '');
      const coloredElements = container.querySelectorAll('[style*="color"]');
      const replacementColor = resolvedTheme === 'dark' ? '#c1c2c3' : '#2a2a2a';
      coloredElements.forEach((element) => {
        const inlineColor = element?.style?.color?.replace?.(/\s+/g, '');
        if (inlineColor && inlineColor === sanitizedTarget) {
          element.style.color = replacementColor;
        }
      });
    } catch {
      // Ignore rendering errors and leave the message fallback.
    }

    return () => {
      container.innerHTML = '';
    };
  }, [payload, hostConfig, onAction, resolvedTheme, isLoading, setExecutingAction]);

  // Handle button loading states
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const currentAction = loadingAction || executingAction;

    // Find all buttons
    const buttonElements = container.querySelectorAll('.ac-action, .ac-pushButton, button');
    buttonElements.forEach((button) => {
      // Check if this button corresponds to the executing action
      const buttonText = button.textContent?.toLowerCase();
      const isDownloadButton = buttonText?.includes('download');
      const isExecuting = currentAction === 'download' && isDownloadButton;

      if (isLoading && isExecuting) {
        // Disable button and show loading state
        button.disabled = true;
        button.style.opacity = '0.7';
        button.style.cursor = 'not-allowed';

        // Add loading spinner if not already present
        if (!button.querySelector('.loading-spinner')) {
          const spinnerContainer = document.createElement('span');
          spinnerContainer.className = 'loading-spinner inline-flex items-center mr-2';

          // Use React to render the Loader2 component
          const root = createRoot(spinnerContainer);
          root.render(<Loader2 className="h-4 w-4 animate-spin" />);

          button.prepend(spinnerContainer);
        }
      } else {
        // Re-enable button and remove loading state
        button.disabled = false;
        button.style.opacity = '';
        button.style.cursor = '';

        // Remove loading spinner
        const spinner = button.querySelector('.loading-spinner');
        if (spinner) {
          spinner.remove();
        }
      }
    });
  }, [isLoading, loadingAction, executingAction]);

  // Reset executing action when loading completes
  useEffect(() => {
    if (!isLoading && executingAction) {
      setExecutingAction(null);
    }
  }, [isLoading, executingAction]);

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-3 dark:border-zinc-800 w-fit max-w-full">
      <div ref={containerRef} className="prose max-w-none text-sm dark:prose-invert" />
    </div>
  );
}

export default AdaptiveCardHost;
