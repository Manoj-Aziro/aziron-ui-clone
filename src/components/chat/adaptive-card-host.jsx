import { useEffect, useMemo, useRef } from 'react';
import * as AdaptiveCards from 'adaptivecards';
import { useTheme } from 'next-themes';

import createHostConfig from './adaptive-card-host-config';

import 'adaptivecards/dist/adaptivecards.css';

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
    } catch {
      // Ignore rendering errors and leave the message fallback.
    }

    return () => {
      container.innerHTML = '';
    };
  }, [payload, hostConfig]);

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-3 dark:border-zinc-800">
      <div ref={containerRef} className="prose max-w-none text-sm dark:prose-invert" />
    </div>
  );
}

export default AdaptiveCardHost;
